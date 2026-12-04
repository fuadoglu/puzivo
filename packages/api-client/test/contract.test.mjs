import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const api = JSON.parse(
  readFileSync(new URL("../../../contracts/openapi.json", import.meta.url)),
);
const defs = JSON.parse(JSON.stringify(api.components.schemas), (key, value) =>
  key === "$ref" ? value.replace("#/components/schemas/", "#/$defs/") : value,
);
const ajv = new Ajv2020({ strict: true, strictTypes: false });
addFormats(ajv);
const ref = "https://schemas.puzivo.test/v1";
ajv.addSchema({ $id: ref, $defs: defs });

const fixtureId = "12345678-1234-4abc-8abc-123456789abc";
const expiresAt = "2026-12-04T16:43:00Z";
const token = "A".repeat(43);

function schema(name) {
  const validator = ajv.getSchema(`${ref}#/$defs/${name}`);
  assert.ok(validator, `Missing schema ${name}`);
  return validator;
}

test("all component schemas compile under JSON Schema 2020-12", () => {
  for (const name of Object.keys(defs)) schema(name);
});

test("profile patches allow only nickname and locale preferences", () => {
  const accepts = schema("ProfilePatch");
  assert.equal(accepts({ nickname: "Sınaq oyunçu", locale: "en" }), true);
  assert.equal(accepts({ nickname: null }), true);
  for (const invalid of [
    {},
    { nickname: "" },
    { nickname: "name\u202e" },
    { nickname: " name" },
    { locale: "en_US" },
    { locale: "en", rankingCountry: "AZ" },
  ]) {
    assert.equal(accepts(invalid), false);
  }
});

test("ad request, decisions and events constrain client-supplied data", () => {
  const request = { opportunityId: fixtureId, locale: "az" };
  assert.equal(schema("AdRequest")(request), true);
  assert.equal(schema("AdRequest")({ ...request, country: "AZ" }), false);
  assert.equal(schema("AdRequest")({ ...request, consent: "allowed" }), false);

  const decision = {
    decisionId: fixtureId,
    opportunityId: fixtureId,
    token,
    expiresAt,
  };
  assert.equal(
    schema("AdDecision")({ ...decision, channel: "native_network" }),
    true,
  );
  assert.equal(schema("AdDecision")({ ...decision, channel: "direct" }), false);
  const creative = {
    ...decision,
    channel: "direct",
    creativeUrl: "https://cdn.example.test/a.webp",
    destinationUrl: null,
  };
  assert.equal(schema("AdDecision")(creative), true);
  assert.equal(
    schema("AdDecision")({
      ...creative,
      destinationUrl: "http://example.test/",
    }),
    false,
  );

  const viewable = {
    decisionId: fixtureId,
    token,
    eventId: fixtureId,
    type: "viewable",
    visibleMs: 1000,
    visiblePercent: 50,
  };
  assert.equal(schema("AdEvent")(viewable), true);
  assert.equal(schema("AdEvent")({ ...viewable, visibleMs: 999 }), false);
  assert.equal(schema("AdEvent")({ ...viewable, visiblePercent: 49 }), false);
  assert.equal(schema("AdEvent")({ ...viewable, type: "served" }), false);
});

test("private sharing requires explicit consent and separates request and status credentials", () => {
  const puzzle = {
    assetId: fixtureId,
    grid: "2x3",
    leagueId: null,
    shareConsent: true,
  };
  assert.equal(schema("PrivatePuzzle")(puzzle), true);
  assert.equal(
    schema("PrivatePuzzle")({ ...puzzle, shareConsent: false }),
    false,
  );
  assert.equal(schema("PrivatePuzzle")({ ...puzzle, approved: true }), false);

  const deletion = { id: fixtureId, receipt: token };
  assert.equal(schema("AccountDeletionRequest")(deletion), true);
  assert.equal(
    schema("AccountDeletionRequest")({ ...deletion, receipt: "x" }),
    false,
  );
  assert.equal(
    schema("AccountDeletionRequest")({
      ...deletion,
      receipt: `${"A".repeat(42)}B`,
    }),
    false,
  );
  const status = {
    id: fixtureId,
    status: "pending",
    requestedAt: expiresAt,
    receiptExpiresAt: expiresAt,
  };
  assert.equal(schema("AccountDeletionStatus")(status), true);
  assert.equal(
    schema("AccountDeletionStatus")({ ...status, receipt: token }),
    false,
  );

  const exportStatus = {
    id: fixtureId,
    status: "pending",
    expiresAt: null,
    downloadUrl: null,
  };
  assert.equal(schema("Export")(exportStatus), true);
  assert.equal(schema("Export")({ ...exportStatus, status: "ready" }), false);
  assert.equal(
    schema("Export")({
      ...exportStatus,
      downloadUrl: "https://storage.example.test/export",
    }),
    false,
  );
});

test("sensitive endpoints preserve their declared security and narrow public ranking access", () => {
  const security = (path, method) =>
    api.paths[path][method].security ?? api.security;
  const signedIn = [{ bearerAuth: [] }];
  assert.deepEqual(security("/rankings", "get"), []);
  assert.deepEqual(security("/rankings/near-me", "get"), signedIn);
  assert.deepEqual(security("/account/delete", "post"), signedIn);
  assert.deepEqual(security("/account/deletions/{id}", "get"), [
    { deletionReceipt: [] },
  ]);
  assert.deepEqual(security("/account/exports/{id}", "get"), signedIn);
  assert.deepEqual(
    security("/private-puzzles/invites/redeem", "post"),
    signedIn,
  );
  assert.deepEqual(security("/media/{id}/access", "get"), signedIn);
  assert.deepEqual(security("/ads/decisions/{id}/claim", "post"), signedIn);
  assert.deepEqual(security("/ads/opportunities", "post"), signedIn);
  assert.deepEqual(security("/ads/decision", "post"), signedIn);
  assert.deepEqual(security("/admin/campaigns", "get"), signedIn);
  assert.equal(api.components.securitySchemes.deletionReceipt.in, "header");
  const noStore = {
    "Cache-Control": { schema: { type: "string", const: "private, no-store" } },
  };
  for (const [path, description] of [
    ["/ads/decision", "No channel authorized. Continue play."],
    ["/ads/opportunities", "Transition continues without an ad."],
  ]) {
    assert.deepEqual(api.paths[path].post.responses["204"], {
      description,
      headers: noStore,
    });
  }
});

test("typed transport preserves the versioned path and puts deletion credentials in headers", async () => {
  const { createPuzivoClient } = await import("../dist/index.js");
  assert.throws(
    () => createPuzivoClient("http://api.example.test/v1"),
    TypeError,
  );
  assert.throws(
    () => createPuzivoClient("https://api.example.test/v1#fragment"),
    TypeError,
  );
  const client = createPuzivoClient(
    "https://api.example.test/v1/",
    async (request) => {
      assert.equal(
        request.url,
        `https://api.example.test/v1/account/deletions/${fixtureId}`,
      );
      assert.equal(request.headers.get("Deletion-Receipt"), token);
      assert.equal(request.credentials, "omit");
      assert.equal(request.redirect, "error");
      return Response.json({
        id: fixtureId,
        status: "pending",
        requestedAt: expiresAt,
        receiptExpiresAt: expiresAt,
      });
    },
  );

  const result = await client.GET("/account/deletions/{id}", {
    params: { path: { id: fixtureId } },
    headers: { "Deletion-Receipt": token },
  });
  assert.equal(result.response.status, 200);
  assert.equal(result.data.status, "pending");
});

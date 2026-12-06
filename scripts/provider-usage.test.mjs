import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { reviewProviderUsage } from "./check-provider-usage.mjs";

const observedAt = "2026-12-07T12:00:00Z";
const requests = { metric: "workers-requests", used: 0, limit: 100 };

function snapshot(...metrics) {
  return { version: 1, observedAt, metrics };
}

test("usage classifications change at the exact thresholds and limit", () => {
  for (const [used, threshold] of [
    [0, null],
    [49, null],
    [50, 50],
    [69, 50],
    [70, 70],
    [84, 70],
    [85, 85],
    [99, 85],
    [100, 85],
    [101, 85],
  ]) {
    const [result] = reviewProviderUsage(
      snapshot({ ...requests, used }),
    ).metrics;
    assert.equal(result.highestThresholdReached, threshold, `usage ${used}`);
    assert.equal(result.limitReached, used >= 100);
  }
});

test("threshold comparisons do not round up large usage numbers", () => {
  const limit = 9_000_000_000_000_000;
  const boundary = 7_650_000_000_000_000;
  const metrics = [
    { ...requests, used: boundary - 1, limit },
    { metric: "supabase-database", used: boundary, limit },
  ];
  const report = reviewProviderUsage(snapshot(...metrics));
  assert.deepEqual(
    report.metrics.map((result) => result.highestThresholdReached),
    [70, 85],
  );
});

test("missing usage, unknown alert settings and missing alerts stay distinct", () => {
  const report = reviewProviderUsage(
    snapshot(
      requests,
      { metric: "r2-class-a", used: 10, limit: 100, enabledAlerts: [] },
      {
        metric: "supabase-database",
        used: 10,
        limit: 100,
        enabledAlerts: [50, 85],
      },
      {
        metric: "eas-ios-builds",
        used: 0,
        limit: 15,
        enabledAlerts: [50, 70, 85],
      },
    ),
  );
  assert.equal(report.observedAt, observedAt);
  assert.deepEqual(
    report.metrics.map((metric) => metric.missingEnabledAlerts),
    [null, [50, 70, 85], [70], []],
  );
  assert(report.unobservedMetrics.includes("supabase-cached-egress"));
  assert(!report.unobservedMetrics.includes("supabase-database"));
  assert(!report.unobservedMetrics.includes("eas-android-builds"));
});

test("invalid observations fail closed without including their values", () => {
  for (const invalid of [
    null,
    snapshot(),
    { ...snapshot(requests), version: 2 },
    { ...snapshot(requests), observedAt: "2026-02-30T12:00:00Z" },
    { ...snapshot(requests), observedAt: "2026-12-07T12:00:00+04:00" },
    snapshot(requests, requests),
    snapshot({ ...requests, limit: 0 }),
    snapshot({ ...requests, used: -1 }),
    snapshot({ ...requests, limit: Number.MAX_SAFE_INTEGER + 1 }),
    snapshot({ ...requests, used: 0.5 }),
    snapshot({ ...requests, enabledAlerts: [50, 50] }),
    snapshot({ ...requests, enabledAlerts: [75] }),
    snapshot({ ...requests, recipient: "sensitive-value" }),
    snapshot({ ...requests, metric: "sensitive-value" }),
  ]) {
    assert.throws(
      () => reviewProviderUsage(invalid),
      (error) =>
        error instanceof Error && !error.message.includes("sensitive-value"),
    );
  }
});

test("CLI emits only a normalized review and rejects unreadable input", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "puzivo-usage-"));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const source = join(directory, "private-snapshot.json");
  const cli = fileURLToPath(
    new URL("./check-provider-usage.mjs", import.meta.url),
  );
  const run = () =>
    spawnSync(process.execPath, [cli, source], { encoding: "utf8" });

  await writeFile(
    source,
    JSON.stringify(snapshot({ ...requests, used: 123456, limit: 234567 })),
  );
  const valid = run();
  assert.equal(valid.status, 0, valid.stderr);
  assert.equal(JSON.parse(valid.stdout).metrics[0].highestThresholdReached, 50);
  assert.doesNotMatch(valid.stdout, /123456|234567|private-snapshot/);

  await writeFile(source, "invalid { sensitive-value");
  const invalid = run();
  assert.equal(invalid.status, 2);
  assert.equal(invalid.stdout, "");
  assert.doesNotMatch(invalid.stderr, /sensitive-value|private-snapshot/);
});

import type { components } from "@puzivo/api-client";
import { exact, utc } from "./rpc.js";
import {
  authenticatePlayer,
  type Env,
  parseBoundedJson,
  record,
  requestJson,
  uuid,
} from "./supabase.js";

type Schemas = components["schemas"];
type Body = Schemas["CampaignPage" | "Ack" | "CreativeRevisionResult"];
type CampaignItem = Schemas["CampaignItem"];
type Action =
  | "list"
  | "create"
  | "patch"
  | "pause"
  | "creative"
  | "opportunity"
  | "decision";
type Route = Readonly<{
  scope: "management" | "player";
  actions: Partial<Record<"GET" | "POST" | "PATCH", Action>>;
  id?: string;
}>;

const pageSize = 50;
const cursorPrefix = "v1.";
const maxVersion = 2_147_483_647;
const maxMinor = 9_223_372_036_854_775n;
const maxMilliMinor = 9_223_372_036_854_775_807n;
const states = ["draft", "review", "active", "paused", "ended"] as const;
const placement = (value: unknown) =>
  value === "next_level" || value === "sponsored_collection";
const id = (value: unknown): value is string =>
  typeof value === "string" && uuid.test(value);
const currency = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Z]{3}$/.test(value);

export function advertisingRoute(path: string): Route | null {
  if (path === "/v1/ads/opportunities")
    return { scope: "player", actions: { POST: "opportunity" } };
  if (path === "/v1/ads/decision")
    return { scope: "player", actions: { POST: "decision" } };
  if (path === "/v1/admin/campaigns")
    return { scope: "management", actions: { GET: "list", POST: "create" } };
  const match = path.match(
    /^\/v1\/admin\/campaigns\/([^/]+)(\/pause|\/creatives)?$/,
  );
  const key = match?.[1];
  if (!key) return null;
  return {
    id: key,
    scope: "management",
    actions:
      match[2] === "/creatives"
        ? { POST: "creative" }
        : match[2] === "/pause"
          ? { POST: "pause" }
          : { PATCH: "patch" },
  };
}

function integer(value: unknown, minimum: number, maximum: number) {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= minimum &&
    value <= maximum
  );
}

function amount(value: unknown, max: bigint): value is string {
  return (
    typeof value === "string" &&
    /^(0|[1-9][0-9]{0,18})$/.test(value) &&
    BigInt(value) <= max
  );
}

function campaignName(value: unknown) {
  if (
    typeof value !== "string" ||
    /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value)
  )
    return null;
  const name = value.trim();
  return name && [...name].length <= 100 ? name : null;
}

function codes(value: unknown) {
  return Array.isArray(value) &&
    value.length <= 249 &&
    new Set(value).size === value.length &&
    value.every((code) => typeof code === "string" && /^[A-Z]{2}$/.test(code))
    ? [...value].sort()
    : null;
}

const draftFields = [
  "name",
  "includeCountries",
  "excludeCountries",
  "startsAt",
  "endsAt",
  "totalBudgetMinor",
  "dailyBudgetMinor",
  "placements",
  "priority",
  "frequencyCap",
  "impressionCommitment",
];

function draft(fieldValues: Record<string, unknown>) {
  const normalized: Record<string, unknown> = {};
  for (const [field, value] of Object.entries(fieldValues)) {
    switch (field) {
      case "name":
        normalized[field] = campaignName(value);
        break;
      case "includeCountries":
      case "excludeCountries":
        normalized[field] = codes(value);
        break;
      case "startsAt":
      case "endsAt":
        normalized[field] =
          typeof value === "string" &&
          /T([01]\d|2[0-3]):[0-5]\d:[0-5]\d/.test(value)
            ? utc(value)
            : null;
        break;
      case "totalBudgetMinor":
      case "dailyBudgetMinor":
        if (!amount(value, maxMinor)) return null;
        normalized[field] = value;
        break;
      case "placements":
        if (
          !Array.isArray(value) ||
          value.length < 1 ||
          value.length > 2 ||
          new Set(value).size !== value.length ||
          !value.every(placement)
        )
          return null;
        normalized[field] = [...value].sort();
        break;
      case "priority":
        if (!integer(value, 0, 1000)) return null;
        normalized[field] = value;
        break;
      case "frequencyCap":
        if (!integer(value, 1, 10)) return null;
        normalized[field] = value;
        break;
      case "impressionCommitment":
        if (value !== null && !integer(value, 1, 1_000_000_000)) return null;
        normalized[field] = value;
        continue;
      default:
        return null;
    }
    if (normalized[field] === null) return null;
  }
  return normalized;
}

function createCampaign(value: unknown) {
  if (
    !exact(value, "advertiserId", "billing", ...draftFields) ||
    !id(value.advertiserId)
  )
    return null;
  const { advertiserId, billing, ...fields } = value;
  if (
    !exact(billing, "model", "priceMinor", "currency") ||
    (billing.model !== "cpm" &&
      billing.model !== "cpc" &&
      billing.model !== "fixed") ||
    !amount(billing.priceMinor, maxMinor) ||
    !currency(billing.currency)
  )
    return null;
  const normalized = draft(fields);
  return normalized
    ? { campaign: { advertiserId, billing, ...normalized } }
    : null;
}

async function argumentsFor(
  request: Request,
  route: Route,
  action: Action,
  after: string | null,
) {
  if (action === "list" || action === "pause") {
    if (request.body !== null) return null;
    return action === "list" ? { after } : { id: route.id };
  }
  if (
    !/^application\/json(?:\s*;\s*charset=utf-8)?$/i.test(
      request.headers.get("content-type") ?? "",
    )
  )
    return null;
  let value: unknown;
  try {
    value = await parseBoundedJson(
      request.body,
      action === "creative" ? 4096 : 8192,
    );
  } catch {
    return null;
  }
  if (action === "create") return createCampaign(value);
  if (action === "creative") {
    if (
      !exact(value, "mediaVariantId", "locale", "destinationUrl") ||
      !id(value.mediaVariantId) ||
      typeof value.locale !== "string" ||
      value.locale.length > 35 ||
      !/^[a-z]{2,8}(?:-[A-Za-z0-9]{1,8})*$/.test(value.locale)
    )
      return null;
    const destination = value.destinationUrl;
    if (
      destination !== null &&
      (typeof destination !== "string" ||
        new TextEncoder().encode(destination).byteLength > 2048 ||
        !/^https:\/\/[a-z0-9.-]+(?:[/?]|$)/.test(destination) ||
        /[\\#\s\p{Cc}]/u.test(destination) ||
        !URL.canParse(destination))
    )
      return null;
    return { campaign_key: route.id, creative: value };
  }
  if (action === "patch") {
    if (!record(value) || !integer(value.expectedVersion, 1, maxVersion))
      return null;
    const { expectedVersion, ...fields } = value;
    if (!Object.keys(fields).length) return null;
    const normalized = draft(fields);
    return normalized
      ? { id: route.id, changes: { expectedVersion, ...normalized } }
      : null;
  }
  if (action === "opportunity")
    return exact(value, "completionId", "placement") &&
      id(value.completionId) &&
      placement(value.placement)
      ? {}
      : null;
  return exact(value, "opportunityId", "locale") &&
    id(value.opportunityId) &&
    typeof value.locale === "string" &&
    value.locale.length <= 35 &&
    /^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(value.locale)
    ? {}
    : null;
}

function readCampaigns(
  data: unknown,
  after: string | null,
): Schemas["CampaignPage"] | null {
  if (!Array.isArray(data) || data.length > pageSize + 1) return null;
  const items: CampaignItem[] = [];
  let previous = after;
  for (const row of data) {
    if (
      !exact(
        row,
        "id",
        "name",
        "status",
        "currency",
        "version",
        "budgetMinor",
        "spentMilliMinor",
      ) ||
      !id(row.id) ||
      (previous && row.id <= previous) ||
      !currency(row.currency) ||
      !amount(row.budgetMinor, maxMinor) ||
      !amount(row.spentMilliMinor, maxMilliMinor) ||
      BigInt(row.spentMilliMinor) > BigInt(row.budgetMinor) * 1000n ||
      typeof row.version !== "number" ||
      !integer(row.version, 1, maxVersion)
    )
      return null;
    const status = states.find((state) => state === row.status);
    const name = campaignName(row.name);
    if (!status || !name || name !== row.name) return null;
    previous = row.id;
    if (items.length < pageSize)
      items.push({
        id: row.id,
        name,
        status,
        currency: row.currency,
        version: row.version,
        budgetMinor: row.budgetMinor,
        spentMilliMinor: row.spentMilliMinor,
      });
  }
  const last = items.at(-1);
  return {
    items,
    cursor: last && data.length > pageSize ? cursorPrefix + last.id : null,
  };
}

export async function runAdvertising(
  request: Request,
  url: URL,
  route: Route,
  env: Env,
): Promise<{ status: number; body?: Body }> {
  const action = route.actions[request.method as keyof Route["actions"]];
  const key = request.headers.get("idempotency-key");
  const rawCursor = url.searchParams.get("cursor");
  const after = rawCursor?.slice(cursorPrefix.length) ?? null;
  if (
    !action ||
    (route.id && !id(route.id)) ||
    (action === "list"
      ? key !== null ||
        [...url.searchParams.keys()].some((name) => name !== "cursor") ||
        url.searchParams.getAll("cursor").length > 1 ||
        (rawCursor !== null &&
          (!rawCursor.startsWith(cursorPrefix) || !id(after)))
      : url.searchParams.size > 0 ||
        !key ||
        !/^[A-Za-z0-9._~-]{1,128}$/.test(key))
  )
    return { status: 400 };
  const player = await authenticatePlayer(request, env);
  if (player.kind !== "authenticated")
    return { status: player.kind === "unauthorized" ? 401 : 503 };
  const args = await argumentsFor(request, route, action, after);
  if (!args) return { status: 400 };
  const delivery = route.scope === "player";
  const response = await requestJson(
    new URL(
      delivery
        ? "/rest/v1/rpc/puzivo_ad_delivery"
        : action === "creative"
          ? "/rest/v1/rpc/puzivo_ad_create_creative"
          : "/rest/v1/rpc/puzivo_ad_campaign_action",
      player.config.base,
    ),
    player.config.key,
    player.token,
    delivery
      ? {}
      : action === "creative"
        ? { ...args, request_key: key }
        : { action_name: action, args, request_key: key },
  );
  if (response.status === 401 || response.status === 429)
    return { status: response.status };
  if (response.status !== 200 || !record(response.data)) return { status: 503 };
  const { status, body } = response.data;
  if (
    exact(response.data, "status") &&
    typeof status === "number" &&
    ((delivery && status === 204) ||
      [400, 401, 403, 404, 409, 429, 503].includes(status))
  )
    return { status };
  const expectedStatus = action === "creative" ? 201 : 200;
  if (
    delivery ||
    status !== expectedStatus ||
    !exact(response.data, "status", "body")
  )
    return { status: 503 };
  if (action === "creative") {
    if (
      !exact(body, "id", "revision") ||
      !id(body.id) ||
      typeof body.revision !== "number" ||
      !integer(body.revision, 1, maxVersion)
    )
      return { status: 503 };
    return {
      status: expectedStatus,
      body: { id: body.id, revision: body.revision },
    };
  }
  if (action === "list") {
    const campaigns = readCampaigns(body, after);
    return campaigns
      ? { status: expectedStatus, body: campaigns }
      : { status: 503 };
  }
  const ackStatus = action === "pause" ? "completed" : "draft";
  return exact(body, "id", "status") &&
    id(body.id) &&
    body.status === ackStatus &&
    (!route.id || route.id === body.id)
    ? { status: expectedStatus, body: { id: body.id, status: ackStatus } }
    : { status: 503 };
}

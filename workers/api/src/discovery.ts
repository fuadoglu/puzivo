import type { components } from "@puzivo/api-client";
import { record, uuid } from "./supabase.js";

type Schemas = components["schemas"];
type Challenge = Schemas["ChallengeItem"];
type Country = Schemas["CountryPage"]["items"][number];
type OfficialResult = Schemas["Result"];
type Cursor = Readonly<Pick<Challenge, "id" | "startsAt">>;

export const pageSize = 50;
const cursorPrefix = "v1.";
const regions = ["AFRICA", "AMERICAS", "ASIA", "EUROPE", "OCEANIA"] as const;
const grids = ["2x3", "3x4", "4x6", "5x7", "6x9", "8x12"] as const;
const challengeStates = [
  "available",
  "completed",
  "expired",
  "attempted",
] as const;
const resultStates = ["pending", "accepted", "rejected", "review"] as const;

function includes<const T extends string>(
  values: readonly T[],
  value: unknown,
): value is T {
  return values.some((entry) => entry === value);
}

function utcDateTime(value: unknown): string | null {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(
      value,
    )
  )
    return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

export function challengeCursor(value: string): Cursor | null {
  if (!value.startsWith(cursorPrefix)) return null;
  const separator = value.lastIndexOf(".");
  const startsAt = value.slice(cursorPrefix.length, separator);
  const id = value.slice(separator + 1);
  return startsAt === utcDateTime(startsAt) && uuid.test(id)
    ? { startsAt, id }
    : null;
}

export function readBootstrap(data: unknown): Schemas["Bootstrap"] | null {
  if (!Array.isArray(data) || data.length !== 1 || !record(data[0]))
    return null;
  const { configVersion, catalogVersion, supportedLocales } = data[0];
  if (
    typeof configVersion !== "number" ||
    !Number.isInteger(configVersion) ||
    configVersion < 1 ||
    typeof catalogVersion !== "string" ||
    !/^[a-f0-9]{32}$/.test(catalogVersion) ||
    !Array.isArray(supportedLocales) ||
    supportedLocales.length < 1 ||
    supportedLocales.length > 100 ||
    new Set(supportedLocales).size !== supportedLocales.length ||
    supportedLocales.some(
      (locale) =>
        typeof locale !== "string" ||
        locale.length > 35 ||
        !/^[a-z]{2,8}(?:-[a-z0-9]{1,8})*$/i.test(locale),
    )
  )
    return null;
  return { configVersion, catalogVersion, supportedLocales, adCountry: null };
}

export function readCountries(data: unknown): Schemas["CountryPage"] | null {
  if (!Array.isArray(data) || data.length < 1 || data.length > 249) return null;
  const items: Country[] = [];
  let previous = "";
  let geoVersion: string | undefined;
  for (const row of data) {
    if (
      !record(row) ||
      typeof row.code !== "string" ||
      !/^[A-Z]{2}$/.test(row.code) ||
      row.countryCount !== data.length ||
      row.code <= previous ||
      !(row.region === null || includes(regions, row.region)) ||
      typeof row.geoVersion !== "string" ||
      !/^[a-z0-9-]{1,64}$/.test(row.geoVersion) ||
      (geoVersion !== undefined && row.geoVersion !== geoVersion)
    )
      return null;
    items.push({ code: row.code, region: row.region });
    geoVersion = row.geoVersion;
    previous = row.code;
  }
  return geoVersion ? { items, geoVersion } : null;
}

export function readChallenges(
  data: unknown,
  after: Cursor | null,
): Schemas["ChallengePage"] | null {
  if (!Array.isArray(data) || data.length > pageSize + 1) return null;
  const items: Challenge[] = [];
  let previous = after;
  for (const row of data) {
    if (
      !record(row) ||
      typeof row.id !== "string" ||
      !uuid.test(row.id) ||
      !includes(grids, row.grid) ||
      !includes(challengeStates, row.status)
    )
      return null;
    const startsAt = utcDateTime(row.startsAt);
    const endsAt = utcDateTime(row.endsAt);
    if (
      !startsAt ||
      !endsAt ||
      endsAt <= startsAt ||
      (previous &&
        (startsAt > previous.startsAt ||
          (startsAt === previous.startsAt && row.id >= previous.id)))
    )
      return null;
    if (items.length < pageSize)
      items.push({
        id: row.id,
        startsAt,
        endsAt,
        grid: row.grid,
        status: row.status,
      });
    previous = { id: row.id, startsAt };
  }
  const last = items.at(-1);
  return {
    items,
    cursor:
      data.length > pageSize && last
        ? `${cursorPrefix}${last.startsAt}.${last.id}`
        : null,
  };
}

export function readOfficialResult(
  data: unknown,
  sessionId: string,
): OfficialResult | null {
  if (!Array.isArray(data) || data.length !== 1 || !record(data[0]))
    return null;
  const row = data[0];
  if (
    row.sessionId !== sessionId ||
    typeof row.id !== "string" ||
    !uuid.test(row.id) ||
    !includes(resultStates, row.status)
  )
    return null;
  const { id, status, elapsedMs, points } = row;
  if (status !== "accepted") {
    return elapsedMs === null && points === null
      ? { id, status, elapsedMs, points }
      : null;
  }
  if (
    typeof elapsedMs !== "number" ||
    !Number.isInteger(elapsedMs) ||
    elapsedMs < 1 ||
    elapsedMs > 2147483647 ||
    typeof points !== "number" ||
    !Number.isInteger(points) ||
    points < 0 ||
    points > 1000
  )
    return null;
  return { id, status, elapsedMs, points };
}

import { readFileSync } from "node:fs";

const thresholds = [50, 70, 85];
const plannedMetrics = [
  "workers-requests",
  "r2-standard-storage",
  "r2-class-a",
  "r2-class-b",
  "supabase-database",
  "supabase-auth-mau",
  "supabase-egress",
  "supabase-cached-egress",
  "supabase-storage",
];
const metrics = new Set([
  ...plannedMetrics,
  "eas-android-builds",
  "eas-ios-builds",
  "eas-workflow-duration",
]);

function usesOnlyFields(value, fields) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).every((field) => fields.includes(field))
  );
}

function isUtcTimestamp(value) {
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value)
  ) {
    return false;
  }
  const date = new Date(value);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().replace(".000Z", "Z") === value.replace(".000Z", "Z")
  );
}

export function reviewProviderUsage(snapshot) {
  if (
    !usesOnlyFields(snapshot, ["version", "observedAt", "metrics"]) ||
    snapshot.version !== 1 ||
    !isUtcTimestamp(snapshot.observedAt) ||
    !Array.isArray(snapshot.metrics) ||
    snapshot.metrics.length === 0
  ) {
    throw new Error(
      "Expected a version 1 usage snapshot with a UTC observation time and at least one metric.",
    );
  }

  const seen = new Set();
  const results = snapshot.metrics.map((observation) => {
    if (
      !usesOnlyFields(observation, ["metric", "used", "limit", "enabledAlerts"])
    ) {
      throw new Error("An observation contains invalid fields.");
    }
    const { metric, used, limit, enabledAlerts } = observation;
    if (!metrics.has(metric) || seen.has(metric)) {
      throw new Error("Each observation must identify a known metric once.");
    }
    if (
      !Number.isSafeInteger(used) ||
      used < 0 ||
      !Number.isSafeInteger(limit) ||
      limit <= 0
    ) {
      throw new Error(
        "Use nonnegative integer usage and a positive integer limit in the same unit.",
      );
    }
    if (
      enabledAlerts !== undefined &&
      (!Array.isArray(enabledAlerts) ||
        !enabledAlerts.every((percent) => thresholds.includes(percent)) ||
        new Set(enabledAlerts).size !== enabledAlerts.length)
    ) {
      throw new Error(
        "Enabled alerts must contain unique thresholds of 50, 70 or 85 percent.",
      );
    }
    seen.add(metric);
    const exactUsage = BigInt(used) * 100n;
    const exactLimit = BigInt(limit);
    const highestThresholdReached =
      thresholds.findLast(
        (percent) => exactUsage >= exactLimit * BigInt(percent),
      ) ?? null;
    return {
      metric,
      highestThresholdReached,
      limitReached: used >= limit,
      missingEnabledAlerts:
        enabledAlerts === undefined
          ? null
          : thresholds.filter((percent) => !enabledAlerts.includes(percent)),
    };
  });

  return {
    observedAt: snapshot.observedAt,
    metrics: results,
    unobservedMetrics: plannedMetrics.filter((metric) => !seen.has(metric)),
  };
}

if (import.meta.main) {
  if (process.argv.length !== 3) {
    console.error(
      "Usage: node scripts/check-provider-usage.mjs <private-snapshot.json>",
    );
    process.exitCode = 2;
  } else {
    let snapshot;
    try {
      snapshot = JSON.parse(readFileSync(process.argv[2], "utf8"));
    } catch {
      console.error("Unable to read a valid JSON usage snapshot.");
      process.exitCode = 2;
    }
    if (!process.exitCode) {
      try {
        console.log(JSON.stringify(reviewProviderUsage(snapshot), null, 2));
      } catch (error) {
        console.error(error.message);
        process.exitCode = 2;
      }
    }
  }
}

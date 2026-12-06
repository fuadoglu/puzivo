# Free-tier first
Planning baseline, not guaranteed current quota: Workers Free 100k requests/day and limited CPU; Supabase Free ~500MB DB, 50k MAU, inactivity pause; R2 free allowance ~10GB-month plus operation quotas, billing setup may be required; Pages static hosting, GitHub Actions and EAS free quotas subject to plan. Verify official current prices and account-specific constraints in P01. No paid provisioning without owner approval. 
Example 5k DAU x 12 API requests/day = 60k/day before retries/bots/admin; 10k images x 300KB = 3GB masters only; originals/thumbs/private/replays extra. DB events can exhaust free plan before MAU. Avoid per-move writes; batch analytics, short retention raw events per policy, aggregate, cache public ranks and manifests. R2 public immutable CDN, private signed access, track Class A/B ops. Media CPU not Workers: local admin CLI initially; public sharing blocked until bounded trusted hosted processing/moderation is operational; investigate free or low-cost jobs without promising 24/7 free compute. Replay CPU benchmark, queue or paid compute if needed. 
Budget dashboards thresholds 50/70/85% of each quota; at 70 sustained investigate, at 85 throttle optional jobs/ads and plan upgrade; local play never blocked. Circuit breakers for spend, no automatic paid upgrade. Supabase Pro/Workers Paid candidate first upgrades, compute worker separately. Separate local/staging/prod credentials; backups encrypted, restore drill before production, define RPO/RTO (initial candidate 24h/4h), verify free backup limitations and independent export. Store accounts/domain/licensing/moderation unavoidable possible cost. 
Capacity test P14 measures request distribution, p95, DB bytes/player/day, R2 operations, CPU, load and cost at 1k/5k/10k DAU scenarios. Report assumptions and headroom; no promise of millions on free tier.

## Local usage review

Run the check with Node 24.22.2 against a private file outside the repository.

```sh
node scripts/check-provider-usage.mjs /private/path/provider-snapshot.json
```

Copy current usage and its applicable limit from the same PUZIVO project or account and reporting period. Preserve the account plan, dashboard source, measurement window and enabled delivery routes in the private evidence. Some provider limits apply across the account or organization. The numbers below are an example input for one measurement.

```json
{
  "version": 1,
  "observedAt": "2026-12-07T08:30:00Z",
  "metrics": [
    {
      "metric": "workers-requests",
      "used": 71500,
      "limit": 100000,
      "enabledAlerts": [50, 70]
    }
  ]
}
```

Use integer units. When the dashboard shows fractions, scale both usage and limit with the same precision. For example, use bytes for fractional gigabytes. Use the provider's figures and reporting period as the source of the conversion. Include a threshold only after verifying that the alert is enabled, uses the matching measurement period, and has a delivery route. Omit `enabledAlerts` when the alert settings were unavailable. Use `[]` after confirming there are no enabled rules for the three thresholds.

| Metric | Measurement to enter |
| --- | --- |
| `workers-requests` | Requests in the current UTC day and its request limit. |
| `r2-standard-storage` | Standard storage used and allowed in the current billing period, both scaled to the same unit of data stored over time. |
| `r2-class-a`, `r2-class-b` | Operation counts and allowances for each class in the current billing period. |
| `supabase-database` | Current database size and the applicable disk-size quota for the project. |
| `supabase-auth-mau` | Active users charged against the organization allowance for the reported cycle. |
| `supabase-egress`, `supabase-cached-egress` | Uncached and cached transfer against their independent cycle quotas. |
| `supabase-storage` | Billed storage used and the storage allowance using the same dashboard period and scale. |
| `eas-android-builds`, `eas-ios-builds`, `eas-workflow-duration` | Optional EAS counts and workflow duration for the account when EAS is used. Scale durations to the same whole unit. |

The output names the highest threshold reached for each measurement and whether usage reached the limit. It lists unobserved Cloudflare and Supabase measurements and any required thresholds missing from the supplied alert configuration. `missingEnabledAlerts: null` means the alert settings were unavailable. The command exits 0 for a valid review even when thresholds are crossed and exits 2 for invalid input. Use the existing 50%, 70% and 85% response policy to act on the results.

The command reads a local file, emits a summary and performs no provider requests. A completed review supports the dashboard audit. Account identity, plan, measured usage and alert delivery are verified through their original records. [Provider evidence plan](../../plans/P01-003.md) · [Supabase billing scopes](https://supabase.com/docs/guides/platform/billing-on-supabase) · [R2 billing units](https://developers.cloudflare.com/r2/pricing/).

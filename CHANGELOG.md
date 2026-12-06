# Changelog

## Unreleased

- Added a read-only provider usage check for the 50%, 70% and 85% budget thresholds and missing alert settings.

- Cancelled an in-progress web puzzle drag when a touchscreen contact joins mouse input. The board and selected piece stay in place until the next single-pointer action.

- Kept photo puzzle seams and control states distinct when the browser uses forced colors or increased contrast.

- Preserved 48-pixel touch targets on compact web photo puzzles when the screen width allows, including 24-piece rounds on short screens with enlarged text.

- Kept the native offline catalog playable when the automatic resume marker is unavailable, with a separate notice about automatic resume.

- Kept the web header and long curated puzzle titles within the layout at 200% text size on small screens.

- Cancelled a web puzzle drag when a second finger lands outside the board. The selected tile and board stay in place.

- Kept the solved image, storage warning and replay available when a curated puzzle can only run in memory. The saved-round completion message now follows the shared session state on web and mobile.

- Added a local benchmark that measures the first playable web tile, starter cache readiness and offline reload on a production build.

- Added shared light and dark player palettes that follow system appearance. Web puzzle navigation now reveals and focuses the next screen heading.

- Added the owner-approved 23-photo starter pack to Relax on web and mobile. Each curated puzzle saves separately and reopens on the same board.

- Bounded the web starter cache per release. A partial or mixed update preserves the active release and saved board. A later online visit can restore an evicted starter cache.

- Added local language preference persistence, device-language fallback, and a selector for reviewed catalogs. English remains the only released catalog.

- Shared player messages across the web and native starter and local photo screens. Prepared Azerbaijani and Turkish drafts for language review. The player continues to use the shipped English catalog.

- Fixed compact web board and control placement for left and right hands under right-to-left page direction.

- Kept the native local-photo action within reach below the starter puzzle, including on screens where the board fills the scroll area.

- Added shared locale resolution for the shipped web language and verified offline first play with an Arabic device language. Fixed Escape drag cancellation when WebKit moves focus outside the board.

- Updated native CI to confirm the iOS development launcher prompt and verify the pinned Gradle plugin artifacts on the Android retry path.

- Added local photo selection, a portrait crop and difficulty choices to offline Relax. The photo round is separate from the saved starter.

- Persisted local starter moves atomically in IndexedDB and native SQLite. Verified Chromium crash recovery and offline relaunch on iOS and Android virtual devices.

- Added one-finger drag, a drop target preview, and adjustable board placement to first play. Kept tap and keyboard controls. The physical-device usability check remains open.

- Added MFA-protected publication, scheduling and archive for immutable curated catalog revisions. Verified regional delivery decisions and retention of exact archived challenge assets and accepted results with disposable Supabase.

- Hardened local media exports against partial files and rechecked license expiry during processing. The foundation validator detects stale statuses for verified requirements.

- Added resumable curated-media batches, isolated WebP processing, crop preview and six deterministic, versioned profiles. Verified immutable media references for existing official challenges.

- Added MFA-protected Control Center reads and an append-only role audit. Verified cross-role denials and live revocation with disposable Supabase.

- Verified that the bundled Tipsoo Lake puzzle opens and completes offline after a fresh iOS simulator or Android emulator install. Verified both development builds with real Hermes, Router, Skia and gesture worklet checks.

- Added the Tipsoo Lake starter puzzle to web and Expo, with offline web reopening, accessible tile selection and completion.
- Added versioned worldwide catalog and own-profile reads backed by Supabase RLS, HTTP contract tests and a disposable real-service smoke check.
- Added public bootstrap and versioned country reference data, plus signed-in official challenge discovery and own-session result polling. Verified the read paths against local Supabase Auth and PostgREST.
- Added an append-only award and correction ledger with bounded effective scores and backfill for accepted official results.
- Added standalone private puzzle metadata, invitations, grants and revocation behind a database switch that defaults to disabled. Verified access controls and concurrent redemption against disposable local Supabase.
- Added protected media job leases and immutable private WebP variants with retry limits, scoped object keys and purge records.
- Added private leagues with scoped membership and roster reads, owner transfer, member management and hashed invitations. Verified roles and concurrent invite caps against local Supabase.
- Added private league season dates, licensed curated schedules and frozen standings with scoped membership and account-deletion anonymization.
- Added advertiser-scoped MFA campaign drafts, exact budgets, versioned edits and emergency pause. Verified campaign access and disabled ad delivery against local Supabase.
- Added immutable ad creative provenance with advertiser ownership, media rights and approved HTTPS destination checks.
- Added MFA-protected creative drafts with atomic revision numbers, idempotent retries and audit history.
- Added protected direct-ad accounting with exact CPM and CPC charges, atomic daily and lifetime caps, and immutable settlement or release history.
- Added optional online identity bootstrap with verified installation ownership, stable player numbers and idempotent retries.
- Added private ranking-country history with versioned geography and a change interval independent of language selection.
- Added signed nickname and shipped-locale preferences with protected idempotent retries and no dependence on country assignment.
- Added private, scoped report intake and player blocking with atomic receipts and write limits. Verified restricted catalog and membership access against local Supabase.
- Added an isolated PostgreSQL backup and restore regression check for data, schema, role grants and disabled feature flags.
- Hardened the foundation’s evidence checks, task dependencies and release ordering while preserving native and owner approval gates.
- Extended OpenAPI for geographic ranking windows, account deletion and export, private puzzle invites and ad authorization and accounting. Added a generated typed Fetch client and schema checks.
- Audited all versioned operations for credential and standard-error declarations. Added negative checks for every JSON request body and exposed retry timing to approved browser origins.
- Pinned and verified the portable Expo, React, TypeScript and pnpm workspace. Added local browser checks and configured read-only CI.
- Implemented and verified the shared portrait engine, visual adjacency, group moves, seeded generator, replay checks and bounded Relax difficulty.
- Added identity and account lifecycle migrations, with pgTAP checks for fresh and upgrade paths on Supabase PostgreSQL.
- Foundation 2.0 introduced requirements, dependency, acceptance, gate and reference-model registries. Foundation 1.0 recorded the original product and engineering baseline.

# Screen and failure matrix
One primary action per screen. All interactive actions must function; errors preserve context and offer retry/exit; never display fake data.
| Screen | Primary action | Empty/offline/error behavior |
|---|---|---|
| First launch | swap first tile | bundled offline puzzle; no sign-in/ad |
| Play home | continue | start cached new board if no progress |
| Relax board | swap | save every committed move, cancel gesture on interruption |
| Pause | resume | no network dependency |
| Completed | next | intact photo, share optional, no forced ad |
| Gallery | open photo | empty guidance; local cached gallery |
| Compete | daily puzzle | explain online requirement; show stale rank timestamp |
| Ranked board | solve | timeout/connection failure -> explicit pending or invalid, never fake accepted |
| Ranking | view own rank | nearest players, filter country/world/period; unranked empty state |
| Leagues | create/join | private default; explain offline |
| Invite preview | join | expired/revoked/blocked clear error; no automatic membership |
| League detail | play challenge | members, schedule, results, leave/report |
| Create puzzle | select photo | permission denied -> OS picker retry; local-only default |
| Crop | confirm | aspect fixed, manual crop, validation |
| Share | invite | explicit upload and moderation; pending/rejected state |
| Profile | settings | guest provisional ID until online |
| Protect account | link | conflict merge preview, cancel; no forced sign-up |
| Settings | change preference | locale, theme, sound, haptic, accessibility, privacy |
| Delete/export | confirm | explicit consequences and recovery policy |
| Sponsor | play or skip | clear disclosure; no forced click |
| Admin media | upload | per-file progress and retry, quarantine status |
| Admin campaign | save draft | inventory warning, preview, approval/pause |
| Admin reports | filter/export | empty actual metrics, no example data in production |
| Admin moderation | resolve | case-scoped data, appeal and audit |
| Admin operations | inspect status | actual quota and feature state, no misleading healthy indicator |
UX test: onboarding, gesture, completion, rank, invite, private photo, account link and deletion; low connectivity, large text, RTL, dark/light, screen reader and old devices. Use system safe area, minimum 44pt iOS/48dp Android action targets. Real device comfort metrics required.

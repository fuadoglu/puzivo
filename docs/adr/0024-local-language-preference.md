# ADR 0024 Local language preference

Accepted for implementation on 2026-12-06.

Store one canonical released language tag under a dedicated versioned key. Use localStorage on the web and the existing Expo SQLite key-value store on native. Reset removes the key. Commit before publishing a changed selection. Ignore stale reads, preserve the previous accepted choice on a failed edit and keep automatic language available when storage cannot be read.

The web uses the browser's ordered language list. Native uses Expo's ordered device locales and a bounded set of device-region language defaults. A region default can apply only after all device languages fail to match. The default lookup never writes or reads ad eligibility, ranking geography or the user's account. The web supplies no separate region hint. Use the runtime's canonicalization API before BCP 47 language matching and keep the approved catalog list as the final authority for activation.

Show preference controls once at least two reviewed catalogs ship. The English catalog remains the only released one. Preserve the current puzzle instance when text and direction change. Native screen reader and RTL layout evidence remains part of the physical-device gate. Neither draft catalogs nor test locale overrides may enter release bundles.

The preference owns one local key. A rollback can ignore that key while preserving saved puzzles and unrelated settings. [Expo Localization](https://docs.expo.dev/versions/v58.0.0/sdk/localization/) · [Expo SQLite](https://docs.expo.dev/versions/v58.0.0/sdk/sqlite/) · [Hermes internationalization APIs](https://github.com/meta/hermes/blob/static_h/doc/IntlAPIs.md).

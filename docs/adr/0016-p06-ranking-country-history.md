# ADR-0016 — Ranking-country history

Accepted for P06-001. The private history records confirmed national ranking assignments and withdrawals with the exact sealed geography dataset. Existing valid assignments enter the ledger as legacy records. The first recorded assignment and later confirmations update the profile with a database timestamp. Changes wait 30 days from the last confirmation, and withdrawal can immediately clear the national ranking preference.

The history stores country codes and dataset identifiers. Locale, device region and advertiser geography keep separate sources. Existing challenge sessions retain their issued geography. Only an approved server workflow may confirm a new ranking country. Provider evidence and user confirmation remain under P07-003.

# SQL snapshot — source-only backup, not a verified migration

These files were extracted read-only from the connected Supabase Postgres database on 2026-12-28.

| Sequence | File | Description |
|---|---|---|
| 1 | 01_tables.sql | 33 application tables, columns and defaults |
| 2 | 02_functions_01.sql — 02_functions_03.sql | 73 functions/procedures, exact pg_get_functiondef text |
| 3 | 03_constraints.sql | 177 primary, unique, check and foreign-key constraints |
| 4 | 04_indexes.sql | 25 nonconstraint indexes |
| 5 | 05_triggers.sql | 1 user trigger |
| 6 | 06_rls.sql | RLS enable/force state on 33 tables |
| 7 | 07_rls_policies.sql | 27 app table policies |
| 8 | 08_grants.sql | App table/column/function observed effective grants |
| 9 | 09_storage.sql | Brand assets bucket and upload policy (not objects) |

This is NOT a backup of `auth`, `storage` core schema, customer data, emails, phone numbers, transactions, subscriptions, uploaded images, service secrets, database password, JWT keys, environment settings or provider credentials.

**Do not run this snapshot on the live Velora database.** Fresh setup on a separate local/test Supabase instance requires provisioned Supabase Auth and Storage schemas, role defaults, extensions, and possible ordering adjustments. Replaying it from scratch has not been validated. Do not use it to recreate production without end-to-end tests and a full security audit.

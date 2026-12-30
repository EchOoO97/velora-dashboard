# SQL snapshot — verified isolated schema installation, not a production deployment

These files were extracted read-only from the connected Supabase Postgres database on 2026-12-28.

| Sequence | File | Description |
|---|---|---|
| 1 | 01_tables.sql | 33 application tables, columns and defaults |
| 2 | 02_functions_01.sql — 02_functions_03.sql | 73 exported function definitions; install via `backend/scripts/assemble-functions.mjs` to order dependencies |
| 3 | 03_constraints.sql | 177 primary, unique, check and foreign-key constraints |
| 4 | 04_indexes.sql | 25 nonconstraint indexes |
| 5 | 05_triggers.sql | 1 user trigger |
| 6 | 06_rls.sql | RLS enable/force state on 33 tables |
| 7 | 07_rls_policies.sql | 27 app table policies |
| 8 | 08_grants.sql | App table/column/function observed effective grants |
| 9 | 09_storage.sql | Brand assets bucket and upload policy (not objects) |

This is NOT a backup of `auth`, `storage` core schema, customer data, emails, phone numbers, transactions, subscriptions, uploaded images, service secrets, database password, JWT keys, environment settings or provider credentials.

**Do not run this snapshot on the live Velora database.** It now installs cleanly in GitHub Actions on PostgreSQL 17 with disposable Auth/Storage stubs, and on a real local Supabase CLI v2.122.0 database with Auth/Storage system schemas. Apply `01_tables.sql`, run the emitted ordered function SQL, then `03_constraints.sql` through `09_storage.sql`. The local tests do not copy any production data. Fresh schema installation and RLS smoke tests are not equivalent to verifying application Auth/Edge workflows or live device receipt scanning. Never use this snapshot to recreate production without end-to-end tests and a security audit.

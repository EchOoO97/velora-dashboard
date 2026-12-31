# Legacy migration preflight (not a migration)
This count-only report identifies candidate data conflicts before an upgrade. It does not install schema, repair records, activate POS verification or authorize rollout.
Run only on an approved isolated restored copy with sufficient read privileges (RLS-filtered reports are not complete). Use an explicit, independently verified database destination and a dedicated read-only role. Never point this command at production:
```sh
psql -X -v ON_ERROR_STOP=1 -c 'BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY' \
  -f backend/migrations/preflight-counts.sql -c ROLLBACK
```
The query requires the exported legacy tables and columns; an incompatible older schema must stop with an error and be adapted after inspection, not treated as zero conflicts. Counts are aggregate only; no phone, member, receipt or store IDs are emitted. Treat every nonzero count as a review gate, not an automatic correction. Inactive historical branch assignments and opening balances may be legitimate. PostgreSQL whitespace normalization may differ from JavaScript for unusual Unicode whitespace; inspect separately on the restored copy. No inference of country code or merchant identity.
The report checks normalized phone and same-action receipt collisions, incompatible customers/branches sharing a receipt, empty references, sale request mismatches, cashier assignments, points ledger differences and negative stamp/credit balances. Same receipt across stores or legitimate hybrid actions is not itself a conflict. It is not a complete migration audit: issued receipt source collisions (where present), historical reversals, card versions, policy/grant replacement, backfill decisions, performance, backups and restore rehearsal still require review. Do not merge accounts or alter balances automatically.
The PostgreSQL 17 clean-install CI runs the report with empty and synthetic rollback fixtures. The test itself refuses nonlocal libpq configuration. CI success does not establish legacy production data compatibility.

## After upgrade
On an approved isolated restored copy with the current schema, run the same read-only command using `backend/migrations/post-upgrade-receipt-audit.sql`. This reports normalized source collisions, missing/foreign VL-code claims, paid total mismatch, source-voided receipts requiring settlement and wrong reversal links. A pending void is not necessarily corruption; route to authorized review. Missing tables or fields fail closed; never substitute zeros. This does not repair balances or authorize an upgrade.

## Stamp artwork additive upgrade candidate
`supabase/changes/optional-stamp-artwork-review.sql` is an unapplied review candidate using the repository's existing changes convention (not a generated Supabase CLI migration). Requires v2 branding RPC and private table. First run on approved isolated restored copy; verify grants, existing rows and backup/restore, then deploy updated Edge before frontend. Roll back application to old version first; old saves preserve stamp artwork. Do not drop the column to roll back UI. Clean snapshot separately includes new column/RPC. No hosted SQL has been run.

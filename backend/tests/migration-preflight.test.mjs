import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const env = process.env;
// Never accept a hosted endpoint or ambient libpq service configuration.
assert.equal(env.PGHOST, '127.0.0.1');
assert.equal(env.PGPORT, '5432');
assert.equal(env.PGDATABASE, 'postgres');
assert.equal(env.PGUSER, 'postgres');
assert.equal(env.PGPASSWORD, 'velora_ci_dummy_not_production');
for (const key of ['DATABASE_URL','PGSERVICE','PGSERVICEFILE','PGHOSTADDR','PGOPTIONS','SUPABASE_ACCESS_TOKEN']) assert.ok(!env[key], key);
const file='backend/migrations/preflight-counts.sql';
const run = (...args) => JSON.parse(execFileSync('psql',['-X','-qAt','-v','ON_ERROR_STOP=1',...args],{encoding:'utf8'}).trim());
const baseline=run('-c','BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','-f',file,'-c','ROLLBACK');
assert.equal(Object.keys(baseline).length,10);
for (const [key,value] of Object.entries(baseline)) assert.equal(value,0,key);
const dirty=run('-c','BEGIN','-f','backend/tests/migration-preflight-fixture.sql','-f',file,'-c','ROLLBACK');
assert.deepEqual(dirty,{...baseline,phone_collision_groups:1,same_action_receipt_collision_groups:1,conflicting_receipt_owner_or_branch_groups:1});
const after=run('-c','BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','-f',file,'-c','ROLLBACK');
assert.deepEqual(after,baseline);
console.log('Migration preflight: clean, collision, cross-store, hybrid and rollback checks passed');

const postFile='backend/migrations/post-upgrade-receipt-audit.sql';
const postBaseline=run('-c','BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','-f',postFile,'-c','ROLLBACK');
assert.equal(Object.keys(postBaseline).length,6);
for(const [key,value] of Object.entries(postBaseline)) assert.equal(value,0,key);
const postDirty=run('-c','BEGIN','-f','backend/tests/migration-preflight-fixture.sql','-f','backend/tests/post-upgrade-receipt-fixture.sql','-f',postFile,'-c','ROLLBACK');
assert.deepEqual(postDirty,{
 normalized_source_collision_groups:1,
 receipt_claim_missing_or_foreign_rows:1,
 receipt_sale_amount_mismatch_rows:1,
 voided_receipts_pending_settlement:1,
 stamp_reversal_mismatch_rows:1,
 cashback_reversal_mismatch_rows:1
});
assert.deepEqual(run('-c','BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY','-f',postFile,'-c','ROLLBACK'),postBaseline);
console.log('Post-upgrade receipt audit: foreign claim, amount, void and reversal checks passed');

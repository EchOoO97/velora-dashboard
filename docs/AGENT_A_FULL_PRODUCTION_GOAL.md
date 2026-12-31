# Agent A — Full production readiness goal

Target: production-ready VELORA commercial SaaS, not just the Web MVP. Scope: Agent A backend, database, financial integrity, security and reliability. Agent C owns frontend/external integration acceptance; coordinate API contracts. Work only on codex/card-qr-enrollment, draft PR #3. No main merge, production deployment, hosted writes, paid activation or changes to other agents' branches.

## Completion gates (evidence required)
- Current-head CI: clean PG17, disposable Supabase Auth/Edge, cashier/browser and smoke; inspect exact SHA and job logs.
- Financial invariants: same-request replay and concurrency, tenant/customer/branch checks, paid receipt matching, source void, explicit auditable settlement and blocked unsafe reversals.
- Upgrade: count-only preflight on approved isolated restored legacy copy, reviewed version-specific migration/backfill and rollback; post-upgrade audit, schema and authorization comparison; never apply clean export over live data.
- Security: privilege/RLS isolation, Auth and RPC denial checks, secret/log hygiene, dependency checks, independent staging advisors and review.
- Reliability: measured load and query plans with synthetic volume, backup and restore rehearsal, recovery targets approved by owner, monitoring and incident response.
- Integration: approved POS identity and authenticated real payment feed; coordinate staging/physical device validation with Agent C. Provider credentials, consent, email and native wallet activation are separate owner-approved gates.
- Commercial rules: private negotiated agreements; no automated collection, public pricing or automatic suspension without explicit authorization.
- Final acceptance: link exact commit and CI results; document failed/pending/unavailable checks; owner signoff before release. Do not claim 100% while any required gate is open.

Starting point: 7c9cbe6. PostgreSQL, Edge and cashier CI successful; smoke in progress at inspection. This file records a durable goal, not an autonomous Codex session or scheduled task.

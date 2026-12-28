# Manager points adjustment acceptance - 2026-12-28

## Scope and deployment

This batch adds a retry-safe manual points adjustment path for the store owner/admin. It is actual application functionality, not only test scaffolding.

The additive hosted migration `idempotent_manager_points_adjustment` was applied to the connected Supabase project. The new `manage-points-adjustment` Edge Function was deployed ACTIVE version 1, bundle digest `e26176910a97edc5a208119262f9970a9e0df0500f0945f4ad27579c5e257e09`. It verifies the caller using Auth getUser and derives the actor ID server-side. No existing function or legacy HTTP endpoint was replaced. Auth configuration, store status, private agreements and existing customer balances were not changed.

Frontend source/build changes remain on `velora/backend-dashboard-integration`; no production merge was performed. A configured build compiles the new points view into `store-dashboard.html` after the existing session hardening. The retained repository HTML remains a source template; serve the built public artifact. All other business-view and layout bytes are preserved. The browser file allowlist and deployment isolation remain in place.

## Server contract

The service-only SECURITY INVOKER RPC `public.manage_points_adjustment` supports submit, status and close.

- Active owner/admin membership and an active store are required on every call, including replay and lookup. The selected membership and store rows are share-locked for the transaction.
- A store/request ID advisory transaction lock serializes requests for the same operation. A private receipt binds actor, customer, signed point count and trimmed reason.
- A first submit uses the existing points adjustment routine and commits its balance/ledger change with the receipt in one transaction. Repeating the same request returns its result without a second adjustment. Different payload or actor for the same stored request is rejected.
- Status reports not_found, applied or closed. A missing lookup is not a safe reason to discard the request: an earlier submission might still arrive.
- Closing a missing request records a tombstone that prevents later submission of that request ID. Closing an already applied request reports the original adjustment and does not reverse points.
- Original balance_after and current_balance are separately named decimal strings, preserving bigint precision. The current balance is null when the customer is no longer active.
- The receipt table has RLS enabled and no browser grants. Only service_role can select/insert it and invoke the RPC. There is no new authenticated SECURITY DEFINER endpoint.
- The HTTP handler requires a bearer session, bounds actual streamed request bytes to 4096, rejects invalid UTF-8/JSON and invalid UUID/amount/reason inputs, does not accept a caller-supplied actor ID, and returns no-store sanitized errors.

Sources: `supabase/changes/idempotent-manager-points-adjustment.sql` and `supabase/functions/manage-points-adjustment/`. The SQL change records the hosted migration; it is a one-time additive change for an already provisioned environment, not a full staging schema bootstrap.

## Manager experience

The points page keeps manual customer search, signed adjustment amount, reason and history. It requires confirmation and stores only a versioned request ID under an actor/store-scoped session key before submission. Names, phones, reasons and point payloads are not persisted in that marker.

For an uncertain result, the page offers:

1. Check the existing request.
2. Retry the identical payload/ID while the original view still holds it in memory.
3. Explicitly close the request if it has not been applied.

A restored view offers status and close, not a reconstructed payload. Pending/corrupt storage state cannot silently start a new adjustment. Search/customer selection are locked while the request is unresolved. Original and current balances are clearly distinguished. History loading errors do not turn a confirmed adjustment into an apparent failure. Existing session guards reject stale views and results after store switch/logout. No automatic mutation retry was added.

## Verification

Final code/test commit: `f81a81e48ef8420442505dc6ffadfb6045febb40`.

[GitHub Actions run 52282468440](https://github.com/EchOoO97/velora-dashboard/actions/runs/52282468440), job `161685878911`: **success**.

- **132 unit checks passed, zero failed.** This includes 26 new HTTP-handler contract tests and three bounded points-view compiler tests. The handler contract tests also passed locally against the same module.
- **15 new browser scenarios at each exact viewport width, 1440 and 390 pixels: 30 executions passed.** They load the built staging artifact, full stylesheet and effective deployment headers, with mocked Auth/API services.
- All previous compiled-deployment, enrollment, platform admin, script-policy, cashier, member-card, owner-activation and store-dashboard suites passed in the same run.
- Browser cases cover credit/debit, invalid amount, confirmation cancellation, duplicate submits, post-commit response loss and exact retry, closing applied/unapplied requests, marker restoration/corruption/storage failure, malformed success, store switching, logout during a write and exact large integer display.
- Two build-artifact expectations initially failed because they expected the former points view. They were updated to compare the exact composed session-and-points output; the publication, byte equality, drift, secret-detection and isolation assertions were retained.
- Vercel reported successful build/deployment for the exact final code/test commit. This does not establish access to the protected preview or successful authenticated operation.

The real connected database passed `tests/points-adjustment-journey.sql` in an isolated rollback transaction. It tested exact credit/debit and ledger counts; identical replay; changed amount/customer/reason rejection; cashier and other-manager denial; cross-store rejection; original/current balances; closing and delayed-submit rejection; insufficient-balance rollback; blocked customer; revoked manager and inactive store. All temporary stores/customers/memberships and ledger changes were rolled back even on success.

A subsequent read confirmed zero new adjustment receipts, zero retained named test stores, RLS enabled, no anon/authenticated RPC execute grant, and a service_role execute grant.

## Boundaries and remaining release gates

This is per-request idempotency, not deduplication of all human intent. Different request IDs remain different operations. Existing legacy adjustment APIs were retained for compatibility and do not gain replay protection automatically. A production client must use the new compiled view/new endpoint to receive this protection. Do not serve the repository source template as the application.

The session pointer is scoped to an actor/store and browser tab session; closing the tab or clearing storage can lose it. A user who loses the pointer must review authoritative records before another adjustment. Receipt/tombstone retention is currently indefinite. A corrupt marker fails closed rather than being discarded automatically. The stored request contains its audit payload server-side, not in the browser marker.

SQL tests validate sequential retries and transaction rollback; they are not a simultaneous multi-connection load test. Browser tests mock Auth and HTTP/data responses. No real signed-in manager HTTP adjustment or complete staging E2E journey was executed in this batch. No customer's real points were changed.

The existing preview-access and environment blockers remain: Vercel SSO access is required for published HTTP acceptance, and an independent configured staging backend is required for authenticated acceptance. Unconfigured previews intentionally remain inert; the staging guards were not disabled. Native Wallet, OTP/recovery, email delivery, real camera/receipt/print and final production acceptance remain separate open gates.

A complete warning-level Supabase security check still reports the five previously known authenticated SECURITY DEFINER functions and disabled leaked-password protection. This batch did not silence those warnings or change Auth settings. References: [function security](https://supabase.com/docs/guides/database/functions), [SECURITY DEFINER check](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [password protection](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

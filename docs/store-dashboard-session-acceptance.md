# Store dashboard session and report acceptance — 2026-12-28

## Scope

Preview branch only: `velora/backend-dashboard-integration`. No production merge, Supabase schema/function/Auth change, real user login, customer balance change, private agreement edit, provider activation or invitation was performed.

## Implemented

- Saved sessions are verified with Auth `getUser` before loading owner/admin store memberships. SDK failure or an unverifiable session leaves the dashboard closed. Backend RLS and Edge Function authorization remain authoritative.
- Sign-out immediately clears the store view, selected-store details and password field before awaiting the local-scope Auth sign-out request. A network error is not presented as confirmed server revocation.
- SIGNED_OUT and a different authenticated identity invalidate the UI context. Late membership lookups or data requests cannot reopen an obsolete session or overwrite the selected store's view.
- Pagehide scrubs the store view. A persisted pageshow rechecks the session. Browser lifecycle events are simulated in tests, not physical-device cache certification.
- View actions retain the original user/store/render generation. Detached or obsolete forms/buttons cannot initiate another API call through this view context. Hidden home and section containers are cleared on navigation.
- Form submission has an in-flight guard, native validity check and a disabled fieldset. Disabling the fieldset freezes editing without overwriting individual controls that other features intentionally keep disabled.
- Mutating Edge Function calls lock store selection and navigation until the response is handled. Duplicate submission is ignored. Explicit logout is still available; discarding the UI does not cancel or undo a server-side operation already sent. No automatic write retry was added.
- Preserved all existing business view implementations, including points, stamps, private agreements, reports and member-card lifecycle actions.

## Build integration: important for developers

The existing `store-dashboard.html` remains the legacy layout/business-view source template. `scripts/store-session-hardening.mjs` performs a bounded, deterministic compilation of its session/bootstrap/action helpers during `node scripts/build-static.mjs`. Serve **public/**, not the repository root, for the verified dashboard. The Vercel configuration already publishes public/.

The compiler uses exact, unique source boundaries and fails the build if those boundaries drift; it does not silently skip protection. It rejects double compilation, syntax-checks the resulting inline program and performs no eval or function reassignment in the browser. The browser publication allowlist is unchanged (14 files). Generated content is scanned for server credential patterns before any previous artifact is removed.

Unit tests verify byte preservation for all untransformed files, unchanged store layout and the entire business-view block, source-drift rejection and preservation of a prior artifact after a compilation failure. This build adapter should be accounted for in any future extraction of the monolithic store controller; it must not be bypassed when serving the app locally.

## Verified evidence

Complete code/test/workflow commit: `1e763c3f8f2c5c358778d43f1183b5cac0fcb74b`.

GitHub Actions run `52194800202`, job `161402671060`: **success**.

- Dependency-free regression suite: **43 passed, 0 failed**.
- All existing enrollment, platform admin, script-injection policy, cashier, member-card and owner-activation suites passed.
- New built-store suite: **19 independent scenarios at each exact viewport width (1440 and 390)**, **38 scenario executions**.
- It loads the exact built store-dashboard artifact, compares it to the compiler output, uses the shared stylesheet and applies configured deployment headers.
- Vercel reported a successful deployment for the same code/workflow commit.
- Local Node syntax checks passed for the compiler and new test scripts. A local network checkout was unavailable; CI is the evidence for the complete browser application.

Scenarios: owner overview; admin context; cashier rejection; invalid saved session; missing SDK; late read after store switch; detached form rejection; mutation lock and duplicate submit; logout during mutation; failed write unlock without replay; pending sign-out; failed sign-out; external sign-out; late login context; restored-page revalidation; actual generated CSV bytes with branch/timezone scoping and print invocation; stale report rejection; failed report disabling exports; mobile layout containment.

## Boundaries / remaining release gates

Auth and Supabase data APIs are mocked, with synthetic identities and records. Browser tests validate real DOM behavior and the contents of the generated CSV Blob, not live authentication, provider session revocation, physical printing, camera/receipt OCR, real downloads on every browser, or Safari/iOS behavior. The print function is intercepted. Some controls and flows not selected in the new cases still rely on their prior tests.

This is not server-side idempotency for every manager action, and it does not change the meaning of existing backend errors. After an uncertain write the manager must review authoritative records before manually trying again. A request already sent may complete after local logout. The remaining signed-in end-to-end acceptance, current Auth security review, real email/camera/print tests, official Wallet integration and verified recovery/OTP gates remain open. The project is not declared production-ready.

References checked: Supabase changelog and the current Auth onAuthStateChange documentation. No hosted API or schema change was required for this UI-only session work.

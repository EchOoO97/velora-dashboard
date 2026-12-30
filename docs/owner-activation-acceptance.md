# Owner invitation activation hardening — 2026-12-28

## Scope

Preview branch only: `velora/backend-dashboard-integration`. This batch updates `owner-activate.html`, adds `assets/owner-activation.js`, includes it in the browser build allowlist, applies a stricter activation-page CSP, and adds browser regression tests. No Supabase schema, Auth configuration, invitation endpoint, user record, password, customer balance, store status or private agreement was changed. No real invitation was sent and no production merge was performed.

## Implemented behavior

- Retains the existing fragment-based `type=invite` contract. Rejects missing, malformed, duplicate or conflicting authentication parameters before loading the Auth SDK. Query-based credentials, PKCE codes and token-hash callbacks are deliberately not newly supported.
- Removes query and fragment data from the visible URL before loading the external SDK. If URL cleanup fails, activation remains closed. The shell contains no external font/image/script request; its first-party controller loads the pinned Supabase browser package only after cleanup.
- Supabase JavaScript is pinned for this page to 2.121.0. Its official release and package metadata were checked; the rest of the application's SDK references are unchanged.
- Uses a separate activation storage namespace with memory-only storage, `persistSession: false`, `autoRefreshToken: false`, and `detectSessionInUrl: false`. No application credential or password is written to localStorage or sessionStorage.
- Uses Auth `getUser` to validate the session before revealing the form, and checks the same identity again immediately before the password write. URL syntax/type checks are not proof of token authenticity, invitation eligibility or store ownership.
- Enforces matching passwords of 12–256 characters on the client without trimming the password. Server policy remains authoritative. Password visibility has an explicit accessible toggle.
- Locks all form controls and uses an explicit state guard to ignore duplicate submit events while saving. Does not automatically replay a password update after a timeout, transport failure, server failure or malformed success response.
- Definitive weak/same-password rejection permits a fresh manual correction. An uncertain result explains that the password may already have changed and directs the user to normal sign-in or platform support, rather than claiming rollback.
- Bounds SDK/session/user/update operations at 15 seconds each and the post-success session cleanup at four seconds. The scoped Auth fetch restricts requests to this project's Auth origin/path, disables caching/cookies/referrers, rejects redirects and propagates cancellation. Cancellation does not undo a server-side write already performed.
- On confirmed password save, explicitly requests `signOut({scope: 'local'})`. Cleanup failure does not turn a confirmed password save into a claimed failure; the UI distinguishes it and discards its local references. It does not deliberately request global session revocation.
- Clears passwords, account text and the form when leaving/restoring the page or changing credentials through navigation; ignores late responses. New URL credentials are scrubbed when closing an obsolete context. A closed activation page must be reopened through a fresh invitation page load, not reused as a password-reset form.
- Uses a fixed same-origin store-dashboard link. The page never writes store membership or enables a merchant. Activation does not itself grant owner privileges.
- Activation-page CSP restricts scripts to first-party assets and the SDK CDN, blocks inline script handlers/eval, and prohibits embedding. The browser publication allowlist includes 14 files; tests, documentation and server-side wallet code remain excluded.

## Verified evidence

Final code/test commit: `f8b1ac768ac117b8ffcb6c1c863e6ea9c4b89611`.

GitHub Actions run `52193229420`, job `161397722966`: completed successfully. All workflow steps passed, including the existing dependency-free, deployment, enrollment, platform administration, cashier and member-card suites.

The new `tests/owner-activation-browser.mjs` passed **25 scenarios at each exact viewport width, 1440 and 390 pixels**: 50 isolated browser scenario executions. The cases include valid activation, invalid/ambiguous links, URL-cleanup failure, SDK failure/deadline, expired or unverified session, local password validation, accessible reveal, fresh-credential navigation, policy rejection, duplicate submission, identity change before save, uncertain and malformed responses, update deadline, sign-out failure, late verification/write responses, page restoration, untrusted email text and Auth request settings. The CI runner loads the actual repository HTML/controller/shared stylesheet and configured response headers.

Vercel reported success for the same final code/test commit. The earlier complete workflow at `83dc4eebbe886d78d14509339c50b20fcf8aa68e` also passed.

Supplementary local Chromium checks passed at 1440 and 390 pixels using an in-memory DOM, simulated URL/history/storage and the page's standalone styles. The container blocked HTTP navigation, so those local checks are not a substitute for the CI page-level results. The locally checked controller blob matches the GitHub blob `bda9f63a0ce62d130a92e83bd993d3d221996b98`.

## Boundaries / remaining release gates

Auth methods, SDK loading and provider fetch responses are mocked in this suite; credentials are synthetic and timeouts are accelerated. These checks do NOT validate a real email delivery, actual invitation expiry/reuse behavior, the downloaded SDK against the live provider, production redirect allowlists, server password policy, leaked-password protection, real session revocation, or Safari/iOS back-forward-cache behavior. Page lifecycle events are dispatched in tests.

A full live owner acceptance remains required: authorized test invitation, actual inbox delivery, valid callback on the allowed hostname, real password setup/sign-in, and verification that store access is controlled independently by membership and active store state. No account, password, paid email/SMS provider, Wallet issuer or recovery feature was activated by this batch. The project is not declared production-ready.

Documentation consulted: Supabase changelog; JavaScript setSession, getUser, updateUser and signOut references; official supabase-js v2.121.0 release and package metadata. No relevant hosted Auth/browser breaking change was identified for this existing invite callback contract.

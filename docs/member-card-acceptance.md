# Member web-card lifecycle hardening

## Scope

Frontend changes on `velora/backend-dashboard-integration`; no Supabase schema, Auth configuration, stored customer balance, commercial agreement or provider activation was changed. No production merge was performed.

- Extracted the read-only web-card controller to `assets/member-card.js`, with the asset explicitly included in the browser-only build allowlist.
- Added manual balance refresh, last successful refresh time and retry after network/API failure. A 15-second request deadline prevents an indefinitely loading card.
- Reject ambiguous or duplicate token parameters across query and fragment. Valid legacy query tokens are moved to a fragment before the card API/image request.
- Clear previous member details, optional panels, manual-code input and QR before loading or changing credentials. Ignore late responses and scrub the private view on pagehide; revalidate on a persisted pageshow event.
- Treat malformed balances and response errors as errors, not invented zero balances. Retain previous positive points when a points program is paused, and retain cashback that remains spendable.
- Preserve Points/Stamps/Hybrid, VIP, cashback, referral and per-store branding. Reset features when disabled, bound stamp-grid size and keep long labels inside the mobile layout.
- Keep QR rendering failures separate from member loading. An explicit copy action provides the cashier's existing raw member code, with a manual copy field only when clipboard access fails. The code is a bearer credential and must not be shared publicly.
- Build referral links with only the referral code, never the private card token. Render merchant/member text with textContent; reject non-HTTPS or credential-bearing image URLs.

## Verified evidence

Application/source controller SHA: `92338db749d1b2c1189e07965b7e0c811ff35b6e`.

Code and complete initial test workflow commit: `0df1d867502e769c2a801be1cd7a7b73eca33e57`.
- GitHub Actions run `52189422096`, job `161385428878`: success.
- Existing dependency-free tests: 40 passed, 0 failed.
- Existing enrollment, platform admin, deployment policy and cashier browser suites: passed.
- New member-card suite: 22 scenarios passed at each exact viewport width (1440 and 390 pixels), 44 scenario executions. Tests use the repository HTML, controller, full shared stylesheet and configured deployment response headers.
- The static build validates 12 browser files and excludes tests, docs and server-side wallet code.

Follow-up test hardening commit: `db4a358826f352108660beaf7241ec79a3582c76`.
- Test fixtures now fail immediately on uncaught application errors or unhandled promise rejections.
- GitHub Actions run `52189564126`: completed successfully.
- Vercel reported success for this commit.

Local Chromium checks also passed at 1440 and 390 pixels. The container disallowed network navigation, so local checks used in-memory DOM, mocked location/history and a member-style excerpt. They are supplementary; CI above is the evidence for actual page URL handling and the complete stylesheet.

## Test boundaries / remaining work

Supabase responses, clipboard and QR generation are mocked. The request timeout is shortened in the fixture. Page lifecycle events are dispatched in the suite, not proof of physical-device back-forward-cache behavior. These checks do not establish live customer authorization, end-to-end registration, provider synchronization, camera scanning, real QR decoding, Safari/iOS compatibility, or production readiness.

No native Wallet add button, SMS/OTP or self-service recovery was activated. Private deals remain unchanged. Real authenticated acceptance, camera/receipt-image tests, provider prerequisites and the final release gates still apply.

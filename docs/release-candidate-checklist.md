# Velora — release candidate checklist

## Implemented application and connected backend
- Platform superadmin, store owner/admin and cashier flows, with tenant checks and scoped sales branch assignment.
- Store onboarding, branding with public logo/cover uploads, enrollment QR and branded enrollment page.
- Points, stamps, hybrid, VIP, cashback store credit and referral review.
- Sale OCR/manual entry, preview and approval, idempotent sale retry, reward redemption and sale cancellation where related ledgers permit it.
- Reports, branch filters, daily CSV, print and private negotiated commercial agreements. No public packages, automated billing or suspension.
- Web member cards, card lifecycle and cashier QR resolution.
- Native wallet projection, separate issuance identity and draft sync components; **not activated**.
- Recovery codes database groundwork only; **not activated**.

Preview deployment is now selected at build time. An unconfigured Preview contains inert setup pages; a configured Preview requires an independent staging project. See [deployment isolation](deployment-isolation.md) for settings, publication boundaries and the read-only E2E preflight. Existing source behavior and connected-backend work below do not imply that a staging backend has already been provisioned.

## Repeatable checks

Run the same commands and synthetic staging settings as the [smoke workflow](../.github/workflows/smoke.yml), from the repository root. Browser suites need Chrome (set `CHROME_BIN` if needed). The fixture project/key below are synthetic; the browser suites intercept services and do not contact a live backend.

```sh
node --test tests/smoke.test.mjs tests/deployment-policy.test.mjs tests/deployment-config.test.mjs tests/staging-preflight.test.mjs tests/card-api-contract.test.mjs tests/live-api-boundaries.test.mjs
export VERCEL_ENV=preview
export VELORA_STAGING_SUPABASE_URL=https://abcdefghijklmnopqrst.supabase.co
export VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY=sb_publishable_qa_staging_build
export VELORA_STAGING_APP_ORIGIN=https://velora-staging.example.invalid
node scripts/build-static.mjs
node tests/compiled-deployment-browser.mjs
node tests/browser-smoke.mjs
node tests/platform-admin-browser.mjs
node tests/deployment-browser.mjs
node tests/cashier-browser.mjs
node tests/member-card-browser.mjs
node tests/enrollment-browser.mjs
node tests/owner-activation-browser.mjs
node tests/store-dashboard-browser.mjs
```

### Evidence and release gates

| Layer | Recorded passing evidence | What remains unverified |
| --- | --- | --- |
| Deployment isolation | [Setup and evidence](deployment-isolation.md); [run 52199016194](https://github.com/EchOoO97/velora-dashboard/actions/runs/52199016194): 103 unit checks, 28 compiled-artifact browser page executions at 1440/390 px, plus all existing browser suites | [Published HTTP run 52199374149](https://github.com/EchOoO97/velora-dashboard/actions/runs/52199374149) failed at Vercel SSO redirect (HTTP 302), before artifact/header verification. Authorized Preview access, provider environment configuration, an independent staging backend and authenticated journeys remain open. |
| Cashier browser | [Acceptance notes](cashier-browser-acceptance.md); [run 52196744874](https://github.com/EchOoO97/velora-dashboard/actions/runs/52196744874): 33 scenarios at each of 1440 and 390 px, including denied admission, observed session loss, actor replacement and stale asynchronous results | Real authentication, authorization and remote revocation; physical camera and receipt-image OCR. |
| Public enrollment | [Acceptance notes](enrollment-acceptance.md); [run 52191301054](https://github.com/EchOoO97/velora-dashboard/actions/runs/52191301054): 24 scenarios at each viewport | Live registration, actual browser/device lifecycle and verified recovery; no server-side idempotent registration protocol. |
| Owner activation | [Acceptance notes](owner-activation-acceptance.md); [run 52193229420](https://github.com/EchOoO97/velora-dashboard/actions/runs/52193229420): 25 scenarios at each viewport | Real invitation delivery, redirect allowlist, live Auth/password policy, revocation and owner sign-in. |
| Database | Integrated rollback acceptance below | Authenticated HTTP and browser end-to-end journeys. |

These are historical results tied to the commits named in each acceptance document, not a claim that the current branch is green. For each release review, inspect the latest [draft PR #1](https://github.com/EchOoO97/velora-dashboard/pull/1) head SHA, CI job conclusions and Vercel status for that revision; record pending/cancelled/failing checks separately. Mocked browser success and a successful preview build do not establish live authorization, device compatibility or production readiness. Do not weaken failing assertions or close the authenticated acceptance gates based on mock tests.

## Required authenticated acceptance (before merging main)
Use an independent staging Supabase project, a dedicated test store and synthetic test customers. Configure the staging backend schema and Auth settings separately, deploy the frontend with explicit E2E settings, and run the [staging preflight](deployment-isolation.md#preflight-before-authenticated-acceptance) before transmitting credentials or making test mutations. Its success verifies deployment setup only. Record pass/fail evidence for the actual authenticated journeys and clean up test records according to retention policy. Staging owner invitations remain disabled until their backend and redirect configuration are separately prepared.
1. Sign in as platform administrator and create a pending test store, associate an owner, activate it and check the private agreement page. Confirm no public pricing or automated payment.
2. Owner signs in, checks onboarding, creates/edits a branch and assigns a cashier. Cashier can record sales only in assigned active branch; verify no-branch and unrestricted cases.
3. Configure points, stamps and hybrid separately; verify expected earning and redemption behavior and old balances. Branch restriction is for sales attribution, not branch-level stamp, cashback or redemption permissions.
4. Upload logo/cover, save design, reload enrollment and member card. Print enrollment QR from the declared staging hostname, scan with a real phone and confirm that its links remain in staging.
5. Register a synthetic member, inspect card QR, scan with a real cashier camera; confirm correct member and no cross-tenant access.
6. Capture several Arabic and English receipt images, verify invoice number/total and points before approval. Test offline/retry without duplicate awards. Verify reports and actual CSV file and printer output.
7. Redeem a reward, record stamps, test cashback discount and review referral. Verify corresponding customer balance and audit record. Cancel a simple completed sale and confirm reversal; related stamp/discount/referral cases may need manual reconciliation.
8. Test store suspension, blocked customer, cashier deactivation, disabled card and manager reissue. Confirm original QR is invalidated.
9. Check desktop and mobile layouts, dark/light themes, keyboard access, browser support and large data volumes.
10. Verify production Auth redirect allowlist and email delivery. Rotate any previously exposed server credentials; inspect auth configuration, leaked password protection, remaining SECURITY DEFINER advisors, logs and backup/recovery procedures. Keep secret values out of source and chat.

## Separate external activation gates
- Apple Wallet: official developer account, pass type certificate, signed bundle, pass update web service, APNs, device validation.
- Google Wallet: issuer/class/service account, publishing approval, actual signing and provider tests.
- Both: run authorized issuance and throttling tests; deploy periodic sync and reconcile provider timeouts/revocations before enabling.
- Customer recovery/OTP: security test is incomplete, no self-service recovery endpoint enabled; configure SMS only with approval for cost. Do not treat phone numbers as proof of identity.
- Staff email invitations/activation: real delivery and redirect test still required.
- Production merge and final smoke only after authenticated acceptance succeeds. Preview is not production.

No paid provider was activated; no real sales or customer records were created by rollback tests. Do not label the project production-ready until these gates are closed.

## After an authorized production release

Verify the actual production hostname, deployed privacy headers and Auth redirects before distributing links. Generate and scan the production enrollment QR on a real phone before printing or distributing production cards. These checks follow a separately authorized release; they are not part of the staging acceptance above.

## Integrated database acceptance — 2026-12-27
- `tests/loyalty-journey.sql`: passed against the connected database with an isolated temporary store/customer. Registration, assigned cashier sale, exact points, invoice retry, redemption retry/refund, cancellation, stamps-only and hybrid modes, retained balances and branch report reconciliation all passed; transaction rolled back.
- `tests/credit-tier-journey.sql`: passed for cashback earning/spending/retry, cancellation reversal, Silver/Gold transitions, paused earning with remaining spendable credit and rollback.
- Legacy stamp settings now reject disabling stamps when there is no active points program. SQL rollback verification passed; switching to points remains supported.
- These are real database tests, not authenticated HTTP/browser acceptance. No production merge, no wallet or recovery activation. Camera/OCR image, printing and live browser tests remain pending.

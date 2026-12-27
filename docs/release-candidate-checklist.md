# Velora — release candidate checklist

## Implemented in preview / connected backend
- Platform superadmin, store owner/admin and cashier flows, with tenant checks and scoped sales branch assignment.
- Store onboarding, branding with public logo/cover uploads, enrollment QR and branded enrollment page.
- Points, stamps, hybrid, VIP, cashback store credit and referral review.
- Sale OCR/manual entry, preview and approval, idempotent sale retry, reward redemption and sale cancellation where related ledgers permit it.
- Reports, branch filters, daily CSV, print and private negotiated commercial agreements. No public packages, automated billing or suspension.
- Web member cards, card lifecycle and cashier QR resolution.
- Native wallet projection, separate issuance identity and draft sync components; **not activated**.
- Recovery codes database groundwork only; **not activated**.

## Repeatable checks
Run `node --test tests/smoke.test.mjs`. The GitHub Actions workflow runs the same tests on pushes and pull requests. `node tests/browser-smoke.mjs` runs branded enrollment against a mock profile in headless Chrome, not against real customer data. SQL rollback tests separately cover cross-store permissions, idempotency, cancellation and cashier branch assignment. Keep release status based on actual workflow results, not merely the existence of tests.

## Required authenticated acceptance (before merging main)
Use a dedicated test store and test customers, not real customer records. Record pass/fail evidence and clean up test records according to retention policy.
1. Sign in as platform administrator and create a pending test store, associate an owner, activate it and check the private agreement page. Confirm no public pricing or automated payment.
2. Owner signs in, checks onboarding, creates/edits a branch and assigns a cashier. Cashier can record sales only in assigned active branch; verify no-branch and unrestricted cases.
3. Configure points, stamps and hybrid separately; verify expected earning and redemption behavior and old balances. Branch restriction is for sales attribution, not branch-level stamp, cashback or redemption permissions.
4. Upload logo/cover, save design, reload enrollment and member card. Print enrollment QR from the correct production hostname only after main deployment; scan with a real phone.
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

## Integrated database acceptance — 2026-12-27
- `tests/loyalty-journey.sql`: passed against the connected database with an isolated temporary store/customer. Registration, assigned cashier sale, exact points, invoice retry, redemption retry/refund, cancellation, stamps-only and hybrid modes, retained balances and branch report reconciliation all passed; transaction rolled back.
- `tests/credit-tier-journey.sql`: passed for cashback earning/spending/retry, cancellation reversal, Silver/Gold transitions, paused earning with remaining spendable credit and rollback.
- Legacy stamp settings now reject disabling stamps when there is no active points program. SQL rollback verification passed; switching to points remains supported.
- These are real database tests, not authenticated HTTP/browser acceptance. No production merge, no wallet or recovery activation. Camera/OCR image, printing and live browser tests remain pending.

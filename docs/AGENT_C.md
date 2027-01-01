# Agent C delivery audit — 21730f1

PR #3 and source matched. Existing functionality includes branch and staff administration, customer records, loyalty rules, redemption, analytics, bilingual registration and cards, platform invitations and private agreements. Verify each workflow against real staging before acceptance.

| Area | Outstanding acceptance and dependencies |
|---|---|
| UI | Internal English and RTL parity, keyboard and screen reader checks, responsive error, loading and empty states across dashboards, POS, activation and campaigns |
| Merchant | Validate branch scoping and employee lifecycle, customer segmentation, reward administration, campaign consent and delivery, scoped comparison exports |
| Customer | Account recovery with verified identity, private transaction history and redemption requests, wallet provisioning and sync. Preserve cashier confirmation |
| Platform | Company and brand relationship, private plan entitlements and usage enforcement, service health, support queues and audit trail |
| Providers | Real POS receipts, physical bilingual OCR, payment sandbox, email, SMS, WhatsApp delivery and webhook replay checks. No provider activation |
| Release | Independent staging project and origin, CI integration, observability with redaction, browser matrix and device checks, performance budgets, PWA privacy review and rollback rehearsal |

## Contract review requested from Agent A

Keep store-analytics response unchanged. Confirm server-authorized private history with cursor, timestamp, event type, signed points/stamps delta and reversal status. No phone lookup. Confirm interfaces for verified recovery, redemption intent with idempotency, tenant entitlement counters, support cases and consent-aware campaign jobs. Provider secrets, delivery retries, webhook verification and financial state belong on the server. Proposals pending review, no assumed endpoints.

## Merchant dashboard acceptance

Open Customers as an owner or administrator. Select a member and verify up to 50 recent invoices, the signed points ledger and paginated redemption history. Customer activity uses the authenticated merchant session. The private Web Card still needs a separate, server-authorized history contract. Confirm that quickly changing members never attaches the previous member's editor or ledger to the new selection. No balances are calculated by this view.

## Merchant installation on approved HTTPS staging

1. Open the approved staging origin at /store-dashboard.html on a clean Chrome profile. The custom install button appears only when the browser offers installation. Dismiss once and verify the app does not prompt again on its own.
2. Install from the browser menu. On Safari for iOS use Share then Add to Home Screen. Verify the existing green V mark and standalone launch. The start URL must contain no query or fragment. Verify a logged-out launch shows the login screen.
3. Check 320 px and tablet layouts, sign out, close and reopen. Confirm the previous merchant's records are absent. Test another synthetic tenant. Confirm enrollment, invites and private card links are outside the manifest scope.
4. Disable network access. This release has no offline write queue, service worker or offline customer cache. Reconnect and reload before using the dashboard. Record OS, browser, version, SHA and observations without credentials or customer data.
5. Remove the installed app. If the installation change must be rolled back, restore the prior reviewed static artifact, verify its manifest and staging checks, and retest sign-in. Installed shortcuts can remain on devices until removed by users.

## Owner update — native Wallet required for launch

Apple Wallet and Google Wallet are both release requirements. The earlier web-only milestone does not establish launch readiness. No production or provider activation is authorized by this scope change.

Proposed contract for Agent A review (not deployed):

- On successful get-customer-card, return optional card.wallet_providers with independent boolean apple and google flags. Omit or disable until each issuer, authorization, synchronization, revocation and device acceptance gate in [the issuer notes](../wallet/README.md) passes.
- A deliberate user click sends POST issue-wallet-card on the same Edge origin with JSON fields public_token and provider (apple or google). Revalidate the active generation, enforce request limits and throttling, and call the private issuer. Never log tokens, pass contents or signed URLs. Return no-store responses with no redirects.
- Google returns application/json containing save_url at https://pay.google.com/gp/v/save/ followed by the signed JWT. Apple returns application/vnd.apple.pkpass containing the signed archive (maximum 5 MiB). Client format checks do not verify signatures.
- Test actual addition on iPhone and Android, the cashier scan, balance changes after sale/redemption/void, and revocation after disable/reissue. Record results without credentials. Browser fixtures only test the handoff.

The legacy main index.html routes all non-dashboard navigation to a placeholder toast. Confirm the reported origin and deployed revision before replacing any deployment. Use the integrated dashboard with isolated staging configuration for acceptance.

## Sales website update

The integrated branch retains the latest enrollment source. Public bilingual pricing now accepts explicitly configured per-currency offers only. Merchant registration is a request followed by an invitation. Provider details and contact activation are deferred by owner request. See [setup](SALES-CONTACT-SETUP-AR.md). No automatic billing. Local checks passed for 197 Node cases and eight Chromium marketing runs across contact settings, including language switches, HEX/RGB, price selection and removal of stale payment links. No live checkout or account creation tested.

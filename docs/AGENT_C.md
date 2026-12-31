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

# Cashier browser acceptance — 2026-12-28 (Africa/Cairo)

## Scope and evidence

Tested commit: `2bec6d3361a61b2963074a20b466193ed0847262`.
GitHub Actions run: `52188006319`; job: `161380836621`; conclusion: **success**.
Vercel reported **success** for the tested commit.

The current cashier HTML and shared CSS were loaded in actual headless Chrome through the existing dependency-free CDP driver. Assertions verified actual viewport widths of **1440** and **390** pixels. Each viewport passed **18 scenarios** (36 scenario executions). The 40 existing Node tests, branded enrollment browser test, platform administration tests and deployment-policy tests also passed in that workflow.

No production authentication was used. The Supabase client was replaced in an in-memory fixture response; third-party SDK, camera and OCR scripts were removed from that test response only. The application source files were not changed. The mock rejects unexpected function names and external fetches. The fixture is not included in the browser deployment allowlist.

Run: `node tests/cashier-browser.mjs` (Chrome required; `CHROME_BIN` may select its executable).

## Scenarios verified in the browser

1. Active cashier initialization and automatic selection of the assigned branch.
2. Ambiguous card URLs rejected before making a customer lookup.
3. Fragment card URLs resolving a store-scoped customer.
4. Invoice validation rejecting zero, excess decimal places and a missing reference.
5. Editing an amount invalidating the previous review.
6. Explicit confirmation required before submitting a sale.
7. In-flight submission locking customer/store/branch controls and ignoring a second click.
8. Confirmed sale updating displayed points and clearing the pending request.
9. Lost response after a simulated committed sale retaining and replaying the exact request ID/payload without double accrual.
10. Lost redemption response replaying the same request without a second deduction.
11. Missing server result retaining the uncertain local invoice.
12. Explicitly closing an unrecorded request without canceling a recorded sale or awarding points.
13. Late customer lookup not replacing a more recently selected customer.
14. Switching stores rejecting a late response from the earlier store.
15. Stamps-only visibility, earning two stamps, and threshold redemption.
16. Stamps-only invoice awarding zero points and not implicitly awarding a stamp.
17. Returning to the points store retaining its balance and branch assignment.
18. No horizontal page overflow at each tested viewport width.

The mock membership fixtures explicitly include user ownership to match the application's real `user_id` query. A missing fixture field was corrected during setup; no application assertion was weakened.

## Safety boundary

Changes in this batch are limited to three test files, the existing test workflow and this document. No Supabase schema, settings or data was changed. No customer records, balances, agreements, invitations, paid integrations or production branch were modified. The preview pull request remains unmerged.

This validates browser state transitions and layout against a simulated API, **not** server authorization or a real authenticated HTTP customer journey. Idempotent storage in the mock is not evidence that the database is safe under concurrency; the separate SQL regressions remain relevant to that layer.

## Next acceptance work

- Add negative UI tests for missing sessions, inactive memberships/stores and unavailable assigned branches.
- Cross-check test fixture response shapes against the current Edge Functions without exposing credentials.
- Run a real authenticated end-to-end acceptance in an authorized isolated test tenant; do not alter real customer records or claim mock tests satisfy it.
- Validate physical camera scans, receipt-image OCR, real photo uploads, CSV files and printed registration QR.
- Resolve remaining Auth/security configuration gates and confirm actual invitation email delivery before production merge.
- Native Wallet issuance/synchronization and recovery/OTP remain separately gated and disabled until provider and security acceptance succeeds.

A finite scheduled review is configured separately for low-risk test/documentation follow-ups while the owner is away. It is not continuous background development and must honor subsequent stop instructions.

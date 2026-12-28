# Cashier browser acceptance — 2026-12-28 (Africa/Cairo)

## Original browser evidence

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

## Initial access-state regression additions — verified in CI

Prepared from branch snapshot `e2c0982bdc515da34325ef5814878013b9d2bd9f` on 2026-12-28 (Africa/Cairo), then committed onto the current branch with concurrent changes preserved. Tested commit: `e475286da76bae399c65d46b668947bda648a8fd`. [GitHub Actions run 52195243083](https://github.com/EchOoO97/velora-dashboard/actions/runs/52195243083), job `161404078046`, completed successfully. Vercel also reported success for this commit. This batch did not change the cashier application source. The original evidence above covers the earlier 18-scenario suite; the new run covers all 24 scenarios at both viewport widths.

The runner preserves that journey and adds six separately initialized browser cases at each exact viewport width of 1440 and 390 pixels:

19. No session at initial page load: show login, hide the cashier workspace, create no employee context and make no merchant query or function call.
20. An expired-session error returned by the initial session check: keep the same closed initial state and block customer access and approval.
21. All eligible memberships inactive: stop after the membership query, show the denial and sign out without loading stores or invoking a customer/transaction function.
22. All eligible stores suspended: stop after the store query, show the denial and sign out without loading merchant details or invoking a function.
23. Assigned branch missing: keep the authenticated view available with a clear branch error, reject fallback to another active branch, and block approval even after loading a valid customer and reviewing a valid invoice.
24. Assigned branch inactive: enforce the same branch gate even when another active branch exists.

Both branch cases also seed a pending sale for the assigned branch and verify that retry stays disabled, makes no write call and retains the exact request. The access-denied cases exercise the real customer and invoice handlers with valid inputs and verify that approval stays disabled. All six cases assert no transaction-function invocation, ledger change or points change. The fixture does not manufacture authorization errors for write calls; the application must prevent those calls itself.

Each of the seven cases, including the original journey, runs in a fresh Chrome profile so membership, session storage and ledger state cannot leak between cases. The verified total is **24 scenario checks per viewport, 48 executions**. The runner checks the actual viewport width and negative-state horizontal overflow.

### Verification

- GitHub job logs contain passing results for the original 18-scenario journey and each of the six isolated negative cases at both exact viewport widths, 1440 and 390 pixels. The complete smoke workflow also passed its existing regression, deployment and browser steps.
- Node syntax checks passed for the fixture, scenario script, browser runner and unchanged Chrome driver.
- Isolated Node VM fixture checks passed for all seven case configurations, including filtered membership/store/branch responses and retained branch assignment. A correctly shaped sale can still mutate each isolated fixture ledger, confirming that the fixture itself is not masking a missing UI gate. These checks do not execute the page DOM or prove browser behavior.
- `CHROME_BIN=/usr/bin/chromium node tests/cashier-browser.mjs` was attempted locally but stopped before scenario execution: the installed launcher points to a missing `/usr/lib/chromium/chromium` executable. Browser acceptance therefore comes from the successful GitHub run linked above, not from that local attempt.

The two session cases concern **initial page load only**. They do not cover expiry, revocation or sign-out after a cashier has already loaded a customer and reviewed an invoice. Live session-change handling remains a separate implementation and acceptance follow-up; the current cashier has no Auth state-change listener. These tests also do not establish server-side authorization.

## Safety boundary

The original batch changed three test files, the existing test workflow and this document. The initial access-state follow-up changes only the three test files and this document. No Supabase schema, settings or data was changed. No customer records, balances, agreements, invitations, paid integrations or production branch were modified. The preview pull request remains unmerged.

This validates browser state transitions and layout against a simulated API, **not** server authorization or a real authenticated HTTP customer journey. Idempotent storage in the mock is not evidence that the database is safe under concurrency; the separate SQL regressions remain relevant to that layer.

## Next acceptance work

- Add and verify live session-change handling after initialization, including expiry/revocation with a customer or reviewed invoice already loaded.
- Cross-check test fixture response shapes against the current Edge Functions without exposing credentials.
- Run a real authenticated end-to-end acceptance in an authorized isolated test tenant; do not alter real customer records or claim mock tests satisfy it.
- Validate physical camera scans, receipt-image OCR, real photo uploads, CSV files and printed registration QR.
- Resolve remaining Auth/security configuration gates and confirm actual invitation email delivery before production merge.
- Native Wallet issuance/synchronization and recovery/OTP remain separately gated and disabled until provider and security acceptance succeeds.

A finite scheduled review is configured separately for low-risk test/documentation follow-ups while the owner is away. It is not continuous background development and must honor subsequent stop instructions.

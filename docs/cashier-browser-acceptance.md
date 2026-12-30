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

The two session cases above concern **initial page load only**. Later observed Auth state changes are covered by the separate lifecycle follow-up below. Neither suite establishes server-side authorization or instantaneous detection of remote revocation.

## Observed Auth session lifecycle — verified in CI

Tested code and harness commit: `86e8b2f6189549e1c9951f4c9a12ec59ba25853d`.
[GitHub Actions run 52196744874](https://github.com/EchOoO97/velora-dashboard/actions/runs/52196744874), job `161408878790`, completed successfully. Vercel also reported success for this exact commit.

The cashier now listens for Auth state changes and synchronously locks its workspace when session loss or a different identity is observed. The lock removes merchant context and clears displayed customer details, card tokens, invoice fields/images/OCR text, review state and loyalty balances. It retains unresolved requests under their original actor/store session-storage keys for later reconciliation. Same-user initial/sign-in/token-refresh notifications preserve active work and avoid duplicate admission.

Fresh admission restores clean control defaults and rechecks merchant/branch eligibility. Captured lifecycle and employee context prevent old initialization, reads, mutations, errors and `finally` handlers from updating a newer session, deleting its pending work or restoring its controls. Auth-provider reads run outside the synchronous Auth notification callback. Explicit logout and authorization-denial cleanup request the current Auth session only (`scope: 'local'`). The implementation uses the documented [Supabase Auth state-change API](https://supabase.com/docs/reference/javascript/auth-onauthstatechange).

The original 24 checks remain, with nine additional isolated cases:

25. Observed sign-out after selecting a valid customer and reviewing an invoice: immediate lock, private-view scrubbing and no new write.
26. An old customer lookup completing after sign-out.
27. An old branch-initialization query completing after sign-out.
28. A different identity being verified without exposing the original actor's invoice, customer or pending sale.
29. An already-issued sale completing after sign-out: retain the exact original pending request and suppress stale balance/success UI.
30. Same-user `INITIAL_SESSION`, `SIGNED_IN` and `TOKEN_REFRESHED` notifications preserving reviewed work without duplicate queries.
31. An old sale completing while a new actor has a sale in flight: old completion cannot unlock, overwrite or clear the new operation.
32. Sign-out while an acknowledged stamp operation awaits its final state refresh: no late panel, balance, status or control restoration.
33. An old failed sign-in completing after a replacement identity has been admitted and reviewed an invoice.

Logs confirm **33 checks at each exact width, 1440 and 390 pixels: 66 executions across 32 fresh Chrome profiles**. The complete workflow's existing unit, deployment and browser steps passed. Fixtures automatically emit `INITIAL_SESSION`, deliver explicit Auth events synchronously through the real application callback, and permit already-issued mock operations to finish after sign-out. They do not manufacture authorization failures to conceal missing UI guards.

An initial CI attempt on `bb83354a537591b9079e882f68243a73cfbc0c97` stopped before browser execution because the older isolated pending-sale Node harness lacked the new lifecycle dependencies. The harness now extracts the actual application guard functions and supplies an admitted session context. Its six existing assertions remain unchanged; all 32 smoke tests passed locally before the successful full CI run linked above.

### Limits of this follow-up

- Auth and application services remain mocked in browser acceptance. Real SDK/provider event behavior, server-side authorization and remote revocation timing still require authenticated acceptance.
- Actor-scoped unresolved requests remain in session storage intentionally. The lock clears the visible/private working state; it does not erase uncertain transaction evidence.
- Camera cleanup has an independent attempt token and separate reader container for each start. Physical camera permissions, scanning, cleanup timing and device/browser compatibility remain unverified.
- The existing OCR convenience call does not expose a retained worker-cancellation handle here. Locking clears the visible image/text and rejects stale progress/results; termination of the underlying OCR computation is not claimed.
- No backend schema, Auth configuration, customer data, balances, private agreements or provider settings were changed. This remains a preview-branch change, with production merge gated on real authenticated acceptance.

## Safety boundary

The original batch changed three test files, the existing test workflow and this document. The initial access-state follow-up changes only the three test files and this document. The observed-session follow-up also changes the cashier runtime and the isolated Node smoke harness. No Supabase schema, settings or data was changed. No customer records, balances, agreements, invitations, paid integrations or production branch were modified. The preview pull request remains unmerged.

This validates browser state transitions and layout against a simulated API, **not** server authorization or a real authenticated HTTP customer journey. Idempotent storage in the mock is not evidence that the database is safe under concurrency; the separate SQL regressions remain relevant to that layer.

## Next acceptance work

- Verify the observed-session lifecycle with the real Supabase SDK/Auth provider and supported devices, including provider-specific expiry/revocation behavior and reauthentication with unresolved requests.
- Cross-check test fixture response shapes against the current Edge Functions without exposing credentials.
- Run a real authenticated end-to-end acceptance in an authorized isolated test tenant; do not alter real customer records or claim mock tests satisfy it.
- Validate physical camera scans, receipt-image OCR, real photo uploads, CSV files and printed registration QR.
- Resolve remaining Auth/security configuration gates and confirm actual invitation email delivery before production merge.
- Native Wallet issuance/synchronization and recovery/OTP remain separately gated and disabled until provider and security acceptance succeeds.

A finite scheduled review is configured separately for low-risk test/documentation follow-ups while the owner is away. It is not continuous background development and must honor subsequent stop instructions.

## Receipt image acceptance

Install the scanner with `npm ci --prefix tests/qr --ignore-scripts --no-audit --no-fund`. Run `npm ci --prefix tests/ocr --ignore-scripts --no-audit --no-fund` and `node tests/ocr/browser.mjs` with Chrome. The browser uses the real html5-qrcode scanner with a synthetic video stream from a QR canvas. This test uses real Tesseract.js and WASM on localhost, Arabic and English language data, a generated English receipt image, and mock cashier Auth/API. The file contains a subtotal and tax as well as the final amount. A separate set of simulated worker failures covers cancellation, reset, sign-out and manual recovery.

The disposable cashier workflow additionally uses this image with the real local cashier identity, confirms a separate sale at each viewport and checks the store, branch, employee, reference, points and stamps. Neither test proves recognition of photos from a specific phone or printed Arabic receipt. Test these separately with synthetic receipts on an approved device. Check rotation, glare, low light, permission denial, network loss, manual corrections and that no credit is awarded before confirmation.

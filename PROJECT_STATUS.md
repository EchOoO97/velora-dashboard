# PROJECT_STATUS.md — Velora handoff
2026-12-30 Cairo. Web MVP release candidate, NOT approved production. Integration velora-full-source-handoff, draft PR #2 open/unmerged. Code snapshot 4679c4e4c502e0fd5637be99ad9cda5e0327e68f. Recheck HEAD/CI each task.

## Latest development evidence — [draft PR #3](https://github.com/EchOoO97/velora-dashboard/pull/3)
[ce56fee](https://github.com/EchOoO97/velora-dashboard/commit/ce56fee) passed [temporary Edge](https://github.com/EchOoO97/velora-dashboard/actions/runs/52662722348), [Chrome with local Supabase](https://github.com/EchOoO97/velora-dashboard/actions/runs/52662722301) and [smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52662722302). The registration, hybrid sale, reward, reissue, decoded QR and synthetic OCR checks are green on that head. Physical phone and hosted staging remain unverified.

[Branch access](https://github.com/EchOoO97/velora-dashboard/commit/2cfd7aa) for disposable clean installs. A service-only SQL guard checks active staff, merchant and assigned cashier branch. Loyalty writes lock that scope and retain the assignment for retries. A cashier can reverse only their own redemption in that scope. Managers keep store-wide operations. Cashier direct REST access to the customer and card directories, customer inserts, redemptions and non-sale ledger rows is restricted. The scoped card scan is still available. No new restrictions on unassigned branch selection. The clean SQL assembly and JS syntax passed locally. New real Auth, REST, parallel loyalty replay and reversal cases await CI. A reviewed migration must replace existing permissive policies and resolve historical assignment data before any upgrade. No hosted SQL applied.

[Sale follow-up](https://github.com/EchOoO97/velora-dashboard/commit/b64457b). The same guard now runs before sale request locking and before checking or closing a pending sale. An inactive branch must leave an unknown request untouched. The test checks for no recorded sale or close marker after reactivation.

Cashier UI. Pending stamp, cashback and reward requests retain the local branch selection. The POS blocks unavailable or mismatched cashier retries without discarding IDs. A lost reward response followed by a temporary authorization denial keeps the same request for reconciliation. No branch metadata is trusted from session storage on the server. Local Node passed 181 checks. All 32 Chrome fixture runs passed at 390 and 1440 including the denial and branch cases. This is simulated backend evidence. See draft PR #3 for the new disposable backend runs.

[0970cd5](https://github.com/EchOoO97/velora-dashboard/commit/0970cd5) passed [Edge including startup](https://github.com/EchOoO97/velora-dashboard/actions/runs/52658495821), [real local checkout and dashboards](https://github.com/EchOoO97/velora-dashboard/actions/runs/52658495864) and [smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52658495885). Integration remains 7384fdd.

Receipt follow-up. The POS accepts Arabic and Persian digits and validates manual decimal input before review. Disposable SQL normalizes receipt digits before the existing unique and replay checks for sales, stamps and credit spends. The 46 smoke unit checks passed locally. Added simultaneous mixed-digit receipts and same-ID replays to local Edge acceptance. Await CI for those checks. A future migration needs a collision report across existing receipt and request histories before applying this rule. No hosted data changed.

[72558ea](https://github.com/EchOoO97/velora-dashboard/commit/72558ea) on integration base 7384fdd passed [smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52657414003), [Chrome with temporary Supabase](https://github.com/EchOoO97/velora-dashboard/actions/runs/52657413913) and [Edge](https://github.com/EchOoO97/velora-dashboard/actions/runs/52657413912). Both 390 and 1440 verified hybrid checkout, QR rotation, separate stamp redemption, merchant activity, public enrollment URL and poster link, superadmin registry, private agreements view and logout. Edge passed 33 no-write, 69 authenticated, 151 ledger, 26 concurrency and 147 negative authentication checks.

[5527b27 Chrome](https://github.com/EchOoO97/velora-dashboard/actions/runs/52657929612) passed both widths including the separate branch-assigned cashier test after the owner tests. It dropped one real completed sale response in the browser, then verified explicit retry, real replay, one ledger credit, branch, actor and card. This simulates response loss only. [Smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52657929602) passed. Hosted staging, physical camera/OCR and live pilot approval remain open.

[Edge startup failure](https://github.com/EchOoO97/velora-dashboard/actions/runs/52657929559) on 5527b27 returned HTTP 502 on the first local GET. The prior workflow treated any HTTP reply as ready. All three local browser and Edge workflows now require the expected 405 before starting tests. Simulated transient, unexpected status, timeout and stopped process cases passed locally along with workflow syntax. No changes to API assertions. Verify on the new CI head.

## Earlier snapshots
[ee5c73b](https://github.com/EchOoO97/velora-dashboard/commit/ee5c73b) against integration 7384fdd passed [smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52651971008) and [disposable Supabase checkout](https://github.com/EchOoO97/velora-dashboard/actions/runs/52651971086). Browser enrollment at 1440 and 390 (Arabic digits on mobile), real Auth, Edge and SQL, matching QR pixels before and after refresh, two independent 45 EGP invoices and 90 points total. Cashier input supplied programmatically. Separate Chromium poster decode passed both widths. No physical camera or hosted staging evidence.
Subsequent registration and hybrid coverage is recorded below. The following handoff checklist is historical.

## Verified
- [Real cashier + customer card Chrome run 52649064196](https://github.com/EchOoO97/velora-dashboard/actions/runs/52649064196) PASS on snapshot. Logs: actual disposable Auth+Edge+SQL, two widths 1440/390; correct store/customer, 0 points before and 45 after confirmed EGP 45 checkout, refresh, no horizontal overflow, persisted ledger and logout. Two independent sales and 90 points. QR renderer disabled in real-backend harness; not physical camera evidence.
- [Local Edge run 52647636580](https://github.com/EchOoO97/velora-dashboard/actions/runs/52647636580) PASS at f78a4f36e5313b75e75e0fb390c8030966ace5c7: registration validation, points, stamps, rewards, QR reissue/disable, isolation, concurrency. Arabic digits supported in code; twelve new malformed cases.
- [Clean SQL 52647636602](https://github.com/EchOoO97/velora-dashboard/actions/runs/52647636602) and [source security 52647636671](https://github.com/EchOoO97/velora-dashboard/actions/runs/52647636671) PASS at f78a4f3. [147 negative HTTP cases](https://github.com/EchOoO97/velora-dashboard/actions/runs/52353485394) across 49 protected endpoints earlier. Not independent security audit.
- [Portable source QA 52649064143](https://github.com/EchOoO97/velora-dashboard/actions/runs/52649064143) PASS. Private save-card-link feature implemented with clipboard fallback and revocation scrub; [smoke 52649064142](https://github.com/EchOoO97/velora-dashboard/actions/runs/52649064142) in progress at snapshot; verify latest.
- Marketing, branding, owner/admin/cashier/member UI implemented with prior browser acceptance, some mocked. Hosted staging NOT verified. Vercel build success is not operational tenant proof; previous SSO and quota blockers. Wallet NOT enabled.

## P0 at handoff
1. Check latest CI and confirm private link regression; fix failures without weakening tests.
2. Genuine QR generation/decoding; actual enrollment UI against disposable backend, branding, full real card refresh/stamps/reward/reissue journey. Validate calendar birthdays and abuse controls.
3. Physical mobile scan, camera/OCR with synthetic cards/receipts; headless viewport is not a physical phone.
4. Separate free staging if safely available and approved. No production reuse. Exact origin/project manifest, Auth, CORS, CSP, tenant isolation, owner/cashier/member acceptance; document cost/access blockers.
5. Pilot with approved test brand, branch/employee onboarding, points and stamps, replay/redeem/reissue, printed QR. Mecca printing shop proposed, not an authorized live tenant.
6. Review security advisors: 5 SECURITY DEFINER warnings, leaked-password protection disabled, 19 private-schema RLS informational notices; OTP/CAPTCHA absent; aggregate upload limits/dependency pins; privacy and official contact/invitation delivery. Do not arbitrarily change grants or settings.
7. First ten stores after verified pilot and approval. Private negotiated deals only. Apple/Google Wallet later with credentials/signing/approval.
Update status after each coherent batch with verified SHA, test links, outcome and next task. Never expose credentials/PII/private contract amounts. No automatic main merge or production deployment. Pause old scheduled writer before Codex takes over.

## P0 card and sale follow-up
- Reviewed integration 7384fdd and draft #2. [Smoke including private link](https://github.com/EchOoO97/velora-dashboard/actions/runs/52650925292) and [prior cashier](https://github.com/EchOoO97/velora-dashboard/actions/runs/52650925297) passed before these changes.
- Removed QRCode.js bearer tooltip. Chromium decoded actual QR pixels (locked qrcodejs and jsQR) at 390/1440 with mock card API, including token switch and revocation. Member and enrollment mock suites passed both widths. Run npm ci --prefix tests/qr --ignore-scripts then node tests/qr/browser.mjs.
- Local-stack workflow now requires browser registration, one 201, private link, matching QR before/after refresh and checkout. Stack result below. Physical camera/OCR still pending.

## P0 enrollment validation
- [Card change c075784](https://github.com/EchOoO97/velora-dashboard/commit/c075784). Cashier mock browser suite passed 32 scenarios across both widths. Local synthetic staging build validated 20 public files.
- Registration now checks optional birthdays as Gregorian dates through the current UTC day before calling rate-limit or enrollment RPCs. Calendar unit checks and Edge inventory/manifest passed. Added HTTP cases for invalid days, year zero and future dates. These HTTP cases still need the disposable Edge runtime.

## P0 reward protection
- PR #3 base for this round 52a5bda passed [smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52652439919) and [checkout](https://github.com/EchOoO97/velora-dashboard/actions/runs/52652439953).
- New redemption requests require a request UUID and an active points program. The SQL source now locks the program during a debit, while a completed request can resolve without spending again after a mode change. The POS keeps historical points visible and disables new redemptions when points are paused or unverified.
- These are source changes only. No hosted schema or function update. External callers of redeem-reward must supply a stable request_id. Local function assembly and Edge inventory passed. Added disposable Edge checks for missing IDs, paused redemption and successful replay. Run the Edge workflow on integration PRs to verify those checks and calendar validation.

## P0 hybrid browser acceptance
- Cashier mock regression passed all 32 scenarios including locked historical points at 390/1440 after f48a19b changes.
- Extended isolated cashier workflow to check branded registration and card, 45 points with zero automatic stamps, 20-point reward, two separately confirmed stamps, manager reissue with both old lookup paths rejected, new QR with both balances intact, then stamp redemption leaving 25 points. New browser test requires ordered, exact native confirmations. Await CI evidence before counting as verified. Physical scanner and OCR remain separate.

## Verified hybrid and Edge runs on [191b99f](https://github.com/EchOoO97/velora-dashboard/commit/191b99f)
[Chrome and local stack](https://github.com/EchOoO97/velora-dashboard/actions/runs/52653913985) passed the hybrid sequence above at 390 and 1440, using an owner login in the POS and programmatic credential input. [Edge](https://github.com/EchOoO97/velora-dashboard/actions/runs/52653913860) passed 33 read-only HTTP checks including birthday validation, 63 authenticated checks including paused points and replay, 93 advanced ledger checks, 26 concurrency invariants and 147 negative authentication checks. [Smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52653913738) passed.

## Cashier branch follow-up
- Require UUID request IDs and string references for record-sale-transaction. Existing POS already supplies both. Retain the SQL compatibility functions. Restrict cashier replay and status to the current assignment and an active branch. Guard pending details and review controls while the selected branch is unavailable or mismatched.
- Limit branch directory, transaction and sale-linked ledger reads under RLS. Unassigned cashiers retain store-wide active branch selection. Managers retain history. Changes apply to the disposable install source only, with no hosted changes.
- 169 Node tests passed locally. Added real local cashier Auth and REST checks for reassignment, inactive branch, one persisted receipt and separate owner access. Verify the new commit's CI before release. Physical camera/OCR, staging and hosted migration review remain outstanding.

## Merchant onboarding and public registration handoff
- Previous [2fe9563 Edge and RLS](https://github.com/EchOoO97/velora-dashboard/actions/runs/52654552251), [hybrid checkout](https://github.com/EchOoO97/velora-dashboard/actions/runs/52654552368) and [smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52654552338) passed before this round.
- Launch view now shows active web-card presence and historical reward and stamp events separately from setup progress. Only booleans are returned, scoped by the existing owner/admin RPC. Historical activity can predate a mode switch. Missing data stays unknown. A visible public enrollment URL and manual copy fallback are scoped to the selected store.
- All 62 built dashboard scenarios passed locally with mock services at 390 and 1440. Added disposable Auth/Edge checks for activity, cashier denial and owner browser navigation. Await the new PR runs before counting these as verified. No hosted migration.

## Hybrid sales demonstration
- Added Hybrid to the public designer. Sample 50 EGP sales, explicit stamps, six-stamp redemption and reset use memory only. Design briefs exclude simulated balances and stale links are cleared on edits. No outbound request without a visitor action and configured public contact.
- Six Chromium marketing runs passed across 390/1440 with no contact, synthetic phone and synthetic email. 169 Node checks passed. Generate the self-contained demo with node scripts/export-offline-designer.mjs > Velora-Demo.html. Exact HTML tested over loopback with networking disabled after load, both widths. Direct file navigation was blocked by managed Chromium. This demo cannot issue a membership. Staging, physical QR/OCR checks and approval for live onboarding remain outstanding.

## Receipt image review
- [6224e5c](https://github.com/EchOoO97/velora-dashboard/commit/6224e5c) manual cashier regression passed all 32 mock scenario runs. The next change limits OCR canvas size, handles cancellation, clears prior review on replacement, and offers manual completion with the preview on failure. Progress and results are tied to the active cashier session.
- Chromium at 390 and 1440 read the synthetic 45.00 receipt with local Tesseract.js 5.1.1 and Arabic + English data. The receipt text is English. Mock API tests confirmed only sale fields left the UI. Simulated worker failure and late responses after reset and logout passed. Added a separate OCR sale to the real isolated workflow. Await the current PR run for SQL and OCR with Auth. No physical device or hosted tests.

## Cashier scanner
- The scanner consumes one frame before the customer lookup, releases the stream on store changes and ignores callbacks from an earlier scan. Scanned credentials stay out of the text field. Switching the selected customer clears the previous member details and stale reward inputs.
- Chromium with mock APIs passed the 32 cashier scenario runs and the locked html5-qrcode reader decoded QR pixels from a synthetic canvas stream at both widths. 181 Node tests passed and a synthetic preview build produced 20 files. Additional checks for stale fields and real local Auth + QR video + OCR will run in CI. Synthetic video cannot qualify a physical camera.

## Confirmed at [51a82d6](https://github.com/EchOoO97/velora-dashboard/commit/51a82d6)
- [Local stack + Chrome](https://github.com/EchOoO97/velora-dashboard/actions/runs/52662188097) passed at 390 and 1440. A branch-assigned cashier scanned a synthetic video through html5-qrcode, read a synthetic invoice PNG through Tesseract, reviewed and approved EGP 45, scanned again and verified the card and ledger. Also passed manual checkout, recovery, QR rotation, owner and superadmin. No physical camera, external tenant or hosted staging.
- [Edge](https://github.com/EchOoO97/velora-dashboard/actions/runs/52662188194) passed including 37 concurrency checks with mixed-digit receipt collisions and idempotency. [Smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52662188127) passed.

## Enrollment race follow-up
- Added a per-store unique phone index matching the existing optional plus handling in referral and rate-limit logic. No country code inferred, no existing accounts merged. Review existing normalized phone collisions privately before any hosted rollout. Name validation requires a letter and rejects directional overrides. Email validation rejects invisible controls and empty dot segments.
- Mock API enrollment checks passed 25 cases per viewport. Added real localhost Edge cases for simultaneous equivalent signups, error privacy, retry headers, tenant isolation and malformed identities. Await CI for this commit. No OTP, SMS, hosted writes or recovery changes.

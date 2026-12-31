# VELORA Web MVP — Agent B handoff

[Draft PR #4](https://github.com/EchOoO97/velora-dashboard/pull/4) proposes `agent/frontend-mvp-finalization` into `codex/card-qr-enrollment`. No merge, live writes or deployment.

## Revision history

- Started at `e9742c3db0b7ecf68889765a4bf2d3bac82eb7db` after reviewing the repository instructions, current handoff and project status. The baseline Edge, local cashier and smoke workflows passed (52852331030, 52852331072 and 52852331116).
- `1d350bc8b23e30fd192d7e7b9dd2950812e00039` implements the following frontend changes and synthetic browser scenarios.
  - Registration clears details and brand on unavailable signup. Retry and review states restore keyboard focus without resubmitting.
  - The read-only member card retains the private QR and branded identity. Clear manual credential fields on retries, scan or refresh and ignore late clipboard callbacks. Bound small stamp grids and handle missing reward labels.
  - Merchant preview reflects program type, goal and reward. No impossible 3 of 2 preview. Hybrid shows both values. Add goal shortcuts and accessible validation without awarding stamps.
  - Super Admin supports Escape in mobile navigation, heading focus, safe load failures and retry.
  - Separate printable public registration QR from private card codes. Show an A5 preview and preserve printing if PNG export fails.
- `3979f26e41c66d87bfe6d07d7f573c2d01eb54dc` exercises every valid stamp goal, saves 2 and 100 in the store mock and verifies public registration PNG bytes plus print sizes. A parallel read-only frontend job runs the QR suite because the cashier workflow only covers other PR targets.
- `0b627b47cd87dc13185db8e89e15ac4faea36be8` keeps unsaved program title, reward, logo, cover and layout intact on Velora color reset. Offers optional text contrast correction and tests the explicit branding save for the selected merchant.
- `1b91bbe4934a4e5fe5a75d5b7d11b2337c06f879` keeps review state per public store slug within the document when session storage is denied. Duplicate and uncertain outcomes immediately clear identity, consent and any private link. Explicit review still permits a fresh form. No in-memory guard can survive destroying the document with storage unavailable.

## Test evidence

- Local checks passed for the diff, JavaScript syntax and synthetic staging compilation including the retained hardened store shell. A lightweight DOM simulation of the compiled stamp preview exercised earning and resetting every goal from 2 through 100 and rejecting empty, fractional and out-of-range values.
- [Smoke run 52873719475](https://github.com/EchOoO97/velora-dashboard/actions/runs/52873719475) passed on `1d350bc`. Chrome used 320×568, 390×844, 820×1180 and 1440×1000. Each ran 33 member card checks, 28 enrollment checks and 18 Super Admin checks. All 86 dashboard scenarios passed (33 each at 390 and 1440, 10 targeted scenarios each at 320 and 820). The member lifecycle suite uses a QR mock.
- [Run 52874270177](https://github.com/EchOoO97/velora-dashboard/actions/runs/52874270177) passed both jobs on `3979f26`. The [smoke job](https://github.com/EchOoO97/velora-dashboard/actions/runs/52874270177/job/163687073470) passed 161 dependency-free tests and 16 wallet model tests, the synthetic staging build and the browser suites including 86 merchant scenarios with all 99 goals. The [QR job](https://github.com/EchOoO97/velora-dashboard/actions/runs/52874270177/job/163687073196) decoded real member QR pixels on all four widths, checked rotation and revocation, decoded public poster canvas and PNG pixels, rejected duplicate slugs and tested renderer/export failure. Chrome produced one page each for A4 and A5 with the expected paper dimensions.
- [Run 52874823638](https://github.com/EchOoO97/velora-dashboard/actions/runs/52874823638) passed on `e7dd613`, including the merchant save and color-reset assertions.
- [Run 52875779170](https://github.com/EchOoO97/velora-dashboard/actions/runs/52875779170) passed on `1b91bbe`. [Smoke](https://github.com/EchOoO97/velora-dashboard/actions/runs/52875779170/job/163692070270) passed 161 dependency-free tests, 16 wallet model tests, 86 merchant scenarios and 29 enrollment, 33 member card and 18 Super Admin checks per width. The denied-storage reproduction lost the review marker locally before the fix and preserved it after. Chrome verified denial, isolation, review and reset. The [QR job](https://github.com/EchOoO97/velora-dashboard/actions/runs/52875779170/job/163692070300) also clicked from Arabic signup to the branded private card, decoded the actual QR and checked hybrid refresh at 320, 390, 820 and 1440 CSS px using mock responses. It verified PNG output and A4/A5 dimensions. Check the [PR head](https://github.com/EchOoO97/velora-dashboard/pull/4/checks) after further updates.

## Release boundaries and remaining work

- Concurrent base change `38daf7c` touched Agent A files only. Its [Edge run](https://github.com/EchOoO97/velora-dashboard/actions/runs/52875951527/job/163692652041) failed the linked reversal balance assertion in `advanced_merchant_ledger.mjs` at line 392. Agent A should verify a green replacement run before integration. No ledger or cancellation edits here.

- Browser results use headless Chrome, synthetic fixtures and local mock services. Width checks measure layout, focus and overflow. They are not a physical device, visual sign-off or printer scan. The executor has a Chromium launcher but no browser executable, so browser runs use GitHub Actions.
- Before pilot, test on isolated approved staging with synthetic users on actual iOS and Android phones. Check Arabic type and brand images, camera reading of printed public QR, private QR, reissue, reward and balance refresh. Confirm camera/OCR on real paper and devices.
- Agent A owns verified receipt handling and reconciliation. Per [verified receipts](verified-receipts.md), a photo alone cannot prove merchant origin. Confirm trusted POS mapping, unique invoice ID and VL- printing for each pilot merchant, including opt-in for existing stores. Test duplicate and cross-merchant rejection and source void with linked rewards. A stamp remains a separate cashier confirmation. No backend contract change in this PR.
- No production, auth, SQL, Edge, cashier, payment, notification or native wallet changes. Native signing and sync stay gated. Re-run live integration checks in the appropriate isolated workflow after review.

## Integration follow-up on codex/card-qr-enrollment

- The [frontend run](https://github.com/EchOoO97/velora-dashboard/actions/runs/52875779170) passed on [1b91bbe](https://github.com/EchOoO97/velora-dashboard/commit/1b91bbe). Local Chromium against the isolated merge with 38daf7c passed the signup-to-card QR refresh, public poster and PNG, printable A4/A5, member card, signup and platform admin suites using synthetic data at 320, 390, 820 and 1440 pixels.
- [06d90ce](https://github.com/EchOoO97/velora-dashboard/commit/06d90ce) adds a Transactions action for a trusted void without a sale. Enter the complete verification code from the original receipt and a reason. Confirm the displayed suffix. A linked sale must use its existing cancellation action. The server verifies store scope and eligibility and supplies the reversal amounts. Payment refunds remain separate.
- Local mock dashboard reconciliation passed at all four widths including canceled confirmation, duplicate submission, replay, linked cancellation, history labels and clearing the form on store switch. The analytics follow-up shows stamp accrual and reversal events separately by event date. An absent reversal count appears as unknown. These UI fixtures cannot establish real ledger correctness.

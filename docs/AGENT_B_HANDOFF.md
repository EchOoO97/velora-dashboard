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

## Test evidence

- Local checks passed for the diff, JavaScript syntax and synthetic staging compilation including the retained hardened store shell. A lightweight DOM simulation of the compiled stamp preview exercised earning and resetting every goal from 2 through 100 and rejecting empty, fractional and out-of-range values.
- [Smoke run 52873719475](https://github.com/EchOoO97/velora-dashboard/actions/runs/52873719475) passed on `1d350bc`. Chrome used 320×568, 390×844, 820×1180 and 1440×1000. Each ran 33 member card checks, 28 enrollment checks and 18 Super Admin checks. All 86 dashboard scenarios passed (33 each at 390 and 1440, 10 targeted scenarios each at 320 and 820). The member lifecycle suite uses a QR mock.
- Next check covers real QR pixels, PNG export, print dimensions and the expanded stamp assertions on the PR head. See the [PR checks](https://github.com/EchOoO97/velora-dashboard/pull/4/checks).

## Release boundaries and remaining work

- Browser results use headless Chrome, synthetic fixtures and local mock services. Width checks measure layout, focus and overflow. They are not a physical device, visual sign-off or printer scan. The executor has a Chromium launcher but no browser executable, so browser runs use GitHub Actions.
- Before pilot, test on isolated approved staging with synthetic users on actual iOS and Android phones. Check Arabic type and brand images, camera reading of printed public QR, private QR, reissue, reward and balance refresh. Confirm camera/OCR on real paper and devices.
- Agent A owns verified receipt handling and reconciliation. Per [verified receipts](verified-receipts.md), a photo alone cannot prove merchant origin. Confirm trusted POS mapping, unique invoice ID and VL- printing for each pilot merchant, including opt-in for existing stores. Test duplicate and cross-merchant rejection and source void with linked rewards. A stamp remains a separate cashier confirmation. No backend contract change in this PR.
- No production, auth, SQL, Edge, cashier, payment, notification or native wallet changes. Native signing and sync stay gated. Re-run live integration checks in the appropriate isolated workflow after review.

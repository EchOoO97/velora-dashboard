# VELORA MVP UX contract

Business authority: AGENTS.md, docs/WEB-MVP-PILOT-READY-AR.md, docs/AGENT_A_WEB_MVP_GOAL.md and backend authorization contracts. Visual token ownership: DESIGN.md and velora-ui.css.

| Workflow | Current canonical owner | Behavior |
|---|---|---|
| Public enrollment | register.html + assets/enrollment.js | Validate locally with localized field error, preserve values for definite rejection, lock while submitting. Never automatically retry an uncertain write. Success opens the private card; explicitly copy the link. |
| Uncertain enrollment | registrationResetDialog + enrollment controller | Keep review marker until explicit confirmation; cancel/Escape keeps marker. Start with safe cancel focus. Close on navigation, prevent stale confirmation; fresh consent after reset. |
| Member card | card.html + assets/member-card.js | Revalidate, scrub stale credential and previous balance, show retry on error. QR is a private bearer credential. |
| Merchant/platform lists | existing store-dashboard.html and platform-admin controller | Preserve existing server scoping, pagination, filters and permission controls. |
| POS | velora-cashier-pos.html and protected Edge endpoints | Confirm intended invoice; no UI-computed authoritative balance, no automatic stamp, no duplicate writes; preserve existing retry/settlement logic. |

Shared native controls remain native; existing localized live status and inline errors are owners for public enrollment. Use app-owned native dialog with accessible title/description for new confirmations. Existing native confirmation uses outside this touched workflow require separate migration and tests. Preserve privacy and role boundaries. No public provider activation.

Verification: tests/enrollment-browser.mjs, tests/member-card-browser.mjs, tests/qr/browser.mjs, full-stack cashier and smoke workflows. Run at 320/390/820/1440 as supported; test keyboard, errors, uncertain outcomes, and actual staging/device separately. No full WCAG certification inferred from these tests.

### Public demo studio
`velora-home.html`, `assets/velora-home.js`, `assets/velora-home.css` own the offline preview. Local image decode preserves the previous accepted image after a failed replacement; clear/preset invalidates pending decode. Cover positioning is keyboard accessible. Demo goal 2–12 and stamp mark alter demo balances only, not merchant settings. Export remains a sample PNG, never a membership credential. No outbound data except explicit configured contact link click. Actual merchant save remains owned by `store-dashboard.html` and protected card-branding API.

### Merchant Card Studio
The existing merchant `card-branding` view and protected save endpoint remain the sole persistence path; no loyalty rule changes or new database fields. Draft status reflects local field edits. Preview contrast uses readable foreground like the member card, without changing the selected value until the merchant requests correction. Small stamp goals use a bounded mark grid, larger goals use progress. Registration poster uses the existing public store slug only. Save confirmation uses the shared native dialog styling, safe cancel focus and explicit scoped confirmation; detached views cannot confirm or start an upload after local decode. Existing shared form/session hardening remains in force. Mock browser coverage: `tests/store-dashboard.scenarios.js` (designer cases).

Cover crop: local selection/preview does not upload or mutate saved branding. Explicit upload uses the existing store-scoped public image bucket; a separate confirmed save applies its URL. Failed upload retains crop, failed decode retains previous URL, and pending local cover must be uploaded or discarded before save. No crop metadata/schema changes. Keyboard range controls replace drag-only interaction. Synthetic mock storage test verifies actual encoded pixels, retry, tenant path and explicit save.

Merchant artwork save extends the existing protected branding path via an additive v3 RPC. The v1/v2 paths preserve the new field; no change to loyalty program or balances. Frontend requires backend-first rollout after approved migration. The customer card renders only four static text glyphs, never arbitrary markup or external stamp image. Test owners: clean schema privilege checks, local authenticated Edge and mock merchant/member browser tests.

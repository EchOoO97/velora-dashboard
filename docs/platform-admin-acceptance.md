# Platform administration follow-up

## Implemented

- Refactored the platform entry page into `index.html`, `assets/platform-admin.css` and `assets/platform-admin.js`. The store dashboard and cashier pages retain their existing assets.
- Added a consolidated merchant profile: store state, scoped counts, current private agreement, points configuration, links to the merchant's customers/cards/transactions/rewards/programs, enrollment link and registration QR.
- All scoped lists apply `store_id` to the database query. Card access tokens are not selected or displayed. The backend RLS/RPC authorization remains authoritative.
- Retained merchant creation and production-origin-only owner invitations. Optional forms are collapsed in the directory. No invitation was sent.
- Retained individual negotiated agreements, optional amounts and end dates. Price-only edits retain original timestamps. No package catalog, automatic charges or automatic suspension.
- Store state changes require confirmation and use an expected-current-status condition; a stale screen cannot silently overwrite a changed state.
- Added a collapsible mobile menu, contained horizontal table scrolling, explicit empty/error states, accessible controls, saved theme preference and guards against late responses after signout or navigation.
- The operational summary continues to use the existing real `platform_operational_summary` RPC. Charts do not invent values when no activity exists.

## Verified evidence

Code/workflow commit: `33e32d36657b630a13c90e7e74f768965d3debe2`.

GitHub Actions run `52183322453`, job `161365676416`: **success**.

- Existing dependency-free regression suite: **32 passed, 0 failed**.
- Existing branded enrollment Chrome smoke test with mock API: passed.
- New platform admin Chrome test: **15 scenarios passed at each of two viewport configurations**. Actual CI widths were 1440 and 500 pixels (Chrome's CLI minimum affected the requested 390-pixel window).
- Local Chromium with Playwright: the same 15 scenarios passed at actual 1440- and 390-pixel viewports. Rendered screenshots were visually inspected. Local browser tests loaded repository source and fixtures directly into the browser without network access; they did not authenticate to production.
- Agreement timestamp preservation was also verified in a Pacific/Honolulu browser timezone.
- Separate read-only SQL role checks on the connected database passed: superadmin can read the selected profile fields; an unrelated identity cannot read store/agreement rows or call the platform summary; the authenticated role still cannot SELECT the private card access token.
- Vercel reported a successful deployment for the code/workflow commit above.

The scenarios cover summary rendering, collapsed forms, pagination, empty searches, merchant profiles, scoped customer queries, returning to all merchants, private deal editing, confirmation before suspension, stale state updates, dark mode, responsive layout, error/retry, late responses after signout, and rejecting a non-admin profile in the UI.

## Boundaries

Browser tests use an isolated Supabase mock. They validate real browser layout and event handling, not an end-to-end signed-in production HTTP session. SQL authorization checks are separate. Real provider email delivery, camera/OCR images, printing, native wallet issuance/synchronization and recovery/OTP activation remain outside this batch.

No database schema migration, customer balance change, real store-state change, agreement change, payment or production merge was performed in this batch. The pull request remains a preview candidate pending full authenticated acceptance.

## Agent C operator checks

From the overview open the 30-day reminder. Check that active and trial agreements have started and have a future end within the next 30 days. Filters use the browser clock at selection time. Refresh after changing device time. The overview RPC uses database time. A record near the cutoff may move between these reads. The missing-agreement list queries stores with no linked subscription, across pages. A cancelled agreement still has a record. Opening the editor rechecks for an existing agreement before filling the form.

In a store profile select **عرض الاستخدام**. Active team counts include owners, administrators and cashiers. The cashier figure is a subset. The invoice figure counts completed records created in the preceding 30 days. Values are tenant-filtered reads taken independently. If a read fails, retry before relying on the numbers. These are usage observations. No entitlement enforcement, billing or suspension occurs.

Select **فحص النشاط** for a fresh status and active role counts. Verify the pending invoice count, then open **عرض الفواتير المعلقة** if present. Check the merchant scope before reviewing any receipt. Only the final six characters of a VL reference appear. Refer unresolved financial cases to the authorized merchant. The support check cannot approve sales or grant membership. Copying the summary requires an explicit action and includes the measurement time, account state and role and pending invoice counts. No ticket is sent or stored. A shared support inbox, assignment and durable ticket audit still require an authorized server contract.

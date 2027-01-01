# Public enrollment lifecycle hardening — 2026-12-28

## Scope

This batch changes only the preview branch's public registration frontend, its browser build allowlist and tests. The connected `register-customer` Edge Function was inspected to preserve its current response contract. No Supabase function, schema, Auth setting, customer record, balance, private agreement, provider configuration or production branch was changed. No real registration, SMS, invitation or native pass was issued.

## Implemented behavior

- Extracted the registration controller to `assets/enrollment.js`; it is explicitly included in the browser-only publication allowlist.
- Reject invalid or ambiguous store/referral query parameters before looking up the program. Retain store-specific branding, Points/Stamps/Hybrid copy and explicit referral opt-out.
- Validate trimmed name, normalized Arabic/Persian phone digits, optional email and consent before submitting. Freeze all form controls while the request is in flight; repeated submit events do not send additional requests.
- Bound profile reads and registration requests with a 15-second deadline. The public API calls use `cache: no-store`, `credentials: omit` and `referrerPolicy: no-referrer`.
- Separate definitive validation rejection, inactive store, existing membership, throttling and ambiguous outcomes. Do not render raw server or transport diagnostic messages.
- For a network timeout, server error or malformed success response, do not assume the database rolled back and do not resend automatically. Display explicit store-review guidance before a user-confirmed new attempt.
- The sessionStorage guard stores only `{version: 1, stage}` under a store-slug key. It contains no name, phone, email, referral, card token or private link. If sessionStorage is unavailable, the current page is still guarded in memory; persistence across a reload is not promised.
- A server rejection for an already registered phone never returns or reconstructs a card URL. Phone possession/ownership is not inferred. Existing-card recovery remains a merchant-assisted process.
- Rate-limit hints are validated and bounded for the UI; the countdown never sends a request automatically. Authoritative rate limiting remains on the server.
- A successful registration produces a same-origin `card.html#token=...` link. Provide clipboard copy and an explicit read-only fallback field, without persisting the credential.
- Clear private links and form data on pagehide. A restored completed/uncertain marker prompts review rather than automatically registering again. Ignore late responses from an obsolete store context.

## Verified evidence

Application and complete workflow commit: `358eefba97764b039d78e04060a6b7e22f35aff2`.

GitHub Actions run `52191301054`, job `161391425140`: **success**.

- Existing dependency-free regression suite: **40 passed, 0 failed**.
- Existing enrollment smoke, platform administration, deployment-policy, cashier and member-card browser suites: passed.
- New `tests/enrollment-browser.mjs`: **24 scenarios passed at each exact viewport width, 1440 and 390 pixels** — 48 scenario executions.
- Tests load repository HTML, the actual new controller, shared stylesheet and configured deployment response headers.
- Browser publication validates 13 allowlisted files; test fixtures, documentation and server-side wallet code remain outside the public artifact.
- Vercel reported a successful deployment for the exact code/workflow commit above.
- The new fixture/scenario/runner files also passed local Node syntax checks. A network checkout was unavailable in the local container, so the GitHub Actions results are the evidence for the complete rendered application.

The browser cases cover valid profile and signup, ambiguous URLs, local validation, Arabic digits, optional email, duplicate clicks, frozen fields, private link handoff, clipboard fallback, 400/404/409/429 responses, malformed retry metadata, uncertain results, explicit reset, timeout/abort, referral opt-out, valid referrals, late responses, restored-page behavior, untrusted text/image URLs and long mobile labels.

## Boundaries and remaining release gates

The browser suites use mocked Supabase responses and clipboard, and shorten the 15-second deadline to 200 milliseconds. Marker restoration is exercised by reloading the controller through navigation events; pagehide/pageshow events are dispatched. These checks do not establish real SMS identity, successful live registration against the database, physical-device back-forward-cache behavior, Safari compatibility or complete authenticated production acceptance.

This is **not** a server-side idempotent registration protocol and **not** a recovery mechanism. The guard is an accidental-retry UX safeguard, not an authorization or anti-abuse boundary. Closing the tab can remove its session guard; a user can also explicitly reset it. Existing database uniqueness and server rate limits remain authoritative. Full uncertainty recovery would require a separately reviewed server protocol or verified merchant-assisted recovery.

The current build has not been merged to production. Real owner/staff/customer acceptance, camera/receipt-image/print tests, remaining Auth security review, official native wallet setup and OTP/recovery activation remain open. The private-deal commercial model is unchanged.

## Browser timing probe

From the repository root install the pinned QR dependencies with `npm ci --prefix tests/qr --ignore-scripts --no-audit --no-fund`. In a temporary Python virtual environment install `playwright==1.62.0` and run `python -m playwright install --with-deps chromium firefox webkit`. Run `python tests/qr/cross_browser.py --samples 3 chromium firefox webkit` for 72 independent contexts across 320, 390, 820 and 1440 pixels (the historical table below covers two widths). The default CI invocation takes one sample per language and viewport in Firefox and WebKit. Browsers request only intercepted assets and synthetic responses. The test confirms the actual QR pixels, a single signup write and a refreshed hybrid balance.

- `cardReadyMs` measures from navigation time origin to the first observed enabled refresh button and rendered QR canvas. It includes test library loading and request interception.
- `decodeMs` measures the first synthetic QR decoder assertion. The decoder runs in tests only.
- `refreshMs` measures from the scan refresh click until the second synthetic response renders a replacement canvas and the button is enabled. A separate decode assertion follows. Polling can add roughly 20 ms or more under load.

Results include median and maximum per configuration. Compare equivalent runners under similar load. These measurements cannot establish backend throughput, external service latency, device camera performance or a production availability target. Keep only aggregate timings. Do not retain private URLs, decoded QR values or customer data in performance traces.

### Local observations for 9966524 with the timing probe

Three runs per row. Cells show median / maximum in milliseconds. Another Chromium QR suite shared the machine during part of this run. WebKit used local Linux dependencies. All 36 synthetic journeys passed. These observations are a diagnostic sample, with no production pass threshold.

| Engine | Width | Language | Card ready | Test decode | Refresh |
|---|---|---|---|---|---|
| chromium | 390 | ar | 895 / 910 | 104 / 140 | 68 / 94 |
| chromium | 390 | en | 846 / 1196 | 241 / 270 | 101 / 207 |
| chromium | 1440 | ar | 483 / 700 | 129 / 161 | 96 / 140 |
| chromium | 1440 | en | 750 / 1110 | 222 / 362 | 96 / 138 |
| webkit | 390 | ar | 568 / 953 | 560 / 841 | 865 / 1146 |
| webkit | 390 | en | 286 / 925 | 811 / 1284 | 1044 / 1366 |
| webkit | 1440 | ar | 131 / 328 | 187 / 377 | 570 / 735 |
| webkit | 1440 | en | 329 / 928 | 258 / 518 | 631 / 980 |
| firefox | 390 | ar | 1039 / 1715 | 81 / 133 | 50 / 316 |
| firefox | 390 | en | 380 / 455 | 34 / 53 | 38 / 48 |
| firefox | 1440 | ar | 357 / 512 | 64 / 86 | 35 / 110 |
| firefox | 1440 | en | 362 / 1040 | 67 / 82 | 40 / 48 |

### Keyboard and automated accessibility checks

With the same Playwright environment and Chrome available on PATH (or CHROME_BIN), run
`npm ci --prefix tests/a11y --ignore-scripts --no-audit --no-fund` and
`python tests/a11y/browser.py`. The suite scans 44 synthetic states across four widths,
including Arabic and English registration and member card dialogs and Arabic cashier login
and manual invoice entry. Automated axe checks and keyboard assertions leave manual screen
reader, camera, printed QR and real device acceptance open.

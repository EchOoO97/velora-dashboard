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

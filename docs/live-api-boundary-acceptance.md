# Live API boundary acceptance - 2026-12-28

## Changes and deployment scope

The connected Supabase Edge Function `get-customer-card` was updated from version 10 to version 11. This is a deployed backend change, not only a preview frontend change. Its existing `verify_jwt: false` setting is unchanged; the private web-card token remains the existing access credential. No database schema, Auth settings, customer records/balances, commercial agreements, or provider configuration was modified. No production frontend merge was performed.

The function source is now versioned at `supabase/functions/get-customer-card/index.ts` on `velora/backend-dashboard-integration`. Source blob `1deae7a6c3ef1dfdecf46c037315ad9c2b0ffa42` matches the locally tested source. Supabase deployment reported ACTIVE version 11 and bundle digest `8b778e2d932e938d2ff8c2a6238990fc5624cd4b8139bae9f9bf0c0d81915ed6`.

- Reject malformed JSON, null/array/primitive bodies and non-string or invalid member tokens with a client error, before creating a privileged client.
- Enforce a 2,048-byte request limit on actual streamed bytes, not just the declared Content-Length. Oversized input returns 413; malformed input returns 400. Invalid UTF-8 is rejected.
- Preserve valid token trimming/case normalization, active card/customer/store filters, tenant relationships and existing points/stamps/branding/referral/VIP/cashback response fields.
- Preserve no-store responses, CORS and generic backend error messages. No rate limiter, SMS, new token format or native Wallet provider was added.
- Backend source and test files are outside the static browser publication allowlist.

## Verified live HTTP evidence

Commit `0a225b300cc55ea3949ca6bf5779a9c21cfa5f73`, Actions run `52195910406`, API job `161406208641`: success. The live probes started at `2026-12-28T00:34:59.607Z`.

**23 of 23 real HTTP probes passed against the connected Supabase host.** These are not mocked HTTP responses.

- Eight public-card method/input/size rejection cases returned the expected 405, 400 or 413, with no-store response headers.
- Three enrollment-profile cases returned 405 for GET, 400 for invalid input and 404 for a fresh random nonexistent store slug. The last case reaches the public profile's read-only lookup without creating a store.
- Five read-only staff endpoints each rejected an absent user session and an invalid synthetic bearer value: get-store-overview, store-analytics, store-launch-readiness, cashier-get-customer and list-transactions. All ten returned 401.
- Anonymous direct access to the private card-token column was rejected. The query uses limit=0 so even unexpected permissions cannot retrieve card rows.
- Anonymous invocation of the read-only platform operational summary was rejected.

The probe accepts only the existing frontend publishable key, never a server key or real user token. It uses a fixed host, no cookies, no redirect following, no request retries, a maximum of 30 requests, a 15-second per-request deadline and bounded response reads. Logs contain case IDs/statuses only, not response bodies, credentials or personal information. No registration, login/password update, sale, redemption, invitation or storage upload is invoked.

## Automated contract coverage

`tests/card-api-contract.test.mjs`: 21 tests passed locally and in the API job, including the exact deployment handler, mocked valid member response, inactive/missing relations, optional-program failures, byte limits and error privacy.

`tests/live-api-boundaries.test.mjs`: seven tests passed locally and in the API job. These test the probe harness itself with mocked transport, including refusal of secret keys, fixed-origin requests, bounded plan and failure classification. They are separate from the 23 live probes.

Both suites are included in the standard smoke workflow from commit `0919805a419128f96e2713d95418512ab8d847e4`. Standard smoke run `52195946564`, job `161406409798`, completed successfully: all unit/build/browser steps passed, including the existing store dashboard, owner activation, enrollment, member-card, cashier, platform and deployment suites. Vercel reported build/deployment success for this commit; this is not proof of successful published-page acceptance.

## Published preview blocker - not a pass

The preview job `161406208969` in run `52195910406` failed because the preview root returned HTTP 302 to `https://vercel.com/sso-api`. It did not reach the application privacy-header assertions. Authentication protection was not disabled or bypassed, and assertions were not weakened. The overall live-readonly workflow therefore is not fully green even though its API job succeeded.

Authorized preview access or an approved authenticated acceptance environment is required to complete this gate. The local container also could not resolve the preview/Supabase hosts; GitHub Actions supplied the real-network evidence above. No existing user's browser session or cookies were acquired.

## Remaining limits

These probes establish selected unauthenticated rejection boundaries only. They do not prove a valid user's tenant isolation, successful authenticated transactions, valid member-card retrieval from the deployed handler, real signup, mail delivery, camera/OCR, printing, load tolerance, Safari behavior or complete production readiness. The success contract was tested with mocked data access, not a real customer's token.

The security-advisor read still reports five authenticated SECURITY DEFINER functions and disabled leaked-password protection, plus 18 informational private-table RLS/no-policy findings. No policies were opened to silence warnings, and no Auth settings were changed. Remaining findings require their own reviewed resolution.

Documentation consulted:
- https://supabase.com/changelog.md
- https://supabase.com/docs/guides/functions/auth
- https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable
- https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection

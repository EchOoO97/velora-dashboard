# Deployment isolation and staging preflight

The static build chooses a single backend before it publishes any browser files. An unconfigured Preview is an inert setup page. It does not inherit the production database configuration from repository source.

This is a deployment guard and a read-only preflight. It does not create a Supabase project, apply migrations, send invitations, authenticate a test user, or execute a sale. Authenticated end-to-end acceptance still requires an independently configured staging backend and synthetic records.

## Build modes

| Build environment | Result |
| --- | --- |
| No deployment variables, `VERCEL_ENV=preview`, or `VERCEL_ENV=development`, without staging settings | Blocked setup pages for the eight HTML entry points; no operational controllers or backend connection. |
| A nonproduction environment with a valid complete staging URL/key pair | Compiled application targeting only that staging project. |
| Explicit `VERCEL_ENV=production`, without staging or E2E settings | Existing production backend and application behavior. |
| Unknown environment, partial staging pair, unsafe value, or conflicting production/staging/E2E settings | Build error before either existing output directory is replaced. |

System environment variables must be available to the Vercel build. The build deliberately does not infer production from a missing `VERCEL_ENV`, a deployment hostname, or `VERCEL_PROJECT_PRODUCTION_URL`.

## Staging settings

Set these variables for the **Preview environment only** in the deployment provider. Supply the publishable key for the independent staging project, never a server or service-role key.

| Variable | Meaning |
| --- | --- |
| `VELORA_STAGING_SUPABASE_URL` | Canonical `https://<project-ref>.supabase.co` origin for a nonproduction project. |
| `VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY` | That project's `sb_publishable_...` browser key. |
| `VELORA_STAGING_APP_ORIGIN` | Exact HTTPS staging frontend origin. Optional for an ordinary staging build; required for E2E preflight. |
| `VELORA_E2E` | Set to `1` only for the staging build intended for authenticated acceptance. |
| `VELORA_E2E_EXPECTED_PROJECT_REF` | Required with the E2E flag; must exactly match the staging URL's project reference. |

Both the current production project and production frontend are refused as staging targets. URLs with credentials, a nondefault port, a path, a query, or a fragment are refused. Partial settings do not fall back to production. Error messages should identify the setting to fix without displaying its value.

Keep the URL and publishable key paired from the same staging project's settings. The offline build validates format and known production exclusions; it cannot prove that an opaque publishable key belongs to a particular project.

## Published files and headers

The build produces the same explicit file set and bytes in `public/` and `.vercel/output/static/`. The latter is served through Vercel Build Output API version 3, with environment-specific headers in `.vercel/output/config.json`. Root `vercel.json` selects the build command and sanitized static fallback; it does not retain a conflicting hardcoded production CSP.

Active deployments contain the existing fourteen allowed browser files plus `velora-deployment.json`. Blocked deployments contain only the eight inert HTML entry points plus that manifest. Repository source, SQL, tests, documentation, wallet server code, credentials and environment files remain outside the published artifact. There is no catch-all application rewrite: unknown and private paths must return 404.

The manifest contains only deployment mode, configuration status, project reference, backend origin, declared frontend origin, E2E status and invitation status, with `schemaVersion: 1`. It contains no key or session. It is diagnostic metadata, not a security credential.

Root and `/index.html` receive equivalent policy. Their strict script policy and the owner activation policy retain the existing restrictions, including disabled inline script attributes. Active strict `connect-src` policies name one exact selected backend origin; the platform shell also permits its corresponding WebSocket origin. Staging policy does not retain the production backend or introduce a wildcard. Legacy routes retain their existing base/object/frame restrictions; this change does not claim to have converted their inline code to a strict script policy.

Every published route keeps the existing no-store, no-referrer, no-sniff and framing protections. Blocked pages allow no scripts or backend connections.

## Owner invitations

Staging owner invitations remain disabled, including when a staging frontend origin is configured. The currently deployed invitation function has production-specific CORS and invitation redirects. Replacing browser configuration alone would not configure a safe staging email journey. A separate staging invitation backend, redirect allowlist and delivery test are required before enabling that action.

## Preflight before authenticated acceptance

After building and deploying a staging artifact with the E2E settings above, run:

```sh
node scripts/staging-preflight.mjs https://your-staging-host.example
```

Run it with the same staging environment variables used to build that deployment. The CLI has no default target. It first validates the backend, project reference, explicit E2E opt-in and exact declared frontend origin before making any network request. It then performs only a bounded, credential-free GET of `/velora-deployment.json`, refuses redirects, and compares the public manifest with the expected configuration.

A successful result means the declared staging target passed these setup checks. It does not prove live authentication, tenant authorization, backend schema compatibility, device behavior, or transaction correctness. The manifest is public and can be copied; it is not a substitute for the backend's authentication and access controls. A future authenticated test runner must invoke this preflight before credentials or mutations and retain its own transaction assertions.

The existing `tests/live-api-boundaries.mjs` workflow is a separate, explicitly opted-in, unauthenticated production read-only probe. Its production target is not an E2E fallback.

## Repeatable verification

The [smoke workflow](../.github/workflows/smoke.yml) runs configuration/build/preflight unit checks, compiled-artifact browser checks with intercepted services, and the existing domain browser suites. Its staging project and key are synthetic fixtures; no real backend is contacted. The compiled-artifact suite builds isolated temporary outputs so it cannot replace the dashboard fixture prepared for the other suites.

Use the exact commands and synthetic environment in that workflow to reproduce it locally. Browser checks require Chrome. An ordinary `node scripts/build-static.mjs` without staging settings intentionally produces the blocked artifact.

For a deployed Preview, `node tests/preview-http.mjs` performs only read-only checks against the existing fixed branch-preview hostname. A login wall is an access blocker, not permission to bypass deployment protection. See the release checklist for the authenticated acceptance work that remains.

## Evidence

Verified on **2026-12-28** against code commit [`574ddd14219789853fde5116a79c8d4b9058874f`](https://github.com/EchOoO97/velora-dashboard/commit/574ddd14219789853fde5116a79c8d4b9058874f): [smoke run 52199016194](https://github.com/EchOoO97/velora-dashboard/actions/runs/52199016194), job `161416225461`, completed successfully.

- All **103 unit checks** passed, including 15 bounded preflight cases.
- The actual compiled files passed **28 browser page executions**: eight blocked entry points and six configured consumers, each at 1440 and 390 pixels. Staging owner invitations were refused before confirmation or provider invocation at both viewports.
- Root/index content and effective-header parity, private-file 404s, mirrored output bytes and absence of production configuration were checked against the generated artifacts.
- Every existing browser suite passed, including **33 cashier checks per viewport / 66 executions** and 19 built-dashboard scenarios per viewport. Service, Auth, QR and camera dependencies remained mocked according to each suite's documented scope.
- Vercel reported a successful deployment for that exact code commit. This confirms its build completed; the published HTTP headers remain a separate acceptance check.

The manifest-aware published Preview verifier was also exercised with mocked transport: valid blocked/staging artifacts passed, broadened script policy and private-file exposure failed.

**Published Preview access remains blocked.** [Preview HTTP run 52199374149](https://github.com/EchOoO97/velora-dashboard/actions/runs/52199374149), job `161417364810`, ran verifier commit [`97926ddea421727d236fc07e90c0a7b11b62a6af`](https://github.com/EchOoO97/velora-dashboard/commit/97926ddea421727d236fc07e90c0a7b11b62a6af) on 2026-12-28. Its first manifest request returned **HTTP 302 to `https://vercel.com/sso-api`**. The verifier refused that authentication redirect, and the workflow concluded **failure**, not pass or skip. It did not retrieve the application manifest or verify the live artifact's headers/private-file responses. Vercel separately reported a successful deployment for that verifier/documentation revision.

Authorized access to the protected Preview is required to close published HTTP acceptance. An independent staging backend and the explicit E2E setup are additionally required before authenticated journeys. No deployment-protection bypass, production merge, backend provisioning or authenticated staging journey was performed.

## References

- [Vercel system environment variables](https://vercel.com/docs/environment-variables/system-environment-variables)
- [Vercel Build Output API configuration](https://vercel.com/docs/build-output-api/v3/config)
- [Supabase environment management](https://supabase.com/docs/guides/deployment/managing-environments)

### Manual Actions acceptance

Once the workflow is available on the default branch, configure the GitHub environment `staging` with required reviewers and restrict it to reviewed refs. Set environment variables for `VELORA_STAGING_APP_ORIGIN`, `VELORA_STAGING_SUPABASE_URL` and `VELORA_E2E_EXPECTED_PROJECT_REF`. Store `VELORA_STAGING_SUPABASE_PUBLISHABLE_KEY` as an environment secret. Use the exact independently approved target from the staging build above.

Run **Verify isolated Velora staging** without the account option first. For authenticated acceptance put a fresh short-lived synthetic staging account token in the environment secret `VELORA_STAGING_TEST_ACCESS_TOKEN`, select the account option and remove the token after the run. Never supply service credentials. An origin mismatch, redirect, expired token or protected preview blocks acceptance. Record run URL and SHA. This check does not deploy, migrate or test writes.

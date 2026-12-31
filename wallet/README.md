# Native Wallet integration — staging, not enabled

Velora web cards continue to work without either provider. A native card has its own cashier-only scan credential. The private RPC `prepare_native_wallet_card` accepts an active web token and returns minimal branding/points/stamps data; `resolve_native_wallet_scan` checks the active merchant, staff membership, customer, card and web-token generation. Old QR credentials fail after disable or reissue.

## Google Wallet
- Create a Google Wallet issuer account in the Business Console, authorize a Google Cloud service account and create an approved GenericClass. Request publishing access before going live.
- Supply issuer ID, class ID and service-account credential in server secrets, not in browser code or repository. `google-wallet-issuer.mjs` is a server-only draft client with REST upsert and signed save-link generation.
- Before exposing an endpoint: add bounded request validation, abuse throttling, active card authorization, fixed origin configuration, integration tests with real demo issuer, and a durable synchronization/revocation worker. Existing provider objects must be updated on sale, redemption, cancellation, adjustments, mode changes, branding changes and disable/reissue. Do not enable issuance until sync and revocation have been tested.

## Apple Wallet
- Offline packaging is implemented in apple-package.mjs for a private Linux worker with OpenSSL and zip. Use only pinned, operator-provisioned certificates and trusted, preprocessed PNG assets. The test uses a disposable fake CA and placeholder icons. No Apple trust, pass delivery or device acceptance is implied.
- Register a Pass Type ID in an Apple Developer account and create the matching Pass Type ID certificate. Keep its private key and Apple intermediate certificate in protected server secrets.
- `native-pass-model.mjs` generates the source pass JSON and image references only, not an installable .pkpass. Production still needs safe artwork processing and approved signing assets.
- Implement authenticated pass registration, update retrieval, unregister and APNs notification endpoints; test on actual iOS devices. Stable serials and separate Apple web-service authentication tokens are required.
- Do not expose an unsigned pass or a misleading Add to Wallet button.

Official references:
- https://developer.apple.com/documentation/walletpasses/building-a-pass
- https://developer.apple.com/documentation/walletpasses/adding-a-web-service-to-update-passes
- https://developers.google.com/wallet/generic/web
- https://developers.google.com/wallet/reference/rest/v1/genericobject

No external account was created, no keys were requested or stored, and no real native pass was issued. Provider presentation is constrained by its native layout. No customer personal details are included in the draft provider models.

## Synchronization groundwork
- `issuance_id` is a new random identity for each web-card generation; old provider identities must never receive the replacement scan token.
- Register only authorized issued passes with `register_wallet_sync`. Service-only polling snapshots detect changed balances, stamps, mode, branding and active state. `claim_wallet_sync` leases work for five minutes; `finish_wallet_sync` records digest and retry backoff. No provider calls occur inside database transactions.
- `sync-worker.mjs` is a draft runner and `syncGoogleWallet` supports refresh and deactivation. Configure provider HTTP deadlines shorter than the lease; reconcile provider state after timeouts. For Apple, the adapter must trigger APNs and the authenticated pass update service. No cron or worker deployment is enabled. Load testing, external error handling, signed pass issuance and real device tests remain required.

## Private delivery boundary (disabled)
After authorization and abuse limits, deliverWalletCard prepares an issuance, reloads active state, registers synchronization before calling a trusted issuer, and rechecks the generation before returning. The provider callback must use validated server configuration and return either the result of issueGoogleWallet or the signed package from packageApplePass. Output shape checks are not verification of signatures. Interrupted writes need reconciliation. Google requests reject redirects and have per-request deadlines.

For Apple updates the worker requires a protected per-issuance record with serial, passTypeIdentifier and stable independent authenticationToken plus a configured HTTPS webServiceURL. A minimal inactive snapshot generates a voided update with no QR. The database record store, authenticated device routes, APNs and deployment remain pending. Never expose these helpers directly or use a test CA for customers.

## Offline update checks

Run `node --test wallet/native-wallet.test.mjs` on Linux with Node 22+, OpenSSL, zip and unzip. All provider traffic is simulated.

- `authorizeApplePass` checks the ApplePass header and exact pass type and serial for a single-pass operation. Resolve the trusted record server-side, retain it for voided updates, and rate-limit requests. Device registration storage and HTTP routes remain pending.
- `appleRefreshHint` prepares an empty payload for a matching, active registration. A voided pass still needs a refresh. `applePushOutcome` classifies simulated APNs responses. Acceptance does not confirm the device fetched a pass. Only retire the matching registration version after checking the APNs timestamp against the registration time in milliseconds. Use bounded backoff for retries and review persistent failures. No APNs transport is installed.
- The sync runner checks the provider and lease metadata before dispatch and strips inactive snapshots down to issuance ID and status. Google updates and deactivation check both the expected object ID and class before mutation.

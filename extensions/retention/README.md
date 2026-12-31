# Return visits

Run `node scripts/export-retention-demo.mjs > VELORA-Return.html` from the repository root. The resulting file is self-contained. Use `node --test tests/retention.test.mjs` and `node tests/retention-browser.mjs` with CHROME_BIN set to a local Chrome executable.

The merchant dashboard saves a return_visit draft in notification_drafts through existing manager RLS. Use 1–365 days and a Cairo send time in [09:00,21:00). The store-analytics action return_visit accepts store_id and interval_days only alongside the action. The Edge handler supplies the verified actor. The SQL function returns aggregate active customer counts for due, recent, no_visit and returning. The last group overlaps the first two. The last qualifying Cairo calendar day resets the clock. Exclude pending, cancelled, future and source-voided sales, reversed stamps, and stamps already represented by a sale. The SQL snapshot is for a fresh install. Existing databases need separate constraint migration and permission review.

A due count is not a list of people available for marketing. Neither the dashboard nor SQL dispatches a communication. The separate offline simulator exercises consent and deduplication using synthetic inputs only. It has no storage or network adapter. Every proposal requires a matching tenant, active store, active member and opt-in at preview and final evaluation. One instance suppresses duplicates per member and visit day. Reset or reload clears it.

Do not connect this simulator to a sender. Real sending needs verified channel-specific consent with revocation, lawful contact and quiet hours, retry-safe persistent outbox keys, revalidation against committed activity at dispatch, provider approval and device verification.

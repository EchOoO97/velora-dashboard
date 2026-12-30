# Receipt verification for POS integrations

For a clean isolated install, platform_create_store enables require_verified_receipts. Existing stores and direct inserts default to legacy behavior. Explicitly onboard every existing store before relying on source verification. A normal number on its own cannot prove origin. Never infer the store from an image.

Use a protected backend connection dedicated to a trusted POS. Map its authenticated account to a fixed Velora store. After independently confirming payment, call velora_private.issue_paid_receipt with the mapped UUID, a stable store-wide invoice ID and the paid total. If the invoice number resets daily or per terminal, include the date and terminal in the stable ID. Use parameter binding. Only a trusted integration database role should be provisioned for this operation, never the till or customer. The invoker needs the appropriate private table and function permissions. No external role, API or provider is provisioned here.

Print the returned VL- code on its own line. The cashier reviews the amount and membership. Hybrid allows a separately confirmed stamp for the same member. Reprinting must reuse the same ID. A cancellation must set voided_at through the trusted feed and reconcile any existing awards separately. Protect the code like a one-use voucher, since first use does not prove who bought the item.

Before moving a hosted database, review a separate migration, backfill and reconciliation procedure. This patch is for clean installs. Do not run the export over existing data. Check printed code OCR on actual devices before rollout. On failure, enter the full verification code manually. No manual receipt exemption for verified stores.

Source invoice IDs normalize Arabic and Persian decimal digits to ASCII, trim outer whitespace and uppercase before issuance. For existing installations, review collisions before migrating; this is a clean-install change, not a hosted migration.

All VL- references now require matching active paid receipt scope even when used for cashback spending. Ordinary standalone cashback references remain supported. The source void blocks new accrual; a store manager must explicitly reverse an eligible existing sale. Linked stamps, used credit or other dependent rewards require reconciliation; no automatic negative balances or silent reversals have been added.

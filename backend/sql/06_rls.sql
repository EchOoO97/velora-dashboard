-- Row-level security state. Apply policies and grants after this file.

ALTER TABLE "public"."customers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."loyalty_programs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."points_ledger" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."redemptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."rewards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."store_branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."store_cashier_branches" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."store_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."stores" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."subscription_plans" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."subscriptions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."transactions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."wallet_cards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."abandoned_sale_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."card_actions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."card_branding" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."card_recovery_codes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."card_recovery_history" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."cashback_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."cashback_programs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."native_wallet_cards" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."points_adjustment_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."referral_codes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."referral_programs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."referrals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."registration_buckets" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."sale_cancellations" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."sale_requests" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."stamp_events" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."stamp_programs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."tier_programs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "velora_private"."wallet_sync_registry" ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.notification_drafts ENABLE ROW LEVEL SECURITY;

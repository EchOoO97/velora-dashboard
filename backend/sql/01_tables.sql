-- VELORA SQL snapshot: 2026-12-28
-- SCHEMA ONLY: no customers, tokens, transactions, passwords, account data, or credentials.
-- This is an extracted structural snapshot, NOT a verified fresh-install migration.
-- Apply against a fresh Supabase environment with its standard auth/storage schemas present;
-- subsequent files add functions, constraints, indexes, RLS, triggers and grants.
BEGIN;
CREATE SCHEMA IF NOT EXISTS velora_private;

CREATE TABLE IF NOT EXISTS "public"."customers" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "full_name" text NOT NULL,
  "phone" text NOT NULL,
  "email" text,
  "birthday" date,
  "points_balance" bigint DEFAULT 0 NOT NULL,
  "status" text DEFAULT 'active'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "public"."loyalty_programs" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "name" text NOT NULL,
  "points_per_currency" numeric(10,2) DEFAULT 0.1 NOT NULL,
  "currency" text DEFAULT 'EGP'::text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "public"."points_ledger" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "transaction_id" uuid,
  "points_change" bigint NOT NULL,
  "reason" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "public"."profiles" (
  "id" uuid NOT NULL,
  "full_name" text,
  "email" text,
  "platform_role" text DEFAULT 'user'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "public"."redemptions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "assigned_branch_id" uuid,
  "store_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "reward_id" uuid NOT NULL,
  "points_spent" bigint NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "request_id" uuid,
  "requested_by" uuid
);

CREATE TABLE IF NOT EXISTS "public"."rewards" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "name" text NOT NULL,
  "description" text,
  "points_required" bigint NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "public"."store_branches" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "address" text DEFAULT ''::text NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."store_cashier_branches" (
  "store_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "branch_id" uuid NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."store_members" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "role" text DEFAULT 'cashier'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "status" text DEFAULT 'active'::text NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."stores" (
  "require_verified_receipts" boolean NOT NULL DEFAULT false,
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "name" text NOT NULL,
  "slug" text NOT NULL,
  "logo_url" text,
  "phone" text,
  "email" text,
  "address" text,
  "status" text DEFAULT 'active'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now()
);

CREATE TABLE IF NOT EXISTS "public"."subscription_plans" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "code" text NOT NULL,
  "name" text NOT NULL,
  "description" text DEFAULT ''::text NOT NULL,
  "price" numeric(12,2) NOT NULL,
  "currency" text NOT NULL,
  "billing_period" text NOT NULL,
  "is_active" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "public"."subscriptions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "plan_name" text DEFAULT 'starter'::text NOT NULL,
  "status" text DEFAULT 'trial'::text NOT NULL,
  "starts_at" timestamp with time zone DEFAULT now(),
  "ends_at" timestamp with time zone,
  "plan_id" uuid,
  "agreed_price" numeric(12,2),
  "agreed_currency" text,
  "billing_period" text
);

CREATE TABLE IF NOT EXISTS "public"."transactions" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "amount" numeric(12,2) NOT NULL,
  "points_earned" bigint DEFAULT 0 NOT NULL,
  "reference_number" text,
  "status" text DEFAULT 'completed'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "branch_id" uuid
);

CREATE TABLE IF NOT EXISTS "public"."wallet_cards" (
  "card_version" integer DEFAULT 1 NOT NULL CHECK (card_version>0),
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "serial_number" text NOT NULL,
  "wallet_type" text NOT NULL,
  "status" text DEFAULT 'active'::text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now(),
  "public_token" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."abandoned_sale_requests" (
  "store_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."card_actions" (
  "expected_version" integer NOT NULL CHECK (expected_version>0),
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "card_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "action" text NOT NULL,
  "reason" text NOT NULL,
  "token_hash" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."card_branding" (
  "store_id" uuid NOT NULL,
  "program_title" text DEFAULT ''::text NOT NULL,
  "logo_url" text DEFAULT ''::text NOT NULL,
  "cover_url" text DEFAULT ''::text NOT NULL,
  "background_color" text DEFAULT '#18382F'::text NOT NULL,
  "text_color" text DEFAULT '#FFFFFF'::text NOT NULL,
  "accent_color" text DEFAULT '#E8BD71'::text NOT NULL,
  "reward_text" text DEFAULT ''::text NOT NULL,
  "layout" text DEFAULT 'classic'::text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "points_value_egp_per_point" numeric(12,6),
  "stamp_mark" text DEFAULT 'check'::text NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."card_recovery_codes" (
  "card_id" uuid NOT NULL,
  "code_hash" text NOT NULL,
  "web_token_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."card_recovery_history" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "card_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."cashback_events" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "assigned_branch_id" uuid,
  "store_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "transaction_id" uuid,
  "request_id" uuid,
  "actor_id" uuid,
  "delta" numeric(14,2) NOT NULL,
  "kind" text NOT NULL,
  "reference_number" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reversal_reason" text CHECK (reversal_reason IS NULL OR length(btrim(reversal_reason)) BETWEEN 3 AND 200),
  "reverses_event_id" uuid
);

CREATE TABLE IF NOT EXISTS "velora_private"."cashback_programs" (
  "store_id" uuid NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "rate" numeric(5,2) NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."native_wallet_cards" (
  "card_id" uuid NOT NULL,
  "scan_token" text NOT NULL,
  "web_token_hash" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "issuance_id" uuid DEFAULT gen_random_uuid() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."points_adjustment_requests" (
  "store_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "state" text NOT NULL,
  "customer_id" uuid,
  "points" integer,
  "reason" text,
  "balance_after" bigint,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."referral_codes" (
  "store_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "code" text NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."referral_programs" (
  "store_id" uuid NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "bonus_points" integer NOT NULL,
  "min_purchase" numeric(12,2) NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."referrals" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "referrer_id" uuid NOT NULL,
  "referred_id" uuid NOT NULL,
  "bonus_points" integer NOT NULL,
  "min_purchase" numeric(12,2) NOT NULL,
  "status" text DEFAULT 'pending'::text NOT NULL,
  "approved_transaction_id" uuid,
  "reviewed_by" uuid,
  "reviewed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."registration_buckets" (
  "store_id" uuid NOT NULL,
  "bucket_key" text NOT NULL,
  "window_start" timestamp with time zone NOT NULL,
  "attempts" integer NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."sale_cancellations" (
  "transaction_id" uuid NOT NULL,
  "store_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "reason" text NOT NULL,
  "points_reversed" bigint NOT NULL,
  "cashback_reversed" numeric(14,2) NOT NULL,
  "stamps_reversed" integer DEFAULT 0 NOT NULL,
  "cashback_refunded" numeric(14,2) DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."sale_requests" (
  "store_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "transaction_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "branch_id" uuid,
  "amount" numeric(12,2) NOT NULL,
  "reference_number" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."stamp_events" (
  "id" uuid DEFAULT gen_random_uuid() NOT NULL,
  "assigned_branch_id" uuid,
  "store_id" uuid NOT NULL,
  "customer_id" uuid NOT NULL,
  "actor_id" uuid NOT NULL,
  "request_id" uuid NOT NULL,
  "event_type" text NOT NULL,
  "delta" integer NOT NULL,
  "reference_number" text,
  "reward_name" text,
  "reversal_reason" text CHECK (reversal_reason IS NULL OR length(btrim(reversal_reason)) BETWEEN 3 AND 200),
  "reverses_event_id" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."stamp_programs" (
  "store_id" uuid NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "stamps_required" integer NOT NULL,
  "reward_name" text NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."tier_programs" (
  "store_id" uuid NOT NULL,
  "enabled" boolean DEFAULT false NOT NULL,
  "silver_threshold" numeric(14,2) NOT NULL,
  "gold_threshold" numeric(14,2) NOT NULL,
  "vip_threshold" numeric(14,2) NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "velora_private"."wallet_sync_registry" (
  "issuance_id" uuid NOT NULL,
  "provider" text NOT NULL,
  "card_id" uuid NOT NULL,
  "last_digest" text,
  "lease_id" uuid,
  "lease_until" timestamp with time zone,
  "attempts" integer DEFAULT 0 NOT NULL,
  "next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
  "last_success_at" timestamp with time zone
);

-- Content and trigger intent only. No recipients, locations, credentials or dispatch state.
CREATE TABLE IF NOT EXISTS public.notification_drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 store_id uuid NOT NULL,
 revision uuid NOT NULL DEFAULT gen_random_uuid(),
 created_at timestamptz NOT NULL DEFAULT now(),
 title text NOT NULL CHECK (char_length(btrim(title)) >= 1 AND char_length(btrim(title)) <= 60 AND title ~ '[^[:space:]]'),
 message text NOT NULL CHECK (char_length(btrim(message)) >= 1 AND char_length(btrim(message)) <= 240 AND message ~ '[^[:space:]]'),
 mode text NOT NULL CHECK (mode IN ('periodic','nearby','hybrid','return_visit')),
 branch_id uuid,
 radius_m integer CHECK (radius_m BETWEEN 50 AND 5000),
 interval_days integer CHECK (interval_days BETWEEN 1 AND 365),
 send_time time CHECK (send_time < time '24:00' AND extract(second FROM send_time)=0),
 CHECK ((mode='periodic' AND branch_id IS NULL AND radius_m IS NULL AND interval_days IS NOT NULL AND send_time IS NOT NULL)
     OR (mode='return_visit' AND branch_id IS NULL AND radius_m IS NULL AND interval_days IS NOT NULL
         AND send_time IS NOT NULL AND send_time>=time '09:00' AND send_time<time '21:00')
     OR (mode='nearby' AND branch_id IS NOT NULL AND radius_m IS NOT NULL AND interval_days IS NULL AND send_time IS NULL)
     OR (mode='hybrid' AND branch_id IS NOT NULL AND radius_m IS NOT NULL AND interval_days IS NOT NULL AND send_time IS NULL))
);
-- Trusted POS feed only. Never populate from the browser, member QR or receipt OCR.
CREATE TABLE IF NOT EXISTS velora_private.issued_receipts (
 verification_code text PRIMARY KEY DEFAULT ('VL-' || upper(replace(gen_random_uuid()::text,'-',''))),
 store_id uuid NOT NULL,
 source_invoice_id text NOT NULL CHECK (length(source_invoice_id) >= 1 AND length(source_invoice_id) <= 120 AND source_invoice_id=upper(btrim(source_invoice_id))),
 amount numeric NOT NULL CHECK (amount>0 AND amount<=100000000 AND amount=round(amount,2)),
 issued_at timestamptz NOT NULL DEFAULT now(),
 voided_at timestamptz,
 UNIQUE(store_id,source_invoice_id),
 CHECK (verification_code ~ '^VL-[A-F0-9]{32}$')
);
ALTER TABLE velora_private.issued_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON velora_private.issued_receipts FROM PUBLIC,anon,authenticated,service_role;
-- FOR SHARE needs update privilege on at least one column.
GRANT SELECT,UPDATE(voided_at) ON velora_private.issued_receipts TO service_role;
COMMIT;

-- Non-constraint indexes. Primary and unique indexes are supplied by 03_constraints.sql.

CREATE INDEX idx_customers_store ON public.customers USING btree (store_id);
-- Match the per-phone registration bucket and referral checks, even on concurrent signups.
-- The Edge handler normalizes spacing, punctuation and Arabic/Persian digits before insert.
CREATE UNIQUE INDEX customers_store_phone_digits_uidx ON public.customers (store_id, ltrim(phone,'+'));
CREATE INDEX velora_customers_store_created ON public.customers USING btree (store_id, created_at);
CREATE UNIQUE INDEX loyalty_programs_one_active_per_store_uidx ON public.loyalty_programs USING btree (store_id) WHERE is_active;
CREATE INDEX idx_points_customer ON public.points_ledger USING btree (customer_id, created_at DESC);
CREATE INDEX idx_redemptions_customer ON public.redemptions USING btree (customer_id);
CREATE UNIQUE INDEX redemptions_store_request_uidx ON public.redemptions USING btree (store_id, request_id) WHERE (request_id IS NOT NULL);
CREATE INDEX velora_redemptions_store_created ON public.redemptions USING btree (store_id, created_at);
CREATE INDEX idx_rewards_store ON public.rewards USING btree (store_id);
CREATE INDEX idx_store_members_user ON public.store_members USING btree (user_id);
CREATE INDEX idx_transactions_customer ON public.transactions USING btree (customer_id);
CREATE INDEX idx_transactions_store_date ON public.transactions USING btree (store_id, created_at DESC);
CREATE INDEX transactions_branch_store_idx ON public.transactions USING btree (store_id, branch_id);
CREATE INDEX transactions_customer_completed_spend_idx ON public.transactions USING btree (store_id, customer_id) INCLUDE (amount) WHERE (status = 'completed'::text);
CREATE UNIQUE INDEX transactions_store_normalized_reference_uidx ON public.transactions USING btree (store_id, upper(btrim(reference_number))) WHERE (reference_number IS NOT NULL);
CREATE INDEX velora_transactions_store_created ON public.transactions USING btree (store_id, created_at);
CREATE INDEX idx_wallet_customer ON public.wallet_cards USING btree (customer_id);
CREATE UNIQUE INDEX wallet_cards_public_token_key ON public.wallet_cards USING btree (public_token);
CREATE UNIQUE INDEX wallet_cards_public_token_uidx ON public.wallet_cards USING btree (public_token);
CREATE INDEX cashback_customer_idx ON velora_private.cashback_events USING btree (store_id, customer_id);
CREATE UNIQUE INDEX cashback_spend_reference_uidx ON velora_private.cashback_events USING btree (store_id, reference_number) WHERE (kind = 'spend'::text);
CREATE INDEX referrals_store_created_idx ON velora_private.referrals USING btree (store_id, created_at DESC);
CREATE INDEX registration_buckets_expiry_idx ON velora_private.registration_buckets USING btree (window_start);
CREATE INDEX stamp_event_customer_idx ON velora_private.stamp_events USING btree (store_id, customer_id, created_at DESC);
CREATE UNIQUE INDEX stamp_event_store_ref_uidx ON velora_private.stamp_events USING btree (store_id, reference_number) WHERE (event_type = 'earn'::text);
CREATE INDEX wallet_sync_due_idx ON velora_private.wallet_sync_registry USING btree (provider, next_attempt_at, issuance_id);

CREATE INDEX notification_drafts_store_created ON public.notification_drafts(store_id,created_at DESC,id);

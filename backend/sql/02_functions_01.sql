-- VELORA PostgreSQL function definitions; schema only, no data or credentials.
-- Generated from current deployed app database on 2026-12-28.
-- Apply AFTER creating app tables and before triggers/security; may require manual dependency ordering.

-- public.require_pos_access(p_store_id uuid, p_actor_id uuid, p_lock boolean)
CREATE OR REPLACE FUNCTION public.require_pos_access(p_store_id uuid, p_actor_id uuid, p_lock boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE actor_role text; location_id uuid; merchant_name text;
BEGIN
 -- Only service-side callers supply an Auth-verified actor. Write paths hold
 -- the same membership row as set_cashier_branch, then the active branch.
 IF p_lock THEN
  PERFORM 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id
   WHERE m.store_id=p_store_id AND m.user_id=p_actor_id FOR SHARE OF m,s;
 END IF;
 SELECT m.role,s.name INTO actor_role,merchant_name
 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id
 WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active'
   AND s.status='active' AND m.role IN ('owner','admin','cashier');
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF actor_role='cashier' THEN
  SELECT branch_id INTO location_id FROM public.store_cashier_branches
   WHERE store_id=p_store_id AND user_id=p_actor_id;
  IF location_id IS NOT NULL THEN
   IF p_lock THEN
    PERFORM 1 FROM public.store_branches WHERE store_id=p_store_id AND id=location_id AND is_active FOR SHARE;
   ELSE
    PERFORM 1 FROM public.store_branches WHERE store_id=p_store_id AND id=location_id AND is_active;
   END IF;
   IF NOT FOUND THEN RAISE EXCEPTION 'Access denied: branch unavailable' USING ERRCODE='42501'; END IF;
  END IF;
 END IF;
 RETURN jsonb_build_object('role',actor_role,'store_name',merchant_name,'assigned_branch_id',location_id);
END; $function$
;

-- public.adjust_customer_points(p_store_id uuid, p_customer_id uuid, p_points integer, p_reason text, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.adjust_customer_points(p_store_id uuid, p_customer_id uuid, p_points integer, p_reason text, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_balance bigint;
BEGIN
  IF p_points IS NULL OR p_points = 0 THEN
    RAISE EXCEPTION 'Points cannot be zero';
  END IF;

  IF p_reason IS NULL OR length(trim(p_reason)) < 3 THEN
    RAISE EXCEPTION 'A valid reason is required';
  END IF;

  -- المالك أو المدير فقط، بشرط أن تكون العضوية نشطة
  IF NOT EXISTS (
    SELECT 1
    FROM public.store_members sm
    WHERE sm.store_id = p_store_id
      AND sm.user_id = p_actor_id
      AND sm.role IN ('owner', 'admin')
      AND sm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Access denied: inactive or unauthorized membership';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id=p_store_id AND status='active') THEN
    RAISE EXCEPTION 'Store not found or inactive';
  END IF;

  UPDATE public.customers
  SET points_balance = points_balance + p_points
  WHERE id = p_customer_id
    AND store_id = p_store_id
    AND status = 'active'
    AND points_balance::numeric + p_points BETWEEN 0 AND 9223372036854775807
  RETURNING points_balance INTO v_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found, inactive, or insufficient points';
  END IF;

  INSERT INTO public.points_ledger (
    store_id,
    customer_id,
    points_change,
    reason
  )
  VALUES (
    p_store_id,
    p_customer_id,
    p_points,
    trim(p_reason)
  );

  RETURN jsonb_build_object(
    'success', true,
    'new_balance', v_balance
  );
END;
$function$
;

-- public.approve_invoice_and_award_points(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_invoice_number text)
CREATE OR REPLACE FUNCTION public.approve_invoice_and_award_points(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_invoice_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE v_actor uuid; v_result jsonb; v_message text;
BEGIN
 v_actor:=(SELECT auth.uid());
 IF v_actor IS NULL THEN RETURN jsonb_build_object('success',false,'message','يجب تسجيل الدخول أولاً'); END IF;
 BEGIN
  v_result:=public.record_sale_transaction(p_store_id,p_customer_id,p_amount,p_invoice_number,v_actor);
  RETURN jsonb_build_object('success',true,'message','تم اعتماد الفاتورة وإضافة النقاط','transaction_id',v_result->'transaction_id','points_added',v_result->'points_earned','new_balance',v_result->'new_balance');
 EXCEPTION
 WHEN unique_violation THEN RETURN jsonb_build_object('success',false,'message','رقم الفاتورة مسجل بالفعل، لا يمكن تكرارها');
 WHEN insufficient_privilege THEN RETURN jsonb_build_object('success',false,'message','ليس لديك صلاحية لاعتماد الفواتير');
 WHEN raise_exception THEN
  v_message:=CASE WHEN SQLERRM LIKE 'Access denied%' THEN 'ليس لديك صلاحية لاعتماد الفواتير'
   WHEN SQLERRM LIKE 'Store is inactive%' THEN 'المتجر غير نشط أو غير موجود'
   WHEN SQLERRM LIKE 'Customer not found%' THEN 'العميل غير موجود أو غير نشط'
   WHEN SQLERRM LIKE 'Invalid invoice amount%' THEN 'قيمة الفاتورة غير صحيحة'
   WHEN SQLERRM LIKE 'Valid invoice number%' THEN 'رقم الفاتورة غير صحيح'
   WHEN SQLERRM LIKE 'No active loyalty%' THEN 'لا يوجد برنامج نقاط صالح ونشط'
   WHEN SQLERRM LIKE 'Points balance exceeds%' THEN 'رصيد النقاط يتجاوز الحد المسموح'
   ELSE 'تعذر تسجيل الفاتورة' END;
  RETURN jsonb_build_object('success',false,'message',v_message);
 END;
END; $function$
;

-- public.cancel_redemption(p_store_id uuid, p_redemption_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.cancel_redemption(p_store_id uuid, p_redemption_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_redemption record;
  access_ctx jsonb;
  v_new_balance bigint;
BEGIN
  access_ctx:=public.require_pos_access(p_store_id,p_actor_id,true);

  SELECT r.id, r.customer_id, r.points_spent, r.status
  INTO v_redemption
  FROM public.redemptions r
  WHERE r.id = p_redemption_id
    AND r.store_id = p_store_id
    AND (access_ctx->>'role'<>'cashier' OR
      (r.requested_by=p_actor_id AND r.assigned_branch_id IS NOT DISTINCT FROM (access_ctx->>'assigned_branch_id')::uuid))
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Redemption not found';
  END IF;

  IF v_redemption.status <> 'completed' THEN
    RAISE EXCEPTION 'Only completed redemptions can be cancelled';
  END IF;

  UPDATE public.customers
  SET points_balance = points_balance + v_redemption.points_spent
  WHERE id = v_redemption.customer_id
    AND store_id = p_store_id
  RETURNING points_balance INTO v_new_balance;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found';
  END IF;

  UPDATE public.redemptions
  SET status = 'cancelled'
  WHERE id = p_redemption_id
    AND store_id = p_store_id;

  INSERT INTO public.points_ledger (
    store_id,
    customer_id,
    points_change,
    reason
  )
  VALUES (
    p_store_id,
    v_redemption.customer_id,
    v_redemption.points_spent,
    'Refund for cancelled redemption'
  );

  RETURN jsonb_build_object(
    'success', true,
    'redemption_id', p_redemption_id,
    'points_refunded', v_redemption.points_spent,
    'new_balance', v_new_balance
  );
END;
$function$
;

-- public.cancel_sale_transaction(p_store_id uuid, p_actor_id uuid, p_transaction_id uuid, p_reason text)
CREATE OR REPLACE FUNCTION public.cancel_sale_transaction(p_store_id uuid, p_actor_id uuid, p_transaction_id uuid, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE t public.transactions%ROWTYPE; c public.customers%ROWTYPE; old_cancel velora_private.sale_cancellations%ROWTYPE; credit velora_private.cashback_events%ROWTYPE; credit_amount numeric:=0; credit_balance numeric; linked_stamp velora_private.stamp_events%ROWTYPE; linked_spend velora_private.cashback_events%ROWTYPE; stamp_balance bigint; stamp_reversed integer:=0; spend_refund numeric:=0;
BEGIN
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'Cancellation reason required' USING ERRCODE='22023';END IF;
 IF coalesce(public.require_pos_access(p_store_id,p_actor_id,true)->>'role','') NOT IN ('owner','admin') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 SELECT * INTO t FROM public.transactions WHERE id=p_transaction_id AND store_id=p_store_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Transaction not found' USING ERRCODE='P0002';END IF;
 SELECT * INTO c FROM public.customers WHERE id=t.customer_id AND store_id=p_store_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found' USING ERRCODE='P0002';END IF;
 SELECT * INTO t FROM public.transactions WHERE id=p_transaction_id AND store_id=p_store_id FOR UPDATE;
 SELECT * INTO old_cancel FROM velora_private.sale_cancellations WHERE transaction_id=t.id;
 IF FOUND THEN RETURN jsonb_build_object('success',true,'replayed',true,'points_reversed',old_cancel.points_reversed,'cashback_reversed',old_cancel.cashback_reversed,'stamps_reversed',old_cancel.stamps_reversed,'cashback_refunded',old_cancel.cashback_refunded);END IF;
 IF t.status<>'completed' THEN RAISE EXCEPTION 'Only completed sales can be cancelled' USING ERRCODE='22023';END IF;
 -- Serialize manager cancellation with new claims for this receipt. Do not allow
 -- a manager to reverse a trusted paid sale until its source has confirmed void.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store_id::text||':receipt:'||upper(btrim(t.reference_number)),0));
 IF t.reference_number LIKE 'VL-%' AND NOT EXISTS(SELECT 1 FROM velora_private.issued_receipts
  WHERE store_id=p_store_id AND verification_code=t.reference_number AND voided_at IS NOT NULL FOR SHARE) THEN
  RAISE EXCEPTION 'Trusted receipt must be voided by its source before cancellation' USING ERRCODE='22023';
 END IF;
 -- Only source-confirmed trusted receipts qualify for linked reversal.
 SELECT * INTO linked_stamp FROM velora_private.stamp_events WHERE store_id=p_store_id AND event_type='earn' AND reference_number=upper(btrim(t.reference_number));
 SELECT * INTO linked_spend FROM velora_private.cashback_events WHERE store_id=p_store_id AND kind='spend' AND reference_number=upper(btrim(t.reference_number));
 IF linked_stamp.id IS NOT NULL THEN
  IF t.reference_number NOT LIKE 'VL-%' OR linked_stamp.customer_id<>t.customer_id THEN RAISE EXCEPTION 'Linked stamp requires manual reconciliation' USING ERRCODE='22023';END IF;
  SELECT coalesce(sum(delta),0) INTO stamp_balance FROM velora_private.stamp_events WHERE store_id=p_store_id AND customer_id=t.customer_id;
  IF stamp_balance<1 THEN RAISE EXCEPTION 'Insufficient stamps to reverse sale' USING ERRCODE='22023';END IF;
  stamp_reversed:=1;
 END IF;
 IF linked_spend.id IS NOT NULL THEN
  IF t.reference_number NOT LIKE 'VL-%' OR linked_spend.customer_id<>t.customer_id THEN RAISE EXCEPTION 'Linked discount requires manual reconciliation' USING ERRCODE='22023';END IF;
  spend_refund:=-linked_spend.delta;
 END IF;
 IF EXISTS(SELECT 1 FROM velora_private.referrals WHERE store_id=p_store_id AND approved_transaction_id=t.id AND status='approved') THEN RAISE EXCEPTION 'Approved referral requires manual reconciliation' USING ERRCODE='22023';END IF;
 IF c.points_balance<t.points_earned THEN RAISE EXCEPTION 'Insufficient points to reverse sale' USING ERRCODE='22023';END IF;
 SELECT * INTO credit FROM velora_private.cashback_events WHERE transaction_id=t.id AND store_id=p_store_id AND customer_id=t.customer_id AND kind='earn';
 IF FOUND THEN
 credit_amount:=credit.delta;
 SELECT coalesce(sum(delta),0) INTO credit_balance FROM velora_private.cashback_events WHERE store_id=p_store_id AND customer_id=t.customer_id;
 IF credit_balance+spend_refund<credit_amount THEN RAISE EXCEPTION 'Insufficient cashback to reverse sale' USING ERRCODE='22023';END IF;
 INSERT INTO velora_private.cashback_events(store_id,customer_id,actor_id,delta,kind,reference_number,reverses_event_id) VALUES(p_store_id,t.customer_id,p_actor_id,-credit_amount,'reverse_earn',t.reference_number,credit.id);
 END IF;
 IF stamp_reversed=1 THEN
  INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number,assigned_branch_id,reverses_event_id)
  VALUES(p_store_id,t.customer_id,p_actor_id,gen_random_uuid(),'reverse_earn',-1,t.reference_number,linked_stamp.assigned_branch_id,linked_stamp.id);
 END IF;
 IF spend_refund>0 THEN
  INSERT INTO velora_private.cashback_events(store_id,customer_id,actor_id,delta,kind,reference_number,assigned_branch_id,reverses_event_id)
  VALUES(p_store_id,t.customer_id,p_actor_id,spend_refund,'reverse_spend',t.reference_number,linked_spend.assigned_branch_id,linked_spend.id);
 END IF;
 IF t.points_earned>0 THEN
 UPDATE public.customers SET points_balance=points_balance-t.points_earned WHERE id=t.customer_id AND store_id=p_store_id;
 INSERT INTO public.points_ledger(store_id,customer_id,transaction_id,points_change,reason) VALUES(p_store_id,t.customer_id,t.id,-t.points_earned,'Sale cancellation: '||btrim(p_reason));
 END IF;
 UPDATE public.transactions SET status='cancelled' WHERE id=t.id AND store_id=p_store_id;
 INSERT INTO velora_private.sale_cancellations(transaction_id,store_id,customer_id,actor_id,reason,points_reversed,cashback_reversed,stamps_reversed,cashback_refunded) VALUES(t.id,p_store_id,t.customer_id,p_actor_id,btrim(p_reason),t.points_earned,credit_amount,stamp_reversed,spend_refund);
 RETURN jsonb_build_object('success',true,'replayed',false,'points_reversed',t.points_earned,'cashback_reversed',credit_amount,'stamps_reversed',stamp_reversed,'cashback_refunded',spend_refund);
END; $function$
;

-- public.check_registration_limit(p_store_slug text, p_phone text)
CREATE OR REPLACE FUNCTION public.check_registration_limit(p_store_slug text, p_phone text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_store uuid; v_window timestamptz; v_phone_key text; v_count integer; v_retry integer;
BEGIN
 IF p_phone IS NULL OR p_phone !~ '^\+?[0-9]{8,15}$' OR p_store_slug IS NULL OR length(p_store_slug)>100 THEN
   RETURN jsonb_build_object('allowed',false,'reason','invalid');
 END IF;
 SELECT id INTO v_store FROM public.stores WHERE slug=p_store_slug AND status='active';
 IF NOT FOUND THEN RETURN jsonb_build_object('allowed',false,'reason','store_not_found'); END IF;
 v_window:=date_bin(interval '10 minutes',clock_timestamp(),'2000-01-01 00:00:00+00'::timestamptz);
 v_retry:=greatest(1,ceil(extract(epoch FROM (v_window+interval '10 minutes'-clock_timestamp())))::integer);
 INSERT INTO velora_private.registration_buckets AS b(store_id,bucket_key,window_start,attempts) VALUES(v_store,'store',v_window,1)
 ON CONFLICT(store_id,bucket_key,window_start) DO UPDATE SET attempts=least(b.attempts+1,121) RETURNING attempts INTO v_count;
 IF v_count>120 THEN RETURN jsonb_build_object('allowed',false,'reason','rate_limit','retry_after',v_retry); END IF;
 v_phone_key:='phone:'||encode(sha256(convert_to(ltrim(p_phone,'+'),'UTF8')),'hex');
 INSERT INTO velora_private.registration_buckets AS b(store_id,bucket_key,window_start,attempts) VALUES(v_store,v_phone_key,v_window,1)
 ON CONFLICT(store_id,bucket_key,window_start) DO UPDATE SET attempts=least(b.attempts+1,6) RETURNING attempts INTO v_count;
 -- Bound cleanup work per call, and keep only recent counters.
 DELETE FROM velora_private.registration_buckets b WHERE (b.store_id,b.bucket_key,b.window_start) IN
 (SELECT store_id,bucket_key,window_start FROM velora_private.registration_buckets WHERE window_start<v_window-interval '1 day' ORDER BY window_start LIMIT 100);
 RETURN jsonb_build_object('allowed',v_count<=5,'reason',CASE WHEN v_count<=5 THEN 'ok' ELSE 'rate_limit' END,'retry_after',v_retry);
END; $function$
;

-- public.claim_wallet_sync(p_provider text, p_limit integer)
CREATE OR REPLACE FUNCTION public.claim_wallet_sync(p_provider text, p_limit integer DEFAULT 20)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r velora_private.wallet_sync_registry%ROWTYPE;s jsonb;d text;l uuid;j jsonb:='[]'::jsonb;
BEGIN
 IF p_provider IS NULL OR p_provider NOT IN ('apple','google') OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid sync request' USING ERRCODE='22023';END IF;
 FOR r IN SELECT * FROM velora_private.wallet_sync_registry WHERE provider=p_provider AND next_attempt_at<=now() AND (lease_until IS NULL OR lease_until<=now()) ORDER BY next_attempt_at,issuance_id LIMIT p_limit FOR UPDATE SKIP LOCKED LOOP
 s:=public.get_wallet_sync_snapshot(r.card_id,r.issuance_id);d:=encode(sha256(convert_to(s::text,'UTF8')),'hex');
 IF d IS NOT DISTINCT FROM r.last_digest THEN
 UPDATE velora_private.wallet_sync_registry SET next_attempt_at=now()+interval '1 minute',lease_id=NULL,lease_until=NULL WHERE issuance_id=r.issuance_id AND provider=r.provider;
 ELSE
 l:=gen_random_uuid();
 UPDATE velora_private.wallet_sync_registry SET lease_id=l,lease_until=now()+interval '5 minutes',attempts=least(attempts+1,1000000) WHERE issuance_id=r.issuance_id AND provider=r.provider;
 j:=j||jsonb_build_array(jsonb_build_object('issuance_id',r.issuance_id,'provider',r.provider,'lease_id',l,'digest',d,'snapshot',s));
 END IF;
 END LOOP;
 RETURN j;
END; $function$
;

-- public.finish_wallet_sync(p_issuance_id uuid, p_provider text, p_lease_id uuid, p_digest text, p_success boolean)
CREATE OR REPLACE FUNCTION public.finish_wallet_sync(p_issuance_id uuid, p_provider text, p_lease_id uuid, p_digest text, p_success boolean)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF p_success IS NULL OR p_digest IS NULL OR p_digest !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid sync result' USING ERRCODE='22023';END IF;
 UPDATE velora_private.wallet_sync_registry SET
 last_digest=CASE WHEN p_success THEN p_digest ELSE last_digest END,
 last_success_at=CASE WHEN p_success THEN now() ELSE last_success_at END,
 next_attempt_at=CASE WHEN p_success THEN now()+interval '1 minute' ELSE now()+make_interval(secs=>least(3600,30*(2^least(attempts,6))::integer)) END,
 attempts=CASE WHEN p_success THEN 0 ELSE attempts END,lease_id=NULL,lease_until=NULL
 WHERE issuance_id=p_issuance_id AND provider=p_provider AND lease_id=p_lease_id AND lease_until>now();
 RETURN FOUND;
END; $function$
;

-- public.get_branch_sales_report(p_store_id uuid, p_actor_id uuid, p_from timestamp with time zone, p_to timestamp with time zone)
CREATE OR REPLACE FUNCTION public.get_branch_sales_report(p_store_id uuid, p_actor_id uuid, p_from timestamp with time zone, p_to timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_rows jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to-p_from>interval '366 days' THEN RAISE EXCEPTION 'Invalid report period' USING ERRCODE='22023'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.name),'[]'::jsonb) INTO v_rows FROM (
 SELECT b.id AS branch_id,b.name,b.is_active,count(t.id) AS transactions,coalesce(sum(t.amount),0) AS total_sales,coalesce(sum(t.points_earned),0) AS points_earned
 FROM public.store_branches b LEFT JOIN public.transactions t ON t.branch_id=b.id AND t.store_id=b.store_id AND t.status='completed' AND t.created_at>=p_from AND t.created_at<p_to
 WHERE b.store_id=p_store_id GROUP BY b.id
 UNION ALL
 SELECT NULL::uuid,'بدون فرع محدد',NULL::boolean,count(t.id),coalesce(sum(t.amount),0),coalesce(sum(t.points_earned),0)
 FROM public.transactions t WHERE t.store_id=p_store_id AND t.branch_id IS NULL AND t.status='completed' AND t.created_at>=p_from AND t.created_at<p_to
 ) r;
 RETURN jsonb_build_object('success',true,'branches',v_rows);
END; $function$
;

-- public.get_card_branding(p_public_token text)
CREATE OR REPLACE FUNCTION public.get_card_branding(p_public_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT to_jsonb(b)-'store_id'-'updated_at' FROM velora_private.card_branding b JOIN public.wallet_cards w ON w.store_id=b.store_id JOIN public.customers c ON c.id=w.customer_id AND c.store_id=w.store_id JOIN public.stores s ON s.id=w.store_id WHERE w.public_token=p_public_token AND w.wallet_type='web' AND w.status='active' AND c.status='active' AND s.status='active';
$function$
;

-- public.get_card_cashback(p_public_token text)
CREATE OR REPLACE FUNCTION public.get_card_cashback(p_public_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT velora_private.cashback_state(w.store_id,w.customer_id) FROM public.wallet_cards w JOIN public.customers c ON c.id=w.customer_id AND c.store_id=w.store_id JOIN public.stores s ON s.id=w.store_id WHERE w.public_token=p_public_token AND w.wallet_type='web' AND w.status='active' AND c.status='active' AND s.status='active';
$function$
;

-- public.get_card_referral(p_public_token text)
CREATE OR REPLACE FUNCTION public.get_card_referral(p_public_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE s uuid;c uuid;slug text;v_code text;cfg velora_private.referral_programs%ROWTYPE;
BEGIN
 SELECT w.store_id,w.customer_id,st.slug INTO s,c,slug FROM public.wallet_cards w JOIN public.customers cu ON cu.id=w.customer_id AND cu.store_id=w.store_id JOIN public.stores st ON st.id=w.store_id WHERE w.public_token=p_public_token AND w.wallet_type='web' AND w.status='active' AND cu.status='active' AND st.status='active';
 IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT * INTO cfg FROM velora_private.referral_programs WHERE store_id=s AND enabled;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.loyalty_programs WHERE store_id=s AND is_active) THEN RETURN NULL;END IF;
 INSERT INTO velora_private.referral_codes(store_id,customer_id,code) VALUES(s,c,replace(gen_random_uuid()::text,'-','')) ON CONFLICT(store_id,customer_id) DO NOTHING;
 SELECT code INTO v_code FROM velora_private.referral_codes WHERE store_id=s AND customer_id=c;
 RETURN jsonb_build_object('code',v_code,'store_slug',slug,'bonus_points',cfg.bonus_points,'min_purchase',cfg.min_purchase);
END; $function$
;

-- public.get_card_stamp_progress(p_public_token text)
CREATE OR REPLACE FUNCTION public.get_card_stamp_progress(p_public_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT jsonb_build_object('enabled',p.enabled,'stamps_required',p.stamps_required,'reward_name',p.reward_name,'balance',coalesce((SELECT sum(e.delta) FROM velora_private.stamp_events e WHERE e.store_id=w.store_id AND e.customer_id=w.customer_id),0))
 FROM public.wallet_cards w JOIN public.customers c ON c.id=w.customer_id AND c.store_id=w.store_id
 JOIN public.stores s ON s.id=w.store_id JOIN velora_private.stamp_programs p ON p.store_id=w.store_id
 WHERE w.public_token=p_public_token AND w.wallet_type='web' AND w.status='active' AND c.status='active' AND s.status='active' AND p.enabled;
$function$
;

-- public.get_card_tier(p_public_token text)
CREATE OR REPLACE FUNCTION public.get_card_tier(p_public_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT velora_private.calculate_tier(w.store_id,w.customer_id) FROM public.wallet_cards w JOIN public.customers c ON c.id=w.customer_id AND c.store_id=w.store_id JOIN public.stores s ON s.id=w.store_id WHERE w.public_token=p_public_token AND w.wallet_type='web' AND w.status='active' AND c.status='active' AND s.status='active';
$function$
;

-- public.get_cashback_state(p_store_id uuid, p_actor_id uuid, p_customer_id uuid)
CREATE OR REPLACE FUNCTION public.get_cashback_state(p_store_id uuid, p_actor_id uuid, p_customer_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM public.require_pos_access(p_store_id,p_actor_id,false);
 IF p_customer_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.customers WHERE id=p_customer_id AND store_id=p_store_id AND status='active') THEN RAISE EXCEPTION 'Customer not found or blocked' USING ERRCODE='P0002';END IF;
 RETURN velora_private.cashback_state(p_store_id,p_customer_id);
END; $function$
;

-- public.get_customer_report(p_store_id uuid, p_actor_id uuid, p_from_date timestamp with time zone, p_to_date timestamp with time zone)
CREATE OR REPLACE FUNCTION public.get_customer_report(p_store_id uuid, p_actor_id uuid, p_from_date timestamp with time zone, p_to_date timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_new_customers bigint;
  v_active_customers bigint;
  v_inactive_customers bigint;
  v_total_customers bigint;
  v_points_balance bigint;
BEGIN
  IF p_from_date IS NULL
     OR p_to_date IS NULL
     OR p_from_date >= p_to_date
     OR p_to_date - p_from_date > interval '366 days' THEN
    RAISE EXCEPTION 'Invalid report date range';
  END IF;

  -- التحقق من عضوية المالك أو المدير النشطة
  IF NOT EXISTS (
    SELECT 1
    FROM public.store_members sm
    WHERE sm.store_id = p_store_id
      AND sm.user_id = p_actor_id
      AND sm.role IN ('owner', 'admin')
      AND sm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Access denied: inactive or unauthorized membership';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id = p_store_id
      AND s.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Store not found or inactive';
  END IF;

  SELECT
    count(*),
    count(*) FILTER (WHERE status = 'active'),
    count(*) FILTER (WHERE status = 'blocked'),
    COALESCE(sum(points_balance), 0)
  INTO
    v_total_customers,
    v_active_customers,
    v_inactive_customers,
    v_points_balance
  FROM public.customers
  WHERE store_id = p_store_id;

  SELECT count(*)
  INTO v_new_customers
  FROM public.customers
  WHERE store_id = p_store_id
    AND created_at >= p_from_date
    AND created_at < p_to_date;

  RETURN jsonb_build_object(
    'success', true,
    'from_date', p_from_date,
    'to_date', p_to_date,
    'total_customers', v_total_customers,
    'new_customers', v_new_customers,
    'active_customers', v_active_customers,
    'inactive_customers', v_inactive_customers,
    'total_points_balance', v_points_balance
  );
END;
$function$
;

-- public.get_customer_tier(p_store_id uuid, p_actor_id uuid, p_customer_id uuid)
CREATE OR REPLACE FUNCTION public.get_customer_tier(p_store_id uuid, p_actor_id uuid, p_customer_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM public.require_pos_access(p_store_id,p_actor_id,false);
 IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=p_customer_id AND store_id=p_store_id AND status='active') THEN RAISE EXCEPTION 'Customer not found or blocked' USING ERRCODE='P0002';END IF;
 RETURN jsonb_build_object('success',true,'tier',velora_private.calculate_tier(p_store_id,p_customer_id));
END; $function$
;

-- public.get_enrollment_profile(p_store_slug text)
CREATE OR REPLACE FUNCTION public.get_enrollment_profile(p_store_slug text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE s public.stores%ROWTYPE;b velora_private.card_branding%ROWTYPE;st velora_private.stamp_programs%ROWTYPE;lp public.loyalty_programs%ROWTYPE;
BEGIN
 IF p_store_slug IS NULL OR length(p_store_slug)>100 OR p_store_slug !~ '^[a-z0-9][a-z0-9-]*$' THEN RETURN NULL;END IF;
 SELECT * INTO s FROM public.stores WHERE slug=p_store_slug AND status='active';
 IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT * INTO b FROM velora_private.card_branding WHERE store_id=s.id;
 SELECT * INTO st FROM velora_private.stamp_programs WHERE store_id=s.id AND enabled;
 SELECT * INTO lp FROM public.loyalty_programs WHERE store_id=s.id AND is_active ORDER BY created_at DESC LIMIT 1;
 RETURN jsonb_build_object('store_name',s.name,'logo_url',coalesce(nullif(b.logo_url,''),s.logo_url),'branding',CASE WHEN b.store_id IS NULL THEN NULL ELSE jsonb_build_object('program_title',b.program_title,'background_color',b.background_color,'text_color',b.text_color,'accent_color',b.accent_color,'layout',b.layout,'cover_url',b.cover_url,'reward_text',b.reward_text) END,'mode',CASE WHEN lp.id IS NOT NULL AND st.store_id IS NOT NULL THEN 'hybrid' WHEN lp.id IS NOT NULL THEN 'points' WHEN st.store_id IS NOT NULL THEN 'stamps' ELSE 'none' END,'points_rate',lp.points_per_currency,'currency',lp.currency,'stamps_required',st.stamps_required,'stamp_reward',st.reward_name);
END; $function$
;

-- public.get_redemption_report(p_store_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.get_redemption_report(p_store_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
BEGIN
IF NOT EXISTS (SELECT 1 FROM public.store_members WHERE store_id=p_store_id AND user_id=p_actor_id AND status='active' AND role IN ('owner','admin')) THEN
RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
END IF;
IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id=p_store_id AND status='active') THEN
RAISE EXCEPTION 'Store not found or inactive' USING ERRCODE='P0002';
END IF;
RETURN (SELECT jsonb_build_object('total_redemptions',count(*),'completed_redemptions',count(*) FILTER (WHERE status='completed'),'pending_redemptions',count(*) FILTER (WHERE status='pending'),'cancelled_redemptions',count(*) FILTER (WHERE status='cancelled'),'total_points_spent',coalesce(sum(points_spent) FILTER (WHERE status='completed'),0)) FROM public.redemptions WHERE store_id=p_store_id);
END; $function$
;

-- public.get_referral_settings(p_store_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.get_referral_settings(p_store_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE cfg velora_private.referral_programs%ROWTYPE;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 SELECT * INTO cfg FROM velora_private.referral_programs WHERE store_id=p_store_id;
 RETURN jsonb_build_object('success',true,'enabled',coalesce(cfg.enabled,false),'bonus_points',cfg.bonus_points,'min_purchase',cfg.min_purchase);
END; $function$
;

-- public.get_sales_report(p_store_id uuid, p_actor_id uuid, p_from_date timestamp with time zone, p_to_date timestamp with time zone)
CREATE OR REPLACE FUNCTION public.get_sales_report(p_store_id uuid, p_actor_id uuid, p_from_date timestamp with time zone, p_to_date timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_report jsonb;
BEGIN
  IF p_from_date IS NULL
     OR p_to_date IS NULL
     OR p_from_date >= p_to_date
     OR p_to_date - p_from_date > interval '366 days' THEN
    RAISE EXCEPTION 'Invalid report date range';
  END IF;

  -- التحقق من عضوية المالك أو المدير النشطة
  IF NOT EXISTS (
    SELECT 1
    FROM public.store_members sm
    WHERE sm.store_id = p_store_id
      AND sm.user_id = p_actor_id
      AND sm.role IN ('owner', 'admin')
      AND sm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Access denied: inactive or unauthorized membership';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id = p_store_id
      AND s.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Store not found or inactive';
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'date', daily.sale_date,
        'transactions_count', daily.transactions_count,
        'total_sales', daily.total_sales,
        'points_earned', daily.points_earned
      )
      ORDER BY daily.sale_date
    ),
    '[]'::jsonb
  )
  INTO v_report
  FROM (
    SELECT
      date_trunc('day', t.created_at)::date AS sale_date,
      count(*) AS transactions_count,
      COALESCE(sum(t.amount), 0) AS total_sales,
      COALESCE(sum(t.points_earned), 0) AS points_earned
    FROM public.transactions t
    WHERE t.store_id = p_store_id
      AND t.status = 'completed'
      AND t.created_at >= p_from_date
      AND t.created_at < p_to_date
    GROUP BY date_trunc('day', t.created_at)::date
  ) daily;

  RETURN jsonb_build_object(
    'success', true,
    'from_date', p_from_date,
    'to_date', p_to_date,
    'daily_report', v_report
  );
END;
$function$
;

-- public.get_stamp_state(p_store_id uuid, p_actor_id uuid, p_customer_id uuid)
CREATE OR REPLACE FUNCTION public.get_stamp_state(p_store_id uuid, p_actor_id uuid, p_customer_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_program velora_private.stamp_programs%ROWTYPE; v_balance bigint:=0;
BEGIN
 PERFORM public.require_pos_access(p_store_id,p_actor_id,false);
 SELECT * INTO v_program FROM velora_private.stamp_programs WHERE store_id=p_store_id;
 IF p_customer_id IS NOT NULL THEN
 IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=p_customer_id AND store_id=p_store_id AND status='active') THEN RAISE EXCEPTION 'Customer not found or blocked' USING ERRCODE='P0002'; END IF;
 SELECT coalesce(sum(delta),0) INTO v_balance FROM velora_private.stamp_events WHERE store_id=p_store_id AND customer_id=p_customer_id;
 END IF;
 RETURN jsonb_build_object('success',true,'enabled',coalesce(v_program.enabled,false),'points_enabled',EXISTS(SELECT 1 FROM public.loyalty_programs WHERE store_id=p_store_id AND is_active),'stamps_required',v_program.stamps_required,'reward_name',v_program.reward_name,'balance',v_balance);
END; $function$
;

-- public.get_store_analytics(p_store_id uuid, p_actor_id uuid, p_from date, p_to date, p_timezone text, p_branch_id uuid)
CREATE OR REPLACE FUNCTION public.get_store_analytics(p_store_id uuid, p_actor_id uuid, p_from date, p_to date, p_timezone text DEFAULT 'Africa/Cairo'::text, p_branch_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE a timestamptz;b timestamptz;prior timestamptz;days integer;curr text;r jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<p_from OR p_to-p_from>365 OR p_timezone IS NULL OR NOT EXISTS(SELECT 1 FROM pg_timezone_names WHERE name=p_timezone) THEN RAISE EXCEPTION 'Invalid report range or timezone' USING ERRCODE='22023';END IF;
 IF p_branch_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.store_branches WHERE id=p_branch_id AND store_id=p_store_id) THEN RAISE EXCEPTION 'Invalid branch' USING ERRCODE='22023';END IF;
 days:=p_to-p_from+1;a:=p_from::timestamp AT TIME ZONE p_timezone;b:=(p_to+1)::timestamp AT TIME ZONE p_timezone;prior:=(p_from-days)::timestamp AT TIME ZONE p_timezone;
 SELECT currency INTO curr FROM public.loyalty_programs WHERE store_id=p_store_id ORDER BY is_active DESC,created_at DESC LIMIT 1;
 WITH sales AS MATERIALIZED (SELECT id,customer_id,amount,points_earned,status,created_at,branch_id FROM public.transactions WHERE store_id=p_store_id AND created_at>=prior AND created_at<b AND (p_branch_id IS NULL OR branch_id=p_branch_id)),
 current_sales AS (SELECT * FROM sales WHERE created_at>=a AND status='completed'),
 previous_sales AS (SELECT * FROM sales WHERE created_at<a AND status='completed'),
 customer_counts AS (SELECT customer_id,count(*) AS visits,sum(amount) AS spending FROM current_sales GROUP BY customer_id),
 daily AS (SELECT (created_at AT TIME ZONE p_timezone)::date AS day,count(*) AS transactions,sum(amount) AS sales,sum(points_earned) AS points FROM current_sales GROUP BY 1),
 complete_days AS (SELECT p_from+i AS day FROM generate_series(0,days-1) i),
 redemption_stats AS (SELECT count(*) FILTER(WHERE status='completed') AS completed,count(*) FILTER(WHERE status='cancelled') AS cancelled,coalesce(sum(points_spent) FILTER(WHERE status='completed'),0) AS points_spent FROM public.redemptions WHERE store_id=p_store_id AND created_at>=a AND created_at<b),
 stamp_stats AS (SELECT coalesce(sum(delta) FILTER(WHERE event_type='earn'),0) AS earned, count(*) FILTER(WHERE event_type='reverse_earn') AS reversed, count(*) FILTER(WHERE event_type='redeem') AS redeemed FROM velora_private.stamp_events WHERE store_id=p_store_id AND created_at>=a AND created_at<b)
 SELECT jsonb_build_object('success',true,'currency',curr,'timezone',p_timezone,'from',p_from,'to',p_to,'branch_id',p_branch_id,
 'summary',(SELECT jsonb_build_object('sales',coalesce(sum(amount),0),'transactions',count(*),'average_invoice',coalesce(round(avg(amount),2),0),'points_earned',coalesce(sum(points_earned),0),'purchasing_customers',count(DISTINCT customer_id)) FROM current_sales),
 'previous',(SELECT jsonb_build_object('sales',coalesce(sum(amount),0),'transactions',count(*),'average_invoice',coalesce(round(avg(amount),2),0),'points_earned',coalesce(sum(points_earned),0),'purchasing_customers',count(DISTINCT customer_id)) FROM previous_sales),
 'repeat_customers',(SELECT count(*) FROM customer_counts WHERE visits>=2),
 'cancelled_transactions',(SELECT count(*) FROM sales WHERE created_at>=a AND status='cancelled'),
 'daily',(SELECT coalesce(jsonb_agg(jsonb_build_object('day',d.day,'transactions',coalesce(x.transactions,0),'sales',coalesce(x.sales,0),'points',coalesce(x.points,0)) ORDER BY d.day),'[]'::jsonb) FROM complete_days d LEFT JOIN daily x USING(day)),
 'store_wide',jsonb_build_object('new_customers',(SELECT count(*) FROM public.customers WHERE store_id=p_store_id AND created_at>=a AND created_at<b),'active_customers',(SELECT count(*) FROM public.customers WHERE store_id=p_store_id AND status='active'),'redemptions',(SELECT to_jsonb(redemption_stats) FROM redemption_stats),'stamps',(SELECT to_jsonb(stamp_stats) FROM stamp_stats)))
 INTO r;
 RETURN r;
END; $function$
;

-- public.get_store_card_branding(p_store_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.get_store_card_branding(p_store_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE b velora_private.card_branding%ROWTYPE;v_logo text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 SELECT * INTO b FROM velora_private.card_branding WHERE store_id=p_store_id;
 SELECT logo_url INTO v_logo FROM public.stores WHERE id=p_store_id;
 RETURN jsonb_build_object('success',true,'branding',CASE WHEN b.store_id IS NULL THEN NULL ELSE to_jsonb(b)-'store_id'-'updated_at' END,'default_logo',v_logo);
END; $function$
;

-- public.get_store_launch_readiness(p_store_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.get_store_launch_readiness(p_store_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE s public.stores%ROWTYPE;b velora_private.card_branding%ROWTYPE;points boolean;stamps boolean;reward_count bigint;staff_count bigint;branch_count bigint;customer_count bigint;sale_count bigint;
BEGIN
 SELECT st.* INTO s FROM public.stores st JOIN public.store_members m ON m.store_id=st.id WHERE st.id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND st.status='active';
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 SELECT * INTO b FROM velora_private.card_branding WHERE store_id=p_store_id;
 SELECT EXISTS(SELECT 1 FROM public.loyalty_programs WHERE store_id=p_store_id AND is_active) INTO points;
 SELECT EXISTS(SELECT 1 FROM velora_private.stamp_programs WHERE store_id=p_store_id AND enabled) INTO stamps;
 SELECT count(*) INTO reward_count FROM public.rewards WHERE store_id=p_store_id AND is_active;
 SELECT count(*) INTO staff_count FROM public.store_members WHERE store_id=p_store_id AND status='active' AND role IN ('admin','cashier');
 SELECT count(*) INTO branch_count FROM public.store_branches WHERE store_id=p_store_id AND is_active;
 SELECT count(*) INTO customer_count FROM public.customers WHERE store_id=p_store_id AND status='active';
 SELECT count(*) INTO sale_count FROM public.transactions WHERE store_id=p_store_id AND status='completed';
 RETURN jsonb_build_object('success',true,'program_ready',points OR stamps,'mode',CASE WHEN points AND stamps THEN 'hybrid' WHEN points THEN 'points' WHEN stamps THEN 'stamps' ELSE 'none' END,'branding_saved',b.store_id IS NOT NULL,'has_logo',coalesce(nullif(b.logo_url,''),nullif(s.logo_url,'')) IS NOT NULL,'active_rewards',reward_count,'staff',staff_count,'branches',branch_count,'customers',customer_count,'completed_sales',sale_count,
   'activity',jsonb_build_object(
     'web_card',EXISTS(SELECT 1 FROM public.wallet_cards w
        JOIN public.customers c ON c.store_id=w.store_id AND c.id=w.customer_id
        WHERE w.store_id=p_store_id AND w.wallet_type='web' AND w.status='active' AND c.status='active'),
     'points_redeemed',EXISTS(SELECT 1 FROM public.redemptions
        WHERE store_id=p_store_id AND status='completed' AND points_spent>0),
     'stamp_earned',EXISTS(SELECT 1 FROM velora_private.stamp_events
        WHERE store_id=p_store_id AND event_type='earn'),
     'stamps_redeemed',EXISTS(SELECT 1 FROM velora_private.stamp_events
        WHERE store_id=p_store_id AND event_type='redeem')
   ));
END; $function$
;

-- public.get_store_overview(p_store_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.get_store_overview(p_store_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_customers bigint;
  v_active_customers bigint;
  v_transactions bigint;
  v_sales numeric;
  v_points_earned bigint;
  v_points_balance bigint;
BEGIN
  -- التحقق من عضوية المالك أو المدير النشطة
  IF NOT EXISTS (
    SELECT 1
    FROM public.store_members sm
    WHERE sm.store_id = p_store_id
      AND sm.user_id = p_actor_id
      AND sm.role IN ('owner', 'admin')
      AND sm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Access denied: inactive or unauthorized membership';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.stores s
    WHERE s.id = p_store_id
      AND s.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Store not found or inactive';
  END IF;

  SELECT
    count(*),
    count(*) FILTER (WHERE status = 'active')
  INTO v_customers, v_active_customers
  FROM public.customers
  WHERE store_id = p_store_id;

  SELECT
    count(*),
    coalesce(sum(amount), 0),
    coalesce(sum(points_earned), 0)
  INTO v_transactions, v_sales, v_points_earned
  FROM public.transactions
  WHERE store_id = p_store_id
    AND status = 'completed';

  SELECT coalesce(sum(points_balance), 0)
  INTO v_points_balance
  FROM public.customers
  WHERE store_id = p_store_id;

  RETURN jsonb_build_object(
    'success', true,
    'customers_total', v_customers,
    'customers_active', v_active_customers,
    'completed_transactions', v_transactions,
    'total_sales', v_sales,
    'points_earned_from_sales', v_points_earned,
    'customers_points_balance_total', v_points_balance
  );
END;
$function$
;

-- public.reconcile_standalone_receipt(p_store_id uuid, p_actor_id uuid, p_code text, p_reason text)
CREATE OR REPLACE FUNCTION public.reconcile_standalone_receipt(p_store_id uuid,p_actor_id uuid,p_code text,p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
 stamp velora_private.stamp_events%ROWTYPE;
 spend velora_private.cashback_events%ROWTYPE;
 member_id uuid;
 stamp_done boolean;
 spend_done boolean;
BEGIN
 IF p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 200 OR p_code IS NULL OR p_code !~ '^VL-[A-F0-9]{32}$' THEN
  RAISE EXCEPTION 'Invalid reconciliation request' USING ERRCODE='22023';
 END IF;
 IF coalesce(public.require_pos_access(p_store_id,p_actor_id,true)->>'role','') NOT IN ('owner','admin') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 -- Only a committed source void can get here. No new actions can attach after
 -- that void because each verified claim holds a share lock until commit.
 PERFORM 1 FROM velora_private.issued_receipts
 WHERE store_id=p_store_id AND verification_code=p_code AND voided_at IS NOT NULL FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Voided receipt not found' USING ERRCODE='P0002'; END IF;
 IF EXISTS(SELECT 1 FROM public.transactions WHERE store_id=p_store_id AND upper(btrim(reference_number))=p_code) THEN
  RAISE EXCEPTION 'Use sale cancellation' USING ERRCODE='22023';
 END IF;
 SELECT * INTO stamp FROM velora_private.stamp_events
 WHERE store_id=p_store_id AND event_type='earn' AND reference_number=p_code;
 SELECT * INTO spend FROM velora_private.cashback_events
 WHERE store_id=p_store_id AND kind='spend' AND reference_number=p_code;
 member_id:=coalesce(stamp.customer_id,spend.customer_id);
 IF stamp.customer_id<>spend.customer_id THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 -- Serialize with both other manager attempts and customer redemptions.
 PERFORM 1 FROM public.customers WHERE store_id=p_store_id AND id=member_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'No standalone awards' USING ERRCODE='P0002'; END IF;
 SELECT EXISTS(SELECT 1 FROM velora_private.stamp_events WHERE store_id=p_store_id AND customer_id=member_id
   AND event_type='reverse_earn' AND reverses_event_id=stamp.id) INTO stamp_done;
 SELECT EXISTS(SELECT 1 FROM velora_private.cashback_events WHERE store_id=p_store_id AND customer_id=member_id
   AND kind='reverse_spend' AND reverses_event_id=spend.id) INTO spend_done;
 IF stamp_done OR spend_done THEN
  IF (stamp.id IS NOT NULL AND NOT stamp_done) OR (spend.id IS NOT NULL AND NOT spend_done) THEN
   RAISE EXCEPTION 'Partial settlement requires manual review' USING ERRCODE='22023';
  END IF;
 ELSE
  IF stamp.id IS NOT NULL THEN
   IF (SELECT coalesce(sum(delta),0) FROM velora_private.stamp_events WHERE store_id=p_store_id AND customer_id=member_id)<1 THEN
    RAISE EXCEPTION 'Insufficient stamps to reverse sale' USING ERRCODE='22023';
   END IF;
   INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number,assigned_branch_id,reverses_event_id,reversal_reason)
   VALUES(p_store_id,member_id,p_actor_id,gen_random_uuid(),'reverse_earn',-1,p_code,stamp.assigned_branch_id,stamp.id,btrim(p_reason));
  END IF;
  IF spend.id IS NOT NULL THEN
   INSERT INTO velora_private.cashback_events(store_id,customer_id,actor_id,delta,kind,reference_number,assigned_branch_id,reverses_event_id,reversal_reason)
   VALUES(p_store_id,member_id,p_actor_id,-spend.delta,'reverse_spend',p_code,spend.assigned_branch_id,spend.id,btrim(p_reason));
  END IF;
 END IF;
 RETURN jsonb_build_object('success',true,'replayed',stamp_done OR spend_done,'points_reversed',0,'cashback_reversed',0,
  'stamps_reversed',coalesce(stamp.delta,0),'cashback_refunded',coalesce(-spend.delta,0));
END; $function$;
REVOKE ALL ON FUNCTION public.reconcile_standalone_receipt(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.reconcile_standalone_receipt(uuid,uuid,text,text) TO service_role;

-- public.preview_return_visits(p_store_id uuid, p_actor_id uuid, p_days integer)
CREATE OR REPLACE FUNCTION public.preview_return_visits(p_store_id uuid,p_actor_id uuid,p_days integer)
 RETURNS jsonb
 LANGUAGE plpgsql STABLE
 SET search_path TO ''
AS $function$
DECLARE today date:=(now() AT TIME ZONE 'Africa/Cairo')::date; result jsonb;
BEGIN
 IF NOT EXISTS(SELECT FROM public.store_members m JOIN public.stores s ON s.id=m.store_id
  WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.role IN ('owner','admin')
    AND m.status='active' AND s.status='active') THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
 IF p_days IS NULL OR p_days NOT BETWEEN 1 AND 365 THEN
  RAISE EXCEPTION 'Invalid interval' USING ERRCODE='22023';
 END IF;
 -- Counts describe visits only. No recipient list, consent inference or dispatch.
 WITH events AS (
  SELECT customer_id,created_at,reference_number FROM public.transactions
   WHERE store_id=p_store_id AND status='completed' AND created_at<=now()
  UNION ALL
  SELECT e.customer_id,e.created_at,e.reference_number FROM velora_private.stamp_events e
   WHERE e.store_id=p_store_id AND e.event_type='earn' AND e.created_at<=now()
     AND NOT EXISTS(SELECT FROM public.transactions t WHERE t.store_id=p_store_id
       AND t.customer_id=e.customer_id AND upper(btrim(t.reference_number))=upper(btrim(e.reference_number)))
     AND NOT EXISTS(SELECT FROM velora_private.stamp_events x WHERE x.store_id=p_store_id
       AND x.reverses_event_id=e.id AND x.event_type='reverse_earn')
 ), visits AS (
  SELECT e.customer_id,(e.created_at AT TIME ZONE 'Africa/Cairo')::date AS visit_day
  FROM events e
  WHERE NOT EXISTS(SELECT FROM velora_private.issued_receipts r
   WHERE r.store_id=p_store_id AND r.verification_code=upper(btrim(e.reference_number)) AND r.voided_at IS NOT NULL)
 ), history AS (
  SELECT customer_id,min(visit_day) first_day,max(visit_day) last_day FROM visits GROUP BY customer_id
 )
 SELECT jsonb_build_object('success',true,'interval_days',p_days,'as_of',today,
   'due',count(*) FILTER (WHERE last_day<=today-p_days),
   'recent',count(*) FILTER (WHERE last_day>today-p_days),
   'no_visit',count(*) FILTER (WHERE last_day IS NULL),
   'returning',count(*) FILTER (WHERE first_day<last_day))
 INTO result FROM public.customers c LEFT JOIN history h ON h.customer_id=c.id
 WHERE c.store_id=p_store_id AND c.status='active';
 RETURN result;
END; $function$;
REVOKE ALL ON FUNCTION public.preview_return_visits(uuid,uuid,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.preview_return_visits(uuid,uuid,integer) TO service_role;

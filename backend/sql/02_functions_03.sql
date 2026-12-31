-- VELORA PostgreSQL function definitions; schema only, no data or credentials.
-- Generated from current deployed app database on 2026-12-28.
-- Apply AFTER creating app tables and before triggers/security; may require manual dependency ordering.

-- public.redeem_reward_once(p_store_id uuid, p_customer_id uuid, p_reward_id uuid, p_actor_id uuid, p_request_id uuid)
CREATE OR REPLACE FUNCTION public.redeem_reward_once(p_store_id uuid, p_customer_id uuid, p_reward_id uuid, p_actor_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE access_ctx jsonb; v_prior record; v_result jsonb; v_balance bigint;
BEGIN
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'Request ID required' USING ERRCODE='22023'; END IF;
 access_ctx:=public.require_pos_access(p_store_id,p_actor_id,true);
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_store_id::text||':'||p_request_id::text,0));
 SELECT id,assigned_branch_id,customer_id,reward_id,requested_by,points_spent,status INTO v_prior FROM public.redemptions WHERE store_id=p_store_id AND request_id=p_request_id;
 IF FOUND THEN
  IF access_ctx->>'role'='cashier' AND v_prior.assigned_branch_id IS DISTINCT FROM (access_ctx->>'assigned_branch_id')::uuid THEN
   RAISE EXCEPTION 'Access denied: branch changed' USING ERRCODE='42501';
  END IF;
  IF v_prior.customer_id IS DISTINCT FROM p_customer_id OR v_prior.reward_id IS DISTINCT FROM p_reward_id OR v_prior.requested_by IS DISTINCT FROM p_actor_id THEN RAISE EXCEPTION 'Request ID already used' USING ERRCODE='22023'; END IF;
  IF v_prior.status<>'completed' THEN RAISE EXCEPTION 'Original redemption no longer completed' USING ERRCODE='22023'; END IF;
  SELECT points_balance INTO v_balance FROM public.customers WHERE id=p_customer_id AND store_id=p_store_id;
  RETURN jsonb_build_object('success',true,'redemption_id',v_prior.id,'points_spent',v_prior.points_spent,'new_balance',v_balance,'replayed',true);
 END IF;
 v_result:=public.redeem_reward(p_store_id,p_customer_id,p_reward_id,p_actor_id);
 UPDATE public.redemptions SET request_id=p_request_id,requested_by=p_actor_id WHERE id=(v_result->>'redemption_id')::uuid AND store_id=p_store_id;
 RETURN v_result||jsonb_build_object('replayed',false);
END; $function$
;

-- public.register_customer_with_card(p_store_slug text, p_full_name text, p_phone text, p_email text, p_birthday date)
CREATE OR REPLACE FUNCTION public.register_customer_with_card(p_store_slug text, p_full_name text, p_phone text, p_email text, p_birthday date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_store_id uuid; v_store_name text; v_customer_id uuid; v_serial text; v_token text;
BEGIN
 IF p_store_slug IS NULL OR p_full_name IS NULL OR length(btrim(p_full_name)) NOT BETWEEN 1 AND 120 OR p_phone IS NULL OR p_phone !~ '^\+?[0-9]{8,15}$' THEN
   RAISE EXCEPTION 'Invalid registration input' USING ERRCODE='22023';
 END IF;
 SELECT id,name INTO v_store_id,v_store_name FROM public.stores WHERE slug=p_store_slug AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Store not found or inactive' USING ERRCODE='P0002'; END IF;
 INSERT INTO public.customers(store_id,full_name,phone,email,birthday,points_balance,status)
 VALUES(v_store_id,btrim(p_full_name),p_phone,p_email,p_birthday,0,'active') RETURNING id INTO v_customer_id;
 v_serial:='VLR-'||upper(replace(gen_random_uuid()::text,'-',''));
 v_token:=replace(gen_random_uuid()::text,'-','');
 INSERT INTO public.wallet_cards(store_id,customer_id,serial_number,public_token,wallet_type,status)
 VALUES(v_store_id,v_customer_id,v_serial,v_token,'web','active');
 RETURN jsonb_build_object('success',true,'message','تم تسجيل العميل بنجاح','store_name',v_store_name,'card_serial',v_serial,'public_token',v_token,'points_balance',0);
END; $function$
;

-- public.register_customer_with_recovery(p_store_slug text, p_full_name text, p_phone text, p_email text, p_birthday date, p_referral_code text)
CREATE OR REPLACE FUNCTION public.register_customer_with_recovery(p_store_slug text, p_full_name text, p_phone text, p_email text, p_birthday date, p_referral_code text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE r jsonb;w uuid;t text;code text;
BEGIN
 IF p_referral_code IS NULL THEN r:=public.register_customer_with_card(p_store_slug,p_full_name,p_phone,p_email,p_birthday);
 ELSE r:=public.register_customer_with_referral(p_store_slug,p_full_name,p_phone,p_email,p_birthday,p_referral_code);END IF;
 t:=r->>'public_token';
 SELECT id INTO STRICT w FROM public.wallet_cards WHERE public_token=t AND wallet_type='web';
 code:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 INSERT INTO velora_private.card_recovery_codes(card_id,code_hash,web_token_hash) VALUES(w,encode(sha256(convert_to(code,'UTF8')),'hex'),encode(sha256(convert_to(t,'UTF8')),'hex'));
 RETURN r||jsonb_build_object('recovery_code',code);
END; $function$
;

-- public.register_customer_with_referral(p_store_slug text, p_full_name text, p_phone text, p_email text, p_birthday date, p_referral_code text)
CREATE OR REPLACE FUNCTION public.register_customer_with_referral(p_store_slug text, p_full_name text, p_phone text, p_email text, p_birthday date, p_referral_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE cfg velora_private.referral_programs%ROWTYPE;s uuid;referrer uuid;new_customer uuid;result jsonb;oldphone text;
BEGIN
 SELECT id INTO s FROM public.stores WHERE slug=p_store_slug AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Store not found or inactive' USING ERRCODE='P0002';END IF;
 SELECT * INTO cfg FROM velora_private.referral_programs WHERE store_id=s AND enabled FOR SHARE;
 IF NOT FOUND OR NOT EXISTS(SELECT 1 FROM public.loyalty_programs WHERE store_id=s AND is_active) THEN RAISE EXCEPTION 'Referral program unavailable' USING ERRCODE='22023';END IF;
 SELECT r.customer_id,c.phone INTO referrer,oldphone FROM velora_private.referral_codes r JOIN public.customers c ON c.id=r.customer_id AND c.store_id=r.store_id WHERE r.store_id=s AND r.code=p_referral_code AND c.status='active';
 IF NOT FOUND OR ltrim(oldphone,'+')=ltrim(p_phone,'+') THEN RAISE EXCEPTION 'Invalid referral code' USING ERRCODE='22023';END IF;
 IF EXISTS(SELECT 1 FROM public.customers WHERE store_id=s AND ltrim(phone,'+')=ltrim(p_phone,'+')) THEN RAISE EXCEPTION 'Phone already registered' USING ERRCODE='23505';END IF;
 result:=public.register_customer_with_card(p_store_slug,p_full_name,p_phone,p_email,p_birthday);
 SELECT customer_id INTO STRICT new_customer FROM public.wallet_cards WHERE public_token=result->>'public_token' AND store_id=s;
 INSERT INTO velora_private.referrals(store_id,referrer_id,referred_id,bonus_points,min_purchase) VALUES(s,referrer,new_customer,cfg.bonus_points,cfg.min_purchase);
 RETURN result||jsonb_build_object('referral_registered',true);
END; $function$
;

-- public.register_wallet_sync(p_card_id uuid, p_issuance_id uuid, p_provider text)
CREATE OR REPLACE FUNCTION public.register_wallet_sync(p_card_id uuid, p_issuance_id uuid, p_provider text)
 RETURNS boolean
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF p_provider IS NULL OR p_provider NOT IN ('apple','google') OR NOT coalesce((public.get_wallet_sync_snapshot(p_card_id,p_issuance_id)->>'active')::boolean,false) THEN RAISE EXCEPTION 'Invalid wallet registration' USING ERRCODE='22023';END IF;
 INSERT INTO velora_private.wallet_sync_registry(issuance_id,provider,card_id) VALUES(p_issuance_id,p_provider,p_card_id) ON CONFLICT(issuance_id,provider) DO NOTHING;
 RETURN true;
END; $function$
;

-- public.resolve_native_wallet_scan(p_store_id uuid, p_actor_id uuid, p_scan_token text)
CREATE OR REPLACE FUNCTION public.resolve_native_wallet_scan(p_store_id uuid, p_actor_id uuid, p_scan_token text)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT jsonb_build_object('serial_number',w.serial_number,'customer_id',w.customer_id,'store_id',w.store_id,'wallet_type',w.wallet_type,'status',w.status)
 FROM velora_private.native_wallet_cards n JOIN public.wallet_cards w ON w.id=n.card_id JOIN public.customers c ON c.id=w.customer_id AND c.store_id=w.store_id JOIN public.stores s ON s.id=w.store_id
 WHERE n.scan_token=p_scan_token AND w.store_id=p_store_id AND w.status='active' AND w.wallet_type='web' AND c.status='active' AND s.status='active'
 AND n.web_token_hash=encode(sha256(convert_to(w.public_token,'UTF8')),'hex')
 AND EXISTS(SELECT 1 FROM public.store_members m WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin','cashier'));
$function$
;

-- public.resolve_pending_sale(p_store_id uuid, p_actor_id uuid, p_request_id uuid, p_close boolean)
CREATE OR REPLACE FUNCTION public.resolve_pending_sale(p_store_id uuid, p_actor_id uuid, p_request_id uuid, p_close boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE prev velora_private.sale_requests%ROWTYPE; t public.transactions%ROWTYPE; closed_actor uuid; bal bigint; actor_role text;
BEGIN
 IF p_request_id IS NULL OR p_close IS NULL THEN RAISE EXCEPTION 'Invalid request' USING ERRCODE='22023';END IF;
 -- Even an unrecorded or previously closed request requires active POS access.
 actor_role:=public.require_pos_access(p_store_id,p_actor_id,true)->>'role';
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store_id::text||':sale:'||p_request_id::text,0));
 SELECT * INTO prev FROM velora_private.sale_requests WHERE store_id=p_store_id AND request_id=p_request_id;
 IF FOUND THEN
 IF prev.actor_id IS DISTINCT FROM p_actor_id THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 -- set_cashier_branch locks the same membership before updating the assignment.
 IF actor_role='cashier' THEN
   IF EXISTS (SELECT 1 FROM public.store_cashier_branches
              WHERE store_id=p_store_id AND user_id=p_actor_id AND branch_id IS DISTINCT FROM prev.branch_id)
   THEN RAISE EXCEPTION 'Access denied: assigned branch required' USING ERRCODE='42501'; END IF;
   IF prev.branch_id IS NOT NULL THEN
     PERFORM 1 FROM public.store_branches
     WHERE id=prev.branch_id AND store_id=p_store_id AND is_active FOR SHARE;
     IF NOT FOUND THEN RAISE EXCEPTION 'Access denied: branch unavailable' USING ERRCODE='42501'; END IF;
   END IF;
 END IF;
 SELECT * INTO STRICT t FROM public.transactions WHERE id=prev.transaction_id AND store_id=p_store_id;
 SELECT points_balance INTO bal FROM public.customers WHERE id=prev.customer_id AND store_id=p_store_id AND status='active';
 RETURN jsonb_build_object('success',true,'state','recorded','transaction_id',t.id,'status',t.status,'reference_number',t.reference_number,'amount',t.amount,'points_earned',t.points_earned,'customer_id',t.customer_id,'new_balance',bal);
 END IF;
 SELECT actor_id INTO closed_actor FROM velora_private.abandoned_sale_requests WHERE store_id=p_store_id AND request_id=p_request_id;
 IF FOUND THEN
 IF closed_actor IS DISTINCT FROM p_actor_id THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 RETURN jsonb_build_object('success',true,'state','closed');
 END IF;
 IF p_close THEN
 INSERT INTO velora_private.abandoned_sale_requests(store_id,request_id,actor_id) VALUES(p_store_id,p_request_id,p_actor_id);
 RETURN jsonb_build_object('success',true,'state','closed');
 END IF;
 RETURN jsonb_build_object('success',true,'state','not_found');
END; $function$
;

-- public.review_referral(p_store_id uuid, p_actor_id uuid, p_referral_id uuid, p_approve boolean)
CREATE OR REPLACE FUNCTION public.review_referral(p_store_id uuid, p_actor_id uuid, p_referral_id uuid, p_approve boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE f velora_private.referrals%ROWTYPE;tx uuid;v_status text;
BEGIN
 PERFORM public.get_referral_settings(p_store_id,p_actor_id);
 IF p_approve IS NULL THEN RAISE EXCEPTION 'Invalid review' USING ERRCODE='22023';END IF;
 v_status:=CASE WHEN p_approve THEN 'approved' ELSE 'rejected' END;
 SELECT * INTO f FROM velora_private.referrals WHERE id=p_referral_id AND store_id=p_store_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Referral not found' USING ERRCODE='P0002';END IF;
 IF f.status=v_status THEN RETURN jsonb_build_object('success',true,'status',f.status,'replayed',true);END IF;
 IF f.status<>'pending' THEN RAISE EXCEPTION 'Already reviewed' USING ERRCODE='22023';END IF;
 IF p_approve THEN
 SELECT id INTO tx FROM public.transactions WHERE store_id=p_store_id AND customer_id=f.referred_id AND status='completed' AND amount>=f.min_purchase AND created_at>=f.created_at ORDER BY created_at,id LIMIT 1 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Qualifying purchase required' USING ERRCODE='22023';END IF;
 IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=f.referred_id AND store_id=p_store_id AND status='active') THEN RAISE EXCEPTION 'Customer blocked' USING ERRCODE='22023';END IF;
 PERFORM public.adjust_customer_points(p_store_id,f.referrer_id,f.bonus_points,'Referral reward: '||f.id::text,p_actor_id);
 END IF;
 UPDATE velora_private.referrals SET status=v_status,approved_transaction_id=tx,reviewed_by=p_actor_id,reviewed_at=now() WHERE id=f.id;
 RETURN jsonb_build_object('success',true,'status',v_status,'replayed',false);
END; $function$
;

-- public.save_store_branch(p_store_id uuid, p_actor_id uuid, p_branch_id uuid, p_code text, p_name text, p_address text, p_is_active boolean)
CREATE OR REPLACE FUNCTION public.save_store_branch(p_store_id uuid, p_actor_id uuid, p_branch_id uuid, p_code text, p_name text, p_address text, p_is_active boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_id uuid;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_code IS NULL OR p_code !~ '^[a-z0-9][a-z0-9_-]{0,39}$' OR p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 120 OR p_address IS NULL OR length(p_address)>300 OR p_is_active IS NULL THEN RAISE EXCEPTION 'Invalid branch details' USING ERRCODE='22023'; END IF;
 IF p_branch_id IS NULL THEN
 INSERT INTO public.store_branches(store_id,code,name,address,is_active) VALUES(p_store_id,p_code,btrim(p_name),btrim(p_address),p_is_active) RETURNING id INTO v_id;
 ELSE
 UPDATE public.store_branches SET code=p_code,name=btrim(p_name),address=btrim(p_address),is_active=p_is_active WHERE id=p_branch_id AND store_id=p_store_id RETURNING id INTO v_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Branch not found' USING ERRCODE='P0002'; END IF;
 END IF;
 RETURN jsonb_build_object('success',true,'branch_id',v_id);
END; $function$
;

-- public.save_store_card_branding(p_store_id uuid, p_actor_id uuid, p_title text, p_logo text, p_cover text, p_background text, p_text text, p_accent text, p_reward text, p_layout text)
CREATE OR REPLACE FUNCTION public.save_store_card_branding(p_store_id uuid, p_actor_id uuid, p_title text, p_logo text, p_cover text, p_background text, p_text text, p_accent text, p_reward text, p_layout text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM public.get_store_card_branding(p_store_id,p_actor_id);
 IF p_title IS NULL OR p_logo IS NULL OR p_cover IS NULL OR p_background IS NULL OR p_text IS NULL OR p_accent IS NULL OR p_reward IS NULL OR p_layout IS NULL THEN RAISE EXCEPTION 'Missing branding fields' USING ERRCODE='22023';END IF;
 INSERT INTO velora_private.card_branding(store_id,program_title,logo_url,cover_url,background_color,text_color,accent_color,reward_text,layout)
 VALUES(p_store_id,btrim(p_title),btrim(p_logo),btrim(p_cover),upper(p_background),upper(p_text),upper(p_accent),btrim(p_reward),p_layout)
 ON CONFLICT(store_id) DO UPDATE SET program_title=excluded.program_title,logo_url=excluded.logo_url,cover_url=excluded.cover_url,background_color=excluded.background_color,text_color=excluded.text_color,accent_color=excluded.accent_color,reward_text=excluded.reward_text,layout=excluded.layout,updated_at=now();
 RETURN public.get_store_card_branding(p_store_id,p_actor_id);
END; $function$
;

-- public.save_store_card_branding_v2(p_store_id uuid, p_actor_id uuid, p_title text, p_logo text, p_cover text, p_background text, p_text text, p_accent text, p_reward text, p_layout text, p_value_per_point numeric)
CREATE OR REPLACE FUNCTION public.save_store_card_branding_v2(p_store_id uuid, p_actor_id uuid, p_title text, p_logo text, p_cover text, p_background text, p_text text, p_accent text, p_reward text, p_layout text, p_value_per_point numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF p_value_per_point IS NOT NULL AND (p_value_per_point<=0 OR p_value_per_point>1000 OR p_value_per_point='NaN'::numeric) THEN
  RAISE EXCEPTION 'Invalid points redemption value' USING ERRCODE='22023';
 END IF;
 PERFORM public.save_store_card_branding(p_store_id,p_actor_id,p_title,p_logo,p_cover,p_background,p_text,p_accent,p_reward,p_layout);
 UPDATE velora_private.card_branding
 SET points_value_egp_per_point=p_value_per_point,updated_at=now()
 WHERE store_id=p_store_id;
 RETURN public.get_store_card_branding(p_store_id,p_actor_id);
END;$function$
;

-- public.set_cashback_program(p_store_id uuid, p_actor_id uuid, p_enabled boolean, p_rate numeric)
CREATE OR REPLACE FUNCTION public.set_cashback_program(p_store_id uuid, p_actor_id uuid, p_enabled boolean, p_rate numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 IF p_enabled IS NULL OR p_rate IS NULL OR p_rate<=0 OR p_rate>100 OR p_rate<>round(p_rate,2) THEN RAISE EXCEPTION 'Invalid cashback rate' USING ERRCODE='22023';END IF;
 INSERT INTO velora_private.cashback_programs(store_id,enabled,rate) VALUES(p_store_id,p_enabled,p_rate) ON CONFLICT(store_id) DO UPDATE SET enabled=excluded.enabled,rate=excluded.rate,updated_at=now();
 RETURN velora_private.cashback_state(p_store_id,NULL);
END; $function$
;

-- public.set_cashier_branch(p_store_id uuid, p_actor_id uuid, p_user_id uuid, p_branch_id uuid)
CREATE OR REPLACE FUNCTION public.set_cashier_branch(p_store_id uuid, p_actor_id uuid, p_user_id uuid, p_branch_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.role='owner' AND m.status='active' AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 PERFORM 1 FROM public.store_members WHERE store_id=p_store_id AND user_id=p_user_id AND role='cashier' AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active cashier required' USING ERRCODE='22023';END IF;
 IF p_branch_id IS NULL THEN DELETE FROM public.store_cashier_branches WHERE store_id=p_store_id AND user_id=p_user_id;
 ELSE
 PERFORM 1 FROM public.store_branches WHERE id=p_branch_id AND store_id=p_store_id AND is_active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid branch' USING ERRCODE='22023';END IF;
 INSERT INTO public.store_cashier_branches(store_id,user_id,branch_id) VALUES(p_store_id,p_user_id,p_branch_id) ON CONFLICT(store_id,user_id) DO UPDATE SET branch_id=excluded.branch_id,updated_at=now();
 END IF;
 RETURN jsonb_build_object('success',true,'branch_id',p_branch_id);
END; $function$
;

-- public.set_loyalty_mode(p_store_id uuid, p_actor_id uuid, p_mode text, p_stamps_required integer, p_reward_name text)
CREATE OR REPLACE FUNCTION public.set_loyalty_mode(p_store_id uuid, p_actor_id uuid, p_mode text, p_stamps_required integer DEFAULT NULL::integer, p_reward_name text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_program uuid;
BEGIN
 IF p_mode IS NULL OR p_mode NOT IN ('points','stamps','hybrid') THEN RAISE EXCEPTION 'Invalid loyalty mode' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.stores WHERE id=p_store_id AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_mode IN ('points','hybrid') THEN
   SELECT id INTO v_program FROM public.loyalty_programs WHERE store_id=p_store_id ORDER BY is_active DESC,created_at DESC NULLS LAST,id LIMIT 1 FOR UPDATE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Configure a points program first' USING ERRCODE='22023'; END IF;
   UPDATE public.loyalty_programs SET is_active=true WHERE id=v_program AND store_id=p_store_id;
 ELSE
   UPDATE public.loyalty_programs SET is_active=false WHERE store_id=p_store_id AND is_active;
 END IF;
 IF p_mode IN ('stamps','hybrid') THEN
   PERFORM public.set_stamp_program(p_store_id,p_actor_id,true,p_stamps_required,p_reward_name);
 ELSE
   UPDATE velora_private.stamp_programs SET enabled=false,updated_at=now() WHERE store_id=p_store_id;
 END IF;
 RETURN public.get_stamp_state(p_store_id,p_actor_id,NULL);
END; $function$
;

-- public.set_referral_settings(p_store_id uuid, p_actor_id uuid, p_enabled boolean, p_bonus_points integer, p_min_purchase numeric)
CREATE OR REPLACE FUNCTION public.set_referral_settings(p_store_id uuid, p_actor_id uuid, p_enabled boolean, p_bonus_points integer, p_min_purchase numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM public.get_referral_settings(p_store_id,p_actor_id);
 IF p_enabled IS NULL OR p_bonus_points IS NULL OR p_bonus_points NOT BETWEEN 1 AND 1000000 OR p_min_purchase IS NULL OR p_min_purchase<=0 OR p_min_purchase>100000000 OR p_min_purchase<>round(p_min_purchase,2) THEN RAISE EXCEPTION 'Invalid referral settings' USING ERRCODE='22023';END IF;
 IF p_enabled AND NOT EXISTS(SELECT 1 FROM public.loyalty_programs WHERE store_id=p_store_id AND is_active) THEN RAISE EXCEPTION 'Enable points first' USING ERRCODE='22023';END IF;
 INSERT INTO velora_private.referral_programs(store_id,enabled,bonus_points,min_purchase) VALUES(p_store_id,p_enabled,p_bonus_points,p_min_purchase) ON CONFLICT(store_id) DO UPDATE SET enabled=excluded.enabled,bonus_points=excluded.bonus_points,min_purchase=excluded.min_purchase,updated_at=now();
 RETURN public.get_referral_settings(p_store_id,p_actor_id);
END; $function$
;

-- public.set_stamp_program(p_store_id uuid, p_actor_id uuid, p_enabled boolean, p_stamps_required integer, p_reward_name text)
CREATE OR REPLACE FUNCTION public.set_stamp_program(p_store_id uuid, p_actor_id uuid, p_enabled boolean, p_stamps_required integer, p_reward_name text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN
 RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_enabled IS NULL OR p_stamps_required IS NULL OR p_stamps_required NOT BETWEEN 2 AND 100 OR p_reward_name IS NULL OR length(btrim(p_reward_name)) NOT BETWEEN 2 AND 120 THEN RAISE EXCEPTION 'Invalid stamp settings' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM public.stores WHERE id=p_store_id AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 IF NOT p_enabled AND NOT EXISTS(SELECT 1 FROM public.loyalty_programs WHERE store_id=p_store_id AND is_active) THEN RAISE EXCEPTION 'Choose Points or Hybrid before disabling stamps' USING ERRCODE='22023';END IF;
 INSERT INTO velora_private.stamp_programs(store_id,enabled,stamps_required,reward_name)
 VALUES(p_store_id,p_enabled,p_stamps_required,btrim(p_reward_name))
 ON CONFLICT(store_id) DO UPDATE SET enabled=excluded.enabled,stamps_required=excluded.stamps_required,reward_name=excluded.reward_name,updated_at=now();
 RETURN public.get_stamp_state(p_store_id,p_actor_id,NULL);
END; $function$
;

-- public.set_tier_settings(p_store_id uuid, p_actor_id uuid, p_enabled boolean, p_silver numeric, p_gold numeric, p_vip numeric)
CREATE OR REPLACE FUNCTION public.set_tier_settings(p_store_id uuid, p_actor_id uuid, p_enabled boolean, p_silver numeric, p_gold numeric, p_vip numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 PERFORM public.get_tier_settings(p_store_id,p_actor_id);
 IF p_enabled IS NULL OR p_silver IS NULL OR p_gold IS NULL OR p_vip IS NULL OR p_silver<=0 OR p_gold<=p_silver OR p_vip<=p_gold OR p_vip>1000000000 OR p_silver<>round(p_silver,2) OR p_gold<>round(p_gold,2) OR p_vip<>round(p_vip,2) THEN RAISE EXCEPTION 'Invalid tier thresholds' USING ERRCODE='22023'; END IF;
 INSERT INTO velora_private.tier_programs(store_id,enabled,silver_threshold,gold_threshold,vip_threshold) VALUES(p_store_id,p_enabled,p_silver,p_gold,p_vip)
 ON CONFLICT(store_id) DO UPDATE SET enabled=excluded.enabled,silver_threshold=excluded.silver_threshold,gold_threshold=excluded.gold_threshold,vip_threshold=excluded.vip_threshold,updated_at=now();
 RETURN public.get_tier_settings(p_store_id,p_actor_id);
END; $function$
;

-- public.spend_cashback(p_store_id uuid, p_actor_id uuid, p_customer_id uuid, p_request_id uuid, p_amount numeric, p_reference_number text)
CREATE OR REPLACE FUNCTION public.spend_cashback(p_store_id uuid, p_actor_id uuid, p_customer_id uuid, p_request_id uuid, p_amount numeric, p_reference_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE access_ctx jsonb; bal numeric; prior velora_private.cashback_events%ROWTYPE; ref text; eventid uuid;
BEGIN
 IF p_request_id IS NULL OR p_amount IS NULL OR p_amount<=0 OR p_amount>100000000 OR p_amount<>round(p_amount,2) OR p_reference_number IS NULL OR length(btrim(p_reference_number)) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid credit request' USING ERRCODE='22023';END IF;
 access_ctx:=public.require_pos_access(p_store_id,p_actor_id,true);
 PERFORM public.get_cashback_state(p_store_id,p_actor_id,p_customer_id);
 ref:=upper(translate(btrim(p_reference_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store_id::text||':cashback:'||p_request_id::text,0));
 PERFORM 1 FROM public.customers WHERE id=p_customer_id AND store_id=p_store_id AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found or blocked' USING ERRCODE='P0002';END IF;
 SELECT coalesce(sum(delta),0) INTO bal FROM velora_private.cashback_events WHERE store_id=p_store_id AND customer_id=p_customer_id;
 SELECT * INTO prior FROM velora_private.cashback_events WHERE store_id=p_store_id AND request_id=p_request_id;
 IF FOUND THEN
  IF access_ctx->>'role'='cashier' AND prior.assigned_branch_id IS DISTINCT FROM (access_ctx->>'assigned_branch_id')::uuid THEN
   RAISE EXCEPTION 'Access denied: branch changed' USING ERRCODE='42501';
  END IF;
 IF prior.actor_id IS DISTINCT FROM p_actor_id OR prior.customer_id IS DISTINCT FROM p_customer_id OR prior.delta IS DISTINCT FROM -p_amount OR prior.reference_number IS DISTINCT FROM ref THEN RAISE EXCEPTION 'Request ID already used' USING ERRCODE='22023';END IF;
 RETURN jsonb_build_object('success',true,'balance',bal,'amount',p_amount,'event_id',prior.id,'replayed',true);
 END IF;
 PERFORM velora_private.require_receipt_scope(p_store_id,p_customer_id,(access_ctx->>'assigned_branch_id')::uuid,ref,'spend');
 IF EXISTS(SELECT 1 FROM public.transactions WHERE store_id=p_store_id AND upper(btrim(reference_number))=ref AND status='cancelled') THEN RAISE EXCEPTION 'Receipt cancelled' USING ERRCODE='22023';END IF;
 IF p_amount>bal THEN RAISE EXCEPTION 'Insufficient credit' USING ERRCODE='22023';END IF;
 INSERT INTO velora_private.cashback_events(store_id,customer_id,actor_id,request_id,delta,kind,reference_number,assigned_branch_id) VALUES(p_store_id,p_customer_id,p_actor_id,p_request_id,-p_amount,'spend',ref,(access_ctx->>'assigned_branch_id')::uuid) RETURNING id INTO eventid;
 RETURN jsonb_build_object('success',true,'balance',bal-p_amount,'amount',p_amount,'event_id',eventid,'replayed',false);
END; $function$
;

-- public.update_store_member_status(p_store_id uuid, p_employee_user_id uuid, p_status text, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.update_store_member_status(p_store_id uuid, p_employee_user_id uuid, p_status text, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_role text;
begin
  if p_status not in ('active', 'inactive') then
    raise exception 'Invalid status';
  end if;

  if p_employee_user_id = p_actor_id then
    raise exception 'Cannot change your own status';
  end if;

  if not exists (
    select 1
    from public.store_members
    where store_id = p_store_id
      and user_id = p_actor_id
      and role = 'owner'
      and status = 'active'
  ) then
    raise exception 'Only active store owners can manage employee status';
  end if;

  IF NOT EXISTS (SELECT 1 FROM public.stores WHERE id=p_store_id AND status='active') THEN
    RAISE EXCEPTION 'Store not found or inactive';
  END IF;

  select role into v_role
  from public.store_members
  where store_id = p_store_id
    and user_id = p_employee_user_id
  for update;

  if not found then
    raise exception 'Employee not found';
  end if;

  if v_role = 'owner' then
    raise exception 'Cannot change owner status';
  end if;

  update public.store_members
  set status = p_status
  where store_id = p_store_id
    and user_id = p_employee_user_id;

  return jsonb_build_object(
    'success', true,
    'employee_user_id', p_employee_user_id,
    'status', p_status
  );
end;
$function$
;

-- velora_private.award_cashback_on_sale()
CREATE OR REPLACE FUNCTION velora_private.award_cashback_on_sale()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_rate numeric;v_credit numeric;
BEGIN
 IF NEW.status<>'completed' THEN RETURN NEW;END IF;
 SELECT rate INTO v_rate FROM velora_private.cashback_programs WHERE store_id=NEW.store_id AND enabled;
 IF NOT FOUND THEN RETURN NEW;END IF;
 v_credit:=trunc(NEW.amount*v_rate/100,2);
 IF v_credit>0 THEN
 INSERT INTO velora_private.cashback_events(store_id,customer_id,transaction_id,delta,kind,reference_number) VALUES(NEW.store_id,NEW.customer_id,NEW.id,v_credit,'earn',NEW.reference_number);
 END IF;
 RETURN NEW;
END; $function$
;

-- velora_private.calculate_tier(p_store_id uuid, p_customer_id uuid)
CREATE OR REPLACE FUNCTION velora_private.calculate_tier(p_store_id uuid, p_customer_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE cfg velora_private.tier_programs%ROWTYPE; spend numeric; level text; next_level text; next_target numeric; curr text;
BEGIN
 SELECT * INTO cfg FROM velora_private.tier_programs WHERE store_id=p_store_id AND enabled;
 IF NOT FOUND THEN RETURN NULL; END IF;
 SELECT coalesce(sum(amount),0) INTO spend FROM public.transactions WHERE store_id=p_store_id AND customer_id=p_customer_id AND status='completed';
 SELECT currency INTO curr FROM public.loyalty_programs WHERE store_id=p_store_id ORDER BY is_active DESC,created_at DESC,id LIMIT 1;
 IF spend>=cfg.vip_threshold THEN level:='VIP';
 ELSIF spend>=cfg.gold_threshold THEN level:='Gold';next_level:='VIP';next_target:=cfg.vip_threshold;
 ELSIF spend>=cfg.silver_threshold THEN level:='Silver';next_level:='Gold';next_target:=cfg.gold_threshold;
 ELSE level:='Member';next_level:='Silver';next_target:=cfg.silver_threshold; END IF;
 RETURN jsonb_build_object('level',level,'lifetime_spend',spend,'currency',curr,'next_level',next_level,'next_threshold',next_target,'remaining',CASE WHEN next_target IS NULL THEN 0 ELSE greatest(next_target-spend,0) END);
END; $function$
;

-- velora_private.cashback_state(p_store_id uuid, p_customer_id uuid)
CREATE OR REPLACE FUNCTION velora_private.cashback_state(p_store_id uuid, p_customer_id uuid DEFAULT NULL::uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE cfg velora_private.cashback_programs%ROWTYPE; bal numeric:=0;curr text;
BEGIN
 SELECT * INTO cfg FROM velora_private.cashback_programs WHERE store_id=p_store_id;
 SELECT currency INTO curr FROM public.loyalty_programs WHERE store_id=p_store_id ORDER BY is_active DESC,created_at DESC,id LIMIT 1;
 IF p_customer_id IS NOT NULL THEN
 SELECT coalesce(sum(delta),0) INTO bal FROM velora_private.cashback_events WHERE store_id=p_store_id AND customer_id=p_customer_id;
 END IF;
 RETURN jsonb_build_object('success',true,'enabled',coalesce(cfg.enabled,false),'rate',cfg.rate,'balance',bal,'currency',curr);
END; $function$
;

-- velora_private.require_receipt_scope(p_store_id uuid, p_customer_id uuid, p_branch_id uuid, p_reference text, p_kind text)
CREATE OR REPLACE FUNCTION velora_private.require_receipt_scope(p_store_id uuid, p_customer_id uuid, p_branch_id uuid, p_reference text, p_kind text)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
BEGIN
 -- All callers already hold their customer row. Serialize the normalized receipt
 -- across different customers too, even if a standalone stamp or spend arrives first.
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store_id::text||':receipt:'||p_reference,0));
 -- A VL- code always denotes a trusted receipt, even for credit spends or legacy stores.
 -- Ordinary standalone cashback references remain supported.
 IF p_reference LIKE 'VL-%' OR (p_kind IN ('sale','stamp') AND
    (SELECT require_verified_receipts FROM public.stores WHERE id=p_store_id FOR SHARE)) THEN
  PERFORM 1 FROM velora_private.issued_receipts
   WHERE verification_code=p_reference AND store_id=p_store_id AND voided_at IS NULL AND issued_at<=now()
   FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'تعذر التحقق من الفاتورة لهذا المتجر. راجع كود التحقق وحالة الفاتورة.' USING ERRCODE='22023';END IF;
 END IF;
 -- Keep same-kind duplicate handling in the existing unique indexes.
 IF (p_kind<>'sale' AND EXISTS (
     SELECT 1 FROM public.transactions t
     WHERE t.store_id=p_store_id AND upper(btrim(t.reference_number))=p_reference
       AND (t.customer_id<>p_customer_id OR
            (p_branch_id IS NOT NULL AND t.branch_id IS DISTINCT FROM p_branch_id))
    )) OR (p_kind<>'stamp' AND EXISTS (
     SELECT 1 FROM velora_private.stamp_events e
     WHERE e.store_id=p_store_id AND e.event_type='earn' AND e.reference_number=p_reference
       AND (e.customer_id<>p_customer_id OR (e.assigned_branch_id IS NOT NULL
            AND (p_kind='sale' OR p_branch_id IS NOT NULL) AND e.assigned_branch_id IS DISTINCT FROM p_branch_id))
    )) OR (p_kind<>'spend' AND EXISTS (
     SELECT 1 FROM velora_private.cashback_events e
     WHERE e.store_id=p_store_id AND e.kind='spend' AND e.reference_number=p_reference
       AND (e.customer_id<>p_customer_id OR (e.assigned_branch_id IS NOT NULL
            AND (p_kind='sale' OR p_branch_id IS NOT NULL) AND e.assigned_branch_id IS DISTINCT FROM p_branch_id))
    )) THEN
  RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';
 END IF;
END; $function$
;

-- velora_private.record_sale_core(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text, p_actor_id uuid, p_branch_id uuid)
CREATE OR REPLACE FUNCTION velora_private.record_sale_core(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text, p_actor_id uuid, p_branch_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE
  v_customer_balance bigint;
  v_points_rate numeric;
  v_points bigint;
  v_transaction_id uuid;
  v_new_balance bigint;
  v_store_status text;
  v_role text; v_assigned uuid; v_reference text;
BEGIN
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 100000000 OR p_amount='NaN'::numeric OR p_amount<>round(p_amount,2) THEN
    RAISE EXCEPTION 'Invalid invoice amount';
  END IF;

  IF p_reference_number IS NULL
     OR length(trim(p_reference_number)) < 1
     OR length(trim(p_reference_number)) > 100 THEN
    RAISE EXCEPTION 'Valid invoice number is required';
  END IF;

  SELECT sm.role INTO v_role FROM public.store_members sm WHERE sm.store_id=p_store_id AND sm.user_id=p_actor_id AND sm.status='active' AND sm.role IN ('owner','admin','cashier') FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Access denied: inactive or unauthorized membership'; END IF;
  SELECT branch_id INTO v_assigned FROM public.store_cashier_branches WHERE store_id=p_store_id AND user_id=p_actor_id;
  IF v_role='cashier' AND v_assigned IS NOT NULL AND p_branch_id IS DISTINCT FROM v_assigned THEN RAISE EXCEPTION 'Access denied: assigned branch required' USING ERRCODE='42501';END IF;
  IF p_branch_id IS NOT NULL THEN
   PERFORM 1 FROM public.store_branches WHERE store_id=p_store_id AND id=p_branch_id AND is_active FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Branch not found or inactive' USING ERRCODE='22023';END IF;
  END IF;
  SELECT s.status
  INTO v_store_status
  FROM public.stores s
  WHERE s.id = p_store_id;

  IF v_store_status IS DISTINCT FROM 'active' THEN
    RAISE EXCEPTION 'Store is inactive or not found';
  END IF;

  SELECT lp.points_per_currency
  INTO v_points_rate
  FROM public.loyalty_programs lp
  WHERE lp.store_id = p_store_id
    AND lp.is_active = true
  ORDER BY lp.created_at DESC
  LIMIT 1;

  IF NOT FOUND THEN
    IF EXISTS(SELECT 1 FROM velora_private.stamp_programs WHERE store_id=p_store_id AND enabled) THEN
      v_points_rate:=0;
    ELSE
      RAISE EXCEPTION 'No active loyalty program';
    END IF;
  ELSIF v_points_rate IS NULL OR v_points_rate <= 0 THEN
    RAISE EXCEPTION 'No active loyalty program';
  END IF;

  SELECT c.points_balance
  INTO v_customer_balance
  FROM public.customers c
  WHERE c.id = p_customer_id
    AND c.store_id = p_store_id
    AND c.status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found or inactive';
  END IF;

  IF floor(p_amount * v_points_rate) > 9223372036854775807::numeric - v_customer_balance OR v_points_rate = 'NaN'::numeric THEN
    RAISE EXCEPTION 'Points balance exceeds allowed limit';
  END IF;
  v_points := floor(p_amount * v_points_rate)::bigint;

  v_reference:=upper(translate(btrim(p_reference_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'));
  PERFORM velora_private.require_receipt_scope(p_store_id,p_customer_id,p_branch_id,v_reference,'sale');
  IF EXISTS(SELECT 1 FROM velora_private.issued_receipts WHERE verification_code=v_reference
    AND store_id=p_store_id AND amount<>p_amount) THEN
   RAISE EXCEPTION 'الإجمالي لا يطابق الفاتورة. راجع المبلغ قبل الاعتماد.' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.transactions (
    store_id,
    customer_id,
    amount,
    points_earned,
    reference_number,
    branch_id,
    status
  )
  VALUES (
    p_store_id,
    p_customer_id,
    p_amount,
    v_points,
    v_reference,
    p_branch_id,
    'completed'
  )
  RETURNING id INTO v_transaction_id;

  v_new_balance := v_customer_balance + v_points;

  UPDATE public.customers
  SET points_balance = v_new_balance
  WHERE id = p_customer_id
    AND store_id = p_store_id;

  IF v_points > 0 THEN
    INSERT INTO public.points_ledger (
      store_id,
      customer_id,
      transaction_id,
      points_change,
      reason
    )
    VALUES (
      p_store_id,
      p_customer_id,
      v_transaction_id,
      v_points,
      'Points earned from invoice ' || trim(p_reference_number)
    );
  END IF;

  RETURN jsonb_build_object(
    'success', true,
    'transaction_id', v_transaction_id,
    'amount', p_amount,
    'branch_id',p_branch_id,
    'points_earned', v_points,
    'new_balance', v_new_balance
  );
END;
$function$
;

-- velora_private.issue_paid_receipt(p_store uuid, p_source text, p_total numeric)
CREATE OR REPLACE FUNCTION velora_private.issue_paid_receipt(p_store uuid,p_source text,p_total numeric)
RETURNS text
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
-- Trusted server integration only: determine merchant from authenticated POS mapping.
DECLARE code text; source_key text:=upper(translate(btrim(p_source),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'));
BEGIN
 IF p_store IS NULL OR source_key IS NULL OR length(source_key) NOT BETWEEN 1 AND 120 OR p_total IS NULL OR p_total<=0 OR p_total>100000000 OR p_total<>round(p_total,2) THEN
  RAISE EXCEPTION 'Invalid paid receipt' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stores WHERE id=p_store AND status='active' AND require_verified_receipts) THEN
  RAISE EXCEPTION 'Receipt verification not configured' USING ERRCODE='22023';
 END IF;
 INSERT INTO velora_private.issued_receipts(store_id,source_invoice_id,amount)
 VALUES(p_store,source_key,p_total)
 ON CONFLICT(store_id,source_invoice_id) DO NOTHING;
 SELECT verification_code INTO code FROM velora_private.issued_receipts
 WHERE store_id=p_store AND source_invoice_id=source_key AND amount=p_total AND voided_at IS NULL FOR SHARE;
 IF code IS NULL THEN RAISE EXCEPTION 'Receipt unavailable' USING ERRCODE='22023';END IF;
 RETURN code;
END; $function$;
REVOKE ALL ON FUNCTION velora_private.issue_paid_receipt(uuid,text,numeric) FROM PUBLIC,anon,authenticated,service_role;

-- velora_private.void_paid_receipt(p_store uuid, p_source text, p_total numeric)
CREATE OR REPLACE FUNCTION velora_private.void_paid_receipt(p_store uuid,p_source text,p_total numeric)
RETURNS jsonb
LANGUAGE plpgsql
SET search_path TO ''
AS $function$
DECLARE receipt velora_private.issued_receipts%ROWTYPE;
 source_key text:=upper(translate(btrim(p_source),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'));
 replayed boolean; pending_sale boolean; pending_stamp boolean; pending_credit boolean;
BEGIN
 -- Private source cancellation, not an automatic loyalty reversal.
 IF p_store IS NULL OR source_key IS NULL OR length(source_key) NOT BETWEEN 1 AND 120 OR p_total IS NULL OR p_total<=0 OR p_total>100000000 OR p_total<>round(p_total,2) THEN
  RAISE EXCEPTION 'Invalid paid receipt' USING ERRCODE='22023';
 END IF;
 -- Row lock serializes source cancellation with the share lock taken by loyalty claims.
 -- Existing receipts can be voided even after a merchant has been suspended.
 SELECT * INTO receipt FROM velora_private.issued_receipts
 WHERE store_id=p_store AND source_invoice_id=source_key AND amount=p_total
 FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Receipt unavailable' USING ERRCODE='22023';END IF;
 replayed:=receipt.voided_at IS NOT NULL;
 IF NOT replayed THEN
  UPDATE velora_private.issued_receipts SET voided_at=clock_timestamp()
  WHERE verification_code=receipt.verification_code
  RETURNING * INTO receipt;
 END IF;
 -- The row lock blocks new verified claims until this void commits. Report
 -- outstanding awards without exposing customer identities or modifying balances.
 SELECT EXISTS(SELECT 1 FROM public.transactions WHERE store_id=p_store
  AND reference_number=receipt.verification_code AND status='completed') INTO pending_sale;
 SELECT EXISTS(SELECT 1 FROM velora_private.stamp_events e WHERE e.store_id=p_store
  AND e.reference_number=receipt.verification_code AND e.event_type='earn'
  AND NOT EXISTS(SELECT 1 FROM velora_private.stamp_events r WHERE r.reverses_event_id=e.id AND r.store_id=e.store_id AND r.customer_id=e.customer_id AND r.event_type='reverse_earn')) INTO pending_stamp;
 SELECT EXISTS(SELECT 1 FROM velora_private.cashback_events e WHERE e.store_id=p_store
  AND e.reference_number=receipt.verification_code AND e.kind='spend'
  AND NOT EXISTS(SELECT 1 FROM velora_private.cashback_events r WHERE r.reverses_event_id=e.id AND r.store_id=e.store_id AND r.customer_id=e.customer_id AND r.kind='reverse_spend')) INTO pending_credit;
 RETURN jsonb_build_object('success',true,'verification_code',receipt.verification_code,
  'voided_at',receipt.voided_at,'replayed',replayed,
  'requires_reconciliation',pending_sale OR pending_stamp OR pending_credit,
  'pending_sale',pending_sale,'linked_stamp',pending_stamp,'linked_credit_spend',pending_credit);
END; $function$;
REVOKE ALL ON FUNCTION velora_private.void_paid_receipt(uuid,text,numeric) FROM PUBLIC,anon,authenticated,service_role;

-- public.save_store_card_branding_v3(p_store_id uuid, p_actor_id uuid, p_title text, p_logo text, p_cover text, p_background text, p_text text, p_accent text, p_reward text, p_layout text, p_value_per_point numeric, p_stamp_mark text)
CREATE OR REPLACE FUNCTION public.save_store_card_branding_v3(p_store_id uuid, p_actor_id uuid, p_title text, p_logo text, p_cover text, p_background text, p_text text, p_accent text, p_reward text, p_layout text, p_value_per_point numeric, p_stamp_mark text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
BEGIN
 IF p_stamp_mark IS NULL OR p_stamp_mark NOT IN ('check','star','heart','coffee') THEN
  RAISE EXCEPTION 'Invalid stamp artwork' USING ERRCODE='22023';
 END IF;
 PERFORM public.save_store_card_branding_v2(p_store_id,p_actor_id,p_title,p_logo,p_cover,p_background,p_text,p_accent,p_reward,p_layout,p_value_per_point);
 UPDATE velora_private.card_branding SET stamp_mark=p_stamp_mark,updated_at=now() WHERE store_id=p_store_id;
 RETURN public.get_store_card_branding(p_store_id,p_actor_id);
END;$function$
;

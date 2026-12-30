-- VELORA PostgreSQL function definitions; schema only, no data or credentials.
-- Generated from current deployed app database on 2026-12-28.
-- Apply AFTER creating app tables and before triggers/security; may require manual dependency ordering.

-- public.get_store_subscription_summary(p_store_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.get_store_subscription_summary(p_store_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE s public.subscriptions%ROWTYPE; v_status text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores st ON st.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND st.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 SELECT * INTO s FROM public.subscriptions WHERE store_id=p_store_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('success',true,'subscription',NULL);END IF;
 v_status:=CASE WHEN s.status IN ('active','trial') AND s.ends_at IS NOT NULL AND s.ends_at<=now() THEN 'expired' WHEN s.status IN ('active','trial') AND s.starts_at>now() THEN 'scheduled' ELSE s.status END;
 RETURN jsonb_build_object('success',true,'subscription',jsonb_build_object('plan_name',s.plan_name,'status',s.status,'effective_status',v_status,'starts_at',s.starts_at,'ends_at',s.ends_at,'agreed_price',s.agreed_price,'agreed_currency',s.agreed_currency,'billing_period',s.billing_period));
END; $function$
;

-- public.get_tier_settings(p_store_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.get_tier_settings(p_store_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE cfg velora_private.tier_programs%ROWTYPE;curr text;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO cfg FROM velora_private.tier_programs WHERE store_id=p_store_id;
 SELECT currency INTO curr FROM public.loyalty_programs WHERE store_id=p_store_id ORDER BY is_active DESC,created_at DESC,id LIMIT 1;
 RETURN jsonb_build_object('success',true,'enabled',coalesce(cfg.enabled,false),'silver_threshold',cfg.silver_threshold,'gold_threshold',cfg.gold_threshold,'vip_threshold',cfg.vip_threshold,'currency',curr);
END; $function$
;

-- public.get_wallet_sync_snapshot(p_card_id uuid, p_issuance_id uuid)
CREATE OR REPLACE FUNCTION public.get_wallet_sync_snapshot(p_card_id uuid, p_issuance_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE w public.wallet_cards%ROWTYPE;n velora_private.native_wallet_cards%ROWTYPE;c public.customers%ROWTYPE;s public.stores%ROWTYPE;b jsonb;st jsonb;
BEGIN
 SELECT * INTO n FROM velora_private.native_wallet_cards WHERE card_id=p_card_id AND issuance_id=p_issuance_id;
 IF NOT FOUND THEN RETURN jsonb_build_object('issuance_id',p_issuance_id,'active',false);END IF;
 SELECT * INTO w FROM public.wallet_cards WHERE id=p_card_id AND status='active' AND wallet_type='web';
 IF NOT FOUND OR n.web_token_hash IS DISTINCT FROM encode(sha256(convert_to(w.public_token,'UTF8')),'hex') THEN RETURN jsonb_build_object('issuance_id',p_issuance_id,'active',false);END IF;
 SELECT * INTO c FROM public.customers WHERE id=w.customer_id AND store_id=w.store_id AND status='active';
 IF NOT FOUND THEN RETURN jsonb_build_object('issuance_id',p_issuance_id,'active',false);END IF;
 SELECT * INTO s FROM public.stores WHERE id=w.store_id AND status='active';
 IF NOT FOUND THEN RETURN jsonb_build_object('issuance_id',p_issuance_id,'active',false);END IF;
 b:=public.get_card_branding(w.public_token);st:=public.get_card_stamp_progress(w.public_token);
 RETURN jsonb_build_object('active',true,'card_id',w.id,'issuance_id',n.issuance_id,'scan_token',n.scan_token,'store_name',s.name,'logo_url',coalesce(nullif(b->>'logo_url',''),s.logo_url),'branding',b,'points_balance',c.points_balance,'points_enabled',EXISTS(SELECT 1 FROM public.loyalty_programs WHERE store_id=w.store_id AND is_active),'stamps',st);
END; $function$
;

-- public.handle_new_user()
CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
    insert into public.profiles (id, full_name, email)
    values (
        new.id,
        new.raw_user_meta_data ->> 'full_name',
        new.email
    )
    on conflict (id) do nothing;

    return new;
end;
$function$
;

-- public.is_store_admin(p_store_id uuid)
CREATE OR REPLACE FUNCTION public.is_store_admin(p_store_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ SELECT EXISTS(SELECT 1 FROM public.store_members sm JOIN public.stores s ON s.id=sm.store_id WHERE sm.store_id=p_store_id AND sm.user_id=(SELECT auth.uid()) AND sm.status='active' AND sm.role IN ('owner','admin') AND s.status='active'); $function$
;

-- public.is_store_member(p_store_id uuid)
CREATE OR REPLACE FUNCTION public.is_store_member(p_store_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$ SELECT EXISTS(SELECT 1 FROM public.store_members sm JOIN public.stores s ON s.id=sm.store_id WHERE sm.store_id=p_store_id AND sm.user_id=(SELECT auth.uid()) AND sm.status='active' AND s.status='active'); $function$
;

-- public.is_super_admin()
CREATE OR REPLACE FUNCTION public.is_super_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
    select exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
        and platform_role = 'super_admin'
    );
$function$
;

-- public.list_cashback_events(p_store_id uuid, p_actor_id uuid, p_page integer, p_limit integer)
CREATE OR REPLACE FUNCTION public.list_cashback_events(p_store_id uuid, p_actor_id uuid, p_page integer, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE total bigint;rows jsonb;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 100000 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid pagination' USING ERRCODE='22023';END IF;
 SELECT count(*) INTO total FROM velora_private.cashback_events WHERE store_id=p_store_id;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC,r.id DESC),'[]'::jsonb) INTO rows FROM
 (SELECT e.id,e.customer_id,c.full_name AS customer_name,e.transaction_id,e.actor_id,e.kind,e.delta,e.reference_number,e.created_at FROM velora_private.cashback_events e JOIN public.customers c ON c.id=e.customer_id AND c.store_id=e.store_id WHERE e.store_id=p_store_id ORDER BY e.created_at DESC,e.id DESC LIMIT p_limit OFFSET (p_page-1)::bigint*p_limit) r;
 RETURN jsonb_build_object('success',true,'events',rows,'pagination',jsonb_build_object('page',p_page,'limit',p_limit,'total',total,'total_pages',ceil(total::numeric/p_limit)));
END; $function$
;

-- public.list_referrals(p_store_id uuid, p_actor_id uuid, p_page integer, p_limit integer)
CREATE OR REPLACE FUNCTION public.list_referrals(p_store_id uuid, p_actor_id uuid, p_page integer, p_limit integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE total bigint;rows jsonb;
BEGIN
 PERFORM public.get_referral_settings(p_store_id,p_actor_id);
 IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 100000 OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid pagination' USING ERRCODE='22023';END IF;
 SELECT count(*) INTO total FROM velora_private.referrals WHERE store_id=p_store_id;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC,r.id DESC),'[]'::jsonb) INTO rows FROM (
 SELECT f.id,f.status,f.bonus_points,f.min_purchase,f.created_at, a.full_name referrer_name,b.full_name referred_name,
 EXISTS(SELECT 1 FROM public.transactions t WHERE t.store_id=f.store_id AND t.customer_id=f.referred_id AND t.status='completed' AND t.amount>=f.min_purchase AND t.created_at>=f.created_at) AS qualified
 FROM velora_private.referrals f JOIN public.customers a ON a.id=f.referrer_id AND a.store_id=f.store_id JOIN public.customers b ON b.id=f.referred_id AND b.store_id=f.store_id WHERE f.store_id=p_store_id ORDER BY f.created_at DESC,f.id DESC LIMIT p_limit OFFSET (p_page-1)::bigint*p_limit) r;
 RETURN jsonb_build_object('success',true,'referrals',rows,'pagination',jsonb_build_object('page',p_page,'limit',p_limit,'total',total,'total_pages',ceil(total::numeric/p_limit)));
END; $function$
;

-- public.list_stamp_events(p_store_id uuid, p_actor_id uuid, p_page integer, p_page_size integer)
CREATE OR REPLACE FUNCTION public.list_stamp_events(p_store_id uuid, p_actor_id uuid, p_page integer, p_page_size integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE v_rows jsonb;v_count bigint;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') AND s.status='active') THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_page IS NULL OR p_page NOT BETWEEN 1 AND 100000 OR p_page_size IS NULL OR p_page_size NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid pagination' USING ERRCODE='22023'; END IF;
 SELECT count(*) INTO v_count FROM velora_private.stamp_events WHERE store_id=p_store_id;
 SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.created_at DESC,r.id DESC),'[]'::jsonb) INTO v_rows FROM
 (SELECT e.id,e.customer_id,c.full_name AS customer_name,e.actor_id,e.event_type,e.delta,e.reference_number,e.reward_name,e.created_at
 FROM velora_private.stamp_events e JOIN public.customers c ON c.id=e.customer_id AND c.store_id=e.store_id WHERE e.store_id=p_store_id ORDER BY e.created_at DESC,e.id DESC LIMIT p_page_size OFFSET (p_page-1)::bigint*p_page_size) r;
 RETURN jsonb_build_object('success',true,'events',v_rows,'pagination',jsonb_build_object('page',p_page,'limit',p_page_size,'total',v_count,'total_pages',ceil(v_count::numeric/p_page_size)));
END; $function$
;

-- public.manage_points_adjustment(p_store_id uuid, p_actor_id uuid, p_request_id uuid, p_action text, p_customer_id uuid, p_points integer, p_reason text)
CREATE OR REPLACE FUNCTION public.manage_points_adjustment(p_store_id uuid, p_actor_id uuid, p_request_id uuid, p_action text, p_customer_id uuid DEFAULT NULL::uuid, p_points integer DEFAULT NULL::integer, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE prev velora_private.points_adjustment_requests%ROWTYPE; current_balance bigint; result jsonb; normalized_reason text;
BEGIN
 IF p_store_id IS NULL OR p_actor_id IS NULL OR p_request_id IS NULL OR p_action IS NULL OR p_action NOT IN ('submit','status','close') THEN
  RAISE EXCEPTION 'Invalid adjustment request' USING ERRCODE='22023';
 END IF;
 PERFORM 1 FROM public.store_members m WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active' AND m.role IN ('owner','admin') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.stores s WHERE s.id=p_store_id AND s.status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_action='submit' THEN
  normalized_reason:=btrim(p_reason);
  IF p_customer_id IS NULL OR p_points IS NULL OR p_points=0 OR p_points NOT BETWEEN -1000000 AND 1000000 OR normalized_reason IS NULL OR length(normalized_reason) NOT BETWEEN 3 AND 250 THEN
   RAISE EXCEPTION 'Invalid adjustment data' USING ERRCODE='22023';
  END IF;
 ELSIF p_customer_id IS NOT NULL OR p_points IS NOT NULL OR p_reason IS NOT NULL THEN
  RAISE EXCEPTION 'Unexpected adjustment payload' USING ERRCODE='22023';
 END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store_id::text||':points-adjustment:'||p_request_id::text,0));
 SELECT * INTO prev FROM velora_private.points_adjustment_requests WHERE store_id=p_store_id AND request_id=p_request_id;
 IF FOUND THEN
  IF prev.actor_id IS DISTINCT FROM p_actor_id THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
  IF prev.state='closed' THEN
   IF p_action='submit' THEN RAISE EXCEPTION 'Adjustment request closed' USING ERRCODE='22023'; END IF;
   RETURN jsonb_build_object('success',true,'request_id',p_request_id,'state','closed');
  END IF;
  IF p_action='submit' AND (prev.customer_id IS DISTINCT FROM p_customer_id OR prev.points IS DISTINCT FROM p_points OR prev.reason IS DISTINCT FROM normalized_reason) THEN
   RAISE EXCEPTION 'Request ID already used' USING ERRCODE='22023';
  END IF;
  SELECT c.points_balance INTO current_balance FROM public.customers c WHERE c.id=prev.customer_id AND c.store_id=p_store_id AND c.status='active';
  RETURN jsonb_build_object('success',true,'request_id',p_request_id,'state','applied','replayed',true,'customer_id',prev.customer_id,'points',prev.points,'balance_after',prev.balance_after::text,'current_balance',current_balance::text);
 END IF;
 IF p_action='status' THEN RETURN jsonb_build_object('success',true,'request_id',p_request_id,'state','not_found'); END IF;
 IF p_action='close' THEN
  INSERT INTO velora_private.points_adjustment_requests(store_id,request_id,actor_id,state) VALUES(p_store_id,p_request_id,p_actor_id,'closed');
  RETURN jsonb_build_object('success',true,'request_id',p_request_id,'state','closed');
 END IF;
 result:=public.adjust_customer_points(p_store_id,p_customer_id,p_points,normalized_reason,p_actor_id);
 IF result->>'success' IS DISTINCT FROM 'true' OR result->>'new_balance' IS NULL THEN RAISE EXCEPTION 'Adjustment result unavailable'; END IF;
 current_balance:=(result->>'new_balance')::bigint;
 INSERT INTO velora_private.points_adjustment_requests(store_id,request_id,actor_id,state,customer_id,points,reason,balance_after)
 VALUES(p_store_id,p_request_id,p_actor_id,'applied',p_customer_id,p_points,normalized_reason,current_balance);
 RETURN jsonb_build_object('success',true,'request_id',p_request_id,'state','applied','replayed',false,'customer_id',p_customer_id,'points',p_points,'balance_after',current_balance::text,'current_balance',current_balance::text);
END; $function$
;

-- public.manage_web_card(p_store_id uuid, p_actor_id uuid, p_card_id uuid, p_request_id uuid, p_action text, p_reason text, p_expected_version integer)
CREATE OR REPLACE FUNCTION public.manage_web_card(p_store_id uuid, p_actor_id uuid, p_card_id uuid, p_request_id uuid, p_action text, p_reason text, p_expected_version integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE c public.wallet_cards%ROWTYPE; prior velora_private.card_actions%ROWTYPE; v_token text;v_hash text;
BEGIN
 IF p_expected_version IS NULL OR p_expected_version<1 OR p_request_id IS NULL OR p_action IS NULL OR p_action NOT IN ('disable','reissue') OR p_reason IS NULL OR length(btrim(p_reason)) NOT BETWEEN 3 AND 200 THEN RAISE EXCEPTION 'Invalid card request' USING ERRCODE='22023';END IF;
 PERFORM 1 FROM public.store_members m JOIN public.stores s ON s.id=m.store_id
 WHERE m.store_id=p_store_id AND m.user_id=p_actor_id AND m.status='active'
   AND m.role IN ('owner','admin') AND s.status='active' FOR SHARE OF m,s;
 IF NOT FOUND THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store_id::text||':card:'||p_request_id::text,0));
 SELECT * INTO c FROM public.wallet_cards WHERE id=p_card_id AND store_id=p_store_id AND wallet_type='web' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Web card not found' USING ERRCODE='P0002';END IF;
 SELECT * INTO prior FROM velora_private.card_actions WHERE store_id=p_store_id AND request_id=p_request_id;
 IF FOUND THEN
 IF prior.card_id<>p_card_id OR prior.actor_id<>p_actor_id OR prior.action<>p_action
    OR prior.reason IS DISTINCT FROM btrim(p_reason) OR prior.expected_version<>p_expected_version THEN
  RAISE EXCEPTION 'Request ID already used' USING ERRCODE='22023';
 END IF;
 -- A lost response can be retried only while its result is still current.
 IF c.card_version<>prior.expected_version+1 THEN RAISE EXCEPTION 'Card changed since original request' USING ERRCODE='22023'; END IF;
 IF p_action='reissue' THEN
 IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=c.customer_id AND store_id=p_store_id AND status='active') THEN RAISE EXCEPTION 'Customer blocked' USING ERRCODE='22023';END IF;
 IF c.status<>'active' OR prior.token_hash IS DISTINCT FROM encode(sha256(convert_to(c.public_token,'UTF8')),'hex') THEN RAISE EXCEPTION 'Card changed since original request' USING ERRCODE='22023';END IF;
 v_token:=c.public_token;
 END IF;
 RETURN jsonb_build_object('success',true,'status',c.status,'public_token',v_token,'replayed',true);
 END IF;
 IF c.card_version<>p_expected_version THEN RAISE EXCEPTION 'Card changed since original request' USING ERRCODE='22023'; END IF;
 IF p_action='reissue' THEN
 IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=c.customer_id AND store_id=p_store_id AND status='active') THEN RAISE EXCEPTION 'Customer blocked' USING ERRCODE='22023';END IF;
 v_token:=replace(gen_random_uuid()::text,'-','');v_hash:=encode(sha256(convert_to(v_token,'UTF8')),'hex');
 UPDATE public.wallet_cards SET public_token=v_token,status='active',card_version=card_version+1 WHERE id=c.id;
 ELSE
 UPDATE public.wallet_cards SET status='disabled',card_version=card_version+1 WHERE id=c.id;
 END IF;
 INSERT INTO velora_private.card_actions(store_id,card_id,actor_id,request_id,action,reason,token_hash,expected_version) VALUES(p_store_id,c.id,p_actor_id,p_request_id,p_action,btrim(p_reason),v_hash,p_expected_version);
 RETURN jsonb_build_object('success',true,'status',CASE WHEN p_action='reissue' THEN 'active' ELSE 'disabled' END,'public_token',v_token,'replayed',false);
END; $function$
;

-- public.platform_assign_plan(p_store_id uuid, p_plan_id uuid, p_status text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
CREATE OR REPLACE FUNCTION public.platform_assign_plan(p_store_id uuid, p_plan_id uuid, p_status text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE p public.subscription_plans%ROWTYPE; sid uuid;
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 IF p_status IS NULL OR p_status NOT IN ('trial','active','expired','cancelled') OR p_starts_at IS NULL OR p_ends_at IS NULL OR p_ends_at<=p_starts_at THEN RAISE EXCEPTION 'Invalid subscription dates or status' USING ERRCODE='22023';END IF;
 SELECT * INTO p FROM public.subscription_plans WHERE id=p_plan_id AND is_active;
 IF NOT FOUND THEN RAISE EXCEPTION 'Plan not found or inactive' USING ERRCODE='P0002';END IF;
 INSERT INTO public.subscriptions(store_id,plan_name,plan_id,agreed_price,agreed_currency,billing_period,status,starts_at,ends_at)
 VALUES(p_store_id,p.name,p.id,p.price,p.currency,p.billing_period,p_status,p_starts_at,p_ends_at)
 ON CONFLICT(store_id) DO UPDATE SET plan_name=excluded.plan_name,plan_id=excluded.plan_id,agreed_price=excluded.agreed_price,agreed_currency=excluded.agreed_currency,billing_period=excluded.billing_period,status=excluded.status,starts_at=excluded.starts_at,ends_at=excluded.ends_at RETURNING id INTO sid;
 RETURN jsonb_build_object('success',true,'subscription_id',sid);
END; $function$
;

-- public.platform_create_store(p_name text, p_slug text, p_owner_id uuid, p_currency text, p_points_rate numeric)
CREATE OR REPLACE FUNCTION public.platform_create_store(p_name text, p_slug text, p_owner_id uuid, p_currency text, p_points_rate numeric)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_store_id uuid;
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 2 AND 120 OR p_slug IS NULL OR p_slug !~ '^[a-z0-9][a-z0-9-]{1,79}$' OR p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$' OR p_points_rate IS NULL OR p_points_rate <=0 OR p_points_rate>10000 THEN
  RAISE EXCEPTION 'Invalid store input' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_owner_id AND platform_role='user') THEN RAISE EXCEPTION 'Owner account not found' USING ERRCODE='P0002'; END IF;
 INSERT INTO public.stores(name,slug,status) VALUES(btrim(p_name),p_slug,'pending') RETURNING id INTO v_store_id;
 INSERT INTO public.store_members(store_id,user_id,role,status) VALUES(v_store_id,p_owner_id,'owner','active');
 INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency,is_active) VALUES(v_store_id,'Points',p_points_rate,p_currency,true);
 RETURN jsonb_build_object('success',true,'store_id',v_store_id,'status','pending');
END; $function$
;

-- public.platform_operational_summary()
CREATE OR REPLACE FUNCTION public.platform_operational_summary()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
DECLARE start_day date:=(now() AT TIME ZONE 'Africa/Cairo')::date-29; end_day date:=(now() AT TIME ZONE 'Africa/Cairo')::date; a timestamptz; b timestamptz; out_json jsonb;
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501';END IF;
 a:=start_day::timestamp AT TIME ZONE 'Africa/Cairo'; b:=(end_day+1)::timestamp AT TIME ZONE 'Africa/Cairo';
 WITH agreements AS (SELECT id,store_id,status,starts_at,ends_at,agreed_price,agreed_currency,billing_period FROM public.subscriptions),
 recent_sales AS (SELECT store_id,(created_at AT TIME ZONE 'Africa/Cairo')::date AS day FROM public.transactions WHERE status='completed' AND created_at>=a AND created_at<b),
 daily AS (SELECT day,count(*) invoices FROM recent_sales GROUP BY day),
 daily_customers AS (SELECT (created_at AT TIME ZONE 'Africa/Cairo')::date AS day,count(*) members FROM public.customers WHERE created_at>=a AND created_at<b GROUP BY 1)
 SELECT jsonb_build_object('success',true,'as_of',now(),'from',start_day,'to',end_day,'timezone','Africa/Cairo',
 'stores',(SELECT jsonb_build_object('total',count(*),'active',count(*) FILTER(WHERE status='active'),'pending',count(*) FILTER(WHERE status='pending'),'suspended',count(*) FILTER(WHERE status='suspended')) FROM public.stores),
 'customers',(SELECT count(*) FROM public.customers),'active_cards',(SELECT count(*) FROM public.wallet_cards WHERE status='active'),
 'invoices_30d',(SELECT count(*) FROM recent_sales),'new_customers_30d',(SELECT coalesce(sum(members),0) FROM daily_customers),
 'agreements', (SELECT jsonb_build_object('current',count(*) FILTER(WHERE status IN ('active','trial') AND starts_at<=now() AND (ends_at IS NULL OR ends_at>now())),'expiring',count(*) FILTER(WHERE status IN ('active','trial') AND starts_at<=now() AND ends_at>now() AND ends_at<=now()+interval '30 days'),'missing',(SELECT count(*) FROM public.stores s WHERE NOT EXISTS(SELECT 1 FROM agreements ag WHERE ag.store_id=s.id))) FROM agreements),
 'daily',(SELECT jsonb_agg(jsonb_build_object('day',start_day+i,'invoices',coalesce(d.invoices,0),'members',coalesce(c.members,0)) ORDER BY i) FROM generate_series(0,29) i LEFT JOIN daily d ON d.day=start_day+i LEFT JOIN daily_customers c ON c.day=start_day+i),
 'upcoming',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.ends_at),'[]'::jsonb) FROM (SELECT s.name,s.slug,ag.ends_at FROM agreements ag JOIN public.stores s ON s.id=ag.store_id WHERE ag.status IN ('active','trial') AND ag.starts_at<=now() AND ag.ends_at>now() AND ag.ends_at<=now()+interval '30 days' ORDER BY ag.ends_at LIMIT 10) x),
 'recent_stores',(SELECT coalesce(jsonb_agg(to_jsonb(x) ORDER BY x.created_at DESC),'[]'::jsonb) FROM (SELECT name,slug,status,created_at FROM public.stores ORDER BY created_at DESC NULLS LAST LIMIT 8) x))
 INTO out_json;
 RETURN out_json;
END; $function$
;

-- public.platform_set_store_agreement(p_store_id uuid, p_status text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone, p_agreed_price numeric, p_currency text, p_billing_period text)
CREATE OR REPLACE FUNCTION public.platform_set_store_agreement(p_store_id uuid, p_status text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_agreed_price numeric DEFAULT NULL::numeric, p_currency text DEFAULT NULL::text, p_billing_period text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_id uuid;
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('trial','active','expired','cancelled') OR p_starts_at IS NULL OR (p_ends_at IS NOT NULL AND p_ends_at<=p_starts_at)
 OR (p_agreed_price IS NOT NULL AND (p_agreed_price='NaN'::numeric OR p_agreed_price<0 OR p_agreed_price>100000000 OR p_agreed_price<>round(p_agreed_price,2)))
 OR (p_agreed_price IS NOT NULL AND (p_currency IS NULL OR p_currency !~ '^[A-Z]{3}$'))
 OR (p_agreed_price IS NULL AND (p_currency IS NOT NULL OR p_billing_period IS NOT NULL))
 OR (p_billing_period IS NOT NULL AND p_billing_period NOT IN ('monthly','yearly')) THEN RAISE EXCEPTION 'Invalid agreement details' USING ERRCODE='22023'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stores WHERE id=p_store_id) THEN RAISE EXCEPTION 'Store not found' USING ERRCODE='P0002'; END IF;
 INSERT INTO public.subscriptions(store_id,plan_name,plan_id,agreed_price,agreed_currency,billing_period,status,starts_at,ends_at)
 VALUES(p_store_id,'اتفاق خاص',NULL,p_agreed_price,p_currency,p_billing_period,p_status,p_starts_at,p_ends_at)
 ON CONFLICT(store_id) DO UPDATE SET plan_name=excluded.plan_name,plan_id=NULL,agreed_price=excluded.agreed_price,agreed_currency=excluded.agreed_currency,billing_period=excluded.billing_period,status=excluded.status,starts_at=excluded.starts_at,ends_at=excluded.ends_at RETURNING id INTO v_id;
 RETURN jsonb_build_object('success',true,'subscription_id',v_id);
END; $function$
;

-- public.platform_set_subscription(p_store_id uuid, p_plan_name text, p_status text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
CREATE OR REPLACE FUNCTION public.platform_set_subscription(p_store_id uuid, p_plan_name text, p_status text, p_starts_at timestamp with time zone, p_ends_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE v_id uuid;
BEGIN
 IF NOT public.is_super_admin() THEN RAISE EXCEPTION 'Access denied' USING ERRCODE='42501'; END IF;
 IF p_plan_name IS NULL OR length(btrim(p_plan_name)) NOT BETWEEN 1 AND 80 OR p_status IS NULL OR p_status NOT IN ('trial','active','expired','cancelled') OR p_starts_at IS NULL OR (p_ends_at IS NOT NULL AND p_ends_at<=p_starts_at) THEN
  RAISE EXCEPTION 'Invalid subscription input' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.stores WHERE id=p_store_id) THEN RAISE EXCEPTION 'Store not found' USING ERRCODE='P0002'; END IF;
 INSERT INTO public.subscriptions(store_id,plan_name,status,starts_at,ends_at)
 VALUES(p_store_id,btrim(p_plan_name),p_status,p_starts_at,p_ends_at)
 ON CONFLICT(store_id) DO UPDATE SET plan_name=excluded.plan_name,plan_id=NULL,agreed_price=NULL,agreed_currency=NULL,billing_period=NULL,status=excluded.status,starts_at=excluded.starts_at,ends_at=excluded.ends_at RETURNING id INTO v_id;
 RETURN jsonb_build_object('success',true,'subscription_id',v_id);
END; $function$
;

-- public.prepare_native_wallet_card(p_public_token text)
CREATE OR REPLACE FUNCTION public.prepare_native_wallet_card(p_public_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE w public.wallet_cards%ROWTYPE;s public.stores%ROWTYPE;c public.customers%ROWTYPE;
 n velora_private.native_wallet_cards%ROWTYPE; b jsonb; st jsonb; active_points boolean; h text;
BEGIN
 IF p_public_token IS NULL OR p_public_token !~ '^[a-f0-9]{32}$' THEN RETURN NULL; END IF;
 SELECT wc.* INTO w FROM public.wallet_cards wc JOIN public.customers cu ON cu.id=wc.customer_id AND cu.store_id=wc.store_id JOIN public.stores ss ON ss.id=wc.store_id
 WHERE wc.public_token=p_public_token AND wc.wallet_type='web' AND wc.status='active' AND cu.status='active' AND ss.status='active' FOR UPDATE OF wc;
 IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT * INTO s FROM public.stores WHERE id=w.store_id;
 SELECT * INTO c FROM public.customers WHERE id=w.customer_id AND store_id=w.store_id;
 h:=encode(sha256(convert_to(w.public_token,'UTF8')),'hex');
 INSERT INTO velora_private.native_wallet_cards(card_id,scan_token,web_token_hash) VALUES(w.id,replace(gen_random_uuid()::text,'-',''),h)
 ON CONFLICT(card_id) DO UPDATE SET scan_token=CASE WHEN native_wallet_cards.web_token_hash=excluded.web_token_hash THEN native_wallet_cards.scan_token ELSE excluded.scan_token END,issuance_id=CASE WHEN native_wallet_cards.web_token_hash=excluded.web_token_hash THEN native_wallet_cards.issuance_id ELSE excluded.issuance_id END,web_token_hash=excluded.web_token_hash
 RETURNING * INTO n;
 b:=public.get_card_branding(p_public_token);
 st:=public.get_card_stamp_progress(p_public_token);
 SELECT EXISTS(SELECT 1 FROM public.loyalty_programs WHERE store_id=w.store_id AND is_active) INTO active_points;
 RETURN jsonb_build_object('card_id',w.id,'issuance_id',n.issuance_id,'scan_token',n.scan_token,'store_name',s.name,'logo_url',coalesce(nullif(b->>'logo_url',''),s.logo_url),'branding',b,'points_balance',c.points_balance,'points_enabled',active_points,'stamps',st);
END; $function$
;

-- public.record_branch_sale(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text, p_actor_id uuid, p_branch_id uuid)
CREATE OR REPLACE FUNCTION public.record_branch_sale(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text, p_actor_id uuid, p_branch_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 SELECT velora_private.record_sale_core(p_store_id,p_customer_id,p_amount,p_reference_number,p_actor_id,p_branch_id);
$function$
;

-- public.record_branch_sale_once(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text, p_actor_id uuid, p_branch_id uuid, p_request_id uuid)
CREATE OR REPLACE FUNCTION public.record_branch_sale_once(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text, p_actor_id uuid, p_branch_id uuid, p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE prev velora_private.sale_requests%ROWTYPE;result jsonb;ref text;
BEGIN
 IF p_request_id IS NULL OR p_amount IS NULL OR p_amount='NaN'::numeric OR p_amount<=0 OR p_amount>100000000 OR p_amount<>round(p_amount,2) OR p_reference_number IS NULL OR length(btrim(p_reference_number)) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Invalid invoice request' USING ERRCODE='22023';END IF;
 -- Acquire the same authorization locks before the request lock as resolve_pending_sale.
 PERFORM public.require_pos_access(p_store_id,p_actor_id,true);
 ref:=upper(translate(btrim(p_reference_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789'));
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store_id::text||':sale:'||p_request_id::text,0));
 IF EXISTS(SELECT 1 FROM velora_private.abandoned_sale_requests WHERE store_id=p_store_id AND request_id=p_request_id) THEN RAISE EXCEPTION 'Invoice request closed' USING ERRCODE='22023';END IF;
 SELECT * INTO prev FROM velora_private.sale_requests WHERE store_id=p_store_id AND request_id=p_request_id;
 IF FOUND THEN
 IF prev.actor_id IS DISTINCT FROM p_actor_id OR prev.customer_id IS DISTINCT FROM p_customer_id OR prev.branch_id IS DISTINCT FROM p_branch_id OR prev.amount IS DISTINCT FROM p_amount OR prev.reference_number IS DISTINCT FROM ref THEN RAISE EXCEPTION 'Request ID already used' USING ERRCODE='22023';END IF;
 -- Use the same current branch authorization as a pending-sale status lookup.
 result:=public.resolve_pending_sale(p_store_id,p_actor_id,p_request_id,false);
 IF result->>'new_balance' IS NULL THEN RAISE EXCEPTION 'Customer not found or inactive' USING ERRCODE='P0002';END IF;
 RETURN (result - 'state' - 'reference_number' - 'customer_id') || jsonb_build_object('replayed',true,'branch_id',prev.branch_id);
 END IF;
 result:=public.record_branch_sale(p_store_id,p_customer_id,p_amount,ref,p_actor_id,p_branch_id);
 INSERT INTO velora_private.sale_requests(store_id,request_id,actor_id,transaction_id,customer_id,branch_id,amount,reference_number) VALUES(p_store_id,p_request_id,p_actor_id,(result->>'transaction_id')::uuid,p_customer_id,p_branch_id,p_amount,ref);
 RETURN result||jsonb_build_object('replayed',false,'status','completed');
END; $function$
;

-- public.record_purchase(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text)
CREATE OR REPLACE FUNCTION public.record_purchase(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_result jsonb;
  v_message text;
BEGIN
  -- Delegate invoice approval and points awarding
  v_result :=
    public.approve_invoice_and_award_points(
      p_store_id,
      p_customer_id,
      p_amount,
      p_reference_number
    );

  -- Preserve the existing response structure
  IF COALESCE((v_result->>'success')::boolean, false) THEN
    RETURN jsonb_build_object(
      'success', true,
      'transaction_id', v_result->'transaction_id',
      'points_earned', v_result->'points_added',
      'message', v_result->>'message'
    );
  END IF;

  v_message := COALESCE(
    v_result->>'message',
    'تعذر تسجيل الفاتورة'
  );

  RETURN jsonb_build_object(
    'success', false,
    'duplicate',
      v_message = 'رقم الفاتورة مسجل بالفعل، لا يمكن تكرارها',
    'message', v_message
  );
END;
$function$
;

-- public.record_sale_transaction(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.record_sale_transaction(p_store_id uuid, p_customer_id uuid, p_amount numeric, p_reference_number text, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
 SELECT velora_private.record_sale_core(p_store_id,p_customer_id,p_amount,p_reference_number,p_actor_id,NULL);
$function$
;

-- public.record_stamp_event(p_store_id uuid, p_actor_id uuid, p_customer_id uuid, p_request_id uuid, p_event_type text, p_reference_number text)
CREATE OR REPLACE FUNCTION public.record_stamp_event(p_store_id uuid, p_actor_id uuid, p_customer_id uuid, p_request_id uuid, p_event_type text, p_reference_number text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE access_ctx jsonb; v_program velora_private.stamp_programs%ROWTYPE; v_prior velora_private.stamp_events%ROWTYPE; v_balance bigint; v_delta integer; v_ref text; v_reward text; v_id uuid;
BEGIN
 IF p_request_id IS NULL OR p_event_type IS NULL OR p_event_type NOT IN ('earn','redeem') THEN RAISE EXCEPTION 'Invalid stamp request' USING ERRCODE='22023'; END IF;
 access_ctx:=public.require_pos_access(p_store_id,p_actor_id,true);
 v_ref:=CASE WHEN p_event_type='earn' THEN upper(translate(btrim(p_reference_number),'٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹','01234567890123456789')) ELSE NULL END;
 IF p_event_type='earn' AND (v_ref IS NULL OR length(v_ref) NOT BETWEEN 1 AND 100) THEN RAISE EXCEPTION 'Receipt reference required' USING ERRCODE='22023'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(p_store_id::text||':stamp:'||p_request_id::text,0));
 PERFORM 1 FROM public.customers WHERE id=p_customer_id AND store_id=p_store_id AND status='active' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Customer not found or blocked' USING ERRCODE='P0002'; END IF;
 SELECT coalesce(sum(delta),0) INTO v_balance FROM velora_private.stamp_events WHERE store_id=p_store_id AND customer_id=p_customer_id;
 SELECT * INTO v_prior FROM velora_private.stamp_events WHERE store_id=p_store_id AND request_id=p_request_id;
 IF FOUND THEN
  IF access_ctx->>'role'='cashier' AND v_prior.assigned_branch_id IS DISTINCT FROM (access_ctx->>'assigned_branch_id')::uuid THEN
   RAISE EXCEPTION 'Access denied: branch changed' USING ERRCODE='42501';
  END IF;
 IF v_prior.actor_id IS DISTINCT FROM p_actor_id OR v_prior.customer_id IS DISTINCT FROM p_customer_id OR v_prior.event_type IS DISTINCT FROM p_event_type OR v_prior.reference_number IS DISTINCT FROM v_ref THEN RAISE EXCEPTION 'Request ID already used' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('success',true,'event_id',v_prior.id,'delta',v_prior.delta,'balance',v_balance,'reward_name',v_prior.reward_name,'replayed',true);
 END IF;
 IF p_event_type='earn' THEN
  PERFORM velora_private.require_receipt_scope(p_store_id,p_customer_id,(access_ctx->>'assigned_branch_id')::uuid,v_ref,'stamp');
 END IF;
 IF p_event_type='earn' AND EXISTS(SELECT 1 FROM public.transactions WHERE store_id=p_store_id AND upper(btrim(reference_number))=v_ref AND status='cancelled') THEN RAISE EXCEPTION 'Receipt cancelled' USING ERRCODE='22023';END IF;
 SELECT * INTO v_program FROM velora_private.stamp_programs WHERE store_id=p_store_id FOR SHARE;
 IF NOT FOUND OR NOT v_program.enabled THEN RAISE EXCEPTION 'Stamp program disabled' USING ERRCODE='22023'; END IF;
 IF p_event_type='earn' THEN v_delta:=1;
 ELSE v_delta:=-v_program.stamps_required;v_reward:=v_program.reward_name;
 IF v_balance+v_delta<0 THEN RAISE EXCEPTION 'Insufficient stamps' USING ERRCODE='22023'; END IF;
 END IF;
 INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number,reward_name,assigned_branch_id)
 VALUES(p_store_id,p_customer_id,p_actor_id,p_request_id,p_event_type,v_delta,v_ref,v_reward,(access_ctx->>'assigned_branch_id')::uuid) RETURNING id INTO v_id;
 RETURN jsonb_build_object('success',true,'event_id',v_id,'delta',v_delta,'balance',v_balance+v_delta,'reward_name',v_reward,'replayed',false);
END; $function$
;

-- public.recover_customer_card(p_store_slug text, p_recovery_code text)
CREATE OR REPLACE FUNCTION public.recover_customer_card(p_store_slug text, p_recovery_code text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
DECLARE w public.wallet_cards%ROWTYPE;rc velora_private.card_recovery_codes%ROWTYPE;h text;cid uuid;s uuid;new_token text;new_code text;
BEGIN
 IF p_store_slug IS NULL OR length(p_store_slug)>100 OR p_recovery_code IS NULL OR p_recovery_code !~ '^[a-f0-9]{64}$' THEN RETURN NULL;END IF;
 h:=encode(sha256(convert_to(p_recovery_code,'UTF8')),'hex');
 SELECT id INTO s FROM public.stores WHERE slug=p_store_slug AND status='active';
 IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT r.card_id INTO cid FROM velora_private.card_recovery_codes r JOIN public.wallet_cards wc ON wc.id=r.card_id WHERE r.code_hash=h AND wc.store_id=s;
 IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT * INTO w FROM public.wallet_cards WHERE id=cid AND store_id=s AND status='active' AND wallet_type='web' FOR UPDATE;
 IF NOT FOUND THEN RETURN NULL;END IF;
 SELECT * INTO rc FROM velora_private.card_recovery_codes WHERE card_id=w.id FOR UPDATE;
 IF NOT FOUND OR rc.code_hash IS DISTINCT FROM h OR rc.web_token_hash IS DISTINCT FROM encode(sha256(convert_to(w.public_token,'UTF8')),'hex') THEN RETURN NULL;END IF;
 IF NOT EXISTS(SELECT 1 FROM public.customers WHERE id=w.customer_id AND store_id=s AND status='active') THEN RETURN NULL;END IF;
 new_token:=replace(gen_random_uuid()::text,'-','');
 new_code:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
 UPDATE public.wallet_cards SET public_token=new_token,card_version=card_version+1 WHERE id=w.id;
 UPDATE velora_private.card_recovery_codes SET code_hash=encode(sha256(convert_to(new_code,'UTF8')),'hex'),web_token_hash=encode(sha256(convert_to(new_token,'UTF8')),'hex'),created_at=now() WHERE card_id=w.id;
 INSERT INTO velora_private.card_recovery_history(card_id) VALUES(w.id);
 RETURN jsonb_build_object('success',true,'public_token',new_token,'recovery_code',new_code);
END; $function$
;

-- public.redeem_reward(p_store_id uuid, p_customer_id uuid, p_reward_id uuid, p_actor_id uuid)
CREATE OR REPLACE FUNCTION public.redeem_reward(p_store_id uuid, p_customer_id uuid, p_reward_id uuid, p_actor_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  access_ctx jsonb;
  v_balance bigint;
  v_required bigint;
  v_redemption_id uuid;
  v_new_balance bigint;
BEGIN
  access_ctx:=public.require_pos_access(p_store_id,p_actor_id,true);

  -- Hold the active program through the debit, serializing with set_loyalty_mode.
  -- redeem_reward_once returns completed retries before reaching this new-write guard.
  PERFORM 1 FROM public.loyalty_programs
  WHERE store_id = p_store_id AND is_active
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Points redemption paused' USING ERRCODE = '22023';
  END IF;

  SELECT c.points_balance
  INTO v_balance
  FROM public.customers c
  WHERE c.id = p_customer_id
    AND c.store_id = p_store_id
    AND c.status = 'active'
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Customer not found or inactive';
  END IF;

  SELECT r.points_required
  INTO v_required
  FROM public.rewards r
  WHERE r.id = p_reward_id
    AND r.store_id = p_store_id
    AND r.is_active = true
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Reward not found';
  END IF;

  IF v_required IS NULL OR v_required <= 0 THEN
    RAISE EXCEPTION 'Invalid reward points';
  END IF;

  IF v_balance < v_required THEN
    RAISE EXCEPTION 'Insufficient points';
  END IF;

  UPDATE public.customers
  SET points_balance = points_balance - v_required
  WHERE id = p_customer_id
    AND store_id = p_store_id
  RETURNING points_balance INTO v_new_balance;

  INSERT INTO public.redemptions (
    assigned_branch_id, requested_by,
    store_id,
    customer_id,
    reward_id,
    points_spent,
    status
  )
  VALUES (
    (access_ctx->>'assigned_branch_id')::uuid, p_actor_id,
    p_store_id,
    p_customer_id,
    p_reward_id,
    v_required,
    'completed'
  )
  RETURNING id INTO v_redemption_id;

  INSERT INTO public.points_ledger (
    store_id,
    customer_id,
    points_change,
    reason
  )
  VALUES (
    p_store_id,
    p_customer_id,
    -v_required,
    'Reward redemption'
  );

  RETURN jsonb_build_object(
    'success', true,
    'redemption_id', v_redemption_id,
    'points_spent', v_required,
    'new_balance', v_new_balance
  );
END;
$function$
;

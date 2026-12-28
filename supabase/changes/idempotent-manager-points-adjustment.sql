-- Applied through the hosted migration idempotent_manager_points_adjustment.
-- Provision once on an independent environment; this is not a replacement schema dump.
CREATE TABLE velora_private.points_adjustment_requests (
 store_id uuid NOT NULL REFERENCES public.stores(id), request_id uuid NOT NULL, actor_id uuid NOT NULL,
 state text NOT NULL CHECK (state IN ('applied','closed')), customer_id uuid, points integer, reason text, balance_after bigint,
 created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (store_id, request_id),
 FOREIGN KEY (customer_id, store_id) REFERENCES public.customers(id, store_id),
 CHECK ((state='closed' AND customer_id IS NULL AND points IS NULL AND reason IS NULL AND balance_after IS NULL)
 OR (state='applied' AND customer_id IS NOT NULL AND points IS NOT NULL AND points BETWEEN -1000000 AND 1000000 AND points<>0 AND reason IS NOT NULL AND length(reason) BETWEEN 3 AND 250 AND balance_after IS NOT NULL AND balance_after>=0))
);
ALTER TABLE velora_private.points_adjustment_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON velora_private.points_adjustment_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON velora_private.points_adjustment_requests TO service_role;
CREATE FUNCTION public.manage_points_adjustment(p_store_id uuid,p_actor_id uuid,p_request_id uuid,p_action text,p_customer_id uuid DEFAULT NULL,p_points integer DEFAULT NULL,p_reason text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $function$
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
END; $function$;
REVOKE ALL ON FUNCTION public.manage_points_adjustment(uuid,uuid,uuid,text,uuid,integer,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.manage_points_adjustment(uuid,uuid,uuid,text,uuid,integer,text) TO service_role;

-- Integration regression: temporary store and customer, rolled back even on success.
-- Run as database administrator on a test project with existing owner/cashier fixtures.
DO $qa$
DECLARE sid uuid; aid uuid; kid uuid; cid uuid; bid uuid; rid uuid; slug text:='qa-'||left(gen_random_uuid()::text,8); qa_phone text:='998'||lpad(floor(random()*1e12)::bigint::text,12,'0'); r jsonb; ref text:='QA-'||gen_random_uuid()::text; req uuid:=gen_random_uuid(); redreq uuid:=gen_random_uuid(); tx uuid; redemption uuid;
BEGIN
 SELECT user_id INTO STRICT aid FROM public.store_members WHERE role='owner' AND status='active' LIMIT 1;
 SELECT user_id INTO STRICT kid FROM public.store_members WHERE role='cashier' AND status='active' LIMIT 1;
 BEGIN
 INSERT INTO public.stores(name,slug,status) VALUES('QA isolated store',slug,'active') RETURNING id INTO sid;
 INSERT INTO public.store_members(store_id,user_id,role,status) VALUES(sid,aid,'owner','active'),(sid,kid,'cashier','active');
 INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES(sid,'QA points',2,'EGP');
 INSERT INTO public.rewards(store_id,name,points_required) VALUES(sid,'QA reward',100) RETURNING id INTO rid;
 INSERT INTO public.store_branches(store_id,code,name) VALUES(sid,'qa','QA branch') RETURNING id INTO bid;
 SET LOCAL ROLE service_role;
 PERFORM public.set_cashier_branch(sid,aid,kid,bid);
 r:=public.register_customer_with_card(slug,'QA member',qa_phone,NULL,NULL);
 IF (r->>'points_balance')::bigint<>0 THEN RAISE EXCEPTION 'registration balance';END IF;
 SELECT id INTO STRICT cid FROM public.customers WHERE store_id=sid AND phone=qa_phone;
 r:=public.record_branch_sale_once(sid,cid,125,ref,kid,bid,req);tx:=(r->>'transaction_id')::uuid;
 IF (r->>'new_balance')::bigint<>250 OR (r->>'points_earned')::bigint<>250 THEN RAISE EXCEPTION 'points accrual';END IF;
 r:=public.record_branch_sale_once(sid,cid,125,ref,kid,bid,req);
 IF (r->>'transaction_id')::uuid<>tx OR (r->>'new_balance')::bigint<>250 OR NOT (r->>'replayed')::boolean THEN RAISE EXCEPTION 'sale retry';END IF;
 r:=public.redeem_reward_once(sid,cid,rid,kid,redreq);redemption:=(r->>'redemption_id')::uuid;
 IF (r->>'new_balance')::bigint<>150 THEN RAISE EXCEPTION 'redemption balance';END IF;
 r:=public.redeem_reward_once(sid,cid,rid,kid,redreq);
 IF (r->>'new_balance')::bigint<>150 OR NOT (r->>'replayed')::boolean THEN RAISE EXCEPTION 'redemption retry';END IF;
 PERFORM public.cancel_redemption(sid,redemption,aid);
 IF (SELECT points_balance FROM public.customers WHERE id=cid)<>250 THEN RAISE EXCEPTION 'refund redemption';END IF;
 PERFORM public.cancel_sale_transaction(sid,aid,tx,'QA cancel');
 IF (SELECT points_balance FROM public.customers WHERE id=cid)<>0 THEN RAISE EXCEPTION 'cancel balance';END IF;
 PERFORM public.set_loyalty_mode(sid,aid,'stamps',2,'QA coffee');
 r:=public.record_branch_sale_once(sid,cid,20,'QA-STAMP-1',kid,bid,gen_random_uuid());
 IF (r->>'points_earned')::bigint<>0 THEN RAISE EXCEPTION 'stamps-only sale earns points';END IF;
 PERFORM public.record_stamp_event(sid,kid,cid,gen_random_uuid(),'earn','QA-STAMP-1');
 PERFORM public.record_stamp_event(sid,kid,cid,gen_random_uuid(),'earn','QA-STAMP-2');
 r:=public.record_stamp_event(sid,kid,cid,gen_random_uuid(),'redeem',NULL);
 IF (r->>'balance')::bigint<>0 THEN RAISE EXCEPTION 'stamp redemption';END IF;
 PERFORM public.set_loyalty_mode(sid,aid,'hybrid',2,'QA coffee');
 r:=public.record_branch_sale_once(sid,cid,50,'QA-HYBRID',kid,bid,gen_random_uuid());
 IF (r->>'new_balance')::bigint<>100 THEN RAISE EXCEPTION 'hybrid points';END IF;
 r:=public.record_stamp_event(sid,kid,cid,gen_random_uuid(),'earn','QA-HYBRID');
 IF (r->>'balance')::bigint<>1 THEN RAISE EXCEPTION 'hybrid stamps';END IF;
 PERFORM public.set_loyalty_mode(sid,aid,'points');
 IF (SELECT points_balance FROM public.customers WHERE id=cid)<>100 THEN RAISE EXCEPTION 'mode lost points';END IF;
 PERFORM public.set_loyalty_mode(sid,aid,'hybrid',2,'QA coffee');
 IF (SELECT sum(delta) FROM velora_private.stamp_events WHERE store_id=sid AND customer_id=cid)<>1 THEN RAISE EXCEPTION 'mode lost stamps';END IF;
 r:=public.get_store_analytics(sid,aid,(now() AT TIME ZONE 'Africa/Cairo')::date,(now() AT TIME ZONE 'Africa/Cairo')::date,'Africa/Cairo',bid);
 IF (r->'summary'->>'sales')::numeric<>70 OR (r->'summary'->>'transactions')::int<>2 OR (r->>'cancelled_transactions')::int<>1 THEN RAISE EXCEPTION 'report reconciliation';END IF;
 RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback QA';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.stores WHERE id=sid) THEN RAISE EXCEPTION 'rollback failed';END IF;
END $qa$;
SELECT 'PASS: registration, points, retry, redemption/refund, cancellation, stamps, hybrid, mode changes, report reconciliation, rollback' result;

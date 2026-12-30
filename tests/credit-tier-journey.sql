-- Isolated rollback integration test. Requires an existing owner fixture.
DO $qa$
DECLARE sid uuid; aid uuid; cid uuid; slug text:='qa-'||left(gen_random_uuid()::text,8); qa_phone text:='998'||lpad(floor(random()*1e12)::bigint::text,12,'0'); r jsonb; sale1 uuid; sale2 uuid; req uuid:=gen_random_uuid();
BEGIN
 SELECT user_id INTO STRICT aid FROM public.store_members WHERE role='owner' AND status='active' LIMIT 1;
 BEGIN
 INSERT INTO public.stores(name,slug,status) VALUES('QA credit store',slug,'active') RETURNING id INTO sid;
 INSERT INTO public.store_members(store_id,user_id,role,status) VALUES(sid,aid,'owner','active');
 INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES(sid,'QA points',1,'EGP');
 SET LOCAL ROLE service_role;
 PERFORM public.set_cashback_program(sid,aid,true,5);
 PERFORM public.set_tier_settings(sid,aid,true,100,300,500);
 PERFORM public.register_customer_with_card(slug,'QA member',qa_phone,NULL,NULL);
 SELECT id INTO STRICT cid FROM public.customers WHERE store_id=sid AND phone=qa_phone;
 r:=public.record_branch_sale_once(sid,cid,200,'QA-A',aid,NULL,gen_random_uuid());sale1:=(r->>'transaction_id')::uuid;
 IF (velora_private.cashback_state(sid,cid)->>'balance')::numeric<>10 OR velora_private.calculate_tier(sid,cid)->>'level'<>'Silver' THEN RAISE EXCEPTION 'cashback or silver mismatch';END IF;
 r:=public.record_branch_sale_once(sid,cid,150,'QA-B',aid,NULL,gen_random_uuid());sale2:=(r->>'transaction_id')::uuid;
 IF (velora_private.cashback_state(sid,cid)->>'balance')::numeric<>17.5 OR velora_private.calculate_tier(sid,cid)->>'level'<>'Gold' THEN RAISE EXCEPTION 'cashback or gold mismatch';END IF;
 PERFORM public.spend_cashback(sid,aid,cid,req,5,'QA-CREDIT');
 PERFORM public.spend_cashback(sid,aid,cid,req,5,'QA-CREDIT');
 IF (velora_private.cashback_state(sid,cid)->>'balance')::numeric<>12.5 THEN RAISE EXCEPTION 'cashback retry mismatch';END IF;
 PERFORM public.cancel_sale_transaction(sid,aid,sale2,'QA cancel');
 IF (velora_private.cashback_state(sid,cid)->>'balance')::numeric<>5 OR velora_private.calculate_tier(sid,cid)->>'level'<>'Silver' OR (SELECT points_balance FROM public.customers WHERE id=cid)<>200 THEN RAISE EXCEPTION 'cashback reversal, tier or points mismatch';END IF;
 PERFORM public.set_cashback_program(sid,aid,false,5);
 PERFORM public.record_branch_sale_once(sid,cid,100,'QA-D',aid,NULL,gen_random_uuid());
 IF (velora_private.cashback_state(sid,cid)->>'balance')::numeric<>5 THEN RAISE EXCEPTION 'disabled earning changed credit';END IF;
 PERFORM public.spend_cashback(sid,aid,cid,gen_random_uuid(),5,'QA-CREDIT-2');
 IF (velora_private.cashback_state(sid,cid)->>'balance')::numeric<>0 THEN RAISE EXCEPTION 'disabled credit spend mismatch';END IF;
 RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback QA';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.stores WHERE id=sid) THEN RAISE EXCEPTION 'rollback failed';END IF;
END $qa$;
SELECT 'PASS: cashback earning, spending, retry, cancellation reversal, VIP progression, paused earning, rollback' result;

-- Read-only outcome: all synthetic fixture inserts/ledger entries are rolled back.
-- Re-run on a deliberately authorized QA project with existing owner/cashier member accounts.
-- This test proves old authenticated SECURITY DEFINER endpoints cannot bypass branch restrictions.
DO $qa$
DECLARE sid uuid;aid uuid;kid uuid;cid uuid;bid uuid;bad_bid uuid;r jsonb;denied boolean;
 slug text:='qa-'||left(gen_random_uuid()::text,8);
 qa_phone text:='998'||lpad(floor(random()*1e12)::bigint::text,12,'0');
BEGIN
 SELECT user_id INTO STRICT aid FROM public.store_members WHERE role='owner' AND status='active' LIMIT 1;
 SELECT user_id INTO STRICT kid FROM public.store_members WHERE role='cashier' AND status='active' LIMIT 1;
 BEGIN
  INSERT INTO public.stores(name,slug,status) VALUES('QA Legacy Branch Auth',slug,'active') RETURNING id INTO sid;
  INSERT INTO public.store_members(store_id,user_id,role,status) VALUES(sid,aid,'owner','active'),(sid,kid,'cashier','active');
  INSERT INTO public.loyalty_programs(store_id,name,points_per_currency,currency) VALUES(sid,'QA pts',2,'EGP');
  INSERT INTO public.store_branches(store_id,code,name) VALUES(sid,'one','QA assigned') RETURNING id INTO bid;
  INSERT INTO public.store_branches(store_id,code,name) VALUES(sid,'two','QA other') RETURNING id INTO bad_bid;
  SET LOCAL ROLE service_role;
  PERFORM public.set_cashier_branch(sid,aid,kid,bid);
  PERFORM public.register_customer_with_card(slug,'QA customer',qa_phone,NULL,NULL);
  SELECT c.id INTO STRICT cid FROM public.customers c WHERE c.store_id=sid AND c.phone=qa_phone;

  -- Only the actual cashier's auth.uid() may access the legacy wrappers.
  PERFORM set_config('request.jwt.claim.sub',kid::text,true);
  SET LOCAL ROLE authenticated;
  r:=public.approve_invoice_and_award_points(sid,cid,25,'QA-FORBIDDEN-APPROVE');
  IF coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'legacy approve bypassed branch assignment';END IF;
  r:=public.record_purchase(sid,cid,25,'QA-FORBIDDEN-PURCHASE');
  IF coalesce((r->>'success')::boolean,false) THEN RAISE EXCEPTION 'legacy purchase bypassed branch assignment';END IF;
  denied:=false;
  BEGIN
   PERFORM public.record_branch_sale(sid,cid,25,'QA-FORBIDDEN-BRANCH',kid,bad_bid);
  EXCEPTION WHEN insufficient_privilege THEN denied:=true;END;
  IF NOT denied THEN RAISE EXCEPTION 'authenticated direct branch sale RPC is accessible';END IF;

  -- Service execution must still enforce the actor's assigned active branch.
  RESET ROLE;
  SET LOCAL ROLE service_role;
  denied:=false;
  BEGIN
   PERFORM public.record_branch_sale_once(sid,cid,25,'QA-FORBIDDEN-WRONG',kid,bad_bid,gen_random_uuid());
  EXCEPTION WHEN OTHERS THEN
   IF SQLERRM LIKE 'Access denied%' THEN denied:=true;ELSE RAISE;END IF;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'service-role cashier wrong branch accepted';END IF;
  r:=public.record_branch_sale_once(sid,cid,25,'QA-ALLOWED',kid,bid,gen_random_uuid());
  IF NOT coalesce((r->>'success')::boolean,false) OR (r->>'new_balance')::bigint<>50 THEN RAISE EXCEPTION 'assigned branch sale not recorded';END IF;
  IF (SELECT count(*) FROM public.transactions WHERE store_id=sid)<>1 THEN RAISE EXCEPTION 'attempts created extra transactions';END IF;
  IF (SELECT count(*) FROM public.points_ledger WHERE store_id=sid)<>1 THEN RAISE EXCEPTION 'attempts created extra points';END IF;

  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback QA';
  EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.stores WHERE id=sid) THEN RAISE EXCEPTION 'rollback failed';END IF;
END $qa$;
SELECT 'PASS: legacy authenticated branches denied; wrong branch denied; assigned branch sale only; rollback' result;

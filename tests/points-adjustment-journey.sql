-- Run as database administrator with existing owner/cashier fixtures.
-- All stores, customers, memberships and changes made below are rolled back even on success.
DO $qa$
DECLARE sid uuid;other_store uuid;aid uuid;kid uuid;cid uuid;cid2 uuid;foreign_customer uuid;req uuid:=gen_random_uuid();closed_req uuid:=gen_random_uuid();failed_req uuid:=gen_random_uuid();r jsonb;denied boolean;
BEGIN
 SELECT user_id INTO STRICT aid FROM public.store_members WHERE role='owner' AND status='active' LIMIT 1;
 SELECT user_id INTO STRICT kid FROM public.store_members WHERE role='cashier' AND status='active' AND user_id<>aid LIMIT 1;
 BEGIN
  INSERT INTO public.stores(name,slug,status) VALUES('QA points retry','qa-'||replace(gen_random_uuid()::text,'-',''),'active') RETURNING id INTO sid;
  INSERT INTO public.stores(name,slug,status) VALUES('QA points isolation','qa-'||replace(gen_random_uuid()::text,'-',''),'active') RETURNING id INTO other_store;
  INSERT INTO public.store_members(store_id,user_id,role,status) VALUES(sid,aid,'owner','active'),(sid,kid,'cashier','active'),(other_store,aid,'owner','active');
  INSERT INTO public.customers(store_id,full_name,phone,points_balance) VALUES(sid,'QA member','TEST-'||gen_random_uuid()::text,200) RETURNING id INTO cid;
  INSERT INTO public.customers(store_id,full_name,phone) VALUES(sid,'QA second','TEST-'||gen_random_uuid()::text) RETURNING id INTO cid2;
  INSERT INTO public.customers(store_id,full_name,phone) VALUES(other_store,'QA foreign','TEST-'||gen_random_uuid()::text) RETURNING id INTO foreign_customer;
  SET LOCAL ROLE service_role;
  IF public.manage_points_adjustment(sid,aid,req,'status')->>'state' IS DISTINCT FROM 'not_found' THEN RAISE EXCEPTION 'missing request';END IF;
  r:=public.manage_points_adjustment(sid,aid,req,'submit',cid,50,' QA credit ');
  IF r->>'state' IS DISTINCT FROM 'applied' OR r->>'balance_after' IS DISTINCT FROM '250' OR r->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'initial adjustment';END IF;
  r:=public.manage_points_adjustment(sid,aid,req,'submit',cid,50,'QA credit');
  IF r->>'replayed' IS DISTINCT FROM 'true' OR (SELECT count(*) FROM public.points_ledger WHERE customer_id=cid)<>1 OR (SELECT points_balance FROM public.customers WHERE id=cid)<>250 THEN RAISE EXCEPTION 'duplicate applied';END IF;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,aid,req,'submit',cid,51,'QA credit');EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'changed amount';END IF;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,aid,req,'submit',cid2,50,'QA credit');EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'changed customer';END IF;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,aid,req,'submit',cid,50,'QA changed');EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'changed reason';END IF;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,kid,req,'status');EXCEPTION WHEN insufficient_privilege THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'cashier allowed';END IF;
  UPDATE public.store_members SET role='admin' WHERE store_id=sid AND user_id=kid;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,kid,req,'close');EXCEPTION WHEN insufficient_privilege THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'other manager access';END IF;
  PERFORM public.manage_points_adjustment(sid,aid,gen_random_uuid(),'submit',cid,-40,'QA debit');
  r:=public.manage_points_adjustment(sid,aid,req,'status');
  IF r->>'balance_after' IS DISTINCT FROM '250' OR r->>'current_balance' IS DISTINCT FROM '210' THEN RAISE EXCEPTION 'original versus current balance';END IF;
  IF public.manage_points_adjustment(sid,aid,req,'close')->>'state' IS DISTINCT FROM 'applied' OR (SELECT points_balance FROM public.customers WHERE id=cid)<>210 THEN RAISE EXCEPTION 'close changed applied result';END IF;
  PERFORM public.manage_points_adjustment(sid,aid,closed_req,'close');
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,aid,closed_req,'submit',cid,50,'QA delayed');EXCEPTION WHEN invalid_parameter_value THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'closed request accepted';END IF;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,aid,failed_req,'submit',cid,-211,'QA insufficient');EXCEPTION WHEN raise_exception THEN denied:=true;END; IF NOT denied OR EXISTS(SELECT 1 FROM velora_private.points_adjustment_requests WHERE store_id=sid AND request_id=failed_req) THEN RAISE EXCEPTION 'failed request persisted';END IF;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,aid,gen_random_uuid(),'submit',foreign_customer,50,'QA foreign');EXCEPTION WHEN raise_exception THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'cross store write';END IF;
  UPDATE public.customers SET status='blocked' WHERE id=cid;
  r:=public.manage_points_adjustment(sid,aid,req,'status');
  IF r->>'state' IS DISTINCT FROM 'applied' OR r->>'current_balance' IS NOT NULL THEN RAISE EXCEPTION 'blocked customer result';END IF;
  UPDATE public.store_members SET status='inactive' WHERE store_id=sid AND user_id=aid;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,aid,req,'status');EXCEPTION WHEN insufficient_privilege THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'revoked manager replay';END IF;
  UPDATE public.store_members SET status='active' WHERE store_id=sid AND user_id=aid;
  UPDATE public.stores SET status='suspended' WHERE id=sid;
  denied:=false; BEGIN PERFORM public.manage_points_adjustment(sid,aid,req,'status');EXCEPTION WHEN insufficient_privilege THEN denied:=true;END; IF NOT denied THEN RAISE EXCEPTION 'inactive store replay';END IF;
  IF (SELECT count(*) FROM public.points_ledger WHERE customer_id=cid)<>2 THEN RAISE EXCEPTION 'ledger mismatch';END IF;
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback QA';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
 IF EXISTS(SELECT 1 FROM public.stores WHERE id IN(sid,other_store)) OR EXISTS(SELECT 1 FROM velora_private.points_adjustment_requests WHERE store_id=sid) THEN RAISE EXCEPTION 'rollback failed';END IF;
 IF has_function_privilege('anon','public.manage_points_adjustment(uuid,uuid,uuid,text,uuid,integer,text)','EXECUTE') OR has_function_privilege('authenticated','public.manage_points_adjustment(uuid,uuid,uuid,text,uuid,integer,text)','EXECUTE') THEN RAISE EXCEPTION 'browser grant';END IF;
END $qa$;
SELECT 'PASS: apply/replay, amount/customer/reason binding, role/actor/store isolation, original/current balance, close fence, failed debit rollback, blocked customer, revoked manager, exact ledger count and full cleanup' AS result;

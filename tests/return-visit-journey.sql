-- Synthetic owner fixture. Keep every mutation inside the rollback block.
DO $qa$
DECLARE
 sid uuid; aid uuid; kid uuid; a uuid; b uuid; c uuid; stamp uuid; code text; result jsonb;
 midnight timestamp:=date_trunc('day',now() AT TIME ZONE 'Africa/Cairo');
BEGIN
 SELECT user_id INTO STRICT aid FROM public.store_members WHERE role='owner' AND status='active' LIMIT 1;
 SELECT user_id INTO STRICT kid FROM public.store_members WHERE role='cashier' AND status='active' LIMIT 1;
 BEGIN
  INSERT INTO public.stores(name,slug,status,require_verified_receipts)
   VALUES('QA visits','qa-visits-'||left(gen_random_uuid()::text,8),'active',true) RETURNING id INTO sid;
  INSERT INTO public.store_members(store_id,user_id,role,status) VALUES(sid,aid,'owner','active'),(sid,kid,'cashier','active');
  INSERT INTO public.customers(store_id,full_name,phone) VALUES(sid,'QA A','01000000001') RETURNING id INTO a;
  INSERT INTO public.customers(store_id,full_name,phone) VALUES(sid,'QA B','01000000002') RETURNING id INTO b;
  INSERT INTO public.customers(store_id,full_name,phone) VALUES(sid,'QA C','01000000003') RETURNING id INTO c;
  INSERT INTO public.customers(store_id,full_name,phone,status) VALUES(sid,'Blocked','01000000004','blocked');
  INSERT INTO public.transactions(store_id,customer_id,amount,reference_number,created_at,status) VALUES
   (sid,a,20,'A',(midnight-interval '20 days 1 minute') AT TIME ZONE 'Africa/Cairo','completed'),
   (sid,a,20,'A-CANCEL',now(),'cancelled'),
   (sid,a,20,'A-PENDING',now(),'pending'),
   (sid,b,20,'B',(midnight-interval '20 days') AT TIME ZONE 'Africa/Cairo','completed');
  INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number)
    VALUES(sid,a,aid,gen_random_uuid(),'earn',1,'A');
  SET LOCAL ROLE service_role;
  result:=public.preview_return_visits(sid,aid,21);
  IF result IS DISTINCT FROM jsonb_build_object('success',true,'interval_days',21,'as_of',midnight::date,
    'due',1,'recent',1,'no_visit',1,'returning',0) THEN RAISE EXCEPTION 'Boundary or duplicate hybrid visit'; END IF;
  BEGIN
   PERFORM public.preview_return_visits(sid,kid,21); RAISE EXCEPTION 'Cashier access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  code:=velora_private.issue_paid_receipt(sid,'VISIT-21',20);
  INSERT INTO public.transactions(store_id,customer_id,amount,reference_number,status) VALUES(sid,a,20,code,'completed');
  result:=public.preview_return_visits(sid,aid,21);
  IF result->>'due' IS DISTINCT FROM '0' OR result->>'returning' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Visit did not reset clock'; END IF;
  PERFORM velora_private.void_paid_receipt(sid,'VISIT-21',20);
  result:=public.preview_return_visits(sid,aid,21);
  IF result->>'due' IS DISTINCT FROM '1' OR result->>'returning' IS DISTINCT FROM '0' THEN RAISE EXCEPTION 'Pending source void counted'; END IF;
  INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number)
   VALUES(sid,c,aid,gen_random_uuid(),'earn',1,'C') RETURNING id INTO stamp;
  IF public.preview_return_visits(sid,aid,21)->>'recent' IS DISTINCT FROM '2' THEN RAISE EXCEPTION 'Standalone visit ignored'; END IF;
  INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number,reverses_event_id)
   VALUES(sid,c,aid,gen_random_uuid(),'reverse_earn',-1,'C',stamp);
  IF public.preview_return_visits(sid,aid,21)->>'no_visit' IS DISTINCT FROM '1' THEN RAISE EXCEPTION 'Reversed stamp counted'; END IF;
  UPDATE public.stores SET status='suspended' WHERE id=sid;
  BEGIN
   PERFORM public.preview_return_visits(sid,aid,21); RAISE EXCEPTION 'Suspended store access';
  EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RAISE EXCEPTION USING ERRCODE='Z0001',MESSAGE='rollback QA';
 EXCEPTION WHEN SQLSTATE 'Z0001' THEN NULL;
 END;
 IF EXISTS(SELECT FROM public.stores WHERE id=sid) THEN RAISE EXCEPTION 'Fixture not rolled back'; END IF;
END $qa$;

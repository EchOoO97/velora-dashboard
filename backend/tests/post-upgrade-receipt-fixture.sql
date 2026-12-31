-- Synthetic post-upgrade cases only; always roll back.
DO $audit$
DECLARE
 s1 uuid; s2 uuid; c1 uuid; c2 uuid; c3 uuid; a uuid:=gen_random_uuid();
 v text; clean text; foreign_code text; original uuid;
BEGIN
 SELECT id INTO STRICT s1 FROM public.stores WHERE slug='qa-migration-one';
 SELECT id INTO STRICT s2 FROM public.stores WHERE slug='qa-migration-two';
 SELECT id INTO STRICT c1 FROM public.customers WHERE store_id=s1 AND phone='+201000000001';
 SELECT id INTO STRICT c2 FROM public.customers WHERE store_id=s1 AND phone='٢٠١٠٠٠٠٠٠٠٠١';
 SELECT id INTO STRICT c3 FROM public.customers WHERE store_id=s2 AND phone='+201000000001';
 INSERT INTO velora_private.issued_receipts(store_id,source_invoice_id,amount,voided_at)
 VALUES(s1,'QA-1',45,now()) RETURNING verification_code INTO v;
 INSERT INTO velora_private.issued_receipts(store_id,source_invoice_id,amount)
 VALUES(s1,'QA-١',45);
 INSERT INTO velora_private.issued_receipts(store_id,source_invoice_id,amount,voided_at)
 VALUES(s1,'QA-2',45,now()) RETURNING verification_code INTO clean;
 INSERT INTO velora_private.issued_receipts(store_id,source_invoice_id,amount)
 VALUES(s1,'QA-3',45) RETURNING verification_code INTO foreign_code;
 INSERT INTO public.transactions(store_id,customer_id,amount,reference_number)
 VALUES(s1,c1,44,v),(s2,c3,45,foreign_code);
 INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number)
 VALUES(s1,c1,a,gen_random_uuid(),'earn',1,clean) RETURNING id INTO original;
 INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number,reverses_event_id)
 VALUES(s1,c1,a,gen_random_uuid(),'reverse_earn',-1,clean,original);
 INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number)
 VALUES(s1,c1,a,gen_random_uuid(),'earn',1,v) RETURNING id INTO original;
 INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number,reverses_event_id)
 VALUES(s1,c2,a,gen_random_uuid(),'reverse_earn',-1,v,original);
 INSERT INTO velora_private.cashback_events(store_id,customer_id,actor_id,request_id,kind,delta,reference_number)
 VALUES(s1,c1,a,gen_random_uuid(),'spend',-5,v) RETURNING id INTO original;
 INSERT INTO velora_private.cashback_events(store_id,customer_id,actor_id,kind,delta,reference_number,reverses_event_id)
 VALUES(s1,c1,a,'reverse_spend',4,v,original);
END $audit$;

-- Synthetic fixtures only, in the runner's rollback transaction.
DO $fixture$
DECLARE
 s1 uuid; s2 uuid; c1 uuid; c2 uuid; c3 uuid; a uuid:=gen_random_uuid();
BEGIN
 IF EXISTS (SELECT FROM public.stores) THEN
   RAISE EXCEPTION 'Migration preflight test requires empty disposable DB';
 END IF;
 INSERT INTO public.stores(name,slug) VALUES ('QA One','qa-migration-one') RETURNING id INTO s1;
 INSERT INTO public.stores(name,slug) VALUES ('QA Two','qa-migration-two') RETURNING id INTO s2;
 INSERT INTO public.customers(store_id,full_name,phone) VALUES(s1,'QA One','+201000000001') RETURNING id INTO c1;
 INSERT INTO public.customers(store_id,full_name,phone) VALUES(s1,'QA Two','٢٠١٠٠٠٠٠٠٠٠١') RETURNING id INTO c2;
 INSERT INTO public.customers(store_id,full_name,phone) VALUES(s2,'QA Three','+201000000001') RETURNING id INTO c3;
 INSERT INTO public.transactions(store_id,customer_id,amount,reference_number)
 VALUES(s1,c1,45,'R-1'),(s1,c2,45,'R-١'),(s2,c3,45,'R-1'),(s1,c1,20,'OK-2');
 INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number)
 VALUES(s1,c1,a,gen_random_uuid(),'earn',1,'OK-2');
END $fixture$;

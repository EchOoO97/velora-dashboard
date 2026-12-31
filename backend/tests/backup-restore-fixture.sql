-- Only for isolated PostgreSQL CI clones, not for a hosted database.
BEGIN;
DO $fixture$
BEGIN
 IF EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM public.stores)
 OR (SELECT count(*) FROM information_schema.columns WHERE table_schema='auth' AND table_name='users')<>2
 THEN RAISE EXCEPTION 'Requires empty disposable Auth stubs'; END IF;
END $fixture$;
INSERT INTO auth.users(id,email) VALUES
 ('11111111-1111-4111-8111-111111111111','restore-a@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','restore-b@example.invalid');
INSERT INTO public.profiles(id,platform_role) SELECT id,'user' FROM auth.users;
INSERT INTO public.stores(id,name,slug) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA Restore A','qa-restore-a'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA Restore B','qa-restore-b');
INSERT INTO public.store_members(store_id,user_id,role) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','owner'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','owner');
INSERT INTO public.customers(id,store_id,full_name,phone,points_balance) VALUES
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA A','00000000001',45),
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA B','00000000002',20);
INSERT INTO public.transactions(id,store_id,customer_id,amount,points_earned,reference_number) VALUES
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc',45,45,'QA-A-1'),
 ('ffffffff-ffff-4fff-8fff-ffffffffffff','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd',20,20,'QA-B-1');
INSERT INTO public.points_ledger(store_id,customer_id,transaction_id,points_change,reason)
 SELECT store_id,customer_id,id,points_earned,'QA synthetic sale' FROM public.transactions;
INSERT INTO velora_private.stamp_events(store_id,customer_id,actor_id,request_id,event_type,delta,reference_number)
 VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','11111111-1111-4111-8111-111111111111',gen_random_uuid(),'earn',1,'QA-A-1');
COMMIT;

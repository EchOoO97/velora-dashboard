-- Ephemeral Postgres-only RLS behavior test using fake members and stores.
-- Everything is rolled back. No actual Supabase users or customer data are accessed.
BEGIN;
INSERT INTO auth.users(id,email) VALUES
 ('11111111-1111-4111-8111-111111111111','owner-a@example.invalid'),
 ('22222222-2222-4222-8222-222222222222','owner-b@example.invalid');
INSERT INTO public.profiles(id,platform_role) VALUES
 ('11111111-1111-4111-8111-111111111111','user'),
 ('22222222-2222-4222-8222-222222222222','user');
INSERT INTO public.stores(id,name,slug,status) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA Alpha','qa-isolated-a','active'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA Bravo','qa-isolated-b','active');
INSERT INTO public.store_members(store_id,user_id,role,status) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','owner','active'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222222','owner','active');
INSERT INTO public.customers(id,store_id,full_name,phone,status) VALUES
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA Alpha Member','00000000001','active'),
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA Bravo Member','00000000002','active');
INSERT INTO public.transactions(store_id,customer_id,amount,points_earned,reference_number,status) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc',10,1,'QA-A-001','completed'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','dddddddd-dddd-4ddd-8ddd-dddddddddddd',20,2,'QA-B-001','completed');

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
DO $$
DECLARE n int;
BEGIN
 SELECT count(*) INTO n FROM public.stores;
 IF n<>1 THEN RAISE EXCEPTION 'Owner A sees % stores, expected one',n; END IF;
 SELECT count(*) INTO n FROM public.customers;
 IF n<>1 THEN RAISE EXCEPTION 'Owner A sees % customers, expected one',n; END IF;
 SELECT count(*) INTO n FROM public.transactions;
 IF n<>1 THEN RAISE EXCEPTION 'Owner A sees % transactions, expected one',n; END IF;
 SELECT count(*) INTO n FROM public.store_members;
 IF n<>1 THEN RAISE EXCEPTION 'Owner A sees % membership rows, expected one',n; END IF;
 IF EXISTS (SELECT 1 FROM public.customers WHERE store_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
 THEN RAISE EXCEPTION 'Cross-tenant customer disclosed'; END IF;
END $$;

SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
DO $$
DECLARE n int;
BEGIN
 SELECT count(*) INTO n FROM public.customers;
 IF n<>1 THEN RAISE EXCEPTION 'Owner B sees % customers, expected one',n; END IF;
 IF EXISTS (SELECT 1 FROM public.transactions WHERE store_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
 THEN RAISE EXCEPTION 'Cross-tenant transaction disclosed'; END IF;
END $$;

RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub','',true);
-- Anonymous RLS can deny SELECT outright when helper functions are not executable.
-- Either an explicit permission denial or an empty result is safe; never any tenant row.
DO $anon_checks$
DECLARE n int;
BEGIN
 BEGIN
  SELECT count(*) INTO n FROM public.customers;
  IF n<>0 THEN RAISE EXCEPTION 'Anonymous read % customer rows',n; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  SELECT count(*) INTO n FROM public.transactions;
  IF n<>0 THEN RAISE EXCEPTION 'Anonymous read % transactions',n; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
  SELECT count(*) INTO n FROM public.stores;
  IF n<>0 THEN RAISE EXCEPTION 'Anonymous read % store rows',n; END IF;
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $anon_checks$;
RESET ROLE;
ROLLBACK;
SELECT 'PASS: two isolated merchants; authenticated tenants read only their own rows; anon reads none; fixture rolled back' AS result;

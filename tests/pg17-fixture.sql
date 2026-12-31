-- Disposable Postgres CI only. The runner wraps this and the journeys in a rollback.
DO $fixture$
DECLARE
 owner_id uuid:=gen_random_uuid();
 cashier_id uuid:=gen_random_uuid();
 sid uuid;
BEGIN
 IF EXISTS (SELECT FROM auth.users) OR EXISTS (SELECT FROM public.stores)
    OR (SELECT count(*) FROM information_schema.columns WHERE table_schema='auth' AND table_name='users')<>2
 THEN RAISE EXCEPTION 'Requires empty PostgreSQL CI stubs'; END IF;
 INSERT INTO auth.users(id,email) VALUES (owner_id,'owner@example.invalid'),(cashier_id,'cashier@example.invalid');
 INSERT INTO public.profiles(id,platform_role) VALUES (owner_id,'user'),(cashier_id,'user');
 INSERT INTO public.stores(name,slug,status) VALUES ('QA','qa-fixture','active') RETURNING id INTO sid;
 INSERT INTO public.store_members(store_id,user_id,role,status)
 VALUES (sid,owner_id,'owner','active'),(sid,cashier_id,'cashier','active');
END $fixture$;

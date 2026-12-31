-- Verify populated restore under actual PostgreSQL roles (Auth stubs).
BEGIN READ ONLY;
DO $checks$
BEGIN
 IF (SELECT count(*) FROM public.stores)<>2 OR (SELECT count(*) FROM public.transactions)<>2
 OR (SELECT sum(points_balance) FROM public.customers)<>65
 OR (SELECT sum(points_change) FROM public.points_ledger)<>65
 OR (SELECT sum(delta) FROM velora_private.stamp_events)<>1
 THEN RAISE EXCEPTION 'Restored financial fixture mismatch'; END IF;
END $checks$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
DO $checks$
BEGIN
 IF (SELECT count(*) FROM public.customers)<>1
 OR (SELECT sum(points_balance) FROM public.customers)<>45
 OR (SELECT count(*) FROM public.transactions)<>1
 OR EXISTS(SELECT 1 FROM public.transactions WHERE store_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb')
 THEN RAISE EXCEPTION 'Restored owner A isolation failed'; END IF;
END $checks$;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
DO $checks$
BEGIN
 IF (SELECT count(*) FROM public.customers)<>1
 OR (SELECT sum(points_balance) FROM public.customers)<>20
 OR (SELECT count(*) FROM public.transactions)<>1
 OR EXISTS(SELECT 1 FROM public.transactions WHERE store_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa')
 THEN RAISE EXCEPTION 'Restored owner B isolation failed'; END IF;
END $checks$;
RESET ROLE;
ROLLBACK;

-- Run as a database administrator. Catalog-only assertions; no customer rows are read or written.
-- This checks grants/RLS flags, not every policy's business semantics or HTTP authorization.
BEGIN READ ONLY;
DO $audit$
DECLARE v_sig text;v_oid oid;
BEGIN
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND NOT c.relrowsecurity) THEN RAISE EXCEPTION 'Public table without RLS';END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND (has_table_privilege('anon',c.oid,'TRUNCATE') OR has_table_privilege('authenticated',c.oid,'TRUNCATE'))) THEN RAISE EXCEPTION 'Browser role has destructive table privilege';END IF;
 IF has_column_privilege('anon','public.wallet_cards','public_token','SELECT') OR has_column_privilege('authenticated','public.wallet_cards','public_token','SELECT') THEN RAISE EXCEPTION 'Private card token is directly readable';END IF;
 FOREACH v_sig IN ARRAY ARRAY['public.record_branch_sale_once(uuid,uuid,numeric,text,uuid,uuid,uuid)','public.redeem_reward_once(uuid,uuid,uuid,uuid,uuid)','public.spend_cashback(uuid,uuid,uuid,uuid,numeric,text)','public.record_stamp_event(uuid,uuid,uuid,uuid,text,text)','public.resolve_pending_sale(uuid,uuid,uuid,boolean)','public.manage_web_card(uuid,uuid,uuid,uuid,text,text,integer)','public.recover_customer_card(text,text)','public.prepare_native_wallet_card(text)'] LOOP
  v_oid:=to_regprocedure(v_sig);
  IF v_oid IS NULL THEN RAISE EXCEPTION 'Expected protected RPC is missing: %',v_sig;END IF;
  IF has_function_privilege('anon',v_oid,'EXECUTE') OR has_function_privilege('authenticated',v_oid,'EXECUTE') THEN RAISE EXCEPTION 'Privileged RPC is exposed: %',v_sig;END IF;
 END LOOP;
END $audit$;
SELECT 'PASS: read-only checks for public RLS, destructive privileges, card-token access and eight protected RPC signatures' AS result;
ROLLBACK;

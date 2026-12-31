-- Verify exported schema on a *local Supabase* database started by GitHub Actions.
-- No user registration, inserts, network requests or remote credentials.
DO $audit$
DECLARE v_tables int; v_funcs int; v_policies int; v_unprotected int; v_private_client_grants int;
BEGIN
 SELECT count(*) INTO v_tables
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','velora_private') AND c.relkind='r'
 AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e');
 IF v_tables<>35 THEN RAISE EXCEPTION 'Expected 35 application tables, got %',v_tables;END IF;
 SELECT count(*) INTO v_funcs
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('public','velora_private') AND p.prokind='f'
 AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e');
 IF v_funcs<>80 THEN RAISE EXCEPTION 'Expected 80 application functions, got %',v_funcs;END IF;
 SELECT count(*) INTO v_policies
 FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','velora_private');
 IF v_policies<>28 THEN RAISE EXCEPTION 'Expected 28 RLS policies, got %',v_policies;END IF;
 SELECT count(*) INTO v_unprotected
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','velora_private') AND c.relkind='r'
 AND NOT EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_class'::regclass AND d.objid=c.oid AND d.deptype='e')
 AND NOT c.relrowsecurity;
 IF v_unprotected<>0 THEN RAISE EXCEPTION 'Missing RLS on % application tables',v_unprotected;END IF;
 SELECT count(*) INTO v_private_client_grants
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname='velora_private' AND c.relkind='r'
 AND (has_table_privilege('anon',c.oid,'SELECT') OR has_table_privilege('authenticated',c.oid,'SELECT')
  OR has_table_privilege('anon',c.oid,'INSERT') OR has_table_privilege('authenticated',c.oid,'INSERT')
  OR has_table_privilege('authenticated',c.oid,'UPDATE') OR has_table_privilege('anon',c.oid,'UPDATE'));
 IF v_private_client_grants<>0 THEN RAISE EXCEPTION 'Client can directly access % private tables',v_private_client_grants;END IF;
 IF has_table_privilege('authenticated','public.transactions','INSERT') OR has_table_privilege('anon','public.transactions','INSERT')
 THEN RAISE EXCEPTION 'Browser can write transactions directly';END IF;
 IF has_table_privilege('authenticated','public.points_ledger','UPDATE') OR has_table_privilege('anon','public.points_ledger','INSERT')
 THEN RAISE EXCEPTION 'Browser can directly mutate points ledger';END IF;
 IF has_function_privilege('authenticated','public.record_sale_transaction(uuid,uuid,numeric,text,uuid)','EXECUTE')
   OR has_function_privilege('anon','public.record_sale_transaction(uuid,uuid,numeric,text,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Direct browser sale function exposed';END IF;
 IF EXISTS(SELECT 1 FROM public.customers) OR EXISTS(SELECT 1 FROM public.transactions)
 THEN RAISE EXCEPTION 'Unexpected customer records in clean local environment';END IF;
 IF has_table_privilege('anon','public.notification_drafts','SELECT')
    OR has_column_privilege('authenticated','public.notification_drafts','store_id','UPDATE')
    OR NOT has_column_privilege('authenticated','public.notification_drafts','title','UPDATE')
 THEN RAISE EXCEPTION 'Unexpected notification draft privileges'; END IF;
 IF has_function_privilege('authenticated','velora_private.require_receipt_scope(uuid,uuid,uuid,text,text)','EXECUTE')
    OR has_function_privilege('anon','velora_private.require_receipt_scope(uuid,uuid,uuid,text,text)','EXECUTE')
    OR NOT has_function_privilege('service_role','velora_private.require_receipt_scope(uuid,uuid,uuid,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected receipt scope privileges'; END IF;
 IF has_function_privilege('authenticated','public.require_pos_access(uuid,uuid,boolean)','EXECUTE')
    OR has_function_privilege('anon','public.require_pos_access(uuid,uuid,boolean)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.require_pos_access(uuid,uuid,boolean)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected POS access guard privileges'; END IF;
 IF has_function_privilege('anon','public.preview_return_visits(uuid,uuid,integer)','EXECUTE')
    OR has_function_privilege('authenticated','public.preview_return_visits(uuid,uuid,integer)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.preview_return_visits(uuid,uuid,integer)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected retention preview privileges'; END IF;
 IF has_function_privilege('anon','public.reconcile_standalone_receipt(uuid,uuid,text,text)','EXECUTE')
    OR has_function_privilege('authenticated','public.reconcile_standalone_receipt(uuid,uuid,text,text)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.reconcile_standalone_receipt(uuid,uuid,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected standalone reconciliation privileges'; END IF;
 IF has_function_privilege('anon','velora_private.issue_paid_receipt(uuid,text,numeric)','EXECUTE')
    OR has_function_privilege('authenticated','velora_private.issue_paid_receipt(uuid,text,numeric)','EXECUTE')
    OR has_function_privilege('service_role','velora_private.issue_paid_receipt(uuid,text,numeric)','EXECUTE')
 THEN RAISE EXCEPTION 'Receipt issuance exposed outside trusted integration'; END IF;
 IF has_function_privilege('anon','velora_private.void_paid_receipt(uuid,text,numeric)','EXECUTE')
    OR has_function_privilege('authenticated','velora_private.void_paid_receipt(uuid,text,numeric)','EXECUTE')
    OR has_function_privilege('service_role','velora_private.void_paid_receipt(uuid,text,numeric)','EXECUTE')
 THEN RAISE EXCEPTION 'Receipt void exposed outside trusted integration'; END IF;
 IF has_table_privilege('anon','velora_private.issued_receipts','INSERT,SELECT,UPDATE,DELETE')
    OR has_table_privilege('authenticated','velora_private.issued_receipts','INSERT,SELECT,UPDATE,DELETE')
    OR has_table_privilege('service_role','velora_private.issued_receipts','INSERT,DELETE,UPDATE')
    OR NOT has_table_privilege('service_role','velora_private.issued_receipts','SELECT')
    OR NOT has_column_privilege('service_role','velora_private.issued_receipts','voided_at','UPDATE')
    OR has_column_privilege('service_role','velora_private.issued_receipts','amount','UPDATE')
 THEN RAISE EXCEPTION 'Unexpected issued receipt privileges'; END IF;
 IF has_function_privilege('anon','public.save_store_card_branding_v3(uuid,uuid,text,text,text,text,text,text,text,text,numeric,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.save_store_card_branding_v3(uuid,uuid,text,text,text,text,text,text,text,text,numeric,text)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.save_store_card_branding_v3(uuid,uuid,text,text,text,text,text,text,text,text,numeric,text)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected branding artwork privileges'; END IF;
 RAISE NOTICE 'PASS local Supabase: 35 tables, 80 functions, 28 RLS policies, 0 exposed private tables, no unsafe sale grants, no user data';
END $audit$;

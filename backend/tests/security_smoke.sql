-- Zero-data freshness/permission assertions for an empty PostgreSQL test database.
DO $$
DECLARE tables int; funcs int; policies int; bad_rls int; bad_priv int;
BEGIN
 SELECT count(*) INTO tables FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','velora_private') AND c.relkind='r';
 IF tables<>35 THEN RAISE EXCEPTION 'Expected 35 Velora app tables, found %',tables;END IF;
 SELECT count(*) INTO funcs FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 WHERE n.nspname IN ('public','velora_private') AND p.prokind='f'
 AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid AND d.deptype='e');
 IF funcs<>80 THEN RAISE EXCEPTION 'Expected 80 Velora functions, found %',funcs;END IF;
 SELECT count(*) INTO policies FROM pg_policy p JOIN pg_class c ON c.oid=p.polrelid JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','velora_private');
 IF policies<>28 THEN RAISE EXCEPTION 'Expected 28 RLS policies, found %',policies;END IF;
 SELECT count(*) INTO bad_rls FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE n.nspname IN ('public','velora_private') AND c.relkind='r' AND NOT c.relrowsecurity;
 IF bad_rls<>0 THEN RAISE EXCEPTION '% app tables lack RLS',bad_rls;END IF;
 IF has_table_privilege('anon','public.transactions','INSERT')
    OR has_table_privilege('authenticated','public.transactions','INSERT')
    OR has_table_privilege('anon','velora_private.stamp_events','SELECT')
    OR has_table_privilege('authenticated','velora_private.sale_requests','SELECT')
 THEN RAISE EXCEPTION 'Unsafe direct client grants'; END IF;
 IF has_function_privilege('anon','public.record_sale_transaction(uuid,uuid,numeric,text,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Anonymous sale RPC callable';END IF;
 IF EXISTS (SELECT 1 FROM public.transactions)
 THEN RAISE EXCEPTION 'Unexpected customer data included'; END IF;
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
 RAISE NOTICE 'PASS: 35 tables, 80 functions, 28 policies, RLS and client-access checks';
END $$;

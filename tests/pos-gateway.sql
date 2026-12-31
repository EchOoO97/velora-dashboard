-- Must run in the same disposable PG17 rollback as tests/pg17-fixture.sql.
CREATE ROLE velora_pos_qa_a LOGIN NOINHERIT;
CREATE ROLE velora_pos_qa_b LOGIN NOINHERIT;
GRANT USAGE ON SCHEMA velora_pos TO velora_pos_qa_a,velora_pos_qa_b;
GRANT EXECUTE ON FUNCTION velora_pos.submit(text,text,numeric) TO velora_pos_qa_a,velora_pos_qa_b;
UPDATE public.stores SET require_verified_receipts=true WHERE slug='qa-fixture';
INSERT INTO public.stores(name,slug,status,require_verified_receipts) VALUES ('QA B','qa-pos-b','active',true);
INSERT INTO velora_pos.sources(login_oid,login_name,store_id,enabled)
 SELECT r.oid,r.rolname,s.id,s.slug='qa-fixture'
 FROM pg_roles r JOIN public.stores s ON
 (r.rolname='velora_pos_qa_a' AND s.slug='qa-fixture') OR
 (r.rolname='velora_pos_qa_b' AND s.slug='qa-pos-b');
DO $$
DECLARE r text;
BEGIN
 FOREACH r IN ARRAY ARRAY['anon','authenticated','service_role'] LOOP
  IF has_schema_privilege(r,'velora_pos','USAGE') OR has_function_privilege(r,'velora_pos.submit(text,text,numeric)','EXECUTE')
  THEN RAISE EXCEPTION 'Gateway exposed to web roles'; END IF;
 END LOOP;
 IF has_table_privilege('velora_pos_qa_a','velora_pos.sources','UPDATE')
 OR has_table_privilege('velora_pos_qa_a','velora_private.issued_receipts','SELECT')
 OR has_function_privilege('velora_pos_qa_a','velora_private.issue_paid_receipt(uuid,text,numeric)','EXECUTE')
 THEN RAISE EXCEPTION 'Source can bypass mapping'; END IF;
END $$;
SET SESSION AUTHORIZATION velora_pos_qa_a;
DO $$
DECLARE paid jsonb;
BEGIN
 paid:=velora_pos.submit('paid','qa-١٢٣',45);
 IF (paid->>'verification_code') IS NULL OR paid IS DISTINCT FROM velora_pos.submit('paid','QA-123',45)
 THEN RAISE EXCEPTION 'Unstable issue'; END IF;
 BEGIN
  PERFORM velora_pos.submit('paid','QA-123',46);
  RAISE EXCEPTION 'Changed amount accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
END $$;
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION velora_pos_qa_b;
DO $$ BEGIN
 BEGIN
  PERFORM velora_pos.submit('paid','QA-123',45);
  RAISE EXCEPTION 'Disabled mapping accepted';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $$;
RESET SESSION AUTHORIZATION;
UPDATE velora_pos.sources SET enabled=true WHERE login_name='velora_pos_qa_b';
SET SESSION AUTHORIZATION velora_pos_qa_b;
DO $$ BEGIN
 BEGIN
  PERFORM velora_pos.submit('void','QA-123',45);
  RAISE EXCEPTION 'Foreign void accepted';
 EXCEPTION WHEN invalid_parameter_value THEN NULL; END;
 PERFORM velora_pos.submit('paid','QA-123',45);
 IF (velora_pos.submit('void','QA-123',45)->>'replayed') IS DISTINCT FROM 'false'
 OR (velora_pos.submit('void','QA-123',45)->>'replayed') IS DISTINCT FROM 'true'
 THEN RAISE EXCEPTION 'Unstable void'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
DO $$ BEGIN
 IF (SELECT count(*) FROM velora_private.issued_receipts WHERE source_invoice_id='QA-123')<>2
 OR NOT EXISTS (SELECT FROM velora_private.issued_receipts i JOIN public.stores s ON i.store_id=s.id
 WHERE s.slug='qa-fixture' AND i.source_invoice_id='QA-123' AND i.voided_at IS NULL)
 THEN RAISE EXCEPTION 'Tenant state changed'; END IF;
END $$;

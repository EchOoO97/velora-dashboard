-- Optional, separate from the canonical install. Apply in a single transaction
-- under a trusted database owner. No login, grant or mapping is provisioned.
CREATE SCHEMA velora_pos;
REVOKE ALL ON SCHEMA velora_pos FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE velora_pos.sources (
 login_oid oid PRIMARY KEY,
 login_name name UNIQUE NOT NULL CHECK (login_name::text ~ '^velora_pos_[a-z0-9_]{1,48}$'),
 store_id uuid NOT NULL REFERENCES public.stores(id) ON DELETE RESTRICT,
 enabled boolean NOT NULL DEFAULT false
);
ALTER TABLE velora_pos.sources ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON velora_pos.sources FROM PUBLIC, anon, authenticated, service_role;

-- Only for a trusted payment adapter on its own direct PostgreSQL connection.
-- SESSION_USER is the authenticated login, independent of SET ROLE or JWT claims.
-- A renamed or recreated role must be reviewed and remapped by the operator.
CREATE FUNCTION velora_pos.submit(p_event text,p_source text,p_total numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE merchant uuid;
BEGIN
 SELECT s.store_id INTO merchant
 FROM velora_pos.sources s JOIN pg_catalog.pg_roles r
 ON r.oid=s.login_oid AND r.rolname=s.login_name
 WHERE s.enabled AND r.rolname=session_user AND r.rolcanlogin
   AND NOT (r.rolsuper OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication OR r.rolbypassrls OR r.rolinherit)
   AND NOT EXISTS (SELECT FROM pg_catalog.pg_auth_members m WHERE m.member=r.oid)
 FOR SHARE OF s;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unmapped POS identity' USING ERRCODE='42501'; END IF;
 IF p_source IS NULL OR length(p_source)>120 OR p_source !~ '[^[:space:]]' OR p_source ~ '[[:cntrl:]]' THEN
  RAISE EXCEPTION 'Invalid source identifier' USING ERRCODE='22023';
 END IF;
 CASE p_event
  WHEN 'paid' THEN
   RETURN jsonb_build_object('success',true,'verification_code',
    velora_private.issue_paid_receipt(merchant,p_source,p_total));
  WHEN 'void' THEN
   RETURN velora_private.void_paid_receipt(merchant,p_source,p_total);
  ELSE RAISE EXCEPTION 'Unknown POS event' USING ERRCODE='22023';
 END CASE;
END;
$function$;
REVOKE ALL ON FUNCTION velora_pos.submit(text,text,numeric) FROM PUBLIC, anon, authenticated, service_role;

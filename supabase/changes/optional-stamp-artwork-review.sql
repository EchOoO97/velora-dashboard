-- REVIEW CANDIDATE ONLY. Not applied to any hosted database.
-- Requires current v2 branding RPC and private table. Apply only on an approved
-- isolated restored copy first. Schema then Edge then frontend; never reverse
-- rollout order. Existing clients retain their saved artwork.
BEGIN;
ALTER TABLE velora_private.card_branding ADD COLUMN stamp_mark text NOT NULL DEFAULT 'check'
 CONSTRAINT card_branding_stamp_mark_check CHECK (stamp_mark IN ('check','star','heart','coffee'));
CREATE OR REPLACE FUNCTION public.save_store_card_branding_v3(p_store_id uuid, p_actor_id uuid, p_title text, p_logo text, p_cover text, p_background text, p_text text, p_accent text, p_reward text, p_layout text, p_value_per_point numeric, p_stamp_mark text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY INVOKER
 SET search_path TO ''
AS $function$
BEGIN
 IF p_stamp_mark IS NULL OR p_stamp_mark NOT IN ('check','star','heart','coffee') THEN
  RAISE EXCEPTION 'Invalid stamp artwork' USING ERRCODE='22023';
 END IF;
 PERFORM public.save_store_card_branding_v2(p_store_id,p_actor_id,p_title,p_logo,p_cover,p_background,p_text,p_accent,p_reward,p_layout,p_value_per_point);
 UPDATE velora_private.card_branding SET stamp_mark=p_stamp_mark,updated_at=now() WHERE store_id=p_store_id;
 RETURN public.get_store_card_branding(p_store_id,p_actor_id);
END;$function$
;
REVOKE ALL ON FUNCTION public.save_store_card_branding_v3(uuid,uuid,text,text,text,text,text,text,text,text,numeric,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.save_store_card_branding_v3(uuid,uuid,text,text,text,text,text,text,text,text,numeric,text) TO service_role;
COMMIT;

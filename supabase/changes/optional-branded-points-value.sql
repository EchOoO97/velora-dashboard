-- Additive, already deployed on connected Supabase project. Apply once after card_branding exists.
-- Cash conversion is an optional informational value, NOT automatic payment or wallet credit.
ALTER TABLE velora_private.card_branding
 ADD COLUMN points_value_egp_per_point numeric(12,6) NULL
 CONSTRAINT card_branding_value_rate_valid CHECK(points_value_egp_per_point IS NULL OR (points_value_egp_per_point>0 AND points_value_egp_per_point<=1000));

CREATE FUNCTION public.save_store_card_branding_v2(
 p_store_id uuid,p_actor_id uuid,p_title text,p_logo text,p_cover text,p_background text,p_text text,p_accent text,p_reward text,p_layout text,p_value_per_point numeric)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $$
BEGIN
 IF p_value_per_point IS NOT NULL AND (p_value_per_point<=0 OR p_value_per_point>1000 OR p_value_per_point='NaN'::numeric) THEN
  RAISE EXCEPTION 'Invalid points redemption value' USING ERRCODE='22023';
 END IF;
 PERFORM public.save_store_card_branding(p_store_id,p_actor_id,p_title,p_logo,p_cover,p_background,p_text,p_accent,p_reward,p_layout);
 UPDATE velora_private.card_branding SET points_value_egp_per_point=p_value_per_point,updated_at=now() WHERE store_id=p_store_id;
 RETURN public.get_store_card_branding(p_store_id,p_actor_id);
END;$$;
REVOKE ALL ON FUNCTION public.save_store_card_branding_v2(uuid,uuid,text,text,text,text,text,text,text,text,numeric) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.save_store_card_branding_v2(uuid,uuid,text,text,text,text,text,text,text,text,numeric) TO service_role;

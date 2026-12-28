-- Supabase brand asset bucket configuration and approved upload policies only.
-- No customer files or Storage object rows are included.
-- Requires base Supabase storage schema, bucket permissions and public.is_store_admin().
INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types) VALUES ('velora-brand-assets','velora-brand-assets',true,2097152,ARRAY['image/png','image/jpeg','image/webp']::text[]) ON CONFLICT(id) DO NOTHING;
CREATE POLICY "Store managers upload own brand assets" ON "storage"."objects" AS PERMISSIVE FOR INSERT TO PUBLIC WITH CHECK (((bucket_id = 'velora-brand-assets'::text) AND (name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/(logo|cover)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(png|jpg|webp)$'::text) AND
CASE
    WHEN ((storage.foldername(name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'::text) THEN is_store_admin(((storage.foldername(name))[1])::uuid)
    ELSE false
END));

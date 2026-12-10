-- ADR 0015 (issue #43): recipe photos in a private Storage bucket, paired path columns, image-aware get_recipe.
BEGIN;

-- Complete object names; both null (no photo) or both set. Existing recipes keep no photo.
ALTER TABLE public.recipes
    ADD COLUMN image_thumb_path text,
    ADD COLUMN image_full_path text,
    ADD CONSTRAINT recipes_image_paths_paired CHECK ((image_thumb_path IS NULL) = (image_full_path IS NULL));

-- Private: files are served only through signed URLs. The settings are enforced even if the bucket already exists.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('recipe-images', 'recipe-images', false, 2097152, ARRAY['image/webp', 'image/jpeg'])
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public, file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- The single edit check for photos (issue #11): the approved creator or an approved administrator.
CREATE FUNCTION public.can_edit_recipe(p_recipe_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT FROM public.recipes r
        JOIN public.profiles p ON p.id = auth.uid() AND p.status = 'approved'
        WHERE r.id = p_recipe_id AND (r.created_by = p.id OR p.role = 'admin')
    )
$$;

-- The recipe id of an object name: its first folder when that is a lowercase canonical UUID, otherwise NULL, so
-- a malformed name is denied without a cast error.
CREATE FUNCTION public.recipe_image_recipe_id(p_name text) RETURNS uuid
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT CASE WHEN folder ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN folder::uuid END
    FROM (SELECT (storage.foldername(p_name))[1] AS folder) AS parsed
$$;

-- Deleting files: the editor of the recipe, or any approved user once the recipe no longer exists (cleanup after
-- delete_recipe). A malformed name has no recipe id and is never deletable.
CREATE FUNCTION public.can_delete_recipe_image(p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT recipe_id IS NOT NULL AND (public.can_edit_recipe(recipe_id)
        OR (public.is_approved() AND NOT EXISTS (SELECT FROM public.recipes r WHERE r.id = recipe_id)))
    FROM (SELECT public.recipe_image_recipe_id(p_name) AS recipe_id) AS parsed
$$;

CREATE POLICY recipe_images_select ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'recipe-images' AND (SELECT public.is_approved()));
CREATE POLICY recipe_images_insert ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'recipe-images' AND public.can_edit_recipe(public.recipe_image_recipe_id(name)));
CREATE POLICY recipe_images_delete ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'recipe-images' AND public.can_delete_recipe_image(name));
-- No UPDATE policy: objects are never overwritten or moved.

-- Sets (both paths) or removes (NULL, NULL) the photo and returns the previous paths for best-effort file removal.
-- Each path must lie under the recipe folder and exist in the bucket, so the columns never point at foreign files.
CREATE FUNCTION public.set_recipe_image(p_recipe_id uuid, p_thumb_path text, p_full_path text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE previous jsonb; prefix text := p_recipe_id::text || '/';
BEGIN
    IF NOT public.is_approved() THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    -- The row lock serializes concurrent changes, so each caller gets the paths it actually replaced.
    SELECT jsonb_build_object('image_thumb_path', r.image_thumb_path, 'image_full_path', r.image_full_path)
        INTO previous FROM public.recipes r WHERE r.id = p_recipe_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe not found' USING ERRCODE = 'P0002'; END IF;
    IF NOT public.can_edit_recipe(p_recipe_id) THEN
        RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
    END IF;
    IF (p_thumb_path IS NULL) <> (p_full_path IS NULL) OR p_thumb_path = p_full_path
        OR p_thumb_path IS NOT NULL AND EXISTS (
            SELECT FROM unnest(ARRAY[p_thumb_path, p_full_path]) AS given(name)
            WHERE NOT starts_with(given.name, prefix) OR NOT EXISTS (
                SELECT FROM storage.objects o WHERE o.bucket_id = 'recipe-images' AND o.name = given.name)) THEN
        RAISE EXCEPTION 'Invalid recipe image' USING ERRCODE = '22023';
    END IF;
    UPDATE public.recipes r SET image_thumb_path = p_thumb_path, image_full_path = p_full_path WHERE r.id = p_recipe_id;
    RETURN previous;
END;
$$;

REVOKE ALL ON FUNCTION public.can_edit_recipe(uuid), public.recipe_image_recipe_id(text),
    public.can_delete_recipe_image(text), public.set_recipe_image(uuid, text, text)
    FROM PUBLIC, anon, authenticated, service_role;
-- The helpers run inside the storage.objects policies, which are evaluated as the calling authenticated user.
GRANT EXECUTE ON FUNCTION public.can_edit_recipe(uuid), public.recipe_image_recipe_id(text),
    public.can_delete_recipe_image(text), public.set_recipe_image(uuid, text, text) TO authenticated;

-- Copy of the definition in 20261209140000_recipe_groups.sql plus 'image_thumb_path' and 'image_full_path'.
-- CREATE OR REPLACE keeps the owner and grants.
CREATE OR REPLACE FUNCTION public.get_recipe(p_recipe_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid() AND status = 'approved') THEN
        RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
    END IF;
    SELECT jsonb_build_object(
        'id', r.id, 'title', r.title, 'description', r.description, 'created_by', r.created_by,
        'created_at', r.created_at, 'updated_at', r.updated_at,
        'image_thumb_path', r.image_thumb_path, 'image_full_path', r.image_full_path,
        'categories', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.sort_order)
            FROM public.recipe_category_memberships m JOIN public.recipe_categories c ON c.id = m.category_id WHERE m.recipe_id = r.id), '[]'::jsonb),
        'ingredients', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                'id', i.id, 'name', i.name, 'quantity', i.quantity, 'unit', i.unit) ORDER BY i.ordinal)
            FROM public.recipe_ingredients i WHERE i.recipe_id = r.id), '[]'::jsonb),
        'links', COALESCE((SELECT jsonb_agg(jsonb_build_object('url', l.url, 'label', l.label) ORDER BY l.ordinal)
            FROM public.recipe_links l WHERE l.recipe_id = r.id), '[]'::jsonb),
        'groups', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) ORDER BY g.position)
            FROM public.recipe_group_memberships gm JOIN public.recipe_groups g ON g.id = gm.group_id
            WHERE gm.recipe_id = r.id AND g.owner_id = auth.uid()), '[]'::jsonb)
    ) INTO result FROM public.recipes r WHERE r.id = p_recipe_id;
    RETURN result;
END;
$$;

COMMIT;

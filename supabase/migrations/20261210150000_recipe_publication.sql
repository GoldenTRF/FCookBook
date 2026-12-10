-- ADR 0016 (issue #75): published and private recipes; readability enforced by RLS, get_recipe and Storage.
BEGIN;

-- Existing recipes become published (owner decision 4). The default stays true (decision 7): the previous frontend
-- saves through the six- and seven-argument save_recipe during the release interval and keeps publishing, as before.
-- The new client always sends the status on create. A constant default is stored in the catalog, so adding the
-- column does not rewrite the table.
ALTER TABLE public.recipes ADD COLUMN is_published boolean NOT NULL DEFAULT true;
-- "Все рецепты" reads only published recipes in list order.
CREATE INDEX recipes_published_list_order ON public.recipes (created_at DESC, id ASC) WHERE is_published;

-- The single read check: an approved caller reads a published recipe; a hidden one only as its creator or as an
-- approved administrator. Unknown ids and NULL are unreadable.
CREATE FUNCTION public.can_read_recipe(p_recipe_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT FROM public.recipes r
        JOIN public.profiles p ON p.id = auth.uid() AND p.status = 'approved'
        WHERE r.id = p_recipe_id AND (r.is_published OR r.created_by = p.id OR p.role = 'admin')
    )
$$;

-- recipe_ingredients has no client grant (reads go through get_recipe), so it needs no policy.
DROP POLICY recipes_approved_read ON public.recipes;
CREATE POLICY recipes_readable ON public.recipes FOR SELECT TO authenticated
    USING (public.can_read_recipe(id));
DROP POLICY recipe_category_memberships_approved_read ON public.recipe_category_memberships;
CREATE POLICY recipe_category_memberships_readable ON public.recipe_category_memberships FOR SELECT TO authenticated
    USING (public.can_read_recipe(recipe_id));
DROP POLICY recipe_links_approved_read ON public.recipe_links;
CREATE POLICY recipe_links_readable ON public.recipe_links FOR SELECT TO authenticated
    USING (public.can_read_recipe(recipe_id));
-- A membership stays in the group of a user who added a recipe that is withdrawn later; it is hidden until the
-- recipe is published again.
DROP POLICY recipe_group_memberships_select_own ON public.recipe_group_memberships;
CREATE POLICY recipe_group_memberships_select_own ON public.recipe_group_memberships FOR SELECT TO authenticated
    USING (public.can_edit_recipe_group(group_id) AND public.can_read_recipe(recipe_id));

-- Photos of a recipe are readable with the recipe. Accepted exception (decision 8): Storage deletes only rows the
-- caller can select, so the policy also admits can_delete_recipe_image(name). Approved users can therefore still read
-- files left behind by a recipe that no longer exists (the cleanup after delete_recipe), as before ADR 0016; photos
-- of existing hidden recipes stay protected.
DROP POLICY recipe_images_select ON storage.objects;
CREATE POLICY recipe_images_select ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'recipe-images' AND (public.can_read_recipe(public.recipe_image_recipe_id(name))
        OR public.can_delete_recipe_image(name)));

-- Publishes or withdraws; the same right as editing (issue #11). An unknown recipe is denied like a foreign one.
-- updated_at is kept: it records content changes.
CREATE FUNCTION public.set_recipe_published(p_recipe_id uuid, p_is_published boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE stored boolean;
BEGIN
    IF p_is_published IS NULL THEN RAISE EXCEPTION 'Invalid publication status' USING ERRCODE = '22023'; END IF;
    UPDATE public.recipes r SET is_published = p_is_published
        WHERE r.id = p_recipe_id AND public.can_edit_recipe(p_recipe_id)
        RETURNING r.is_published INTO stored;
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    RETURN stored;
END;
$$;

-- New overload: the group-aware save plus the status, stored in the same transaction as the save. The new client
-- sends true or false on create and NULL on update; NULL keeps the status (a create with NULL gets the published
-- column default, like the previous signatures). The seven-argument function authorizes the caller and is the
-- one that writes the recipe; p_is_published has no default, so PostgREST resolves calls with and without it to
-- different functions, and the previous frontend keeps calling the seven-argument one.
CREATE FUNCTION public.save_recipe(
    p_recipe_id uuid, p_title text, p_description text,
    p_category_ids text[], p_ingredients jsonb, p_links jsonb, p_group_ids uuid[], p_is_published boolean
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_recipe_id uuid;
BEGIN
    v_recipe_id := public.save_recipe(p_recipe_id, p_title, p_description, p_category_ids, p_ingredients, p_links,
        p_group_ids);
    IF p_is_published IS NOT NULL THEN
        UPDATE public.recipes r SET is_published = p_is_published WHERE r.id = v_recipe_id;
    END IF;
    RETURN v_recipe_id;
END;
$$;

REVOKE ALL ON FUNCTION public.can_read_recipe(uuid), public.set_recipe_published(uuid, boolean),
    public.save_recipe(uuid, text, text, text[], jsonb, jsonb, uuid[], boolean)
    FROM PUBLIC, anon, authenticated, service_role;
-- can_read_recipe runs inside the policies, which are evaluated as the calling authenticated user.
GRANT EXECUTE ON FUNCTION public.can_read_recipe(uuid), public.set_recipe_published(uuid, boolean),
    public.save_recipe(uuid, text, text, text[], jsonb, jsonb, uuid[], boolean) TO authenticated;

-- Copy of the definition in 20261210120000_recipe_images.sql plus the readability check and 'is_published'.
-- CREATE OR REPLACE keeps the owner and grants.
CREATE OR REPLACE FUNCTION public.get_recipe(p_recipe_id uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid() AND status = 'approved') THEN
        RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
    END IF;
    -- A hidden recipe of another user is reported like an unknown one.
    IF NOT public.can_read_recipe(p_recipe_id) THEN RETURN NULL; END IF;
    SELECT jsonb_build_object(
        'id', r.id, 'title', r.title, 'description', r.description, 'created_by', r.created_by,
        'created_at', r.created_at, 'updated_at', r.updated_at, 'is_published', r.is_published,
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

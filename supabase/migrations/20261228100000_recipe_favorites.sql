-- Issue #158, ADR 0023: recipe favourites («Избранное»). Clients reach recipe_favorites (20261223100000, no client
-- privileges) only through the computed field recipes.favorited_at, get_recipe.favorited_at and set_recipe_favorite.
-- Hiding a recipe deletes every like on it except the creator's. Additive only.
BEGIN;

-- The computed field of the list select: the caller's own like date, or NULL. It reads only the caller's row, so no
-- call, not even with a row built by the caller, returns another user's like. The listings reach recipes under RLS.
CREATE FUNCTION public.favorited_at(r public.recipes) RETURNS timestamptz
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT f.created_at FROM public.recipe_favorites f WHERE f.user_id = auth.uid() AND f.recipe_id = r.id
$$;

-- Sets the caller's target state: true adds the like (an existing like keeps its date), false removes it. Repeated or
-- concurrent calls leave one row or none. Returns the stored state.
CREATE FUNCTION public.set_recipe_favorite(p_recipe_id uuid, p_favorite boolean) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid();
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = caller AND p.status = 'approved') THEN
        RAISE EXCEPTION 'Recipe favorite denied' USING ERRCODE = '42501';
    END IF;
    IF p_favorite IS NULL THEN RAISE EXCEPTION 'Invalid favorite state' USING ERRCODE = '22023'; END IF;
    -- Waits for a concurrent publication change of the recipe, so the read check below sees its result and a like
    -- cannot slip in after the hiding reset (a share lock conflicts with the UPDATE row lock).
    PERFORM FROM public.recipes r WHERE r.id = p_recipe_id FOR SHARE;
    -- A hidden recipe of another user is reported like an unknown one.
    IF p_recipe_id IS NULL OR NOT public.can_read_recipe(p_recipe_id) THEN
        RAISE EXCEPTION 'Recipe favorite denied' USING ERRCODE = '42501';
    END IF;
    IF p_favorite THEN
        INSERT INTO public.recipe_favorites AS f (user_id, recipe_id) VALUES (caller, p_recipe_id)
        ON CONFLICT (user_id, recipe_id) DO NOTHING;
    ELSE
        DELETE FROM public.recipe_favorites f WHERE f.user_id = caller AND f.recipe_id = p_recipe_id;
    END IF;
    RETURN p_favorite;
END;
$$;

-- Published -> hidden on any path (set_recipe_published, save_recipe with p_is_published, later ones): every like is
-- deleted except the creator's and those of users who are approved administrators at that moment (both can still read
-- it). A recipe without a creator keeps only administrators' likes. Uses recipe_favorites_recipe_id_idx.
CREATE FUNCTION public.reset_recipe_favorites_on_hide() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    DELETE FROM public.recipe_favorites f
    WHERE f.recipe_id = NEW.id AND f.user_id IS DISTINCT FROM NEW.created_by
        AND NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = f.user_id AND p.role = 'admin' AND p.status = 'approved');
    RETURN NULL;
END;
$$;

CREATE TRIGGER recipes_reset_favorites_on_hide AFTER UPDATE OF is_published ON public.recipes
    FOR EACH ROW WHEN (OLD.is_published AND NOT NEW.is_published)
    EXECUTE FUNCTION public.reset_recipe_favorites_on_hide();

-- The explicit REVOKE also removes the EXECUTE grants hosted Supabase default privileges give new functions.
REVOKE ALL ON FUNCTION public.favorited_at(public.recipes), public.set_recipe_favorite(uuid, boolean),
    public.reset_recipe_favorites_on_hide() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.favorited_at(public.recipes), public.set_recipe_favorite(uuid, boolean) TO authenticated;

-- get_recipe as in 20261227100000_recipe_reactions plus the key favorited_at (the caller's like date or null).
-- Authorization is unchanged; CREATE OR REPLACE keeps the owner and grants.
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
        'cooking_time_minutes', r.cooking_time_minutes, 'servings', r.servings, 'difficulty', r.difficulty,
        -- NULL when the creator's profile was deleted (created_by is then NULL).
        'author_username', (SELECT p.username FROM public.profiles p WHERE p.id = r.created_by),
        'categories', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.sort_order)
            FROM public.recipe_category_memberships m JOIN public.recipe_categories c ON c.id = m.category_id WHERE m.recipe_id = r.id), '[]'::jsonb),
        'ingredient_groups', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) ORDER BY g.ordinal)
            FROM public.recipe_ingredient_groups g WHERE g.recipe_id = r.id), '[]'::jsonb),
        'ingredients', COALESCE((SELECT jsonb_agg(jsonb_build_object(
                'id', i.id, 'name', i.name, 'quantity', i.quantity, 'unit', i.unit, 'group_id', i.group_id,
                'note', i.note, 'is_optional', i.is_optional, 'is_to_taste', i.is_to_taste) ORDER BY i.ordinal)
            FROM public.recipe_ingredients i WHERE i.recipe_id = r.id), '[]'::jsonb),
        'steps', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'body', s.body) ORDER BY s.ordinal)
            FROM public.recipe_steps s WHERE s.recipe_id = r.id), '[]'::jsonb),
        'links', COALESCE((SELECT jsonb_agg(jsonb_build_object('url', l.url, 'label', l.label) ORDER BY l.ordinal)
            FROM public.recipe_links l WHERE l.recipe_id = r.id), '[]'::jsonb),
        'groups', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', g.id, 'name', g.name) ORDER BY g.position)
            FROM public.recipe_group_memberships gm JOIN public.recipe_groups g ON g.id = gm.group_id
            WHERE gm.recipe_id = r.id AND g.owner_id = auth.uid()), '[]'::jsonb),
        'reactions', public.recipe_reaction_summary(r.id),
        'favorited_at', (SELECT f.created_at FROM public.recipe_favorites f WHERE f.user_id = auth.uid() AND f.recipe_id = r.id)
    ) INTO result FROM public.recipes r WHERE r.id = p_recipe_id;
    RETURN result;
END;
$$;

COMMIT;

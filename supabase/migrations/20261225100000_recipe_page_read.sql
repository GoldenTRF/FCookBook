-- Issue #147: get_recipe also returns the recipe page fields: cooking time, servings, difficulty, the creator's username,
-- ordered steps and ingredient groups, and per ingredient its group, note and optional/«по вкусу» flags (amounts may be
-- NULL). Authorization is unchanged (approved caller, can_read_recipe, only the caller's own groups); CREATE OR REPLACE
-- keeps the owner and grants. Additive only, so the previous frontend keeps working.
BEGIN;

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
            WHERE gm.recipe_id = r.id AND g.owner_id = auth.uid()), '[]'::jsonb)
    ) INTO result FROM public.recipes r WHERE r.id = p_recipe_id;
    RETURN result;
END;
$$;

COMMIT;

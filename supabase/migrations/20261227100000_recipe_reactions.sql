-- Issue #179, ADR 0022: emoji reactions on recipes. One reaction per user and recipe; clients see only the counts and
-- their own reaction, through the computed field recipes.reactions, get_recipe and set_recipe_reaction. Additive only.
BEGIN;

CREATE TABLE public.recipe_reactions (
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    -- Codes in display order: 👍 👎 ❤️ 💀 ⭐.
    reaction text NOT NULL CONSTRAINT recipe_reactions_reaction_check
        CHECK (reaction IN ('like', 'dislike', 'love', 'skull', 'star')),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, recipe_id)
);
-- The primary key leads with user_id; the counts of a recipe and the cascade from recipes need recipe_id.
CREATE INDEX recipe_reactions_recipe_id_idx ON public.recipe_reactions (recipe_id);

-- No client privileges and no policies: clients reach the rows only through the functions below.
ALTER TABLE public.recipe_reactions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recipe_reactions FROM PUBLIC, anon, authenticated, service_role;

-- Internal: the summary of one recipe for the current user, without any authorization check. Callers check
-- can_read_recipe first. All five counts are always present; nothing identifies who reacted.
CREATE FUNCTION public.recipe_reaction_summary(p_recipe_id uuid) RETURNS jsonb
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT jsonb_build_object(
        'counts', jsonb_build_object(
            'like', count(*) FILTER (WHERE x.reaction = 'like'),
            'dislike', count(*) FILTER (WHERE x.reaction = 'dislike'),
            'love', count(*) FILTER (WHERE x.reaction = 'love'),
            'skull', count(*) FILTER (WHERE x.reaction = 'skull'),
            'star', count(*) FILTER (WHERE x.reaction = 'star')),
        'own', max(x.reaction) FILTER (WHERE x.user_id = auth.uid()))
    FROM public.recipe_reactions x WHERE x.recipe_id = p_recipe_id
$$;

-- The computed field of the list select, like ingredient_count: NULL for a recipe the caller cannot read, so a direct
-- call with a row built by the caller reveals nothing.
CREATE FUNCTION public.reactions(r public.recipes) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT CASE WHEN public.can_read_recipe(r.id) THEN public.recipe_reaction_summary(r.id) END
$$;

-- Sets the caller's target state: a code sets or replaces the reaction, NULL removes it. Repeated or concurrent calls
-- leave one row or none. Returns the recipe's new summary.
CREATE FUNCTION public.set_recipe_reaction(p_recipe_id uuid, p_reaction text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid();
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = caller AND p.status = 'approved') THEN
        RAISE EXCEPTION 'Recipe reaction denied' USING ERRCODE = '42501';
    END IF;
    IF p_reaction IS NOT NULL AND p_reaction NOT IN ('like', 'dislike', 'love', 'skull', 'star') THEN
        RAISE EXCEPTION 'Unknown recipe reaction' USING ERRCODE = '22023';
    END IF;
    -- A hidden recipe of another user is reported like an unknown one.
    IF p_recipe_id IS NULL OR NOT public.can_read_recipe(p_recipe_id) THEN
        RAISE EXCEPTION 'Recipe reaction denied' USING ERRCODE = '42501';
    END IF;
    IF p_reaction IS NULL THEN
        DELETE FROM public.recipe_reactions x WHERE x.user_id = caller AND x.recipe_id = p_recipe_id;
    ELSE
        INSERT INTO public.recipe_reactions AS x (user_id, recipe_id, reaction) VALUES (caller, p_recipe_id, p_reaction)
        ON CONFLICT (user_id, recipe_id) DO UPDATE SET reaction = EXCLUDED.reaction, updated_at = now();
    END IF;
    RETURN public.recipe_reaction_summary(p_recipe_id);
END;
$$;

-- The explicit REVOKE also removes the EXECUTE grants hosted Supabase default privileges give new functions.
REVOKE ALL ON FUNCTION public.recipe_reaction_summary(uuid), public.reactions(public.recipes),
    public.set_recipe_reaction(uuid, text) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.reactions(public.recipes), public.set_recipe_reaction(uuid, text) TO authenticated;

-- get_recipe as in 20261225100000_recipe_page_read plus the key reactions. Authorization is unchanged; CREATE OR
-- REPLACE keeps the owner and grants.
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
        'reactions', public.recipe_reaction_summary(r.id)
    ) INTO result FROM public.recipes r WHERE r.id = p_recipe_id;
    RETURN result;
END;
$$;

COMMIT;

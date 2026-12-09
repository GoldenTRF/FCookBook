-- ADR 0014 (issue #49): personal recipe groups, default groups for every profile, group-aware save_recipe and get_recipe.
BEGIN;

CREATE TABLE public.recipe_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (name = public.recipe_trim(name) AND char_length(name) BETWEEN 1 AND 30),
    position integer NOT NULL CHECK (position >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    -- Also the index for owner_id lookups (RLS, cascade on profile deletion).
    CONSTRAINT recipe_groups_owner_position_key UNIQUE (owner_id, position)
);
CREATE UNIQUE INDEX recipe_groups_owner_name_key ON public.recipe_groups (owner_id, lower(name));

-- A membership is a reference: deleting the recipe or the group removes it.
CREATE TABLE public.recipe_group_memberships (
    group_id uuid NOT NULL REFERENCES public.recipe_groups(id) ON DELETE CASCADE,
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    added_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    added_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (group_id, recipe_id)
);
CREATE INDEX recipe_group_memberships_recipe_id_idx ON public.recipe_group_memberships (recipe_id);
CREATE INDEX recipe_group_memberships_added_by_idx ON public.recipe_group_memberships (added_by);

-- The one authorization helper for group contents: an approved caller who owns the group. Shared groups
-- (ADR 0014, extension 2) extend only this function.
CREATE FUNCTION public.can_edit_recipe_group(p_group_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT FROM public.recipe_groups g
        JOIN public.profiles p ON p.id = g.owner_id
        WHERE g.id = p_group_id AND p.id = auth.uid() AND p.status = 'approved'
    )
$$;

ALTER TABLE public.recipe_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_group_memberships ENABLE ROW LEVEL SECURITY;
-- Reads only; every change goes through SECURITY DEFINER functions.
REVOKE ALL ON TABLE public.recipe_groups, public.recipe_group_memberships FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.recipe_groups, public.recipe_group_memberships TO authenticated;
CREATE POLICY recipe_groups_select_own ON public.recipe_groups FOR SELECT TO authenticated
    USING (owner_id = (SELECT auth.uid()) AND (SELECT public.is_approved()));
CREATE POLICY recipe_group_memberships_select_own ON public.recipe_group_memberships FOR SELECT TO authenticated
    USING (public.can_edit_recipe_group(group_id));

-- Default groups. ON CONFLICT DO NOTHING skips a name or position the owner already has, so seeding is idempotent.
CREATE FUNCTION public.create_default_recipe_groups(p_owner_id uuid) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
    INSERT INTO public.recipe_groups (owner_id, name, position)
    SELECT p_owner_id, defaults.name, defaults.position
    FROM (VALUES ('На неделю', 0), ('Любимые', 1), ('Для гостей', 2), ('Попробовать', 3)) AS defaults(name, position)
    ORDER BY defaults.position
    ON CONFLICT DO NOTHING
$$;

CREATE FUNCTION public.seed_default_recipe_groups() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM public.create_default_recipe_groups(NEW.id);
    RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION public.can_edit_recipe_group(uuid), public.create_default_recipe_groups(uuid),
    public.seed_default_recipe_groups() FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_edit_recipe_group(uuid) TO authenticated;

-- CREATE TRIGGER waits for in-flight profile inserts and holds a lock that blocks new ones until COMMIT, so the
-- backfill below sees every profile that the trigger will not seed.
CREATE TRIGGER on_profile_created_seed_recipe_groups
    AFTER INSERT ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.seed_default_recipe_groups();

SELECT public.create_default_recipe_groups(p.id) FROM public.profiles p;

-- Copy of the definition in 20261208100000_scope_ingredients.sql plus 'groups': the caller's own groups that
-- contain the recipe, by position. CREATE OR REPLACE keeps the owner and grants.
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

-- New overload: the definition in 20261209100000_count_text_limits_in_characters.sql plus p_group_ids.
-- p_group_ids has no default, so PostgREST resolves calls with and without it to different functions.
CREATE FUNCTION public.save_recipe(
    p_recipe_id uuid, p_title text, p_description text,
    p_category_ids text[], p_ingredients jsonb, p_links jsonb, p_group_ids uuid[]
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller uuid := auth.uid(); admin boolean; creator uuid; v_recipe_id uuid;
    v_title text := public.recipe_trim(p_title); v_description text := public.recipe_trim(p_description);
    link jsonb; link_url text; link_label text; authority text; host_port text; port text; ipv6 inet;
    normalized_links jsonb := '[]'::jsonb;
    normalized_ingredients jsonb := '[]'::jsonb;
    selection jsonb; ingredient public.recipe_ingredients%ROWTYPE;
    selected_id uuid; selected_quantity numeric; selected_unit text;
BEGIN
    SELECT role = 'admin' INTO admin FROM public.profiles WHERE id = caller AND status = 'approved';
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    IF p_recipe_id IS NOT NULL THEN
        SELECT r.created_by INTO creator FROM public.recipes r WHERE r.id = p_recipe_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Recipe not found' USING ERRCODE = 'P0002'; END IF;
        IF NOT admin AND creator IS DISTINCT FROM caller THEN
            RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
        END IF;
    END IF;
    -- Groups (ADR 0014): NULL leaves memberships unchanged. A list is accepted only from the recipe creator
    -- (a new recipe is always the caller's); administrators get no extra rights. Unknown and foreign groups
    -- fail alike, so the error does not reveal other users' groups.
    IF p_group_ids IS NOT NULL THEN
        IF p_recipe_id IS NOT NULL AND creator IS DISTINCT FROM caller THEN
            RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501';
        END IF;
        IF coalesce(array_ndims(p_group_ids), 1) <> 1
            OR (SELECT count(DISTINCT id) FROM unnest(p_group_ids) id) <> cardinality(p_group_ids)
            OR EXISTS (SELECT FROM unnest(p_group_ids) AS selected(id)
                WHERE NOT coalesce(public.can_edit_recipe_group(selected.id), false)) THEN
            RAISE EXCEPTION 'Invalid group selection' USING ERRCODE = '22023';
        END IF;
    END IF;
    IF v_title IS NULL OR char_length(v_title) NOT BETWEEN 1 AND 50
        OR v_description IS NULL OR char_length(v_description) > 1000 THEN
        RAISE EXCEPTION 'Invalid recipe text' USING ERRCODE = '22023';
    END IF;
    IF p_category_ids IS NULL OR cardinality(p_category_ids) = 0
        OR array_ndims(p_category_ids) <> 1
        OR (SELECT count(DISTINCT id) FROM unnest(p_category_ids) id) <> cardinality(p_category_ids)
        OR EXISTS (SELECT FROM unnest(p_category_ids) AS selected(id) WHERE NOT EXISTS (SELECT FROM public.recipe_categories c WHERE c.id = selected.id)) THEN
        RAISE EXCEPTION 'Invalid category selection' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_ingredients) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_ingredients) = 0 THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
    END IF;
    FOR selection IN SELECT value FROM jsonb_array_elements(p_ingredients) LOOP
        IF jsonb_typeof(selection) <> 'object'
            OR (selection ? 'id') = (selection ? 'name')
            OR selection - ARRAY['id', 'name', 'quantity', 'unit'] <> '{}'::jsonb THEN
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
        IF selection ? 'quantity' AND jsonb_typeof(selection->'quantity') IS DISTINCT FROM 'number'
            OR selection ? 'unit' AND jsonb_typeof(selection->'unit') IS DISTINCT FROM 'string' THEN
            RAISE EXCEPTION 'Invalid ingredient quantity or unit' USING ERRCODE = '22023';
        END IF;
        selected_quantity := (selection->>'quantity')::numeric;
        selected_unit := public.recipe_trim(selection->>'unit');
        IF selected_quantity <= 0 OR selected_unit = '' THEN
            RAISE EXCEPTION 'Invalid ingredient quantity or unit' USING ERRCODE = '22023';
        END IF;
        IF selection ? 'id' AND jsonb_typeof(selection->'id') = 'string' THEN
            BEGIN
                selected_id := (selection->>'id')::uuid;
            EXCEPTION WHEN invalid_text_representation THEN
                RAISE EXCEPTION 'Invalid ingredient identity' USING ERRCODE = '22023';
            END;
            SELECT i.* INTO ingredient FROM public.recipe_ingredients i
                WHERE i.recipe_id = p_recipe_id AND i.id = selected_id;
            IF NOT FOUND THEN
                RAISE EXCEPTION 'Selected ingredient is unavailable' USING ERRCODE = '23503';
            END IF;
        ELSIF selection ? 'name' AND jsonb_typeof(selection->'name') = 'string' THEN
            ingredient.id := gen_random_uuid();
            ingredient.name := public.recipe_trim(selection->>'name');
            ingredient.quantity := 1;
            ingredient.unit := E'ч\\л';
            IF char_length(ingredient.name) NOT BETWEEN 1 AND 30 THEN
                RAISE EXCEPTION 'Invalid ingredient name' USING ERRCODE = '22023';
            END IF;
        ELSE
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
        normalized_ingredients := normalized_ingredients || jsonb_build_array(jsonb_build_object(
            'id', ingredient.id, 'name', ingredient.name,
            'quantity', coalesce(selected_quantity, ingredient.quantity),
            'unit', coalesce(selected_unit, ingredient.unit)));
    END LOOP;
    IF (SELECT count(DISTINCT lower(value->>'name')) FROM jsonb_array_elements(normalized_ingredients))
        <> jsonb_array_length(normalized_ingredients) THEN
        RAISE EXCEPTION 'Ingredients must be unique within a recipe' USING ERRCODE = '22023';
    END IF;
    IF p_links IS NULL OR jsonb_typeof(p_links) <> 'array' THEN
        RAISE EXCEPTION 'Invalid links' USING ERRCODE = '22023';
    END IF;
    FOR link IN SELECT value FROM jsonb_array_elements(p_links) LOOP
        IF jsonb_typeof(link) <> 'object' OR jsonb_typeof(link->'url') IS DISTINCT FROM 'string'
            OR jsonb_typeof(link->'label') IS DISTINCT FROM 'string' THEN
            RAISE EXCEPTION 'Invalid link fields' USING ERRCODE = '22023';
        END IF;
        link_url := public.recipe_trim(link->>'url'); link_label := public.recipe_trim(link->>'label');
        -- Validate scheme and a nonempty authority, rejecting control characters and unsafe delimiters.
        authority := substring(link_url FROM '(?i)^https?://([^/?#]+)');
        IF char_length(link_url) > 2048 OR authority IS NULL OR link_url ~ '[[:cntrl:]]'
            OR authority ~ '[[:space:]\\<>"{}|^`]' OR char_length(link_label) > 30 THEN
            RAISE EXCEPTION 'Invalid link' USING ERRCODE = '22023';
        END IF;
        host_port := regexp_replace(authority, '^.*@', '');
        IF left(host_port, 1) = '[' THEN
            IF host_port !~ '^\[[0-9A-Fa-f:.]+\](:[0-9]*)?$' THEN
                RAISE EXCEPTION 'Invalid URL host' USING ERRCODE = '22023';
            END IF;
            BEGIN
                ipv6 := substr(split_part(host_port, ']', 1), 2)::pg_catalog.inet;
                IF family(ipv6) <> 6 THEN RAISE EXCEPTION 'Invalid IPv6 host'; END IF;
            EXCEPTION WHEN OTHERS THEN
                RAISE EXCEPTION 'Invalid URL host' USING ERRCODE = '22023';
            END;
        ELSIF host_port = '' OR strpos(host_port, '[') > 0 OR strpos(host_port, ']') > 0
            OR host_port !~ '^[^:@%]+(:[0-9]*)?$' THEN
            RAISE EXCEPTION 'Invalid URL host' USING ERRCODE = '22023';
        END IF;
        port := substring(host_port FROM ':([0-9]+)$');
        IF port IS NOT NULL AND port::numeric > 65535 THEN
            RAISE EXCEPTION 'Invalid URL port' USING ERRCODE = '22023';
        END IF;
        normalized_links := normalized_links || jsonb_build_array(jsonb_build_object('url', link_url, 'label', link_label));
    END LOOP;
    IF p_recipe_id IS NULL THEN
        INSERT INTO public.recipes (title, description, created_by) VALUES (v_title, v_description, caller) RETURNING id INTO v_recipe_id;
    ELSE
        v_recipe_id := p_recipe_id;
        UPDATE public.recipes r SET title = v_title, description = v_description, updated_at = clock_timestamp() WHERE r.id = v_recipe_id;
        DELETE FROM public.recipe_category_memberships m WHERE m.recipe_id = v_recipe_id;
        DELETE FROM public.recipe_ingredients i WHERE i.recipe_id = v_recipe_id;
        DELETE FROM public.recipe_links l WHERE l.recipe_id = v_recipe_id;
    END IF;
    INSERT INTO public.recipe_category_memberships (recipe_id, category_id)
        SELECT v_recipe_id, id FROM unnest(p_category_ids) id;
    INSERT INTO public.recipe_ingredients (recipe_id, id, name, quantity, unit, ordinal)
        SELECT v_recipe_id, (value->>'id')::uuid, value->>'name', (value->>'quantity')::numeric,
            value->>'unit', (position - 1)::integer
        FROM jsonb_array_elements(normalized_ingredients) WITH ORDINALITY AS selected(value, position);
    INSERT INTO public.recipe_links (recipe_id, ordinal, url, label)
        SELECT v_recipe_id, (position - 1)::integer, value->>'url', value->>'label'
        FROM jsonb_array_elements(normalized_links) WITH ORDINALITY AS selected(value, position);
    IF p_group_ids IS NOT NULL THEN
        -- Replace only memberships the caller may edit; keep the listed ones (and their added_at) as they are.
        DELETE FROM public.recipe_group_memberships gm
            WHERE gm.recipe_id = v_recipe_id AND gm.group_id <> ALL (p_group_ids)
                AND public.can_edit_recipe_group(gm.group_id);
        INSERT INTO public.recipe_group_memberships (group_id, recipe_id, added_by)
            SELECT id, v_recipe_id, caller FROM unnest(p_group_ids) id
            ON CONFLICT (group_id, recipe_id) DO NOTHING;
    END IF;
    RETURN v_recipe_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_recipe(uuid, text, text, text[], jsonb, jsonb, uuid[])
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.save_recipe(uuid, text, text, text[], jsonb, jsonb, uuid[]) TO authenticated;

-- The previous signature becomes a wrapper for old clients (ADR 0010): it never changes memberships.
-- CREATE OR REPLACE keeps its grants; the uuid[] wrapper delegates to it and is unchanged.
CREATE OR REPLACE FUNCTION public.save_recipe(
    p_recipe_id uuid, p_title text, p_description text,
    p_category_ids text[], p_ingredients jsonb, p_links jsonb
) RETURNS uuid
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
    SELECT public.save_recipe(p_recipe_id, p_title, p_description, p_category_ids, p_ingredients, p_links, NULL::uuid[])
$$;

COMMIT;

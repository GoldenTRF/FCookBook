-- Issue #187 (epic #185): save_recipe_v2 saves everything the create-recipe wizard collects (facts, steps, ingredient
-- groups, ingredient note and flags) in one transaction; ingredient names become unique per (recipe, group), ungrouped
-- ingredients forming one group (owner decision 2026-12-29). The old save_recipe signatures stay for the previous
-- frontend: an update through them keeps steps, ingredient groups and facts, and the group, note and flags of the
-- ingredients it keeps by id (owner decision 2026-12-29). The checks both save functions share move to internal
-- helpers with unchanged errors. No data rewrite; existing rows already satisfy the new index.
BEGIN;

-- Looser than the recipe-wide index it replaces, so every existing row satisfies it.
CREATE UNIQUE INDEX recipe_ingredients_group_name ON public.recipe_ingredients (recipe_id, group_id, lower(name))
    NULLS NOT DISTINCT;
DROP INDEX public.recipe_ingredients_normalized_name;

-- Authorizes a save (issue #11, ADR 0014, ADR 0016): the caller is approved; an update locks the recipe and needs its
-- creator or an approved administrator; a group list comes only from the recipe creator and names distinct groups the
-- caller can edit. Unknown and foreign groups fail alike. Runs inside the definer save functions.
CREATE FUNCTION public.recipe_save_authorize(p_recipe_id uuid, p_group_ids uuid[]) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); admin boolean; creator uuid;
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
END;
$$;

-- Title 1-50 and description up to 1000 characters after trimming; one or more distinct known dish types.
CREATE FUNCTION public.recipe_save_check_text(p_title text, p_description text, p_category_ids text[]) RETURNS void
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE v_title text := public.recipe_trim(p_title); v_description text := public.recipe_trim(p_description);
BEGIN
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
END;
$$;

-- Validates the links and returns them trimmed, in order. Unchanged from save_recipe in 20261228140000.
CREATE FUNCTION public.recipe_save_links(p_links jsonb) RETURNS jsonb
LANGUAGE plpgsql IMMUTABLE SET search_path = '' AS $$
DECLARE
    link jsonb; link_url text; link_label text; authority text; host_port text; port text; ipv6 inet;
    normalized_links jsonb := '[]'::jsonb;
BEGIN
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
    RETURN normalized_links;
END;
$$;

-- Replaces the caller's memberships of the recipe in the groups the caller can edit with the authorized list; the
-- listed ones (and their added_at) stay. Issue #165: a new membership in a full group fails the whole save (FC001).
CREATE FUNCTION public.recipe_save_memberships(p_recipe_id uuid, p_group_ids uuid[]) RETURNS void
LANGUAGE plpgsql VOLATILE SET search_path = '' AS $$
BEGIN
    PERFORM public.assert_recipe_groups_have_room(p_recipe_id, p_group_ids);
    DELETE FROM public.recipe_group_memberships gm
        WHERE gm.recipe_id = p_recipe_id AND gm.group_id <> ALL (p_group_ids)
            AND public.can_edit_recipe_group(gm.group_id);
    INSERT INTO public.recipe_group_memberships (group_id, recipe_id, added_by)
        SELECT id, p_recipe_id, auth.uid() FROM unnest(p_group_ids) id
        ON CONFLICT (group_id, recipe_id) DO NOTHING;
END;
$$;

-- The seven-argument save of the previous frontend (the six- and eight-argument overloads delegate to it): the
-- definition of 20261228140000 on the helpers above, with the same checks and errors in the same order. An ingredient
-- kept by id keeps its group, note and flags; «по вкусу» keeps no amount, so the sent amount is ignored for it. A new
-- ingredient is ungrouped with the defaults. Steps, ingredient groups and facts are never written here. Names are
-- unique per group, as the index requires; the error message stays. CREATE OR REPLACE keeps the owner and grants.
CREATE OR REPLACE FUNCTION public.save_recipe(
    p_recipe_id uuid, p_title text, p_description text,
    p_category_ids text[], p_ingredients jsonb, p_links jsonb, p_group_ids uuid[]
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller uuid := auth.uid(); v_recipe_id uuid;
    v_title text := public.recipe_trim(p_title); v_description text := public.recipe_trim(p_description);
    normalized_links jsonb;
    normalized_ingredients jsonb := '[]'::jsonb;
    selection jsonb; ingredient public.recipe_ingredients%ROWTYPE;
    selected_id uuid; selected_quantity numeric; selected_unit text;
BEGIN
    PERFORM public.recipe_save_authorize(p_recipe_id, p_group_ids);
    PERFORM public.recipe_save_check_text(p_title, p_description, p_category_ids);
    IF jsonb_typeof(p_ingredients) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_ingredients) = 0 THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
    END IF;
    FOR selection IN SELECT value FROM jsonb_array_elements(p_ingredients) LOOP
        ingredient := NULL;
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
            ingredient.note := ''; ingredient.is_optional := false; ingredient.is_to_taste := false;
            IF char_length(ingredient.name) NOT BETWEEN 1 AND 30 THEN
                RAISE EXCEPTION 'Invalid ingredient name' USING ERRCODE = '22023';
            END IF;
        ELSE
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
        IF ingredient.is_to_taste THEN selected_quantity := NULL; selected_unit := NULL; ingredient.quantity := NULL; ingredient.unit := NULL; END IF;
        normalized_ingredients := normalized_ingredients || jsonb_build_array(jsonb_build_object(
            'id', ingredient.id, 'name', ingredient.name,
            'quantity', coalesce(selected_quantity, ingredient.quantity),
            'unit', coalesce(selected_unit, ingredient.unit),
            'group_id', ingredient.group_id, 'note', ingredient.note,
            'is_optional', ingredient.is_optional, 'is_to_taste', ingredient.is_to_taste));
    END LOOP;
    IF (SELECT count(DISTINCT (coalesce(value->>'group_id', ''), lower(value->>'name'))) FROM jsonb_array_elements(normalized_ingredients))
        <> jsonb_array_length(normalized_ingredients) THEN
        RAISE EXCEPTION 'Ingredients must be unique within a recipe' USING ERRCODE = '22023';
    END IF;
    normalized_links := public.recipe_save_links(p_links);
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
    INSERT INTO public.recipe_ingredients (recipe_id, id, name, quantity, unit, ordinal, group_id, note, is_optional, is_to_taste)
        SELECT v_recipe_id, (value->>'id')::uuid, value->>'name', (value->>'quantity')::numeric,
            value->>'unit', (position - 1)::integer, (value->>'group_id')::uuid, value->>'note',
            (value->>'is_optional')::boolean, (value->>'is_to_taste')::boolean
        FROM jsonb_array_elements(normalized_ingredients) WITH ORDINALITY AS selected(value, position);
    INSERT INTO public.recipe_links (recipe_id, ordinal, url, label)
        SELECT v_recipe_id, (position - 1)::integer, value->>'url', value->>'label'
        FROM jsonb_array_elements(normalized_links) WITH ORDINALITY AS selected(value, position);
    IF p_group_ids IS NOT NULL THEN PERFORM public.recipe_save_memberships(v_recipe_id, p_group_ids); END IF;
    RETURN v_recipe_id;
END;
$$;

-- The wizard save (issue #187). Every argument is required; NULL p_recipe_id creates, NULL p_group_ids keeps the
-- memberships, NULL p_is_published keeps the status (a create gets the column default). An update replaces the facts,
-- dish types, ingredient groups, ingredients, steps and links. p_ingredient_groups: [{name}] in order, name 1-50.
-- p_ingredients: one or more [{name, quantity, unit, note, is_optional, is_to_taste, group}] in order, all keys
-- present; group is null or the position of a group in p_ingredient_groups; name 1-50, note up to 50; quantity null or
-- > 0; unit null or a nonempty string; «по вкусу» has neither. Names are unique per group, ungrouped ingredients forming
-- one group. p_steps: [{title, body}] in order, title up to 50, body up to 150, not both empty. Facts: cooking time
-- null or 1-10080 minutes, servings 1-100, difficulty easy, medium or hard. Invalid input fails with 22023.
CREATE FUNCTION public.save_recipe_v2(
    p_recipe_id uuid, p_title text, p_description text, p_category_ids text[],
    p_cooking_time_minutes integer, p_servings integer, p_difficulty text,
    p_ingredient_groups jsonb, p_ingredients jsonb, p_steps jsonb, p_links jsonb,
    p_group_ids uuid[], p_is_published boolean
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller uuid := auth.uid(); v_recipe_id uuid;
    v_title text := public.recipe_trim(p_title); v_description text := public.recipe_trim(p_description);
    normalized_links jsonb; item jsonb; group_index numeric; quantity_type text; unit_type text;
    ingredient_keys text[] := ARRAY['name', 'quantity', 'unit', 'note', 'is_optional', 'is_to_taste', 'group'];
    new_group_ids uuid[];
BEGIN
    PERFORM public.recipe_save_authorize(p_recipe_id, p_group_ids);
    PERFORM public.recipe_save_check_text(p_title, p_description, p_category_ids);
    IF p_servings IS NULL OR p_servings NOT BETWEEN 1 AND 100 OR p_cooking_time_minutes NOT BETWEEN 1 AND 10080
        OR p_difficulty IS NULL OR p_difficulty NOT IN ('easy', 'medium', 'hard') THEN
        RAISE EXCEPTION 'Invalid recipe facts' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_ingredient_groups) IS DISTINCT FROM 'array'
        OR EXISTS (SELECT FROM jsonb_array_elements(p_ingredient_groups) g WHERE CASE WHEN jsonb_typeof(g) <> 'object' THEN true
            ELSE g - 'name' <> '{}'::jsonb OR jsonb_typeof(g->'name') IS DISTINCT FROM 'string'
                OR char_length(public.recipe_trim(g->>'name')) NOT BETWEEN 1 AND 50 END) THEN
        RAISE EXCEPTION 'Invalid ingredient groups' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_steps) IS DISTINCT FROM 'array'
        OR EXISTS (SELECT FROM jsonb_array_elements(p_steps) s WHERE CASE WHEN jsonb_typeof(s) <> 'object' THEN true
            ELSE s - ARRAY['title', 'body'] <> '{}'::jsonb OR NOT s ?& ARRAY['title', 'body']
                OR jsonb_typeof(s->'title') <> 'string' OR jsonb_typeof(s->'body') <> 'string'
                OR char_length(public.recipe_trim(s->>'title')) > 50 OR char_length(public.recipe_trim(s->>'body')) > 150
                OR public.recipe_trim(s->>'title') = '' AND public.recipe_trim(s->>'body') = '' END) THEN
        RAISE EXCEPTION 'Invalid steps' USING ERRCODE = '22023';
    END IF;
    IF jsonb_typeof(p_ingredients) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_ingredients) = 0 THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
    END IF;
    FOR item IN SELECT value FROM jsonb_array_elements(p_ingredients) LOOP
        IF jsonb_typeof(item) <> 'object' THEN
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
        IF item - ingredient_keys <> '{}'::jsonb OR NOT item ?& ingredient_keys
            OR jsonb_typeof(item->'name') <> 'string' OR jsonb_typeof(item->'note') <> 'string'
            OR jsonb_typeof(item->'is_optional') <> 'boolean' OR jsonb_typeof(item->'is_to_taste') <> 'boolean'
            OR jsonb_typeof(item->'group') NOT IN ('null', 'number')
            OR jsonb_typeof(item->'group') = 'number' AND item->>'group' !~ '^\d+$' THEN
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
        group_index := (item->>'group')::numeric;
        IF group_index <> trunc(group_index) OR group_index < 0 OR group_index >= jsonb_array_length(p_ingredient_groups) THEN
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
        IF char_length(public.recipe_trim(item->>'name')) NOT BETWEEN 1 AND 50 THEN
            RAISE EXCEPTION 'Invalid ingredient name' USING ERRCODE = '22023';
        END IF;
        IF char_length(public.recipe_trim(item->>'note')) > 50 THEN
            RAISE EXCEPTION 'Invalid ingredient note' USING ERRCODE = '22023';
        END IF;
        quantity_type := jsonb_typeof(item->'quantity'); unit_type := jsonb_typeof(item->'unit');
        IF quantity_type NOT IN ('null', 'number') OR unit_type NOT IN ('null', 'string')
            OR quantity_type = 'number' AND (item->>'quantity')::numeric <= 0
            OR unit_type = 'string' AND public.recipe_trim(item->>'unit') = ''
            OR (item->>'is_to_taste')::boolean AND (quantity_type <> 'null' OR unit_type <> 'null') THEN
            RAISE EXCEPTION 'Invalid ingredient quantity or unit' USING ERRCODE = '22023';
        END IF;
    END LOOP;
    IF (SELECT count(DISTINCT (coalesce((value->>'group')::numeric, -1), lower(public.recipe_trim(value->>'name'))))
        FROM jsonb_array_elements(p_ingredients)) <> jsonb_array_length(p_ingredients) THEN
        RAISE EXCEPTION 'Ingredients must be unique within a group' USING ERRCODE = '22023';
    END IF;
    normalized_links := public.recipe_save_links(p_links);
    IF p_recipe_id IS NULL THEN
        INSERT INTO public.recipes (title, description, created_by, cooking_time_minutes, servings, difficulty)
            VALUES (v_title, v_description, caller, p_cooking_time_minutes, p_servings, p_difficulty::public.recipe_difficulty)
            RETURNING id INTO v_recipe_id;
    ELSE
        v_recipe_id := p_recipe_id;
        UPDATE public.recipes r SET title = v_title, description = v_description,
            cooking_time_minutes = p_cooking_time_minutes, servings = p_servings,
            difficulty = p_difficulty::public.recipe_difficulty, updated_at = clock_timestamp()
            WHERE r.id = v_recipe_id;
        DELETE FROM public.recipe_category_memberships m WHERE m.recipe_id = v_recipe_id;
        DELETE FROM public.recipe_ingredients i WHERE i.recipe_id = v_recipe_id;
        DELETE FROM public.recipe_ingredient_groups g WHERE g.recipe_id = v_recipe_id;
        DELETE FROM public.recipe_steps s WHERE s.recipe_id = v_recipe_id;
        DELETE FROM public.recipe_links l WHERE l.recipe_id = v_recipe_id;
    END IF;
    INSERT INTO public.recipe_category_memberships (recipe_id, category_id)
        SELECT v_recipe_id, id FROM unnest(p_category_ids) id;
    SELECT coalesce(array_agg(gen_random_uuid()), ARRAY[]::uuid[]) INTO new_group_ids
        FROM jsonb_array_elements(p_ingredient_groups);
    INSERT INTO public.recipe_ingredient_groups (id, recipe_id, ordinal, name)
        SELECT new_group_ids[position], v_recipe_id, (position - 1)::integer, public.recipe_trim(value->>'name')
        FROM jsonb_array_elements(p_ingredient_groups) WITH ORDINALITY AS selected(value, position);
    INSERT INTO public.recipe_ingredients (recipe_id, name, quantity, unit, ordinal, group_id, note, is_optional, is_to_taste)
        SELECT v_recipe_id, public.recipe_trim(value->>'name'), (value->>'quantity')::numeric, public.recipe_trim(value->>'unit'),
            (position - 1)::integer, new_group_ids[(value->>'group')::integer + 1], public.recipe_trim(value->>'note'),
            (value->>'is_optional')::boolean, (value->>'is_to_taste')::boolean
        FROM jsonb_array_elements(p_ingredients) WITH ORDINALITY AS selected(value, position);
    INSERT INTO public.recipe_steps (recipe_id, ordinal, title, body)
        SELECT v_recipe_id, (position - 1)::integer, public.recipe_trim(value->>'title'), public.recipe_trim(value->>'body')
        FROM jsonb_array_elements(p_steps) WITH ORDINALITY AS selected(value, position);
    INSERT INTO public.recipe_links (recipe_id, ordinal, url, label)
        SELECT v_recipe_id, (position - 1)::integer, value->>'url', value->>'label'
        FROM jsonb_array_elements(normalized_links) WITH ORDINALITY AS selected(value, position);
    IF p_group_ids IS NOT NULL THEN PERFORM public.recipe_save_memberships(v_recipe_id, p_group_ids); END IF;
    IF p_is_published IS NOT NULL THEN
        UPDATE public.recipes r SET is_published = p_is_published WHERE r.id = v_recipe_id;
    END IF;
    RETURN v_recipe_id;
END;
$$;

-- The explicit REVOKE also removes the EXECUTE grants hosted Supabase default privileges give new functions.
REVOKE ALL ON FUNCTION public.recipe_save_authorize(uuid, uuid[]), public.recipe_save_check_text(text, text, text[]),
    public.recipe_save_links(jsonb), public.recipe_save_memberships(uuid, uuid[]),
    public.save_recipe_v2(uuid, text, text, text[], integer, integer, text, jsonb, jsonb, jsonb, jsonb, uuid[], boolean)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
    public.save_recipe_v2(uuid, text, text, text[], integer, integer, text, jsonb, jsonb, jsonb, jsonb, uuid[], boolean)
    TO authenticated;

COMMIT;

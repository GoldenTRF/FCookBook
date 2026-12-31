-- ADR 0024 decision 5, issue #11: save_recipe_v2 hides a published recipe before it writes the new content, so the
-- snapshot the hide trigger takes (snapshot_recipe_on_publication_change -> write_recipe_snapshot) holds the content as
-- it was published, not this call's never-published edits. Publishing still runs after the content update (the trigger
-- then deletes the snapshot); a create still sets the status last. Signature, errors, validation order, locks and grants
-- are unchanged; the hide is part of the same transaction, so a later failure rolls it back.
BEGIN;

-- Copy of the definition in 20261229100000_recipe_save_v2.sql, with the status change of an update hide moved first.
-- The wizard save (issue #187). Every argument is required; NULL p_recipe_id creates, NULL p_group_ids keeps the
-- memberships, NULL p_is_published keeps the status (a create gets the column default). An update replaces the facts,
-- dish types, ingredient groups, ingredients, steps and links. p_ingredient_groups: [{name}] in order, name 1-50.
-- p_ingredients: one or more [{name, quantity, unit, note, is_optional, is_to_taste, group}] in order, all keys
-- present; group is null or the position of a group in p_ingredient_groups; name 1-50, note up to 50; quantity null or
-- > 0; unit null or a nonempty string; «по вкусу» has neither. Names are unique per group, ungrouped ingredients forming
-- one group. p_steps: [{title, body}] in order, title up to 50, body up to 150, not both empty. Facts: cooking time
-- null or 1-10080 minutes, servings 1-100, difficulty easy, medium or hard. Invalid input fails with 22023.
CREATE OR REPLACE FUNCTION public.save_recipe_v2(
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
        -- Hide before the content changes: the hide trigger snapshots the recipe as it was published (ADR 0024).
        IF p_is_published IS FALSE THEN
            UPDATE public.recipes r SET is_published = false WHERE r.id = v_recipe_id;
        END IF;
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
    -- A publish runs after the content update (the trigger deletes the snapshot); a create sets any given status last.
    IF p_is_published IS TRUE OR (p_recipe_id IS NULL AND p_is_published IS NOT NULL) THEN
        UPDATE public.recipes r SET is_published = p_is_published WHERE r.id = v_recipe_id;
    END IF;
    RETURN v_recipe_id;
END;
$$;

-- The explicit REVOKE also removes the EXECUTE grants hosted Supabase default privileges give new functions.
REVOKE ALL ON FUNCTION
    public.save_recipe_v2(uuid, text, text, text[], integer, integer, text, jsonb, jsonb, jsonb, jsonb, uuid[], boolean)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION
    public.save_recipe_v2(uuid, text, text, text[], integer, integer, text, jsonb, jsonb, jsonb, jsonb, uuid[], boolean)
    TO authenticated;

COMMIT;

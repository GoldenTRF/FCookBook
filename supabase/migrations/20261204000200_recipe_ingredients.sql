-- Issue #21. Apply after 20261204000100_recipes.sql as one transaction.
BEGIN;

CREATE OR REPLACE FUNCTION public.save_recipe(
    p_recipe_id uuid, p_title text, p_description text,
    p_category_ids text[], p_ingredient_ids uuid[], p_links jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller uuid := auth.uid(); admin boolean; creator uuid; v_recipe_id uuid;
    v_title text := public.recipe_trim(p_title); v_description text := public.recipe_trim(p_description);
    link jsonb; link_url text; link_label text; authority text; host_port text; port text; ipv6 inet;
    normalized_links jsonb := '[]'::jsonb;
BEGIN
    SELECT role = 'admin' INTO admin FROM public.profiles WHERE id = caller AND status = 'approved';
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    -- Acquire ingredient locks before recipe/membership locks in every save path.
    PERFORM i.id FROM public.ingredients i
    WHERE i.id = ANY(p_ingredient_ids) ORDER BY i.id FOR UPDATE;
    IF p_recipe_id IS NOT NULL THEN
        SELECT r.created_by INTO creator FROM public.recipes r WHERE r.id = p_recipe_id FOR UPDATE;
        IF NOT FOUND THEN RAISE EXCEPTION 'Recipe not found' USING ERRCODE = 'P0002'; END IF;
        IF NOT admin AND creator IS DISTINCT FROM caller THEN
            RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
        END IF;
    END IF;
    IF v_title IS NULL OR octet_length(v_title) NOT BETWEEN 1 AND 100
        OR v_description IS NULL OR octet_length(v_description) > 300 THEN
        RAISE EXCEPTION 'Invalid recipe text' USING ERRCODE = '22023';
    END IF;
    IF p_category_ids IS NULL OR cardinality(p_category_ids) = 0
        OR array_ndims(p_category_ids) <> 1
        OR (SELECT count(DISTINCT id) FROM unnest(p_category_ids) id) <> cardinality(p_category_ids)
        OR EXISTS (SELECT FROM unnest(p_category_ids) AS selected(id) WHERE NOT EXISTS (SELECT FROM public.recipe_categories c WHERE c.id = selected.id)) THEN
        RAISE EXCEPTION 'Invalid category selection' USING ERRCODE = '22023';
    END IF;
    IF p_ingredient_ids IS NULL OR cardinality(p_ingredient_ids) = 0
        OR array_ndims(p_ingredient_ids) <> 1
        OR (SELECT count(DISTINCT id) FROM unnest(p_ingredient_ids) id) <> cardinality(p_ingredient_ids)
        OR EXISTS (SELECT FROM unnest(p_ingredient_ids) AS selected(id) WHERE NOT EXISTS (SELECT FROM public.ingredients i WHERE i.id = selected.id)) THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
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
            OR authority ~ '[[:space:]\\<>"{}|^`]' OR octet_length(link_label) > 100 THEN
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
        DELETE FROM public.recipe_ingredient_memberships m WHERE m.recipe_id = v_recipe_id;
        DELETE FROM public.recipe_links l WHERE l.recipe_id = v_recipe_id;
    END IF;
    INSERT INTO public.recipe_category_memberships (recipe_id, category_id)
        SELECT v_recipe_id, id FROM unnest(p_category_ids) id;
    INSERT INTO public.recipe_ingredient_memberships (recipe_id, ingredient_id, ordinal)
        SELECT v_recipe_id, id, (position - 1)::integer FROM unnest(p_ingredient_ids) WITH ORDINALITY AS selected(id, position);
    INSERT INTO public.recipe_links (recipe_id, ordinal, url, label)
        SELECT v_recipe_id, (position - 1)::integer, value->>'url', value->>'label'
        FROM jsonb_array_elements(normalized_links) WITH ORDINALITY AS selected(value, position);
    RETURN v_recipe_id;
END;
$$;

-- A catalog advisory lock serializes name resolution and administrative renames/deletes.
-- Existing-ID saves only lock their selected rows, ordered by UUID.
CREATE FUNCTION public.save_recipe(
    p_recipe_id uuid, p_title text, p_description text,
    p_category_ids text[], p_ingredients jsonb, p_links jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller uuid := auth.uid(); administrator boolean; creator uuid;
    selection jsonb; selected_id uuid; selected_name text;
    selected_ids uuid[] := ARRAY[]::uuid[];
    requested_ids uuid[] := ARRAY[]::uuid[];
    requested_names text[] := ARRAY[]::text[];
BEGIN
    SELECT role = 'admin' INTO administrator FROM public.profiles
        WHERE id = caller AND status = 'approved';
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    -- Check ownership before resolving or inserting shared names. The legacy save
    -- repeats this check under its recipe lock immediately before persistence.
    IF p_recipe_id IS NOT NULL THEN
        SELECT r.created_by INTO creator FROM public.recipes r WHERE r.id = p_recipe_id;
        IF NOT FOUND THEN RAISE EXCEPTION 'Recipe not found' USING ERRCODE = 'P0002'; END IF;
        IF NOT administrator AND creator IS DISTINCT FROM caller THEN
            RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
        END IF;
    END IF;
    IF p_ingredients IS NULL OR jsonb_typeof(p_ingredients) <> 'array' THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
    END IF;
    IF jsonb_array_length(p_ingredients) = 0 THEN
        RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
    END IF;
    FOR selection IN SELECT value FROM jsonb_array_elements(p_ingredients) LOOP
        IF jsonb_typeof(selection) <> 'object' THEN
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
        IF (SELECT count(*) FROM jsonb_object_keys(selection)) <> 1 THEN
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
        IF selection ? 'id' AND jsonb_typeof(selection->'id') = 'string' THEN
            BEGIN
                selected_id := (selection->>'id')::uuid;
            EXCEPTION WHEN invalid_text_representation THEN
                RAISE EXCEPTION 'Invalid ingredient identity' USING ERRCODE = '22023';
            END;
            requested_ids := array_append(requested_ids, selected_id);
        ELSIF selection ? 'name' AND jsonb_typeof(selection->'name') = 'string' THEN
            selected_name := public.recipe_trim(selection->>'name');
            IF octet_length(selected_name) NOT BETWEEN 1 AND 30 THEN
                RAISE EXCEPTION 'Invalid ingredient name' USING ERRCODE = '22023';
            END IF;
            requested_names := array_append(requested_names, lower(selected_name));
        ELSE
            RAISE EXCEPTION 'Invalid ingredient selection' USING ERRCODE = '22023';
        END IF;
    END LOOP;
    PERFORM pg_catalog.pg_advisory_xact_lock(210021, 1);
    -- Lock the union of catalog matches and explicit IDs before touching recipes.
    PERFORM i.id FROM public.ingredients i WHERE i.id = ANY(requested_ids)
        OR lower(public.recipe_trim(i.name)) = ANY(requested_names)
        ORDER BY i.id FOR UPDATE;
    IF EXISTS (SELECT FROM unnest(requested_ids) AS requested(id)
        WHERE NOT EXISTS (SELECT FROM public.ingredients i WHERE i.id = requested.id)) THEN
        RAISE EXCEPTION 'Selected ingredient is unavailable' USING ERRCODE = '23503';
    END IF;
    FOR selection IN SELECT value FROM jsonb_array_elements(p_ingredients) LOOP
        IF selection ? 'id' THEN
            selected_id := (selection->>'id')::uuid;
        ELSE
            -- Internal execution remains permitted to the function owner.
            selected_id := (public.create_ingredient(selection->>'name')->>'id')::uuid;
        END IF;
        IF selected_id = ANY(selected_ids) THEN
            RAISE EXCEPTION 'Ingredients must be unique' USING ERRCODE = '22023';
        END IF;
        selected_ids := array_append(selected_ids, selected_id);
    END LOOP;
    -- The established save validates all other fields and writes all relationships.
    -- Any exception rolls back the newly resolved dictionary rows as well.
    RETURN public.save_recipe(p_recipe_id, p_title, p_description,
        p_category_ids, selected_ids, p_links);
END;
$$;

CREATE FUNCTION public.rename_ingredient(p_ingredient_id uuid, p_name text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE normalized text := public.recipe_trim(p_name); result jsonb;
BEGIN
    IF public.is_admin() IS NOT TRUE THEN
        RAISE EXCEPTION 'Ingredient administration denied' USING ERRCODE = '42501';
    END IF;
    IF normalized IS NULL OR octet_length(normalized) NOT BETWEEN 1 AND 30 THEN
        RAISE EXCEPTION 'Invalid ingredient name' USING ERRCODE = '22023';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(210021, 1);
    UPDATE public.ingredients SET name = normalized WHERE id = p_ingredient_id
        RETURNING jsonb_build_object('id', id, 'name', name) INTO result;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ingredient not found' USING ERRCODE = 'P0002'; END IF;
    RETURN result;
END;
$$;

CREATE FUNCTION public.delete_ingredient(p_ingredient_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF public.is_admin() IS NOT TRUE THEN
        RAISE EXCEPTION 'Ingredient administration denied' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_catalog.pg_advisory_xact_lock(210021, 1);
    PERFORM id FROM public.ingredients WHERE id = p_ingredient_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Ingredient not found' USING ERRCODE = 'P0002'; END IF;
    DELETE FROM public.recipe_ingredient_memberships WHERE ingredient_id = p_ingredient_id;
    DELETE FROM public.ingredients WHERE id = p_ingredient_id;
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.create_ingredient(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.save_recipe(uuid,text,text,text[],jsonb,jsonb),
    public.rename_ingredient(uuid,text), public.delete_ingredient(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_recipe(uuid,text,text,text[],jsonb,jsonb),
    public.rename_ingredient(uuid,text), public.delete_ingredient(uuid) TO authenticated;
COMMIT;

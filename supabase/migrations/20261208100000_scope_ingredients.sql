-- Issue #41. Replace shared ingredient lookups with recipe-owned rows.
BEGIN;

-- Block concurrent writes to the legacy data until the backfill and API switch commit.
LOCK TABLE public.ingredients, public.recipes, public.recipe_ingredient_memberships IN ACCESS EXCLUSIVE MODE;

CREATE TABLE public.recipe_ingredients (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    name text NOT NULL CHECK (name = public.recipe_trim(name) AND octet_length(name) BETWEEN 1 AND 30),
    quantity numeric NOT NULL DEFAULT 1 CHECK (quantity > 0 AND quantity < 'Infinity'::numeric),
    unit text NOT NULL DEFAULT E'ч\\л' CHECK (unit = public.recipe_trim(unit) AND unit <> ''),
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    UNIQUE (recipe_id, ordinal)
);
CREATE UNIQUE INDEX recipe_ingredients_normalized_name ON public.recipe_ingredients (recipe_id, lower(name));

ALTER TABLE public.recipe_ingredients ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recipe_ingredients FROM PUBLIC, anon, authenticated, service_role;

INSERT INTO public.recipe_ingredients (recipe_id, name, ordinal)
    SELECT m.recipe_id, i.name, m.ordinal
    FROM public.recipe_ingredient_memberships m
    JOIN public.ingredients i ON i.id = m.ingredient_id;

-- Retain existing names and references behind owner-only grants for local verification.
ALTER TABLE public.recipe_ingredient_memberships RENAME TO legacy_recipe_ingredient_memberships;
ALTER TABLE public.ingredients RENAME TO legacy_recipe_ingredient_catalog;
REVOKE ALL ON TABLE public.legacy_recipe_ingredient_catalog, public.legacy_recipe_ingredient_memberships
    FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.create_ingredient(text), public.rename_ingredient(uuid, text),
    public.delete_ingredient(uuid) FROM PUBLIC, anon, authenticated, service_role;

-- The existing picker can still type and select a draft name when the lookup is empty.
CREATE VIEW public.ingredients WITH (security_invoker = true) AS
    SELECT NULL::uuid AS id, NULL::text AS name WHERE false;
REVOKE ALL ON TABLE public.ingredients FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON TABLE public.ingredients TO authenticated;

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
            FROM public.recipe_links l WHERE l.recipe_id = r.id), '[]'::jsonb)
    ) INTO result FROM public.recipes r WHERE r.id = p_recipe_id;
    RETURN result;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_recipe(
    p_recipe_id uuid, p_title text, p_description text,
    p_category_ids text[], p_ingredients jsonb, p_links jsonb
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
            IF octet_length(ingredient.name) NOT BETWEEN 1 AND 30 THEN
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
    RETURN v_recipe_id;
END;
$$;

-- Preserve the UUID-array entry point for edits using IDs from the same recipe.
CREATE OR REPLACE FUNCTION public.save_recipe(
    p_recipe_id uuid, p_title text, p_description text,
    p_category_ids text[], p_ingredient_ids uuid[], p_links jsonb
) RETURNS uuid
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
    SELECT public.save_recipe(p_recipe_id, p_title, p_description, p_category_ids,
        CASE WHEN array_ndims(p_ingredient_ids) = 1 THEN
            (SELECT jsonb_agg(jsonb_build_object('id', id) ORDER BY position)
             FROM unnest(p_ingredient_ids) WITH ORDINALITY AS selected(id, position))
        END,
        p_links)
$$;

COMMIT;

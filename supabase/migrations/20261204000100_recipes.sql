-- Issue #11. Apply once, as one transaction, after owner prerequisite review.
BEGIN;

-- Match ECMAScript String.trim(), including tabs/newlines and Unicode whitespace.
CREATE FUNCTION public.recipe_trim(value text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT SET search_path = '' AS $$
    SELECT pg_catalog.btrim(value, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF')
$$;
REVOKE ALL ON FUNCTION public.recipe_trim(text) FROM PUBLIC, anon, authenticated;

CREATE TABLE public.recipes (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    title text NOT NULL CHECK (title = public.recipe_trim(title) AND octet_length(title) BETWEEN 1 AND 100),
    description text NOT NULL DEFAULT '' CHECK (description = public.recipe_trim(description) AND octet_length(description) <= 300),
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX recipes_list_order ON public.recipes (created_at DESC, id ASC);
CREATE INDEX recipes_creator ON public.recipes (created_by);

CREATE TABLE public.recipe_categories (
    id text PRIMARY KEY,
    name text NOT NULL,
    sort_order integer NOT NULL UNIQUE
);
INSERT INTO public.recipe_categories (id, name, sort_order) VALUES
    ('breakfast', 'Завтрак', 0), ('lunch', 'Обед', 1), ('dinner', 'Ужин', 2),
    ('first-course', 'Первое', 3), ('main-course', 'Второе', 4),
    ('appetizer', 'Закуска', 5), ('snack', 'Перекус', 6),
    ('dessert', 'Десерт', 7), ('drink', 'Напиток', 8);

CREATE TABLE public.ingredients (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (name = public.recipe_trim(name) AND octet_length(name) BETWEEN 1 AND 30)
);
CREATE UNIQUE INDEX ingredients_normalized_name ON public.ingredients (lower(public.recipe_trim(name)));

CREATE TABLE public.recipe_category_memberships (
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    category_id text NOT NULL REFERENCES public.recipe_categories(id),
    PRIMARY KEY (recipe_id, category_id)
);
CREATE TABLE public.recipe_ingredient_memberships (
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    ingredient_id uuid NOT NULL REFERENCES public.ingredients(id),
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    PRIMARY KEY (recipe_id, ingredient_id),
    UNIQUE (recipe_id, ordinal)
);
CREATE INDEX recipe_ingredient_reference ON public.recipe_ingredient_memberships (ingredient_id);
CREATE TABLE public.recipe_links (
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    url text NOT NULL,
    label text NOT NULL DEFAULT '',
    PRIMARY KEY (recipe_id, ordinal)
);

ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_category_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_ingredient_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_links ENABLE ROW LEVEL SECURITY;
CREATE POLICY recipes_approved_read ON public.recipes FOR SELECT TO authenticated USING (public.is_approved());
CREATE POLICY recipe_categories_approved_read ON public.recipe_categories FOR SELECT TO authenticated USING (public.is_approved());
CREATE POLICY ingredients_approved_read ON public.ingredients FOR SELECT TO authenticated USING (public.is_approved());
CREATE POLICY recipe_category_memberships_approved_read ON public.recipe_category_memberships FOR SELECT TO authenticated USING (public.is_approved());
CREATE POLICY recipe_ingredient_memberships_approved_read ON public.recipe_ingredient_memberships FOR SELECT TO authenticated USING (public.is_approved());
CREATE POLICY recipe_links_approved_read ON public.recipe_links FOR SELECT TO authenticated USING (public.is_approved());
REVOKE ALL ON TABLE public.recipes, public.recipe_categories, public.ingredients,
    public.recipe_category_memberships, public.recipe_ingredient_memberships, public.recipe_links FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.recipes, public.recipe_categories, public.ingredients,
    public.recipe_category_memberships, public.recipe_ingredient_memberships, public.recipe_links TO authenticated;

CREATE FUNCTION public.get_recipe(p_recipe_id uuid) RETURNS jsonb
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
        'ingredients', COALESCE((SELECT jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name) ORDER BY m.ordinal)
            FROM public.recipe_ingredient_memberships m JOIN public.ingredients i ON i.id = m.ingredient_id WHERE m.recipe_id = r.id), '[]'::jsonb),
        'links', COALESCE((SELECT jsonb_agg(jsonb_build_object('url', l.url, 'label', l.label) ORDER BY l.ordinal)
            FROM public.recipe_links l WHERE l.recipe_id = r.id), '[]'::jsonb)
    ) INTO result FROM public.recipes r WHERE r.id = p_recipe_id;
    RETURN result;
END;
$$;

CREATE FUNCTION public.create_ingredient(p_name text) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE normalized text := public.recipe_trim(p_name); ingredient public.ingredients%ROWTYPE;
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles WHERE id = auth.uid() AND status = 'approved') THEN
        RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
    END IF;
    IF normalized IS NULL OR octet_length(normalized) NOT BETWEEN 1 AND 30 THEN
        RAISE EXCEPTION 'Invalid ingredient name' USING ERRCODE = '22023';
    END IF;
    -- The unique index serializes competing names; retain the original display case.
    INSERT INTO public.ingredients AS existing (name) VALUES (normalized)
    ON CONFLICT (lower(public.recipe_trim(name))) DO UPDATE SET name = existing.name
    RETURNING * INTO ingredient;
    RETURN jsonb_build_object('id', ingredient.id, 'name', ingredient.name);
END;
$$;

CREATE FUNCTION public.save_recipe(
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

CREATE FUNCTION public.delete_recipe(p_recipe_id uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); admin boolean; creator uuid;
BEGIN
    SELECT role = 'admin' INTO admin FROM public.profiles WHERE id = caller AND status = 'approved';
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    SELECT r.created_by INTO creator FROM public.recipes r WHERE r.id = p_recipe_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe not found' USING ERRCODE = 'P0002'; END IF;
    IF NOT admin AND creator IS DISTINCT FROM caller THEN
        RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
    END IF;
    DELETE FROM public.recipes WHERE id = p_recipe_id;
    RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION public.get_recipe(uuid), public.create_ingredient(text),
    public.save_recipe(uuid,text,text,text[],uuid[],jsonb), public.delete_recipe(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_recipe(uuid), public.create_ingredient(text),
    public.save_recipe(uuid,text,text,text[],uuid[],jsonb), public.delete_recipe(uuid) TO authenticated;
COMMIT;

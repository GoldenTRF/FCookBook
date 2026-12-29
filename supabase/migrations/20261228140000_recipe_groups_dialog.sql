-- Issues #155, #164, #165 (ADR 0014, amendment 2026-12-28): other users' published recipes in the caller's groups
-- (set_recipe_group_memberships), at most 100 groups per user, at most 50 readable recipes per group, and ghosts of hidden
-- or deleted recipes in groups on the recipe_snapshots of ADR 0024 (list_unavailable_group_recipes, remove_unavailable_group_recipe).
-- Existing RPCs keep their signatures and results, so the previous frontend keeps working; save_recipe and
-- create_recipe_group only gain the new limits. Memberships still cascade on recipe deletion; those in groups not owned
-- by the deleter are first kept as ghost rows in the new recipe_group_ghosts (owner decision 2026-12-28).
BEGIN;

-- The recipe creation time, so that a ghost takes its place in a group list ordered newest recipe first. Existing
-- snapshots of recipes that still exist get it here; the others stay NULL (ordered last).
ALTER TABLE public.recipe_snapshots ADD COLUMN recipe_created_at timestamptz;
UPDATE public.recipe_snapshots s SET recipe_created_at = r.created_at FROM public.recipes r WHERE r.id = s.recipe_id;

-- Ghosts of deleted recipes in groups (owner, 2026-12-28). recipe_group_memberships.recipe_id keeps its foreign key and
-- cascade, which the group page and the «Мои рецепты» filter embed through; before a recipe is deleted, its memberships
-- in groups not owned by the deleter move here (snapshot_recipe_on_delete). No recipe foreign key: the row outlives the
-- recipe. Reached only through the functions below (no policies, no client grants).
CREATE TABLE public.recipe_group_ghosts (
    group_id uuid NOT NULL REFERENCES public.recipe_groups(id) ON DELETE CASCADE,
    recipe_id uuid NOT NULL,
    added_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    added_at timestamptz NOT NULL,
    PRIMARY KEY (group_id, recipe_id)
);
CREATE INDEX recipe_group_ghosts_recipe_id_idx ON public.recipe_group_ghosts (recipe_id);
CREATE INDEX recipe_group_ghosts_added_by_idx ON public.recipe_group_ghosts (added_by);
ALTER TABLE public.recipe_group_ghosts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recipe_group_ghosts FROM PUBLIC, anon, authenticated, service_role;

-- Copy of the definition in 20261228120000_favourite_ghosts.sql plus recipe_created_at. CREATE OR REPLACE keeps the
-- owner and grants.
CREATE OR REPLACE FUNCTION public.write_recipe_snapshot(p_recipe_id uuid, p_source_thumb_path text, p_deleted_by uuid) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
    INSERT INTO public.recipe_snapshots (recipe_id, title, cooking_time_minutes, servings, difficulty, ingredient_count,
        categories, creator_name, source_thumb_path, deleted_by, recipe_created_at)
    SELECT r.id, r.title, r.cooking_time_minutes, r.servings, r.difficulty,
        (SELECT count(*)::integer FROM public.recipe_ingredients i WHERE i.recipe_id = r.id),
        COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.sort_order)
            FROM public.recipe_category_memberships m JOIN public.recipe_categories c ON c.id = m.category_id
            WHERE m.recipe_id = r.id), '[]'::jsonb),
        (SELECT p.username FROM public.profiles p WHERE p.id = r.created_by), p_source_thumb_path, p_deleted_by, r.created_at
    FROM public.recipes r WHERE r.id = p_recipe_id
    ON CONFLICT (recipe_id) DO NOTHING
$$;

-- A ghost reference to a recipe: a like of a user other than its creator, a membership in a group of a user other than
-- its creator (the creator keeps reading a hidden recipe), or a ghost row of a deleted recipe. For a recipe that no
-- longer exists every reference counts.
CREATE FUNCTION public.recipe_has_ghost_references(p_recipe_id uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (SELECT FROM public.recipe_favorites f WHERE f.recipe_id = p_recipe_id AND f.user_id IS DISTINCT FROM c.creator)
        OR EXISTS (SELECT FROM public.recipe_group_memberships gm JOIN public.recipe_groups g ON g.id = gm.group_id
            WHERE gm.recipe_id = p_recipe_id AND g.owner_id IS DISTINCT FROM c.creator)
        OR EXISTS (SELECT FROM public.recipe_group_ghosts gg WHERE gg.recipe_id = p_recipe_id)
    FROM (SELECT (SELECT r.created_by FROM public.recipes r WHERE r.id = p_recipe_id) AS creator) AS c
$$;

-- Copy of the definition in 20261228120000_favourite_ghosts.sql; hiding now also snapshots a recipe that is in another
-- user's group. The groups holding the recipe are key-share locked first, as in snapshot_recipe_on_delete: a concurrent
-- group deletion either completes first (the check, with a fresh statement snapshot, no longer sees its memberships) or
-- waits, and its membership trigger then sees the committed snapshot and drops it with the last reference.
CREATE OR REPLACE FUNCTION public.snapshot_recipe_on_publication_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NEW.is_published THEN
        DELETE FROM public.recipe_snapshots s WHERE s.recipe_id = NEW.id;
        RETURN NULL;
    END IF;
    PERFORM FROM public.recipe_group_memberships gm JOIN public.recipe_groups g ON g.id = gm.group_id
        WHERE gm.recipe_id = NEW.id AND g.owner_id IS DISTINCT FROM NEW.created_by
        ORDER BY g.id FOR KEY SHARE OF g;
    IF public.recipe_has_ghost_references(NEW.id) THEN
        PERFORM public.write_recipe_snapshot(NEW.id, OLD.image_thumb_path, NULL);
    END IF;
    RETURN NULL;
END;
$$;

-- Copy of the definition in 20261228120000_favourite_ghosts.sql, now with group ghosts. Before any deletion of a recipe
-- its memberships in groups not owned by the deleter move to ghost rows (the deleter's own go with the cascade); a
-- profile deletion does not delete recipes (created_by is set null). The group rows are key-share locked, so a
-- concurrent group deletion either completes first (its memberships are skipped) or waits. The ghost rows are written
-- before the deleter's like is removed, so that removal does not drop a snapshot they still need. The snapshot is kept
-- or written when a like or a ghost row remains, as for likes in ADR 0024.
CREATE OR REPLACE FUNCTION public.snapshot_recipe_on_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    INSERT INTO public.recipe_group_ghosts (group_id, recipe_id, added_by, added_at)
        SELECT gm.group_id, gm.recipe_id, gm.added_by, gm.added_at
        FROM public.recipe_group_memberships gm JOIN public.recipe_groups g ON g.id = gm.group_id
        WHERE gm.recipe_id = OLD.id AND g.owner_id IS DISTINCT FROM auth.uid()
        FOR KEY SHARE OF g
        ON CONFLICT (group_id, recipe_id) DO NOTHING;
    DELETE FROM public.recipe_favorites f WHERE f.recipe_id = OLD.id AND f.user_id = auth.uid();
    IF EXISTS (SELECT FROM public.recipe_favorites f WHERE f.recipe_id = OLD.id)
        OR EXISTS (SELECT FROM public.recipe_group_ghosts gg WHERE gg.recipe_id = OLD.id) THEN
        UPDATE public.recipe_snapshots s SET deleted_by = auth.uid(),
            source_thumb_path = CASE WHEN s.source_thumb_path = OLD.image_thumb_path THEN s.source_thumb_path END
            WHERE s.recipe_id = OLD.id;
        IF NOT FOUND THEN
            PERFORM public.write_recipe_snapshot(OLD.id, CASE WHEN OLD.is_published THEN OLD.image_thumb_path END, auth.uid());
        END IF;
    ELSE
        DELETE FROM public.recipe_snapshots s WHERE s.recipe_id = OLD.id;
    END IF;
    RETURN OLD;
END;
$$;

-- Copy of the definition in 20261228120000_favourite_ghosts.sql, now after a removed like or membership: the snapshot
-- goes with the last ghost reference of either kind. The snapshot row lock serializes concurrent removals, so the last
-- one, with a fresh statement snapshot after the wait, sees the others gone.
CREATE OR REPLACE FUNCTION public.drop_recipe_snapshot_without_ghosts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM FROM public.recipe_snapshots s WHERE s.recipe_id = OLD.recipe_id FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF NOT public.recipe_has_ghost_references(OLD.recipe_id) THEN
        DELETE FROM public.recipe_snapshots s WHERE s.recipe_id = OLD.recipe_id;
    END IF;
    RETURN NULL;
END;
$$;
-- Every path that removes a membership: the RPCs below, save_recipe, group and profile deletion.
CREATE TRIGGER recipe_group_memberships_drop_snapshot_without_ghosts AFTER DELETE ON public.recipe_group_memberships
    FOR EACH ROW EXECUTE FUNCTION public.drop_recipe_snapshot_without_ghosts();
CREATE TRIGGER recipe_group_ghosts_drop_snapshot_without_ghosts AFTER DELETE ON public.recipe_group_ghosts
    FOR EACH ROW EXECUTE FUNCTION public.drop_recipe_snapshot_without_ghosts();

-- Copy of the definition in 20261228120000_favourite_ghosts.sql; without a snapshot, a published recipe's thumbnail is
-- also returned when a group not owned by the caller holds the recipe, the other condition under which a delete by the
-- caller writes the snapshot (snapshot_recipe_on_delete).
CREATE OR REPLACE FUNCTION public.recipe_snapshot_pending_image(p_recipe_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE source text;
BEGIN
    IF NOT public.can_edit_recipe(p_recipe_id) THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    SELECT CASE WHEN s.recipe_id IS NULL THEN CASE WHEN r.is_published AND (EXISTS (SELECT FROM public.recipe_favorites f
                    WHERE f.recipe_id = r.id AND f.user_id IS DISTINCT FROM auth.uid())
                OR EXISTS (SELECT FROM public.recipe_group_memberships gm JOIN public.recipe_groups g ON g.id = gm.group_id
                    WHERE gm.recipe_id = r.id AND g.owner_id IS DISTINCT FROM auth.uid())) THEN r.image_thumb_path END
            WHEN s.image_thumb_path IS NULL AND s.source_thumb_path = r.image_thumb_path THEN s.source_thumb_path END
        INTO source
        FROM public.recipes r LEFT JOIN public.recipe_snapshots s ON s.recipe_id = r.id
        WHERE r.id = p_recipe_id;
    RETURN source;
END;
$$;

-- Copy of the definition in 20261228120000_favourite_ghosts.sql; the owner of a ghost in a group (a membership or a
-- ghost row) also reads the copy.
CREATE OR REPLACE FUNCTION public.can_read_recipe_snapshot_image(p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT recipe_id IS NOT NULL AND public.is_approved() AND (public.can_edit_recipe(recipe_id) OR (
        EXISTS (SELECT FROM public.recipe_snapshots s WHERE s.recipe_id = parsed.recipe_id AND s.image_thumb_path = p_name)
        AND (EXISTS (SELECT FROM public.recipe_favorites f WHERE f.recipe_id = parsed.recipe_id AND f.user_id = auth.uid())
            OR EXISTS (SELECT FROM public.recipe_group_memberships gm JOIN public.recipe_groups g ON g.id = gm.group_id
                WHERE gm.recipe_id = parsed.recipe_id AND g.owner_id = auth.uid())
            OR EXISTS (SELECT FROM public.recipe_group_ghosts gg JOIN public.recipe_groups g ON g.id = gg.group_id
                WHERE gg.recipe_id = parsed.recipe_id AND g.owner_id = auth.uid()))
        AND NOT public.can_read_recipe(recipe_id)))
    FROM (SELECT public.recipe_snapshot_image_recipe_id(p_name) AS recipe_id) AS parsed
$$;

-- Copy of the definition in 20261227120000_recipe_group_colors.sql with the limit 100 (issue #164). The previous
-- create_recipe_group(text) delegates here and is unchanged.
CREATE OR REPLACE FUNCTION public.create_recipe_group(p_name text, p_color integer) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller uuid := auth.uid();
    v_name text := public.recipe_trim(p_name);
    created public.recipe_groups%ROWTYPE;
BEGIN
    PERFORM FROM public.profiles p WHERE p.id = caller AND p.status = 'approved' FOR NO KEY UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501'; END IF;
    IF v_name IS NULL OR char_length(v_name) NOT BETWEEN 1 AND 30 THEN
        RAISE EXCEPTION 'Invalid group name' USING ERRCODE = '22023';
    END IF;
    IF p_color IS NULL OR p_color NOT BETWEEN 1 AND 8 THEN
        RAISE EXCEPTION 'Invalid group color' USING ERRCODE = '22003';
    END IF;
    IF (SELECT count(*) FROM public.recipe_groups g WHERE g.owner_id = caller) >= 100 THEN
        RAISE EXCEPTION 'Recipe group limit reached' USING ERRCODE = '54000';
    END IF;
    IF EXISTS (SELECT FROM public.recipe_groups g WHERE g.owner_id = caller AND lower(g.name) = lower(v_name)) THEN
        RAISE EXCEPTION 'Recipe group name already exists' USING ERRCODE = '23505';
    END IF;
    INSERT INTO public.recipe_groups (owner_id, name, position, color)
        SELECT caller, v_name, coalesce(max(g.position), -1) + 1, p_color FROM public.recipe_groups g WHERE g.owner_id = caller
        RETURNING * INTO created;
    RETURN jsonb_build_object('id', created.id, 'name', created.name, 'color', created.color);
END;
$$;

-- Issue #165: fails with FC001 when the recipe would become a new member of a listed group that already holds 50
-- recipes its owner can read (ghosts are not counted; a group above 50 keeps its recipes). The callers have checked
-- that every listed group is the caller's (can_edit_recipe_group), so can_read_recipe, evaluated for the caller, is the
-- owner's view. The listed groups are locked in id order, so concurrent adds to one group serialize without deadlocks;
-- FOR NO KEY UPDATE does not block the foreign-key checks of membership inserts. The count runs after the lock, with a
-- fresh statement snapshot that sees memberships committed meanwhile.
CREATE FUNCTION public.assert_recipe_groups_have_room(p_recipe_id uuid, p_group_ids uuid[]) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM FROM public.recipe_groups g WHERE g.id = ANY (p_group_ids) ORDER BY g.id FOR NO KEY UPDATE;
    IF EXISTS (SELECT FROM public.recipe_groups g
        WHERE g.id = ANY (p_group_ids)
            AND NOT EXISTS (SELECT FROM public.recipe_group_memberships gm WHERE gm.group_id = g.id AND gm.recipe_id = p_recipe_id)
            AND (SELECT count(*) FROM public.recipe_group_memberships gm
                WHERE gm.group_id = g.id AND public.can_read_recipe(gm.recipe_id)) >= 50) THEN
        RAISE EXCEPTION 'Recipe group is full' USING ERRCODE = 'FC001';
    END IF;
END;
$$;

-- Copy of the seven-argument definition in 20261209140000_recipe_groups.sql (the one that writes; the six- and
-- eight-argument overloads delegate to it) plus the per-group limit. CREATE OR REPLACE keeps the owner and grants.
CREATE OR REPLACE FUNCTION public.save_recipe(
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
        -- Issue #165: a new membership in a group that already holds 50 readable recipes fails the whole save.
        PERFORM public.assert_recipe_groups_have_room(v_recipe_id, p_group_ids);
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


-- Replaces, atomically, the caller's memberships of one recipe in the groups the caller can edit (extension 1). The
-- recipe is the caller's own or published; a missing recipe and another user's hidden one fail alike (administrators
-- included, until #199). The group list follows save_recipe: a one-dimensional list of distinct groups the caller can
-- edit, empty to remove the recipe from all of them; NULL is refused. Memberships of other users' groups stay.
CREATE FUNCTION public.set_recipe_group_memberships(p_recipe_id uuid, p_group_ids uuid[]) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid(); creator uuid; published boolean;
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = caller AND p.status = 'approved') THEN
        RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501';
    END IF;
    -- The share lock waits for a concurrent publication change or deletion, so the check sees its result, and a hide
    -- that comes later waits for this transaction and snapshots the recipe with the new membership.
    SELECT r.created_by, r.is_published INTO creator, published FROM public.recipes r WHERE r.id = p_recipe_id FOR SHARE;
    IF NOT FOUND OR NOT (published OR coalesce(creator = caller, false)) THEN
        RAISE EXCEPTION 'Recipe not found' USING ERRCODE = 'P0002';
    END IF;
    IF p_group_ids IS NULL OR coalesce(array_ndims(p_group_ids), 1) <> 1
        OR (SELECT count(DISTINCT id) FROM unnest(p_group_ids) id) <> cardinality(p_group_ids)
        OR EXISTS (SELECT FROM unnest(p_group_ids) AS selected(id)
            WHERE NOT coalesce(public.can_edit_recipe_group(selected.id), false)) THEN
        RAISE EXCEPTION 'Invalid group selection' USING ERRCODE = '22023';
    END IF;
    PERFORM public.assert_recipe_groups_have_room(p_recipe_id, p_group_ids);
    DELETE FROM public.recipe_group_memberships gm
        WHERE gm.recipe_id = p_recipe_id AND gm.group_id <> ALL (p_group_ids) AND public.can_edit_recipe_group(gm.group_id);
    INSERT INTO public.recipe_group_memberships (group_id, recipe_id, added_by)
        SELECT id, p_recipe_id, caller FROM unnest(p_group_ids) id
        ON CONFLICT (group_id, recipe_id) DO NOTHING;
END;
$$;

-- The caller's ghosts in one of the caller's groups: members the caller cannot read and ghost rows of deleted recipes,
-- with a snapshot; newest recipe first (as the group list), ties by id. An unknown and a foreign group fail alike. One
-- jsonb array, complete.
CREATE FUNCTION public.list_unavailable_group_recipes(p_group_id uuid) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
    IF NOT public.is_approved() THEN RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501'; END IF;
    IF NOT coalesce(public.can_edit_recipe_group(p_group_id), false) THEN
        RAISE EXCEPTION 'Recipe group not found' USING ERRCODE = 'P0002';
    END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'id', s.recipe_id, 'title', s.title, 'cooking_time_minutes', s.cooking_time_minutes, 'servings', s.servings,
            'difficulty', s.difficulty, 'ingredient_count', s.ingredient_count, 'categories', s.categories,
            'creator_name', s.creator_name, 'image_thumb_path', s.image_thumb_path, 'created_at', s.recipe_created_at,
            'added_at', ghost.added_at, 'is_unavailable', true) ORDER BY s.recipe_created_at DESC NULLS LAST, s.recipe_id), '[]'::jsonb)
        INTO result
        FROM (SELECT gm.recipe_id, gm.added_at FROM public.recipe_group_memberships gm
                WHERE gm.group_id = p_group_id AND NOT public.can_read_recipe(gm.recipe_id)
            UNION ALL
            SELECT gg.recipe_id, gg.added_at FROM public.recipe_group_ghosts gg WHERE gg.group_id = p_group_id) AS ghost
        JOIN public.recipe_snapshots s ON s.recipe_id = ghost.recipe_id;
    RETURN result;
END;
$$;

-- Removes one recipe, readable, hidden or deleted (a ghost row), from one of the caller's groups; idempotent. Returns the snapshot's photo path
-- when the removal deleted the snapshot (the client removes the file, best effort), otherwise NULL.
CREATE FUNCTION public.remove_unavailable_group_recipe(p_group_id uuid, p_recipe_id uuid) RETURNS text
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE photo text;
BEGIN
    IF NOT public.is_approved() THEN RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501'; END IF;
    IF NOT coalesce(public.can_edit_recipe_group(p_group_id), false) THEN
        RAISE EXCEPTION 'Recipe group not found' USING ERRCODE = 'P0002';
    END IF;
    IF p_recipe_id IS NULL THEN RAISE EXCEPTION 'Recipe is required' USING ERRCODE = '22023'; END IF;
    SELECT s.image_thumb_path INTO photo FROM public.recipe_snapshots s WHERE s.recipe_id = p_recipe_id;
    DELETE FROM public.recipe_group_memberships gm WHERE gm.group_id = p_group_id AND gm.recipe_id = p_recipe_id;
    DELETE FROM public.recipe_group_ghosts gg WHERE gg.group_id = p_group_id AND gg.recipe_id = p_recipe_id;
    IF EXISTS (SELECT FROM public.recipe_snapshots s WHERE s.recipe_id = p_recipe_id) THEN RETURN NULL; END IF;
    RETURN photo;
END;
$$;

-- The explicit REVOKE also removes the EXECUTE grants hosted Supabase default privileges give new functions.
REVOKE ALL ON FUNCTION public.recipe_has_ghost_references(uuid), public.assert_recipe_groups_have_room(uuid, uuid[]),
    public.set_recipe_group_memberships(uuid, uuid[]), public.list_unavailable_group_recipes(uuid),
    public.remove_unavailable_group_recipe(uuid, uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_recipe_group_memberships(uuid, uuid[]), public.list_unavailable_group_recipes(uuid),
    public.remove_unavailable_group_recipe(uuid, uuid) TO authenticated;

COMMIT;

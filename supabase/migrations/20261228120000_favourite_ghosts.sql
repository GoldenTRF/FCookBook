-- Issue #202, ADR 0024: unavailable recipes in «Избранное» (ghost cards). A like outlives a hidden or deleted recipe;
-- the card is kept as a snapshot with an optional thumbnail copy under recipe-images/snapshots/<recipe_id>/. Replaces
-- the hide reset of 20261228100000_recipe_favorites (ADR 0023 decision 4). set_recipe_favorite, set_recipe_published,
-- save_recipe and delete_recipe keep their signatures and results, so the previous frontend keeps working.
BEGIN;

-- One row per recipe that became unavailable while liked by someone other than its creator. No foreign key: the row
-- outlives a deleted recipe. Reached only through the functions below (no policies, no client grants).
CREATE TABLE public.recipe_snapshots (
    recipe_id uuid PRIMARY KEY,
    title text NOT NULL,
    cooking_time_minutes integer,
    servings integer NOT NULL,
    difficulty public.recipe_difficulty NOT NULL,
    ingredient_count integer NOT NULL CHECK (ingredient_count >= 0),
    -- The dish types as they were: [{"id", "name"}] in display order.
    categories jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(categories) = 'array'),
    -- The creator's username as it was; NULL when the creator's profile no longer existed.
    creator_name text,
    -- The thumbnail copy; NULL until the hiding or deleting client attaches one (best effort).
    image_thumb_path text,
    -- The recipe thumbnail that was public when the snapshot was written, the only file a copy may be made from; NULL
    -- when there was none or it was replaced while hidden (a photo never public is never shown).
    source_thumb_path text,
    -- Who deleted the recipe, so that only that caller attaches the copy afterwards. An authorization token compared to
    -- auth.uid(), not a reference.
    deleted_by uuid,
    created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.recipe_snapshots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recipe_snapshots FROM PUBLIC, anon, authenticated, service_role;

-- A like can outlive its recipe (decision 2). recipe_favorites_recipe_id_idx stays for the lookups by recipe.
ALTER TABLE public.recipe_favorites DROP CONSTRAINT recipe_favorites_recipe_id_fkey;
DROP TRIGGER recipes_reset_favorites_on_hide ON public.recipes;
DROP FUNCTION public.reset_recipe_favorites_on_hide();

-- Writes the snapshot of an existing recipe unless one exists, with the photo source and the deleter given by the
-- trigger; an existing snapshot is never overwritten.
CREATE FUNCTION public.write_recipe_snapshot(p_recipe_id uuid, p_source_thumb_path text, p_deleted_by uuid) RETURNS void
LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
    INSERT INTO public.recipe_snapshots (recipe_id, title, cooking_time_minutes, servings, difficulty, ingredient_count,
        categories, creator_name, source_thumb_path, deleted_by)
    SELECT r.id, r.title, r.cooking_time_minutes, r.servings, r.difficulty,
        (SELECT count(*)::integer FROM public.recipe_ingredients i WHERE i.recipe_id = r.id),
        COALESCE((SELECT jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.sort_order)
            FROM public.recipe_category_memberships m JOIN public.recipe_categories c ON c.id = m.category_id
            WHERE m.recipe_id = r.id), '[]'::jsonb),
        (SELECT p.username FROM public.profiles p WHERE p.id = r.created_by), p_source_thumb_path, p_deleted_by
    FROM public.recipes r WHERE r.id = p_recipe_id
    ON CONFLICT (recipe_id) DO NOTHING
$$;

-- Published -> hidden on any path keeps the likes and snapshots the card when someone other than the creator likes it
-- (decision 3); the photo source is the thumbnail of the published row. Hidden -> published deletes the snapshot
-- (decision 5); the client removes the copy.
CREATE FUNCTION public.snapshot_recipe_on_publication_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF NEW.is_published THEN
        DELETE FROM public.recipe_snapshots s WHERE s.recipe_id = NEW.id;
    ELSIF EXISTS (SELECT FROM public.recipe_favorites f WHERE f.recipe_id = NEW.id AND f.user_id IS DISTINCT FROM NEW.created_by) THEN
        PERFORM public.write_recipe_snapshot(NEW.id, OLD.image_thumb_path, NULL);
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER recipes_snapshot_on_publication_change AFTER UPDATE OF is_published ON public.recipes
    FOR EACH ROW WHEN (OLD.is_published IS DISTINCT FROM NEW.is_published)
    EXECUTE FUNCTION public.snapshot_recipe_on_publication_change();

-- Before any deletion of a recipe (decision 4): the caller's own like goes; when other likes remain, the snapshot is
-- written from the full row (child rows still exist), with the thumbnail as its source only if the recipe is published,
-- or the existing one records the deleter and keeps its source only while that is still the recipe photo (a replaced
-- source has lost its files). BEFORE, so the ingredient count and dish types are read before their cascade.
CREATE FUNCTION public.snapshot_recipe_on_delete() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    DELETE FROM public.recipe_favorites f WHERE f.recipe_id = OLD.id AND f.user_id = auth.uid();
    IF EXISTS (SELECT FROM public.recipe_favorites f WHERE f.recipe_id = OLD.id) THEN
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
CREATE TRIGGER recipes_snapshot_on_delete BEFORE DELETE ON public.recipes
    FOR EACH ROW EXECUTE FUNCTION public.snapshot_recipe_on_delete();

-- After a like is removed on any path (remove_unavailable_favourite, set_recipe_favorite, profile cascade): the snapshot
-- goes when no like of a user other than the creator remains (decision 6). The snapshot row lock serializes concurrent
-- removals, so the last one, with a fresh statement snapshot after the wait, sees the others gone.
CREATE FUNCTION public.drop_recipe_snapshot_without_ghosts() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    PERFORM FROM public.recipe_snapshots s WHERE s.recipe_id = OLD.recipe_id FOR UPDATE;
    IF NOT FOUND THEN RETURN NULL; END IF;
    IF NOT EXISTS (SELECT FROM public.recipe_favorites f WHERE f.recipe_id = OLD.recipe_id
            AND f.user_id IS DISTINCT FROM (SELECT r.created_by FROM public.recipes r WHERE r.id = OLD.recipe_id)) THEN
        DELETE FROM public.recipe_snapshots s WHERE s.recipe_id = OLD.recipe_id;
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER recipe_favorites_drop_snapshot_without_ghosts AFTER DELETE ON public.recipe_favorites
    FOR EACH ROW EXECUTE FUNCTION public.drop_recipe_snapshot_without_ghosts();

-- The caller's ghosts: likes on recipes the caller cannot read or that no longer exist, with a snapshot; newest like
-- first, ties by id. One jsonb array, so the read is complete without paging.
CREATE FUNCTION public.list_unavailable_favourites() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE result jsonb;
BEGIN
    IF NOT public.is_approved() THEN RAISE EXCEPTION 'Recipe favorite denied' USING ERRCODE = '42501'; END IF;
    SELECT COALESCE(jsonb_agg(jsonb_build_object(
            'id', s.recipe_id, 'title', s.title, 'cooking_time_minutes', s.cooking_time_minutes, 'servings', s.servings,
            'difficulty', s.difficulty, 'ingredient_count', s.ingredient_count, 'categories', s.categories,
            'creator_name', s.creator_name, 'image_thumb_path', s.image_thumb_path, 'favorited_at', f.created_at,
            'is_unavailable', true) ORDER BY f.created_at DESC, s.recipe_id), '[]'::jsonb)
        INTO result
        FROM public.recipe_favorites f JOIN public.recipe_snapshots s ON s.recipe_id = f.recipe_id
        WHERE f.user_id = auth.uid() AND NOT public.can_read_recipe(f.recipe_id);
    RETURN result;
END;
$$;

-- Removes the caller's like on any recipe, readable or not; idempotent. Returns the snapshot's photo path when the
-- removal deleted the snapshot (the client removes the file, best effort), otherwise NULL.
CREATE FUNCTION public.remove_unavailable_favourite(p_recipe_id uuid) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE photo text;
BEGIN
    IF NOT public.is_approved() THEN RAISE EXCEPTION 'Recipe favorite denied' USING ERRCODE = '42501'; END IF;
    IF p_recipe_id IS NULL THEN RAISE EXCEPTION 'Recipe is required' USING ERRCODE = '22023'; END IF;
    SELECT s.image_thumb_path INTO photo FROM public.recipe_snapshots s WHERE s.recipe_id = p_recipe_id;
    DELETE FROM public.recipe_favorites f WHERE f.user_id = auth.uid() AND f.recipe_id = p_recipe_id;
    IF EXISTS (SELECT FROM public.recipe_snapshots s WHERE s.recipe_id = p_recipe_id) THEN RETURN NULL; END IF;
    RETURN photo;
END;
$$;

-- For the hiding or deleting client, editors only: the file to copy for the snapshot, otherwise NULL. With a snapshot
-- without a photo, its source while that is still the recipe photo (a source replaced while hidden has lost its
-- files); without a snapshot, the thumbnail of a published recipe only when a like of a user other than the caller
-- exists, the condition under which a delete by the caller writes the snapshot (snapshot_recipe_on_delete) and takes that
-- thumbnail as the source; otherwise no copy is needed. A photo that was never public is never returned.
CREATE FUNCTION public.recipe_snapshot_pending_image(p_recipe_id uuid) RETURNS text
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE source text;
BEGIN
    IF NOT public.can_edit_recipe(p_recipe_id) THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    SELECT CASE WHEN s.recipe_id IS NULL THEN CASE WHEN r.is_published AND EXISTS (SELECT FROM public.recipe_favorites f
                WHERE f.recipe_id = r.id AND f.user_id IS DISTINCT FROM auth.uid()) THEN r.image_thumb_path END
            WHEN s.image_thumb_path IS NULL AND s.source_thumb_path = r.image_thumb_path THEN s.source_thumb_path END
        INTO source
        FROM public.recipes r LEFT JOIN public.recipe_snapshots s ON s.recipe_id = r.id
        WHERE r.id = p_recipe_id;
    RETURN source;
END;
$$;

-- The recipe id of a snapshot object name 'snapshots/<lowercase uuid>/<file>', otherwise NULL.
CREATE FUNCTION public.recipe_snapshot_image_recipe_id(p_name text) RETURNS uuid
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT CASE WHEN folders[1] = 'snapshots' AND cardinality(folders) = 2
        AND folders[2] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN folders[2]::uuid END
    FROM (SELECT storage.foldername(p_name) AS folders) AS parsed
$$;

-- Attaches the copy to a snapshot without a photo that has a photo source; true when attached, false without such a
-- snapshot. The caller must edit the existing recipe or be the one who deleted it; the file must be
-- 'snapshots/<id>/thumb.<ext>' and exist. The copy itself is made by the client from recipe_snapshot_pending_image.
CREATE FUNCTION public.set_recipe_snapshot_image(p_recipe_id uuid, p_path text) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE deleter uuid; has_snapshot boolean;
BEGIN
    IF NOT public.is_approved() THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    -- The row lock serializes concurrent attaches, so only one of them returns true.
    SELECT s.deleted_by INTO deleter FROM public.recipe_snapshots s WHERE s.recipe_id = p_recipe_id FOR UPDATE;
    has_snapshot := FOUND;
    IF EXISTS (SELECT FROM public.recipes r WHERE r.id = p_recipe_id) THEN
        IF NOT public.can_edit_recipe(p_recipe_id) THEN RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501'; END IF;
    ELSIF has_snapshot AND deleter IS DISTINCT FROM auth.uid() THEN
        -- A deleted recipe: only its deleter attaches. Without a snapshot there is nothing to protect (false below).
        RAISE EXCEPTION 'Recipe access denied' USING ERRCODE = '42501';
    END IF;
    IF p_path IS NULL OR p_path !~ ('^snapshots/' || p_recipe_id::text || '/thumb\.(webp|jpg)$')
        OR NOT EXISTS (SELECT FROM storage.objects o WHERE o.bucket_id = 'recipe-images' AND o.name = p_path) THEN
        RAISE EXCEPTION 'Invalid recipe snapshot image' USING ERRCODE = '22023';
    END IF;
    UPDATE public.recipe_snapshots s SET image_thumb_path = p_path
        WHERE s.recipe_id = p_recipe_id AND s.image_thumb_path IS NULL AND s.source_thumb_path IS NOT NULL;
    RETURN FOUND;
END;
$$;

-- Snapshot files are readable by the editors of the existing recipe and by the caller's ghosts that reference them.
CREATE FUNCTION public.can_read_recipe_snapshot_image(p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT recipe_id IS NOT NULL AND public.is_approved() AND (public.can_edit_recipe(recipe_id) OR (
        EXISTS (SELECT FROM public.recipe_snapshots s WHERE s.recipe_id = parsed.recipe_id AND s.image_thumb_path = p_name)
        AND EXISTS (SELECT FROM public.recipe_favorites f WHERE f.recipe_id = parsed.recipe_id AND f.user_id = auth.uid())
        AND NOT public.can_read_recipe(recipe_id)))
    FROM (SELECT public.recipe_snapshot_image_recipe_id(p_name) AS recipe_id) AS parsed
$$;

-- A file no snapshot references is deletable by the editors of the recipe, or by any approved user once the recipe no
-- longer exists (ADR 0015 pattern). While a hidden recipe exists its photos stay private to editors (ADR 0016), so a
-- former ghost owner's cleanup is refused and the copy is left over (TD-18).
CREATE FUNCTION public.can_delete_recipe_snapshot_image(p_name text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT recipe_id IS NOT NULL AND public.is_approved()
        AND NOT EXISTS (SELECT FROM public.recipe_snapshots s WHERE s.image_thumb_path = p_name)
        AND (public.can_edit_recipe(recipe_id) OR NOT EXISTS (SELECT FROM public.recipes r WHERE r.id = parsed.recipe_id))
    FROM (SELECT public.recipe_snapshot_image_recipe_id(p_name) AS recipe_id) AS parsed
$$;

-- Added to the existing recipe-images policies (permissive, so OR-ed); those never admit 'snapshots/...' names, whose
-- first folder is not a recipe id. Storage deletes only rows the caller can select, so SELECT also admits deletable files.
CREATE POLICY recipe_snapshot_images_select ON storage.objects FOR SELECT TO authenticated
    USING (bucket_id = 'recipe-images' AND (public.can_read_recipe_snapshot_image(name) OR public.can_delete_recipe_snapshot_image(name)));
CREATE POLICY recipe_snapshot_images_insert ON storage.objects FOR INSERT TO authenticated
    WITH CHECK (bucket_id = 'recipe-images' AND public.can_edit_recipe(public.recipe_snapshot_image_recipe_id(name)));
CREATE POLICY recipe_snapshot_images_delete ON storage.objects FOR DELETE TO authenticated
    USING (bucket_id = 'recipe-images' AND public.can_delete_recipe_snapshot_image(name));

-- The explicit REVOKE also removes the EXECUTE grants hosted Supabase default privileges give new functions.
REVOKE ALL ON FUNCTION public.write_recipe_snapshot(uuid, text, uuid), public.snapshot_recipe_on_publication_change(),
    public.snapshot_recipe_on_delete(), public.drop_recipe_snapshot_without_ghosts(), public.list_unavailable_favourites(),
    public.remove_unavailable_favourite(uuid), public.recipe_snapshot_pending_image(uuid),
    public.recipe_snapshot_image_recipe_id(text), public.set_recipe_snapshot_image(uuid, text),
    public.can_read_recipe_snapshot_image(text), public.can_delete_recipe_snapshot_image(text)
    FROM PUBLIC, anon, authenticated, service_role;
-- The helpers run inside the storage.objects policies, which are evaluated as the calling authenticated user.
GRANT EXECUTE ON FUNCTION public.list_unavailable_favourites(), public.remove_unavailable_favourite(uuid),
    public.recipe_snapshot_pending_image(uuid), public.recipe_snapshot_image_recipe_id(text),
    public.set_recipe_snapshot_image(uuid, text), public.can_read_recipe_snapshot_image(text),
    public.can_delete_recipe_snapshot_image(text) TO authenticated;

COMMIT;

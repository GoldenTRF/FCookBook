-- Issue #199 (ADR 0014, owner decisions 2026-12-27 and 2026-12-31): an approved administrator puts into and removes from
-- their own groups any recipe they can read, other users' hidden recipes included. set_recipe_group_memberships keeps
-- its signature, errors and grants, so the previous frontend keeps working; it only refuses fewer calls.
BEGIN;

-- Copy of the definition in 20261228140000_recipe_groups_dialog.sql with the read check of can_read_recipe and the insert
-- moved before the delete. CREATE OR REPLACE keeps the owner and grants.
-- Replaces, atomically, the caller's memberships of one recipe in the groups the caller can edit (extension 1). The
-- recipe is one the caller can read (own, published, or any recipe for an approved administrator, issue #199); a
-- missing recipe and another user's hidden one the caller cannot read fail alike. The group list follows save_recipe: a
-- one-dimensional list of distinct groups the caller can edit, empty to remove the recipe from all of them; NULL is
-- refused. Memberships of other users' groups stay.
CREATE OR REPLACE FUNCTION public.set_recipe_group_memberships(p_recipe_id uuid, p_group_ids uuid[]) RETURNS void
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid();
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = caller AND p.status = 'approved') THEN
        RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501';
    END IF;
    -- The share lock waits for a concurrent publication change or deletion, so the check, a later statement with a
    -- fresh snapshot, sees its result, and a hide that comes later waits for this transaction and snapshots the recipe
    -- with the new membership.
    PERFORM FROM public.recipes r WHERE r.id = p_recipe_id FOR SHARE;
    IF NOT FOUND OR NOT public.can_read_recipe(p_recipe_id) THEN
        RAISE EXCEPTION 'Recipe not found' USING ERRCODE = 'P0002';
    END IF;
    IF p_group_ids IS NULL OR coalesce(array_ndims(p_group_ids), 1) <> 1
        OR (SELECT count(DISTINCT id) FROM unnest(p_group_ids) id) <> cardinality(p_group_ids)
        OR EXISTS (SELECT FROM unnest(p_group_ids) AS selected(id)
            WHERE NOT coalesce(public.can_edit_recipe_group(selected.id), false)) THEN
        RAISE EXCEPTION 'Invalid group selection' USING ERRCODE = '22023';
    END IF;
    PERFORM public.assert_recipe_groups_have_room(p_recipe_id, p_group_ids);
    -- Insert before delete: a move between groups (G1 -> G2 in one save) never leaves the recipe without a ghost
    -- reference in between, so drop_recipe_snapshot_without_ghosts keeps the snapshot made at hide time and its photo
    -- copy (ADR 0024) instead of deleting it and letting the insert trigger write a photo-less one. The room check above
    -- counts only groups the recipe is not in yet, so the order does not change the limit.
    INSERT INTO public.recipe_group_memberships (group_id, recipe_id, added_by)
        SELECT id, p_recipe_id, caller FROM unnest(p_group_ids) id
        ON CONFLICT (group_id, recipe_id) DO NOTHING;
    DELETE FROM public.recipe_group_memberships gm
        WHERE gm.recipe_id = p_recipe_id AND gm.group_id <> ALL (p_group_ids) AND public.can_edit_recipe_group(gm.group_id);
END;
$$;

-- Owner decision 2026-12-31: a hidden recipe that enters a group of a user other than its creator (today only an
-- administrator's add through the RPC above) gets its snapshot at once, so it becomes a normal group ghost
-- (list_unavailable_group_recipes, remove_unavailable_group_recipe) when the group owner can no longer read it. Hiding
-- writes the snapshot only for the memberships existing then (snapshot_recipe_on_publication_change); without this a
-- recipe already hidden when added would vanish from the group. A trigger, like the removal side
-- (drop_recipe_snapshot_without_ghosts), so every insert path is covered. The recipe row is share-locked first: a
-- concurrent publication change completes before the check (fresh statement snapshot) or waits for this transaction and
-- then sees the membership. No photo source: the photo of a hidden recipe may never have been public, and ADR 0024
-- copies only public photos; the ghost shows without a photo. An existing snapshot is kept as it is.
CREATE FUNCTION public.snapshot_hidden_recipe_on_group_add() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    -- Locked without a filter: a row that only a concurrent hide makes hidden must be waited for, not skipped.
    PERFORM FROM public.recipes r WHERE r.id = NEW.recipe_id FOR SHARE;
    IF EXISTS (SELECT FROM public.recipes r JOIN public.recipe_groups g ON g.id = NEW.group_id
        WHERE r.id = NEW.recipe_id AND NOT r.is_published AND g.owner_id IS DISTINCT FROM r.created_by) THEN
        PERFORM public.write_recipe_snapshot(NEW.recipe_id, NULL, NULL);
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER recipe_group_memberships_snapshot_hidden_recipe AFTER INSERT ON public.recipe_group_memberships
    FOR EACH ROW EXECUTE FUNCTION public.snapshot_hidden_recipe_on_group_add();

-- The explicit REVOKE also removes the EXECUTE grants hosted Supabase default privileges give new functions.
REVOKE ALL ON FUNCTION public.snapshot_hidden_recipe_on_group_add() FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON FUNCTION public.set_recipe_group_memberships(uuid, uuid[]) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_recipe_group_memberships(uuid, uuid[]) TO authenticated;

COMMIT;

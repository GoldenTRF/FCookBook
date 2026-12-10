-- ADR 0014, amendment "group management": approved users create, rename and delete their own recipe groups (at most 20).
BEGIN;

-- Locks the caller's profile row (FOR NO KEY UPDATE: it does not block foreign-key checks of other inserts), so the
-- limit check, the position and the insert of one owner serialize. Positions may have gaps after deletions.
CREATE FUNCTION public.create_recipe_group(p_name text) RETURNS jsonb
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
    IF (SELECT count(*) FROM public.recipe_groups g WHERE g.owner_id = caller) >= 20 THEN
        RAISE EXCEPTION 'Recipe group limit reached' USING ERRCODE = '54000';
    END IF;
    IF EXISTS (SELECT FROM public.recipe_groups g WHERE g.owner_id = caller AND lower(g.name) = lower(v_name)) THEN
        RAISE EXCEPTION 'Recipe group name already exists' USING ERRCODE = '23505';
    END IF;
    INSERT INTO public.recipe_groups (owner_id, name, position)
        SELECT caller, v_name, coalesce(max(g.position), -1) + 1 FROM public.recipe_groups g WHERE g.owner_id = caller
        RETURNING * INTO created;
    RETURN jsonb_build_object('id', created.id, 'name', created.name);
END;
$$;

-- Ownership, not can_edit_recipe_group: future participants of shared groups may change contents but not the name.
-- An unknown and a foreign group fail alike, so the error does not reveal other users' groups.
CREATE FUNCTION public.rename_recipe_group(p_group_id uuid, p_name text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller uuid := auth.uid();
    v_name text := public.recipe_trim(p_name);
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = caller AND p.status = 'approved') THEN
        RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501';
    END IF;
    IF v_name IS NULL OR char_length(v_name) NOT BETWEEN 1 AND 30 THEN
        RAISE EXCEPTION 'Invalid group name' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (SELECT FROM public.recipe_groups g WHERE g.id = p_group_id AND g.owner_id = caller) THEN
        RAISE EXCEPTION 'Recipe group not found' USING ERRCODE = 'P0002';
    END IF;
    IF EXISTS (SELECT FROM public.recipe_groups g
        WHERE g.owner_id = caller AND g.id <> p_group_id AND lower(g.name) = lower(v_name)) THEN
        RAISE EXCEPTION 'Recipe group name already exists' USING ERRCODE = '23505';
    END IF;
    UPDATE public.recipe_groups g SET name = v_name WHERE g.id = p_group_id AND g.owner_id = caller;
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe group not found' USING ERRCODE = 'P0002'; END IF;
END;
$$;

-- Memberships go with the group (ON DELETE CASCADE); recipes stay. Nothing reseeds a deleted default group.
CREATE FUNCTION public.delete_recipe_group(p_group_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE caller uuid := auth.uid();
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = caller AND p.status = 'approved') THEN
        RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501';
    END IF;
    DELETE FROM public.recipe_groups g WHERE g.id = p_group_id AND g.owner_id = caller;
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe group not found' USING ERRCODE = 'P0002'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_recipe_group(text), public.rename_recipe_group(uuid, text),
    public.delete_recipe_group(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_recipe_group(text), public.rename_recipe_group(uuid, text),
    public.delete_recipe_group(uuid) TO authenticated;

COMMIT;

-- Issue #173 (ADR 0014, amendment "group colours"): a stored colour 1-8 per group (UI token --group-N), chosen on create
-- and changed by the owner. Existing groups and the seeded defaults get yellow 7 through the column default.
BEGIN;

-- A constant default adds the column without rewriting the table; the CHECK validates the existing rows (all 7).
ALTER TABLE public.recipe_groups ADD COLUMN color smallint NOT NULL DEFAULT 7
    CONSTRAINT recipe_groups_color_check CHECK (color BETWEEN 1 AND 8);

-- New overload with the colour. p_color has no default, so PostgREST resolves calls with only p_name (the previous
-- frontend) to create_recipe_group(text) and calls with both arguments here. Rules as in
-- 20261210180000_recipe_group_management.sql; an invalid colour fails with 22003, never with the name error 22023.
CREATE FUNCTION public.create_recipe_group(p_name text, p_color integer) RETURNS jsonb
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
    IF (SELECT count(*) FROM public.recipe_groups g WHERE g.owner_id = caller) >= 20 THEN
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

-- The previous signature keeps its name, owner and grants and delegates with the default colour, so the rules live in
-- one function. Its result gains the colour; the previous frontend reads only id and name.
CREATE OR REPLACE FUNCTION public.create_recipe_group(p_name text) RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
    SELECT public.create_recipe_group(p_name, 7)
$$;

-- Ownership, as rename_recipe_group: an unknown and a foreign group fail alike, so the error does not reveal other
-- users' groups; administrators get no extra rights.
CREATE FUNCTION public.set_recipe_group_color(p_group_id uuid, p_color integer) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    caller uuid := auth.uid();
BEGIN
    IF NOT EXISTS (SELECT FROM public.profiles p WHERE p.id = caller AND p.status = 'approved') THEN
        RAISE EXCEPTION 'Recipe group access denied' USING ERRCODE = '42501';
    END IF;
    IF p_color IS NULL OR p_color NOT BETWEEN 1 AND 8 THEN
        RAISE EXCEPTION 'Invalid group color' USING ERRCODE = '22003';
    END IF;
    UPDATE public.recipe_groups g SET color = p_color WHERE g.id = p_group_id AND g.owner_id = caller;
    IF NOT FOUND THEN RAISE EXCEPTION 'Recipe group not found' USING ERRCODE = 'P0002'; END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_recipe_group(text, integer), public.set_recipe_group_color(uuid, integer)
    FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_recipe_group(text, integer), public.set_recipe_group_color(uuid, integer)
    TO authenticated;

COMMIT;

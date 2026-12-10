-- Issue #79 (ADR 0014, "Default groups"): the defaults become "Любимые", "Попробую", and every group is emptied.
BEGIN;

-- Block concurrent profile inserts (the trigger would seed with the old definition until COMMIT) and group or
-- membership writes during the rewrite; reads continue. Locks are taken in the order the cascades use.
LOCK TABLE public.profiles, public.recipe_groups, public.recipe_group_memberships IN EXCLUSIVE MODE;

-- Same signature, language and settings as in 20261209140000_recipe_groups.sql. CREATE OR REPLACE keeps the owner
-- and the revoked privileges, and the trigger function on profiles calls it unchanged.
CREATE OR REPLACE FUNCTION public.create_default_recipe_groups(p_owner_id uuid) RETURNS void
LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$
    INSERT INTO public.recipe_groups (owner_id, name, position)
    SELECT p_owner_id, defaults.name, defaults.position
    FROM (VALUES ('Любимые', 0), ('Попробую', 1)) AS defaults(name, position)
    ORDER BY defaults.position
    ON CONFLICT DO NOTHING
$$;

-- Groups have not been released and users cannot create their own, so every membership is a default-group one.
DELETE FROM public.recipe_group_memberships;
-- Frees positions 0, 2 and 3; "Любимые" then moves from 1 to 0 without a (owner_id, position) conflict.
DELETE FROM public.recipe_groups WHERE name IN ('На неделю', 'Для гостей', 'Попробовать');
UPDATE public.recipe_groups SET position = 0 WHERE name = 'Любимые' AND position <> 0;
-- Adds "Попробую" at 1 everywhere and "Любимые" at 0 where it is missing; existing rows are skipped.
SELECT public.create_default_recipe_groups(p.id) FROM public.profiles p;

COMMIT;

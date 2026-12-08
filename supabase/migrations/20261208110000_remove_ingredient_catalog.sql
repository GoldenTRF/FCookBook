-- Issue #41. Remove the old catalog after recipe ingredients have been copied.
BEGIN;

DROP FUNCTION public.create_ingredient(text), public.rename_ingredient(uuid, text),
    public.delete_ingredient(uuid) RESTRICT;
DROP VIEW public.ingredients RESTRICT;
DROP TABLE public.legacy_recipe_ingredient_memberships RESTRICT;
DROP TABLE public.legacy_recipe_ingredient_catalog RESTRICT;

COMMIT;

-- Issue #138: the ingredient count of the recipe card, read by PostgREST as the computed field
-- recipes.ingredient_count inside the list select. recipe_ingredients stays unreadable for clients (ADR 0010, 0016).
BEGIN;

-- Only a count, and only for a recipe the caller can read (can_read_recipe: approved caller; a hidden recipe only for
-- its creator or an approved administrator). A row built by the caller for any other recipe gets NULL, so a direct
-- call reveals nothing that the recipes policy hides. Grouped ingredients are rows of the same table.
CREATE FUNCTION public.ingredient_count(r public.recipes) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT CASE WHEN public.can_read_recipe(r.id)
        THEN (SELECT count(*)::integer FROM public.recipe_ingredients i WHERE i.recipe_id = r.id)
    END
$$;

-- The explicit REVOKE also removes the EXECUTE grants hosted Supabase default privileges give new functions.
REVOKE ALL ON FUNCTION public.ingredient_count(public.recipes) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.ingredient_count(public.recipes) TO authenticated;

COMMIT;

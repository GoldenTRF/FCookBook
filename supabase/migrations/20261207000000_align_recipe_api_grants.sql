-- Match the production service-role grants across Supabase installations.
BEGIN;

REVOKE SELECT, INSERT, UPDATE, DELETE ON TABLE
    public.ingredients,
    public.recipes,
    public.recipe_categories,
    public.recipe_category_memberships,
    public.recipe_ingredient_memberships,
    public.recipe_links
FROM service_role;

GRANT TRUNCATE, REFERENCES, TRIGGER, MAINTAIN ON TABLE
    public.ingredients,
    public.recipes,
    public.recipe_categories,
    public.recipe_category_memberships,
    public.recipe_ingredient_memberships,
    public.recipe_links
TO service_role;

REVOKE EXECUTE ON FUNCTION
    public.create_ingredient(text),
    public.delete_ingredient(uuid),
    public.delete_recipe(uuid),
    public.get_recipe(uuid),
    public.recipe_trim(text),
    public.rename_ingredient(uuid, text),
    public.save_recipe(uuid, text, text, text[], jsonb, jsonb),
    public.save_recipe(uuid, text, text, text[], uuid[], jsonb)
FROM service_role;

COMMIT;

-- Issue #78: the recipe categories become the owner-approved dish types (ids, names and order of 2026-12-11).
-- Table, column and RPC names stay; RLS policies and grants are unchanged.
BEGIN;

-- Blocks concurrent recipe saves on both tables until COMMIT, so no membership of a deleted category can be written
-- between the remapping and the dictionary delete, and no recipe is left without a category. Reads are not blocked.
LOCK TABLE public.recipe_categories, public.recipe_category_memberships IN SHARE ROW EXCLUSIVE MODE;

-- Recipes lose the deleted categories; a recipe left without any category gets the main course.
DELETE FROM public.recipe_category_memberships
    WHERE category_id IN ('breakfast', 'lunch', 'dinner', 'snack');
INSERT INTO public.recipe_category_memberships (recipe_id, category_id)
    SELECT r.id, 'main-course' FROM public.recipes r
    WHERE NOT EXISTS (SELECT FROM public.recipe_category_memberships m WHERE m.recipe_id = r.id);

DELETE FROM public.recipe_categories WHERE id IN ('breakfast', 'lunch', 'dinner', 'snack');

-- sort_order is UNIQUE and not deferrable: move the remaining rows out of the target range 0..7 first.
UPDATE public.recipe_categories SET sort_order = sort_order + 1000;
INSERT INTO public.recipe_categories (id, name, sort_order) VALUES
    ('main-course', 'Основное блюдо', 0), ('first-course', 'Суп', 1), ('salad', 'Салат', 2),
    ('side-dish', 'Гарнир', 3), ('appetizer', 'Закуска', 4), ('dessert', 'Десерт', 5),
    ('baking', 'Выпечка', 6), ('drink', 'Напиток', 7)
ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, sort_order = EXCLUDED.sort_order;

COMMIT;

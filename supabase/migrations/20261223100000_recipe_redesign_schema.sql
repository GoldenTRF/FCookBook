-- Issue #130: 0.5.0 database objects (time, servings, difficulty, steps, ingredient groups, favourites), «по вкусу»
-- and the owner-approved text limits of 2026-12-22. No function, policy or existing grant changes; no data rewrite.
BEGIN;

CREATE TYPE public.recipe_difficulty AS ENUM ('easy', 'medium', 'hard');

-- Optional recipe attributes; existing rows stay NULL. Allowed values are validated by the feature tasks.
ALTER TABLE public.recipes
    ADD COLUMN cooking_time_minutes integer,
    ADD COLUMN servings integer,
    ADD COLUMN difficulty public.recipe_difficulty;

-- Title 1-100 -> 1-50 characters, under the existing name. This validates existing rows: the owner checks
-- `char_length(title) > 50` on staging and production before applying; data is never rewritten here.
ALTER TABLE public.recipes DROP CONSTRAINT recipes_title_check;
ALTER TABLE public.recipes ADD CONSTRAINT recipes_title_check
    CHECK (title = public.recipe_trim(title) AND char_length(title) BETWEEN 1 AND 50);

-- Ordered, optionally named ingredient groups of one recipe («Для теста», «Для начинки»).
CREATE TABLE public.recipe_ingredient_groups (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    name text NOT NULL DEFAULT '' CHECK (name = public.recipe_trim(name) AND char_length(name) <= 50),
    -- Also the index for recipe_id lookups and the cascade on recipe deletion.
    UNIQUE (recipe_id, ordinal)
);

-- Ordered recipe steps with an optional title.
CREATE TABLE public.recipe_steps (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    ordinal integer NOT NULL CHECK (ordinal >= 0),
    title text NOT NULL DEFAULT '' CHECK (title = public.recipe_trim(title) AND char_length(title) <= 50),
    body text NOT NULL DEFAULT '' CHECK (body = public.recipe_trim(body) AND char_length(body) <= 150),
    -- Also the index for recipe_id lookups and the cascade on recipe deletion.
    UNIQUE (recipe_id, ordinal)
);

-- Personal favourites. The primary key serves user_id lookups; recipe_id has its own index for the cascade.
CREATE TABLE public.recipe_favorites (
    user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    recipe_id uuid NOT NULL REFERENCES public.recipes(id) ON DELETE CASCADE,
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (user_id, recipe_id)
);
CREATE INDEX recipe_favorites_recipe_id_idx ON public.recipe_favorites (recipe_id);

-- Unreachable from clients until the feature tasks add RPC or policies (ADR 0010, 0016). The explicit REVOKE also
-- removes the grants that hosted Supabase default privileges give every new table in public.
ALTER TABLE public.recipe_ingredient_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_favorites ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.recipe_ingredient_groups, public.recipe_steps, public.recipe_favorites
    FROM PUBLIC, anon, authenticated, service_role;

-- Ingredient note, optional and «по вкусу» flags, group; amounts become optional. Defaults and the existing
-- quantity/unit CHECKs stay (they accept NULL). Released clients never write NULL amounts.
ALTER TABLE public.recipe_ingredients
    ADD COLUMN note text NOT NULL DEFAULT '' CHECK (note = public.recipe_trim(note) AND char_length(note) <= 50),
    ADD COLUMN is_optional boolean NOT NULL DEFAULT false,
    ADD COLUMN is_to_taste boolean NOT NULL DEFAULT false,
    -- Deleting a group deletes its ingredients (design 07 «Состав»).
    ADD COLUMN group_id uuid REFERENCES public.recipe_ingredient_groups(id) ON DELETE CASCADE,
    ALTER COLUMN quantity DROP NOT NULL,
    ALTER COLUMN unit DROP NOT NULL,
    ADD CONSTRAINT recipe_ingredients_to_taste_check CHECK (NOT is_to_taste OR (quantity IS NULL AND unit IS NULL));
CREATE INDEX recipe_ingredients_group_id_idx ON public.recipe_ingredients (group_id);

-- Ingredient name 1-30 -> 1-50 characters, under the existing name. Only loosens; save_recipe keeps 30.
ALTER TABLE public.recipe_ingredients DROP CONSTRAINT recipe_ingredients_name_check;
ALTER TABLE public.recipe_ingredients ADD CONSTRAINT recipe_ingredients_name_check
    CHECK (name = public.recipe_trim(name) AND char_length(name) BETWEEN 1 AND 50);

-- Personal recipe group name 1-30 -> 1-50 characters, under the generated name of the inline CHECK in
-- 20261209140000_recipe_groups.sql. Only loosens; create_recipe_group and rename_recipe_group keep 30.
ALTER TABLE public.recipe_groups DROP CONSTRAINT recipe_groups_name_check;
ALTER TABLE public.recipe_groups ADD CONSTRAINT recipe_groups_name_check
    CHECK (name = public.recipe_trim(name) AND char_length(name) BETWEEN 1 AND 50);

COMMIT;

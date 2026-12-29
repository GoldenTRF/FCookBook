-- Issue #195 (epic #185): stored legacy ingredient units move to the create-recipe wizard vocabulary (owner decision
-- 2026-12-29, permanent rewrite): гр→г, шт→шт., с/л→ст. л., ч/л→ч. л., щип→щепотка, including their spelling variants
-- (any letter case, slash or backslash, dots and spaces). кг, мл, л, wizard values, unknown units and NULL stay. The
-- column default follows the rewrite. A re-run changes nothing. The old save_recipe and edit form are unchanged
-- (until #197); the old form keeps showing a stored unit outside its list, so the previous frontend keeps working.
BEGIN;

-- Matching key: case folded explicitly for the letters of the legacy units (independent of the database locale),
-- dots and whitespace removed, backslash read as slash. Only the exact keys below are rewritten.
UPDATE public.recipe_ingredients AS i
SET unit = m.unit
FROM (VALUES
    ('гр', 'г'),
    ('шт', 'шт.'),
    ('с/л', 'ст. л.'), ('сл', 'ст. л.'), ('ст/л', 'ст. л.'), ('стл', 'ст. л.'),
    ('ч/л', 'ч. л.'), ('чл', 'ч. л.'),
    ('щип', 'щепотка')
) AS m(key, unit)
WHERE translate(regexp_replace(translate(i.unit, 'ГРШТСЛЧЩИП', 'грштслчщип'), '[.[:space:]]', '', 'g'), E'\\', '/') = m.key
    AND i.unit <> m.unit;

-- Metadata-only change; was E'ч\\л' since 20261208100000_scope_ingredients.
ALTER TABLE public.recipe_ingredients ALTER COLUMN unit SET DEFAULT 'ч. л.';

COMMIT;

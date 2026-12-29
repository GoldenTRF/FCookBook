-- Issue #197 (epic #185): the old save_recipe overloads are dropped (owner decision 2026-12-29); the client saves only
-- through save_recipe_v2 from this release on. Not compatible with the previous frontend: its create and edit form
-- fails until the new frontend is published, a release interval of minutes (#195 and #197 ship in one release). All
-- four overloads go together: the eight-argument and the six-argument jsonb ones delegate to the seven-argument one, and
-- the six-argument uuid[] one (catalog era, rewritten by 20261208100000) delegates to the six-argument jsonb one. The internal
-- helpers recipe_save_authorize, recipe_save_check_text, recipe_save_links and recipe_save_memberships stay, because
-- save_recipe_v2 uses them. Units the old function stored after 20261229120000_wizard_units (its name-only path wrote
-- ч\л) are mapped again with that migration's key table; a re-run (IF EXISTS) changes nothing. No other schema change.
BEGIN;

DROP FUNCTION IF EXISTS public.save_recipe(uuid, text, text, text[], jsonb, jsonb, uuid[], boolean);
DROP FUNCTION IF EXISTS public.save_recipe(uuid, text, text, text[], uuid[], jsonb);
DROP FUNCTION IF EXISTS public.save_recipe(uuid, text, text, text[], jsonb, jsonb);
DROP FUNCTION IF EXISTS public.save_recipe(uuid, text, text, text[], jsonb, jsonb, uuid[]);

-- Same statement as 20261229120000_wizard_units: case folded explicitly for the letters of the legacy units, dots and
-- whitespace removed, backslash read as slash. Only the exact keys below are rewritten.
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

COMMIT;

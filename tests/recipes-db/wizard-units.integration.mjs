// Issue #195 (epic #185): stored legacy ingredient units are rewritten to the wizard vocabulary (owner decision
// 2026-12-29): гр→г, шт→шт., с/л→ст. л., ч/л→ч. л., щип→щепотка, including case, slash/backslash, dot and space
// variants; кг, мл, л, new values, unknown units and NULL stay. The column default follows. Runs only against the
// guarded container; the target migration is applied twice to prove a re-run is harmless.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, helpers, literal } from './support.mjs';

const container = process.env.WIZARD_UNITS_TEST_CONTAINER;
const target = '20261229120000_wizard_units.sql';
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
const R1 = '6000195a-0000-4000-8000-000000000001';

// [stored unit, expected unit after the migration]
const mapped = [
    ['гр', 'г'], ['Гр', 'г'], ['ГР.', 'г'], ['гр.', 'г'],
    ['шт', 'шт.'], ['Шт', 'шт.'], ['ШТ', 'шт.'],
    ['с/л', 'ст. л.'], [String.raw`с\л`, 'ст. л.'], ['С/Л', 'ст. л.'], ['с.л.', 'ст. л.'], ['Ст. Л.', 'ст. л.'], ['ст.л', 'ст. л.'],
    ['ст/л', 'ст. л.'], ['ст. л', 'ст. л.'],
    ['ч/л', 'ч. л.'], [String.raw`ч\л`, 'ч. л.'], ['Ч/Л', 'ч. л.'], ['ч.л.', 'ч. л.'], ['ч. л', 'ч. л.'], ['Ч. Л.', 'ч. л.'], ['ч / л', 'ч. л.'],
    ['щип', 'щепотка'], ['Щип.', 'щепотка'], ['щип.', 'щепотка']
];
const unchanged = ['кг', 'мл', 'л', 'г', 'шт.', 'ст. л.', 'ч. л.', 'щепотка', 'стакан', 'зубчик', 'граммы', 'шт.уп', 'чл/ст'];
const rows = [...mapped.map(([stored]) => stored), ...unchanged];
const name = index => `Ингредиент ${index}`;

before(() => {
    assertTestContainer(container);
    assert.equal(sql(container, 'SELECT current_database();'), 'recipes_test');
    sql(container, readFileSync(new URL('./legacy.sql', import.meta.url), 'utf8'));
    sql(container, `DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $$;`);
    const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
    const migrations = readdirSync(dir).filter(file => /^\d{14}_[a-z0-9_]+\.sql$/.test(file) && file !== authBaseline).sort();
    for (const file of migrations.filter(file => file < target)) sql(container, readFileSync(`${dir}/${file}`, 'utf8'));
    const values = rows.map((unit, index) => `('${R1}', ${literal(name(index))}, 1, ${literal(unit)}, ${index})`).join(', ');
    sql(container, `
        INSERT INTO public.recipes(id, title, description, created_by) VALUES ('${R1}', 'Пирог', '', '${uid(1)}');
        INSERT INTO public.recipe_ingredients(recipe_id, name, quantity, unit, ordinal) VALUES ${values};
        INSERT INTO public.recipe_ingredients(recipe_id, name, quantity, unit, ordinal, is_to_taste)
            VALUES ('${R1}', 'Соль', NULL, NULL, ${rows.length}, true);`);
    for (const file of migrations.filter(file => file >= target)) sql(container, readFileSync(`${dir}/${file}`, 'utf8'));
    if (existsSync(`${dir}/${target}`)) sql(container, readFileSync(`${dir}/${target}`, 'utf8'));
});

const unitOf = index => sql(container, `SELECT unit FROM public.recipe_ingredients WHERE recipe_id = '${R1}' AND name = ${literal(name(index))};`);

test('legacy units and their spelling variants become wizard units', () => {
    const actual = mapped.map((_, index) => unitOf(index));
    assert.deepEqual(actual, mapped.map(([, expected]) => expected));
});

test('кг, мл, л, wizard units and unknown units stay unchanged', () => {
    const actual = unchanged.map((_, index) => unitOf(mapped.length + index));
    assert.deepEqual(actual, unchanged);
});

test('a to-taste ingredient keeps no unit and every row still satisfies the unit CHECK', () => {
    assert.equal(sql(container, `SELECT coalesce(unit, '<null>') FROM public.recipe_ingredients WHERE recipe_id = '${R1}' AND name = 'Соль';`), '<null>');
    sql(container, `BEGIN; ${helpers}
        SELECT pg_temp.assert_true(NOT EXISTS (SELECT FROM public.recipe_ingredients
            WHERE unit IS NOT NULL AND (unit <> public.recipe_trim(unit) OR unit = '')), 'units stay trimmed and non-empty');
        ROLLBACK;`);
});

test('the unit column default is the wizard ч. л.', () => {
    assert.equal(sql(container, `SELECT pg_get_expr(d.adbin, d.adrelid) FROM pg_attrdef d
        JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
        WHERE d.adrelid = 'public.recipe_ingredients'::regclass AND a.attname = 'unit';`), "'ч. л.'::text");
});

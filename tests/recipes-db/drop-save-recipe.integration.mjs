// Issue #197 (epic #185, owner decision 2026-12-29): the old save_recipe overloads are dropped, because the client
// saves only through save_recipe_v2. Legacy units the old function stored after 20261229120000_wizard_units (its
// name-only path wrote ч\л) are mapped again with the same key table. save_recipe_v2, its helpers and grants stay.
// Runs only against the guarded container; the target migration is applied twice to prove a re-run is harmless.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal, saveV2 } from './support.mjs';

const container = process.env.DROP_SAVE_RECIPE_TEST_CONTAINER;
const target = '20261229130000_drop_save_recipe.sql';
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
const R1 = '6000197a-0000-4000-8000-000000000001';
const v2 = 'public.save_recipe_v2(uuid,text,text,text[],integer,integer,text,jsonb,jsonb,jsonb,jsonb,uuid[],boolean)';
const internals = ['public.recipe_save_authorize(uuid,uuid[])', 'public.recipe_save_check_text(text,text,text[])',
    'public.recipe_save_links(jsonb)', 'public.recipe_save_memberships(uuid,uuid[])'];
// [stored unit, expected unit after the migration]
const direct = [['гр', 'г'], ['Ч/Л', 'ч. л.'], ['Щип.', 'щепотка'], ['стакан', 'стакан'], ['мл', 'мл'], ['ч. л.', 'ч. л.']];
const name = index => `Ингредиент ${index}`;
const unitOf = ingredient => sql(container, `SELECT coalesce(unit, '<null>') FROM public.recipe_ingredients
    WHERE name = ${literal(ingredient)} ;`);
const check = (condition, message) => `SELECT pg_temp.assert_true(${condition}, ${literal(message)});`;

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
    // The previous frontend saves a name-only ingredient through the old function in the release interval.
    sql(container, `BEGIN; ${asUser(1)}
        SELECT public.save_recipe(NULL, 'Старый клиент', '', ARRAY['dessert']::text[],
            '[{"name":"Старая корица"}]'::jsonb, '[]'::jsonb, NULL::uuid[]);
        COMMIT;`);
    assert.equal(unitOf('Старая корица'), String.raw`ч\л`, 'the old function stores the legacy unit before the drop');
    const values = direct.map(([unit], index) => `('${R1}', ${literal(name(index))}, 1, ${literal(unit)}, ${index})`).join(', ');
    sql(container, `
        INSERT INTO public.recipes(id, title, description, created_by) VALUES ('${R1}', 'Пирог', '', '${uid(1)}');
        INSERT INTO public.recipe_ingredients(recipe_id, name, quantity, unit, ordinal) VALUES ${values};
        INSERT INTO public.recipe_ingredients(recipe_id, name, quantity, unit, ordinal, is_to_taste)
            VALUES ('${R1}', 'Соль', NULL, NULL, ${direct.length}, true);`);
    for (const file of migrations.filter(file => file >= target)) sql(container, readFileSync(`${dir}/${file}`, 'utf8'));
    if (existsSync(`${dir}/${target}`)) sql(container, readFileSync(`${dir}/${target}`, 'utf8'));
});

test('no save_recipe overload remains', () => {
    assert.equal(sql(container, `SELECT count(*) FROM pg_proc WHERE proname = 'save_recipe'
        AND pronamespace = 'public'::regnamespace;`), '0');
});

test('save_recipe_v2 and its internal helpers stay with their grants', () => {
    sql(container, `BEGIN; ${helpers}
        ${check(`to_regprocedure('${v2}') IS NOT NULL`, 'save_recipe_v2 exists')}
        ${check(`has_function_privilege('authenticated', '${v2}', 'EXECUTE') AND NOT has_function_privilege('anon', '${v2}', 'EXECUTE')
            AND NOT has_function_privilege('service_role', '${v2}', 'EXECUTE')`, 'save_recipe_v2 is executable only by authenticated')}
        ${internals.map(fn => check(`to_regprocedure('${fn}') IS NOT NULL AND NOT has_function_privilege('authenticated', '${fn}', 'EXECUTE')
            AND NOT has_function_privilege('anon', '${fn}', 'EXECUTE')`, `${fn} stays internal`)).join('\n')}
        ROLLBACK;`);
});

test('an approved member still saves through save_recipe_v2', () => {
    const output = sql(container, `BEGIN; ${asUser(2)}
        SELECT set_config('t.id', (SELECT ${saveV2({ title: "'Новый пирог'" })})::text, true);
        SELECT 'saved:' || title FROM public.recipes WHERE id = current_setting('t.id')::uuid; ROLLBACK;`);
    assert.ok(output.split('\n').includes('saved:Новый пирог'), output);
});

test('a legacy unit stored by the old function after the wizard units migration is mapped', () => {
    assert.equal(unitOf('Старая корица'), 'ч. л.');
});

test('legacy units are mapped again; кг, мл, unknown units, wizard units and NULL stay', () => {
    assert.deepEqual(direct.map((_, index) => unitOf(name(index))), direct.map(([, expected]) => expected));
    assert.equal(unitOf('Соль'), '<null>');
});

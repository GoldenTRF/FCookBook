// Issue #78: the recipe categories become the owner-approved dish types. Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal, selections } from './support.mjs';

const container = process.env.RECIPE_DISH_TYPES_TEST_CONTAINER;
const target = '20261211100000_recipe_dish_types.sql';
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member; 7 blocked admin.
const recipe = n => `5000000d-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Pre-migration category selections and the selections expected after the migration.
const cases = [
    { id: recipe(1), name: 'one deleted category', before: ['breakfast'], after: ['main-course'] },
    { id: recipe(2), name: 'several deleted categories', before: ['breakfast', 'lunch', 'snack'], after: ['main-course'] },
    { id: recipe(3), name: 'deleted and kept categories', before: ['dinner', 'dessert'], after: ['dessert'] },
    { id: recipe(4), name: 'the renamed main course', before: ['main-course'], after: ['main-course'] },
    { id: recipe(5), name: 'kept categories only', before: ['first-course', 'drink'], after: ['first-course', 'drink'] },
    { id: recipe(6), name: 'a deleted category next to the main course', before: ['breakfast', 'main-course'], after: ['main-course'] }
];
const dishTypes = [
    ['main-course', 'Основное блюдо'], ['first-course', 'Суп'], ['salad', 'Салат'], ['side-dish', 'Гарнир'],
    ['appetizer', 'Закуска'], ['dessert', 'Десерт'], ['baking', 'Выпечка'], ['drink', 'Напиток']
];
const timestamps = `SELECT string_agg(id || '=' || updated_at, ',' ORDER BY id) FROM public.recipes;`;
let timestampsBefore;

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
const isolated = body => sql(container, `BEGIN; ${helpers} ${body} ROLLBACK;`);
const membershipsOf = id => `(SELECT coalesce(string_agg(category_id, ',' ORDER BY category_id), '')
    FROM public.recipe_category_memberships WHERE recipe_id = '${id}')`;
const saveWith = categoryIds => `public.save_recipe(p_recipe_id => NULL, p_title => 'Новый', p_description => '',
    p_category_ids => ARRAY[${categoryIds.map(literal).join(',')}]::text[],
    p_ingredients => ${selections([{ name: 'Мука', quantity: 1, unit: 'шт' }])}, p_links => '[]'::jsonb,
    p_group_ids => NULL::uuid[], p_is_published => true)`;

before(() => {
    assertTestContainer(container);
    assert.equal(sql(container, 'SELECT current_database();'), 'recipes_test');
    sql(container, readFileSync(new URL('./legacy.sql', import.meta.url), 'utf8'));
    // Supabase provides service_role; later migrations revoke from it, so the fixture cluster needs the role.
    sql(container, `DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $$;`);
    const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
    const migrations = readdirSync(dir).filter(name => /^\d{14}_[a-z0-9_]+\.sql$/.test(name) && name !== authBaseline).sort();
    for (const name of migrations.filter(name => name < target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    // Recipes that exist before the release, with the old category selections.
    sql(container, `BEGIN;
        INSERT INTO public.recipes(id, title, description, created_by, updated_at) VALUES
            ${cases.map(({ id, name }) => `('${id}', ${literal(name)}, '', '${uid(1)}', '2026-01-01T00:00:00Z')`).join(',\n')};
        INSERT INTO public.recipe_category_memberships(recipe_id, category_id) VALUES
            ${cases.flatMap(({ id, before: ids }) => ids.map(category => `('${id}', '${category}')`)).join(',')};
        COMMIT;`);
    timestampsBefore = sql(container, timestamps);
    // A missing target migration is an observable failure of the assertions below, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
});

test('the dictionary holds exactly the eight dish types with their names in the approved order', () => {
    isolated(`${check(`(SELECT string_agg(id || ':' || name || ':' || sort_order, ',' ORDER BY sort_order) FROM public.recipe_categories)
        = ${literal(dishTypes.map(([id, name], order) => `${id}:${name}:${order}`).join(','))}`,
        'eight dish types, kept ids, new names and sort orders 0..7')}`);
});

for (const { id, name, before: from, after } of cases) {
    test(`a recipe with ${name} (${from.join(', ')}) ends with ${after.join(', ')}`, () => {
        isolated(check(`${membershipsOf(id)} = ${literal([...after].sort().join(','))}`, `${name} remapped`));
    });
}

test('no recipe is left without a category and the migration does not touch the recipes themselves', () => {
    isolated(check(`NOT EXISTS (SELECT FROM public.recipes r
        WHERE NOT EXISTS (SELECT FROM public.recipe_category_memberships m WHERE m.recipe_id = r.id))`, 'every recipe keeps a category'));
    assert.equal(sql(container, timestamps), timestampsBefore);
});

test('get_recipe returns the renamed main course in the new order', () => {
    isolated(`${asUser(2)}
        ${check(`(public.get_recipe('${recipe(4)}')::jsonb)->'categories' = '[{"id":"main-course","name":"Основное блюдо"}]'::jsonb`,
            'main course under its new name')}
        ${check(`(public.get_recipe('${recipe(5)}')::jsonb)->'categories'
            = '[{"id":"first-course","name":"Суп"},{"id":"drink","name":"Напиток"}]'::jsonb`, 'soup before drink')}`);
});

test('save_recipe rejects a deleted category and accepts the new dish types in display order', () => {
    isolated(`${asUser(1)}
        ${['breakfast', 'lunch', 'dinner', 'snack'].map(id => expectState(`SELECT ${saveWith([id])}`, '22023')).join('\n')}
        ${expectState(`SELECT ${saveWith(['salad', 'breakfast'])}`, '22023')}
        SELECT ${saveWith(['drink', 'baking', 'side-dish', 'salad'])} AS recipe_id \\gset
        ${check(`(SELECT string_agg(c->>'id', ',') FROM jsonb_array_elements((public.get_recipe(:'recipe_id')::jsonb)->'categories') c)
            = 'salad,side-dish,baking,drink'`, 'new dish types saved and read in display order')}`);
});

test('read access to the dictionary is unchanged: approved users read it, others do not', () => {
    isolated(`
        ${check(`has_table_privilege('authenticated', 'public.recipe_categories', 'SELECT')
            AND NOT has_table_privilege('authenticated', 'public.recipe_categories', 'INSERT,UPDATE,DELETE')
            AND NOT has_table_privilege('anon', 'public.recipe_categories', 'SELECT')
            AND NOT has_table_privilege('authenticated', 'public.recipe_category_memberships', 'INSERT,UPDATE,DELETE')`,
            'grants unchanged')}
        ${[1, 3].map(n => `${asUser(n)} ${check('(SELECT count(*) FROM public.recipe_categories) = 8', `approved user ${n} reads eight`)} RESET ROLE;`).join('\n')}
        ${[4, 5, 6, 7].map(n => `${asUser(n)} ${check('(SELECT count(*) FROM public.recipe_categories) = 0', `user ${n} reads none`)} RESET ROLE;`).join('\n')}
        SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);
        ${expectState('SELECT * FROM public.recipe_categories', '42501')}`);
});

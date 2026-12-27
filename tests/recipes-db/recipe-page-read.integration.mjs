// Issue #147: get_recipe returns the recipe page fields (time, servings, difficulty, author, steps, ingredient groups,
// ingredient note/flags/group) with the same authorization. Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal } from './support.mjs';

const container = process.env.RECIPE_PAGE_READ_TEST_CONTAINER;
const target = '20261225100000_recipe_page_read.sql';
// Issue #179 replaces get_recipe again and adds functions; its own suite (reactions) covers that, so the replay here
// stops before it.
const reactions = '20261227100000_recipe_reactions.sql';
// Issue #173 adds a group column and functions; its own suite (group-colors) covers that, so the replay stops before it.
const groupColors = '20261227120000_recipe_group_colors.sql';
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts (username test_<n>): 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected;
// 6 blocked member; 7 blocked admin.
const id = (kind, n) => `5000147${kind}-0000-4000-8000-${String(n).padStart(12, '0')}`;
// PAGE: published by member 1 with every page field. HIDDEN: hidden by member 1. ORPHAN: published, creator deleted.
// LEGACY: saved before 0.5.0 by member 2, only the old columns set.
const PAGE = id('a', 1), HIDDEN = id('a', 2), ORPHAN = id('a', 3), LEGACY = id('a', 4);
const step = n => id('b', n), group = n => id('c', n), ingredient = n => id('d', n), personal = n => id('e', n);

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const isolated = body => sql(container, `BEGIN; ${helpers} ${body} ROLLBACK;`);
const read = recipeId => `public.get_recipe('${recipeId}')`;
const field = (recipeId, name) => `(${read(recipeId)}->'${name}')`;
const json = value => `${literal(JSON.stringify(value))}::jsonb`;
const fieldIs = (recipeId, name, value) => check(`${field(recipeId, name)} = ${json(value)}`, `${name} of ${recipeId} is ${JSON.stringify(value)}`);

const ingredientRow = (n, name, quantity, unit, extra = {}) => ({
    id: ingredient(n), name, quantity, unit, group_id: extra.group_id ?? null, note: extra.note ?? '',
    is_optional: extra.is_optional ?? false, is_to_taste: extra.is_to_taste ?? false
});
// In stored order (ordinal 0..5); inserted below in a different order.
const pageIngredients = [
    ingredientRow(1, 'Мука пшеничная', 300, 'г', { group_id: group(1) }),
    ingredientRow(2, 'Сливочное масло', 150, 'г', { group_id: group(1), note: 'холодное' }),
    ingredientRow(3, 'Соль', null, null, { group_id: group(2), is_to_taste: true }),
    ingredientRow(4, 'Перец', null, 'щепотка', { group_id: group(2) }),
    ingredientRow(5, 'Вода', null, null, { note: 'чтобы покрыла овощи' }),
    ingredientRow(6, 'Зелень', 1.5, 'пучок', { is_optional: true })
];
const pageSteps = [
    { id: step(1), title: 'Тесто', body: 'Замесить тесто' },
    { id: step(2), title: '', body: 'Раскатать' },
    { id: step(3), title: 'Выпечка', body: 'Печь 40 минут' }
];
const pageGroups = [{ id: group(1), name: 'Для теста' }, { id: group(2), name: '' }];
const sqlValue = value => value === null ? 'NULL' : typeof value === 'string' ? literal(value) : String(value);

// Every function except get_recipe, all policies, table grants and row-level security must stay as they were.
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')
            AND p.oid <> 'public.get_recipe(uuid)'::regprocedure),
    (SELECT string_agg(concat_ws('|', tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY tablename, policyname)
        FROM pg_policies WHERE schemaname = 'public'),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v'))));`;
// Security attributes of get_recipe itself: definer rights, empty search_path, owner, grants, volatility, signature.
const getRecipeSecurity = `SELECT concat_ws('|', p.prosecdef, p.proconfig::text, p.proowner::regrole::text, p.proacl::text,
    p.provolatile, pg_get_function_result(p.oid), pg_get_function_arguments(p.oid))
    FROM pg_proc p WHERE p.oid = 'public.get_recipe(uuid)'::regprocedure;`;
let untouchedBefore, securityBefore;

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
    // Rows are inserted out of their ordinal order, so only an explicit ORDER BY returns them in stored order.
    const ingredientOrder = [5, 2, 0, 4, 1, 3];
    sql(container, `BEGIN;
        INSERT INTO public.recipes(id, title, description, created_by, is_published, cooking_time_minutes, servings, difficulty) VALUES
            ('${PAGE}', 'Пирог с начинкой', 'Описание', '${uid(1)}', true, 90, 6, 'hard'),
            ('${HIDDEN}', 'Скрытый', '', '${uid(1)}', false, NULL, 2, 'easy'),
            ('${ORPHAN}', 'Без автора', '', '${uid(2)}', true, 15, 1, 'medium');
        -- The creator's profile was deleted (ON DELETE SET NULL); set directly so no account is removed.
        UPDATE public.recipes SET created_by = NULL WHERE id = '${ORPHAN}';
        INSERT INTO public.recipes(id, title, description, created_by) VALUES ('${LEGACY}', 'Старый рецепт', '', '${uid(2)}');
        INSERT INTO public.recipe_category_memberships(recipe_id, category_id) VALUES ('${PAGE}', 'dessert');
        INSERT INTO public.recipe_links(recipe_id, ordinal, url, label) VALUES ('${PAGE}', 0, 'https://example.com', 'Источник');
        INSERT INTO public.recipe_ingredient_groups(id, recipe_id, ordinal, name) VALUES
            ('${group(2)}', '${PAGE}', 1, ''), ('${group(1)}', '${PAGE}', 0, 'Для теста');
        INSERT INTO public.recipe_steps(id, recipe_id, ordinal, title, body) VALUES
            ('${step(3)}', '${PAGE}', 2, 'Выпечка', 'Печь 40 минут'), ('${step(1)}', '${PAGE}', 0, 'Тесто', 'Замесить тесто'),
            ('${step(2)}', '${PAGE}', 1, '', 'Раскатать');
        INSERT INTO public.recipe_ingredients(id, recipe_id, ordinal, name, quantity, unit, group_id, note, is_optional, is_to_taste) VALUES
            ${ingredientOrder.map(ordinal => {
                const row = pageIngredients[ordinal];
                return `('${row.id}', '${PAGE}', ${ordinal}, ${literal(row.name)}, ${sqlValue(row.quantity)}, ${sqlValue(row.unit)},
                    ${row.group_id ? `'${row.group_id}'` : 'NULL'}, ${literal(row.note)}, ${row.is_optional}, ${row.is_to_taste})`;
            }).join(',\n')};
        -- A pre-0.5.0 ingredient: only the old columns, the new ones take their defaults.
        INSERT INTO public.recipe_ingredients(id, recipe_id, ordinal, name, quantity, unit)
            VALUES ('${ingredient(9)}', '${LEGACY}', 0, 'Рис', 2, 'стакан');
        -- Personal groups of members 1 and 2 that both contain PAGE.
        INSERT INTO public.recipe_groups(id, owner_id, name, position) VALUES
            ('${personal(1)}', '${uid(1)}', 'Моя подборка', 90), ('${personal(2)}', '${uid(2)}', 'Чужая подборка', 90);
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id) VALUES ('${personal(1)}', '${PAGE}'), ('${personal(2)}', '${PAGE}');
        COMMIT;`);
    untouchedBefore = sql(container, untouched);
    securityBefore = sql(container, getRecipeSecurity);
    // A missing target migration is an observable failure of the assertions below, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target && name < reactions && name < groupColors)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
});

test('get_recipe returns exactly the previous fields plus the recipe page fields', () => {
    const keys = ['author_username', 'categories', 'cooking_time_minutes', 'created_at', 'created_by', 'description', 'difficulty',
        'groups', 'id', 'image_full_path', 'image_thumb_path', 'ingredient_groups', 'ingredients', 'is_published', 'links',
        'servings', 'steps', 'title', 'updated_at'];
    isolated(`${asUser(2)}
        ${check(`(SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(${read(PAGE)}) k) = ARRAY[${keys.map(literal).join(',')}]::text[]`,
            'detail has exactly the expected keys')}
        ${fieldIs(PAGE, 'categories', [{ id: 'dessert', name: 'Десерт' }])}
        ${fieldIs(PAGE, 'links', [{ url: 'https://example.com', label: 'Источник' }])}
        ${fieldIs(PAGE, 'title', 'Пирог с начинкой')}`);
});

test('time, servings, difficulty and the author username of the creator are returned', () => {
    isolated(`${asUser(2)}
        ${fieldIs(PAGE, 'cooking_time_minutes', 90)} ${fieldIs(PAGE, 'servings', 6)} ${fieldIs(PAGE, 'difficulty', 'hard')}
        ${fieldIs(PAGE, 'author_username', 'test_1')} ${fieldIs(PAGE, 'created_by', uid(1))}`);
});

test('steps, ingredient groups and ingredients come in stored order with every ingredient field', () => {
    isolated(`${asUser(2)}
        ${fieldIs(PAGE, 'steps', pageSteps)}
        ${fieldIs(PAGE, 'ingredient_groups', pageGroups)}
        ${fieldIs(PAGE, 'ingredients', pageIngredients)}`);
});

test('a recipe whose creator was deleted has a null author username', () => {
    isolated(`${asUser(1)}
        ${fieldIs(ORPHAN, 'created_by', null)} ${fieldIs(ORPHAN, 'author_username', null)} ${fieldIs(ORPHAN, 'cooking_time_minutes', 15)}`);
});

test('a recipe saved before 0.5.0 reads with the defaults, no steps, no groups and default ingredient fields', () => {
    isolated(`${asUser(1)}
        ${fieldIs(LEGACY, 'cooking_time_minutes', null)} ${fieldIs(LEGACY, 'servings', 1)} ${fieldIs(LEGACY, 'difficulty', 'medium')}
        ${fieldIs(LEGACY, 'author_username', 'test_2')} ${fieldIs(LEGACY, 'steps', [])} ${fieldIs(LEGACY, 'ingredient_groups', [])}
        ${fieldIs(LEGACY, 'ingredients', [ingredientRow(9, 'Рис', 2, 'стакан')])} ${fieldIs(LEGACY, 'groups', [])}`);
});

test('each caller sees only their own personal groups of the recipe', () => {
    isolated(`
        ${asUser(1)} ${fieldIs(PAGE, 'groups', [{ id: personal(1), name: 'Моя подборка' }])} RESET ROLE;
        ${asUser(2)} ${fieldIs(PAGE, 'groups', [{ id: personal(2), name: 'Чужая подборка' }])} RESET ROLE;
        ${asUser(3)} ${fieldIs(PAGE, 'groups', [])}`);
});

test('a hidden recipe reads for its creator and an approved administrator and is null for another member', () => {
    isolated(`
        ${asUser(1)} ${fieldIs(HIDDEN, 'id', HIDDEN)} ${fieldIs(HIDDEN, 'author_username', 'test_1')} RESET ROLE;
        ${asUser(3)} ${fieldIs(HIDDEN, 'id', HIDDEN)} ${fieldIs(PAGE, 'steps', pageSteps)} RESET ROLE;
        ${asUser(2)} ${check(`${read(HIDDEN)} IS NULL`, 'another member gets null for a hidden recipe')}
        ${check(`${read(id('a', 99))} IS NULL`, 'an unknown recipe is null')}`);
});

test('anonymous, pending, rejected and blocked callers are denied with 42501', () => {
    isolated(`
        ${[4, 5, 6, 7].map(user => `${asUser(user)} ${expectState(`SELECT ${read(PAGE)}`, '42501')} RESET ROLE;`).join('\n')}
        ${anonymous} ${expectState(`SELECT ${read(PAGE)}`, '42501')}`);
});

test('the migration keeps the security attributes and grants of get_recipe and changes nothing else', () => {
    assert.equal(sql(container, getRecipeSecurity), securityBefore);
    assert.match(securityBefore, /^t\|\{"search_path=\\"\\""\}\|/);
    assert.equal(sql(container, untouched), untouchedBefore);
});

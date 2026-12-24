// Issue #138: recipes.ingredient_count, the computed field of the recipe card. Runs only against the guarded disposable
// container.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal } from './support.mjs';

const container = process.env.INGREDIENT_COUNT_TEST_CONTAINER;
const target = '20261224100000_recipe_ingredient_count.sql';
// Issue #147 replaces get_recipe; its own suite (recipe-page-read) covers that, so the replay here stops before it.
const pageRead = '20261225100000_recipe_page_read.sql';
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member; 7 blocked admin.
const recipe = n => `5000138d-0000-4000-8000-${String(n).padStart(12, '0')}`;
// P1: published by member 1, three ingredients (two in a group). H1: hidden by member 1, one ingredient.
// E1: published by member 1, no ingredients. H2: hidden by member 2, two ingredients.
const P1 = recipe(1), H1 = recipe(2), E1 = recipe(3), H2 = recipe(4), MISSING = recipe(99);
const group = '6000138d-0000-4000-8000-000000000001';
const signature = 'public.ingredient_count(public.recipes)';

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${state === null ? 'NULL' : literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regprocedure('${signature}') IS NULL THEN
        RAISE EXCEPTION 'Missing computed field: ${signature}';
    END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${body} ROLLBACK;`);
// The computed field as PostgREST reads it: through the recipes table, under the caller's row-level security.
const listed = id => `(SELECT public.ingredient_count(r) FROM public.recipes r WHERE r.id = '${id}')`;
const listedCount = id => `(SELECT count(*) FROM public.recipes r WHERE r.id = '${id}')`;
// A direct call with a row built by the caller, bypassing the recipes table and its policy.
const constructed = id => `public.ingredient_count(jsonb_populate_record(NULL::public.recipes, '{"id": "${id}"}'))`;
const counts = (rows, caller) => Object.entries(rows).map(([id, expected]) => {
    const value = expected === null ? `${constructed(id)} IS NULL` : `${listed(id)} = ${expected} AND ${constructed(id)} = ${expected}`;
    return check(value, `${caller}: ${id} -> ${expected}`);
}).join('\n');

// Everything the migration must leave as it was: other functions, policies, table grants and row-level security.
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p') AND p.proname <> 'ingredient_count'),
    (SELECT string_agg(concat_ws('|', tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY tablename, policyname)
        FROM pg_policies WHERE schemaname = 'public'),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v'))));`;
let untouchedBefore;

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
    sql(container, `BEGIN;
        INSERT INTO public.recipes(id, title, description, created_by, is_published) VALUES
            ('${P1}', 'Пирог', '', '${uid(1)}', true), ('${H1}', 'Суп', '', '${uid(1)}', false),
            ('${E1}', 'Чай', '', '${uid(1)}', true), ('${H2}', 'Каша', '', '${uid(2)}', false);
        INSERT INTO public.recipe_ingredient_groups(id, recipe_id, ordinal, name) VALUES ('${group}', '${P1}', 0, 'Для теста');
        INSERT INTO public.recipe_ingredients(recipe_id, name, quantity, unit, ordinal, group_id) VALUES
            ('${P1}', 'Мука', 200, 'г', 0, '${group}'), ('${P1}', 'Сахар', 1, 'г', 1, '${group}'), ('${P1}', 'Соль', NULL, NULL, 2, NULL),
            ('${H1}', 'Вода', 1, 'л', 0, NULL), ('${H2}', 'Крупа', 1, 'г', 0, NULL), ('${H2}', 'Молоко', 1, 'л', 1, NULL);
        COMMIT;`);
    untouchedBefore = sql(container, untouched);
    // Hosted Supabase grants EXECUTE on every new function in public to anon, authenticated and service_role.
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;');
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target && name < pageRead)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
});

after(() => {
    if (container) sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;');
});

test('the computed field is a stable security definer function executable only by authenticated', () => {
    isolated(`
        ${check(`(SELECT p.prosecdef AND p.provolatile = 's' AND p.proconfig = ARRAY['search_path=""']
            AND p.prorettype = 'integer'::regtype FROM pg_proc p WHERE p.oid = to_regprocedure('${signature}'))`,
            'stable security definer, empty search_path, returns integer')}
        ${check(`has_function_privilege('authenticated', '${signature}', 'EXECUTE')`, 'authenticated executes')}
        ${check(`NOT has_function_privilege('anon', '${signature}', 'EXECUTE')`, 'anon does not execute')}
        ${check(`NOT has_function_privilege('service_role', '${signature}', 'EXECUTE')`, 'service_role does not execute')}
        ${check(`NOT EXISTS (SELECT FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = to_regprocedure('${signature}')
            AND a.grantee = 0)`, 'PUBLIC does not execute')}`);
});

test('anonymous callers cannot execute the computed field', () => {
    isolated(`${anonymous} ${expectState(`SELECT ${constructed(P1)}`, '42501')}`);
});

test('a member gets counts of published and own hidden recipes, 0 and grouped ingredients included', () => {
    isolated(`${asUser(1)} ${counts({ [P1]: 3, [H1]: 1, [E1]: 0 }, 'member 1')}`);
});

test('another member\'s hidden recipe is not listed and a direct call does not reveal its count', () => {
    isolated(`${asUser(1)}
        ${check(`${listedCount(H2)} = 0`, 'member 1 does not list H2')}
        ${counts({ [H2]: null, [MISSING]: null }, 'member 1')}
        ${counts({ [P1]: 3 }, 'member 1')}`);
    isolated(`${asUser(2)} ${counts({ [P1]: 3, [H2]: 2, [H1]: null }, 'member 2')}`);
});

test('an approved administrator gets counts of every recipe, hidden ones included', () => {
    isolated(`${asUser(3)} ${counts({ [P1]: 3, [H1]: 1, [E1]: 0, [H2]: 2 }, 'admin')}`);
});

test('pending, rejected and blocked callers get no count', () => {
    for (const n of [4, 5, 6, 7]) isolated(`${asUser(n)} ${counts({ [P1]: null, [H1]: null }, `account ${n}`)}`);
});

test('the migration changes no table, policy, grant or other function', () => {
    assert.equal(sql(container, untouched), untouchedBefore);
});

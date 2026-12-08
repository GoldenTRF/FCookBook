import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { assertTestContainer, asUser, helpers, literal, save, seedFlour, sql, uid } from '../recipes-db/support.mjs';

const container = process.env.BASELINE_TEST_CONTAINER;
const baseline = new URL('../../supabase/migrations/20261204000000_auth_profiles_baseline.sql', import.meta.url);
const recipeGrantsAlignment = new URL('../../supabase/migrations/20261207000000_align_recipe_api_grants.sql', import.meta.url);
const recipeCreatorDescription = new URL('../../supabase/migrations/20261208090000_describe_recipe_creator.sql', import.meta.url);
const readSql = path => readFileSync(new URL(path, import.meta.url), 'utf8');

function assertRecipeServiceRoleGrants() {
    const differences = sql(container, `
        WITH recipe_tables(name) AS (
            VALUES ('public.ingredients'), ('public.recipes'), ('public.recipe_categories'),
                   ('public.recipe_category_memberships'), ('public.recipe_ingredient_memberships'),
                   ('public.recipe_links')
        ), table_privileges(privilege, expected) AS (
            VALUES ('SELECT', false), ('INSERT', false), ('UPDATE', false), ('DELETE', false),
                   ('TRUNCATE', true), ('REFERENCES', true), ('TRIGGER', true), ('MAINTAIN', true)
        ), recipe_functions(signature) AS (
            VALUES ('public.create_ingredient(text)'), ('public.delete_ingredient(uuid)'),
                   ('public.delete_recipe(uuid)'), ('public.get_recipe(uuid)'), ('public.recipe_trim(text)'),
                   ('public.rename_ingredient(uuid,text)'),
                   ('public.save_recipe(uuid,text,text,text[],jsonb,jsonb)'),
                   ('public.save_recipe(uuid,text,text,text[],uuid[],jsonb)')
        )
        SELECT name || ' ' || privilege || ' expected=' || expected
        FROM recipe_tables CROSS JOIN table_privileges
        WHERE has_table_privilege('service_role', name::regclass, privilege) <> expected
        UNION ALL
        SELECT signature || ' EXECUTE expected=false'
        FROM recipe_functions
        WHERE has_function_privilege('service_role', signature::regprocedure, 'EXECUTE')
        ORDER BY 1;
    `);
    assert.equal(differences, '', 'Fresh replay must preserve production recipe privileges for service_role');
}

before(() => {
    assert.ok(['fcookbook-recipes-test-baseline', 'fcookbook-recipes-test-baseline-creator'].includes(container),
        'Use a dedicated baseline test container');
    assertTestContainer(container);
    assert.equal(sql(container, 'SELECT current_database();'), 'recipes_test');
    sql(container, readSql('./managed-auth.fixture.sql'));
});

const signup = (id, email, metadata = {}) => `
    INSERT INTO auth.users (id, email, raw_user_meta_data)
    VALUES ('${uid(id)}', ${literal(email)}, ${literal(JSON.stringify(metadata))}::jsonb)
`;

test('the isolated test database can observe signup and authenticated identity', () => {
    const result = sql(container, `
        BEGIN;
        ${signup(9, 'probe@fcookbook.invalid')};
        SELECT 'signup_count=' || count(*) FROM auth.users WHERE id = '${uid(9)}';
        SET LOCAL ROLE authenticated;
        SET LOCAL "request.jwt.claim.sub" = '${uid(9)}';
        SELECT 'identity=' || current_user || ':' || auth.uid();
        ROLLBACK;
    `);
    const lines = result.split('\n');
    assert.ok(lines.includes('signup_count=1'), 'fixture signup created one Auth row');
    assert.ok(lines.includes(`identity=authenticated:${uid(9)}`), 'fixture resolves the authenticated identity');
});

test('replaying the migrations from an Auth-only database restores signup and approval boundaries', () => {
    // Before the baseline exists, observe the current database after a real fixture signup.
    if (existsSync(baseline)) sql(container, readFileSync(baseline, 'utf8'));
    sql(container, `${signup(1, 'baseline_member@fcookbook.invalid', { role: 'admin', status: 'approved' })};`);
    assert.equal(sql(container, "SELECT to_regclass('public.profiles') IS NOT NULL;"),
        't', 'Auth signup did not create a member/pending profile because public.profiles is absent');
    sql(container, `${signup(2, 'baseline_admin@fcookbook.invalid')};`);

    sql(container, `
        BEGIN;
        ${helpers}
        SELECT pg_temp.assert_true(
            (SELECT username = 'baseline_member' AND role = 'member' AND status = 'pending'
                    AND reviewed_at IS NULL AND reviewed_by IS NULL
             FROM public.profiles WHERE id = '${uid(1)}'),
            'Auth signup creates a pending member regardless of user metadata'
        );
        SELECT pg_temp.expect_state(${literal(signup(3, 'invalid@example.test'))}, 'P0001');
        SELECT pg_temp.assert_true(
            NOT EXISTS (SELECT FROM auth.users WHERE id = '${uid(3)}'),
            'rejected signup has no Auth row'
        );
        UPDATE public.profiles SET role = 'admin', status = 'approved' WHERE id = '${uid(2)}';
        SET LOCAL ROLE anon;
        SELECT pg_temp.expect_state('SELECT id FROM public.profiles', '42501');
        SELECT pg_temp.expect_state('SELECT public.is_admin()', '42501');
        RESET ROLE;
        SET LOCAL ROLE service_role;
        SELECT pg_temp.expect_state('SELECT id FROM public.profiles', '42501');
        SELECT pg_temp.expect_state('UPDATE public.profiles SET status = ''approved''', '42501');
        RESET ROLE;
        ${asUser(1)}
        SELECT pg_temp.assert_true((SELECT count(*) = 1 FROM public.profiles), 'member sees only their own profile');
        SELECT pg_temp.assert_true(NOT public.is_approved() AND NOT public.is_admin(), 'pending member lacks approval');
        SELECT pg_temp.expect_state('UPDATE public.profiles SET status = ''approved''', '42501');
        SELECT pg_temp.expect_state('SELECT public.review_user(''${uid(1)}'', ''approved'')', '42501');
        RESET ROLE;
        ${asUser(2)}
        SELECT pg_temp.assert_true(public.is_admin(), 'approved admin can review users');
        SELECT pg_temp.assert_true((SELECT count(*) = 2 FROM public.profiles), 'approved admin sees both profiles');
        SELECT pg_temp.expect_state('SELECT public.review_user(''${uid(2)}'', ''blocked'')', 'P0001');
        SELECT public.review_user('${uid(1)}', 'approved');
        SELECT pg_temp.assert_true(
            (SELECT status = 'approved' AND reviewed_by = '${uid(2)}' AND reviewed_at IS NOT NULL
             FROM public.profiles WHERE id = '${uid(1)}'),
            'admin approval is recorded with reviewer'
        );
        RESET ROLE;
        ${asUser(1)}
        SELECT pg_temp.assert_true(public.is_approved() AND NOT public.is_admin(), 'approval takes effect without granting admin');
        COMMIT;
    `);

    sql(container, readSql('../../supabase/migrations/20261204000100_recipes.sql'));
    sql(container, readSql('../../supabase/migrations/20261204000200_recipe_ingredients.sql'));
    if (existsSync(recipeGrantsAlignment)) sql(container, readFileSync(recipeGrantsAlignment, 'utf8'));
    if (existsSync(recipeCreatorDescription)) sql(container, readFileSync(recipeCreatorDescription, 'utf8'));
    sql(container, `
        BEGIN;
        ${helpers}
        ${seedFlour}
        ${asUser(1)}
        SELECT ${save("'Baseline replay recipe'")} AS recipe_id \\gset
        SELECT pg_temp.assert_true(
            (SELECT title = 'Baseline replay recipe' AND created_by = '${uid(1)}'
             FROM public.recipes WHERE id = :'recipe_id'),
            'approved member can save and read a recipe after clean replay'
        );
        RESET ROLE;
        DELETE FROM auth.users WHERE id = '${uid(1)}';
        SELECT pg_temp.assert_true(
            NOT EXISTS (SELECT FROM public.profiles WHERE id = '${uid(1)}'),
            'Auth deletion cascades to the profile'
        );
        SELECT pg_temp.assert_true(
            (SELECT created_by IS NULL FROM public.recipes WHERE id = :'recipe_id'),
            'Auth deletion preserves the recipe and clears its creator'
        );
        ROLLBACK;
    `);
    assertRecipeServiceRoleGrants();
    assert.equal(sql(container, `
        SELECT col_description(attrelid, attnum)
        FROM pg_attribute
        WHERE attrelid = 'public.recipes'::regclass AND attname = 'created_by';
    `), 'Profile of the recipe creator. Deleting the profile clears this reference and preserves the recipe.');
});

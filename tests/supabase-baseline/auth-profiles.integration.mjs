import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { assertTestContainer, asUser, flourId, helpers, literal, save, saveMixed, seedFlour, selections, sql, uid } from '../recipes-db/support.mjs';

const container = process.env.BASELINE_TEST_CONTAINER;
const baseline = new URL('../../supabase/migrations/20261204000000_auth_profiles_baseline.sql', import.meta.url);
const recipeGrantsAlignment = new URL('../../supabase/migrations/20261207000000_align_recipe_api_grants.sql', import.meta.url);
const recipeCreatorDescription = new URL('../../supabase/migrations/20261208090000_describe_recipe_creator.sql', import.meta.url);
const scopedIngredients = new URL('../../supabase/migrations/20261208100000_scope_ingredients.sql', import.meta.url);
const catalogCleanup = new URL('../../supabase/migrations/20261208110000_remove_ingredient_catalog.sql', import.meta.url);
const characterLimits = new URL('../../supabase/migrations/20261209100000_count_text_limits_in_characters.sql', import.meta.url);
const recipeGroups = new URL('../../supabase/migrations/20261209140000_recipe_groups.sql', import.meta.url);
const defaultGroupsChange = new URL('../../supabase/migrations/20261210090000_change_default_recipe_groups.sql', import.meta.url);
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

test('upgrading shared ingredients preserves recipe order and copies independent values with defaults', () => {
    sql(container, `
        BEGIN;
        ${seedFlour}
        INSERT INTO public.ingredients(name) VALUES ('Яйцо'), ('Не используется');
        ${asUser(1)}
        SELECT ${saveMixed("'Legacy cake'", { ingredients: selections([{ name: 'Яйцо' }, { id: flourId }]) })};
        RESET ROLE;
        ${asUser(2)}
        SELECT ${save("'Legacy bread'")};
        COMMIT;
    `);
    if (existsSync(scopedIngredients)) sql(container, readFileSync(scopedIngredients, 'utf8'));

    sql(container, `
        BEGIN;
        ${helpers}
        ${asUser(2)}
        SELECT public.get_recipe(id)->'ingredients' AS cake FROM public.recipes WHERE title = 'Legacy cake' \\gset
        SELECT public.get_recipe(id)->'ingredients' AS bread FROM public.recipes WHERE title = 'Legacy bread' \\gset
        SELECT pg_temp.assert_true(:'cake'::jsonb->0->>'name' = 'Яйцо'
            AND :'cake'::jsonb->1->>'name' = 'Мука' AND jsonb_array_length(:'cake'::jsonb) = 2,
            'backfill preserves ingredient spelling and position');
        SELECT pg_temp.assert_true(:'bread'::jsonb->0->>'name' = 'Мука'
            AND :'bread'::jsonb->0->'quantity' = '1'::jsonb
            AND :'bread'::jsonb->0->>'unit' = 'ч' || chr(92) || 'л',
            'legacy recipe ingredient has separate numeric quantity and unit defaults');
        SELECT pg_temp.assert_true(:'cake'::jsonb->1->>'id' <> :'bread'::jsonb->0->>'id',
            'two recipes that shared a catalog ingredient now have independent identities');
        SELECT pg_temp.assert_true((SELECT count(*) FROM public.ingredients) = 0, 'existing browser lookup has no global suggestions');
        SELECT pg_temp.expect_state('SELECT * FROM public.recipe_ingredients', '42501');
        SELECT pg_temp.expect_state('DELETE FROM public.recipe_ingredients', '42501');
        SELECT pg_temp.expect_state('SELECT * FROM public.legacy_recipe_ingredient_catalog', '42501');
        SELECT pg_temp.expect_state(${literal(`SELECT public.rename_ingredient('${flourId}', 'Другое')`)}, '42501');
        SELECT pg_temp.expect_state(${literal(`SELECT public.delete_ingredient('${flourId}')`)}, '42501');
        RESET ROLE;
        SELECT pg_temp.assert_true((SELECT count(*) FROM public.legacy_recipe_ingredient_catalog) = 3,
            'migration retains old names, including unreferenced names, in the closed archive');
        SET LOCAL ROLE anon;
        SELECT pg_temp.expect_state('SELECT * FROM public.ingredients', '42501');
        ROLLBACK;
    `);
});

test('recipe saves keep independent names and values through edits, rejection and deletion', () => {
    const name = 'Картошка';
    const read = id => `public.get_recipe(:'${id}'::uuid)`;
    const edit = (recipe, ingredients) => saveMixed("'Updated bread'", { id: recipe, ingredients });
    const forged = edit('%L::uuid', "jsonb_build_array(jsonb_build_object('id', %L))");
    sql(container, `
        BEGIN;
        ${helpers}
        ${asUser(2)}
        SELECT ${saveMixed("'Potatoes'", { ingredients: selections([{ name, quantity: 2.5, unit: ' кг ' }]) })} AS admin_recipe \\gset
        SELECT ${read('admin_recipe')}->'ingredients'->0->>'id' AS admin_ingredient \\gset
        SELECT pg_temp.assert_true(${read('admin_recipe')}->'ingredients'->0 =
            jsonb_build_object('id', :'admin_ingredient', 'name', 'Картошка', 'quantity', 2.5, 'unit', 'кг'),
            'explicit quantity and unit are stored as separate values');
        RESET ROLE;
        ${asUser(1)}
        SELECT ${saveMixed("'Other potatoes'", { ingredients: selections([{ name: 'картошка' }]) })} AS member_recipe \\gset
        SELECT ${read('member_recipe')}->'ingredients'->0->>'id' AS member_ingredient \\gset
        SELECT pg_temp.assert_true(:'member_ingredient' <> :'admin_ingredient'
            AND ${read('member_recipe')}->'ingredients'->0->>'name' = 'картошка'
            AND ${read('member_recipe')}->'ingredients'->0->'quantity' = '1'::jsonb
            AND ${read('member_recipe')}->'ingredients'->0->>'unit' = 'ч' || chr(92) || 'л',
            'same ingredient name is independent across member and administrator recipes');
        SELECT ${saveMixed("'More potatoes'", { ingredients: selections([{ name: 'картошка' }]) })} AS second_member_recipe \\gset
        SELECT pg_temp.assert_true(${read('second_member_recipe')}->'ingredients'->0->>'id' <> :'member_ingredient',
            'same member can use the same name in another recipe');
        SELECT pg_temp.expect_state(format(${literal(`SELECT ${forged}`)}, :'member_recipe', :'admin_ingredient'), '23503');
        SELECT pg_temp.expect_state(format(${literal(`SELECT ${forged}`)}, :'admin_recipe', :'admin_ingredient'), '42501');
        SELECT ${read('member_recipe')} AS before_edit \\gset
        ${[
            [{ name, quantity: 0 }], [{ name, quantity: '2' }], [{ name, unit: '   ' }],
            [{ name }, { name: 'картошка' }]
        ].map(rows => `SELECT pg_temp.expect_state(format(${literal(`SELECT ${edit('%L::uuid', selections(rows))}`)}, :'member_recipe'), '22023');`).join('\n')}
        SELECT pg_temp.assert_true(${read('member_recipe')} = :'before_edit'::jsonb,
            'invalid edits preserve ingredients and all recipe data');
        RESET ROLE;
        ${asUser(2)}
        SELECT ${edit(":'admin_recipe'::uuid", "jsonb_build_array(jsonb_build_object('id', :'admin_ingredient'))")};
        SELECT pg_temp.assert_true(${read('admin_recipe')}->'ingredients'->0->'quantity' = '2.5'::jsonb
            AND ${read('admin_recipe')}->'ingredients'->0->>'unit' = 'кг', 'id-only edit preserves existing values');
        SELECT ${save("'Legacy client edit'", { id: ":'admin_recipe'::uuid", ingredients: "ARRAY[:'admin_ingredient'::uuid]" })};
        SELECT pg_temp.assert_true(${read('admin_recipe')}->>'title' = 'Legacy client edit'
            AND ${read('admin_recipe')}->'ingredients'->0->'quantity' = '2.5'::jsonb,
            'legacy save accepts a current recipe-scoped ID and preserves quantity');
        SELECT public.delete_recipe(:'admin_recipe');
        SELECT pg_temp.assert_true(${read('member_recipe')} = :'before_edit'::jsonb, 'deleting one recipe leaves the other intact');
        RESET ROLE;
        SELECT pg_temp.assert_true(NOT EXISTS (SELECT FROM public.recipe_ingredients WHERE id = :'admin_ingredient'),
            'ingredient rows are deleted together with their recipe');
        UPDATE public.profiles SET status = 'blocked' WHERE id = '${uid(1)}';
        ${asUser(1)}
        SELECT pg_temp.expect_state(format('SELECT public.get_recipe(%L::uuid)', :'member_recipe'), '42501');
        SELECT pg_temp.expect_state(${literal(`SELECT ${saveMixed()}`)}, '42501');
        ROLLBACK;
    `);
});

test('catalog cleanup removes legacy objects and preserves working recipe ingredients', () => {
    const existingRecipes = `
        BEGIN;
        ${asUser(2)}
        SELECT jsonb_agg(public.get_recipe(id) ORDER BY id) FROM public.recipes;
        ROLLBACK;
    `;
    const beforeCleanup = sql(container, existingRecipes);
    if (existsSync(catalogCleanup)) sql(container, readFileSync(catalogCleanup, 'utf8'));

    sql(container, `
        BEGIN;
        ${helpers}
        SELECT pg_temp.assert_true(to_regclass('public.ingredients') IS NULL
            AND to_regclass('public.legacy_recipe_ingredient_catalog') IS NULL
            AND to_regclass('public.legacy_recipe_ingredient_memberships') IS NULL,
            'obsolete ingredient relations are removed');
        SELECT pg_temp.assert_true(to_regprocedure('public.create_ingredient(text)') IS NULL
            AND to_regprocedure('public.rename_ingredient(uuid,text)') IS NULL
            AND to_regprocedure('public.delete_ingredient(uuid)') IS NULL,
            'obsolete ingredient procedures are removed');
        ${asUser(2)}
        SELECT ${saveMixed("'After cleanup'")} AS recipe_id \\gset
        SELECT public.get_recipe(:'recipe_id')->'ingredients'->0->>'id' AS ingredient_id \\gset
        SELECT ${saveMixed("'Edited after cleanup'", {
            id: ":'recipe_id'::uuid",
            ingredients: "jsonb_build_array(jsonb_build_object('id', :'ingredient_id'), jsonb_build_object('name', 'Мёд'))"
        })};
        SELECT pg_temp.assert_true(public.get_recipe(:'recipe_id')->'ingredients'->0->>'id' = :'ingredient_id'
            AND public.get_recipe(:'recipe_id')->'ingredients'->1->>'name' = 'Мёд',
            'recipe editor can add new names and keep existing ingredients after cleanup');
        ROLLBACK;
    `);
    assert.equal(sql(container, existingRecipes), beforeCleanup, 'all migrated recipes and their ingredient values are preserved');
});

test('text limits count characters and keep existing over-limit rows unchanged', () => {
    const legacyId = '30000000-0000-4000-8000-000000000001';
    const authoredId = '30000000-0000-4000-8000-000000000002';
    const legacy = `public.get_recipe('${legacyId}'::uuid)`;
    const read = `public.get_recipe(:'recipe_id'::uuid)`;
    const link = label => `jsonb_build_array(jsonb_build_object('url', 'https://example.test', 'label', ${label}))`;
    const ingredient = name => `jsonb_build_array(jsonb_build_object('name', ${name}, 'quantity', 1, 'unit', 'шт'))`;
    const legacyRow = `SELECT jsonb_build_object('title', title, 'description', description) || jsonb_build_object(
        'links', (SELECT jsonb_agg(label ORDER BY ordinal) FROM public.recipe_links WHERE recipe_id = '${legacyId}'),
        'ingredients', (SELECT jsonb_agg(name ORDER BY ordinal) FROM public.recipe_ingredients WHERE recipe_id = '${legacyId}'))
        FROM public.recipes WHERE id = '${legacyId}';`;
    // Rows valid under the byte limits but over the new character limits (Latin title and label of 60 characters).
    sql(container, `
        BEGIN;
        INSERT INTO public.recipes (id, title, description, created_by)
            VALUES ('${legacyId}', repeat('L', 60), repeat('Я', 150), '${uid(1)}');
        INSERT INTO public.recipe_category_memberships (recipe_id, category_id) VALUES ('${legacyId}', 'dessert');
        INSERT INTO public.recipe_ingredients (recipe_id, name, ordinal) VALUES ('${legacyId}', repeat('Я', 15), 0);
        INSERT INTO public.recipe_links (recipe_id, ordinal, url, label) VALUES ('${legacyId}', 0, 'https://example.test', repeat('l', 60));
        ${signup(14, 'limits_author@fcookbook.invalid')};
        INSERT INTO public.recipes (id, title, created_by) VALUES ('${authoredId}', repeat('L', 60), '${uid(14)}');
        INSERT INTO public.recipe_links (recipe_id, ordinal, url, label) VALUES ('${authoredId}', 0, 'https://example.test', repeat('l', 60));
        COMMIT;
    `);
    const beforeMigration = sql(container, legacyRow);
    try {
        if (existsSync(characterLimits)) sql(container, readFileSync(characterLimits, 'utf8'));
        assert.equal(sql(container, legacyRow), beforeMigration, 'the migration does not rewrite existing over-limit rows');

        // ON DELETE SET NULL writes a new row version of the author's recipe; the table check must not block it.
        sql(container, `
            BEGIN;
            ${helpers}
            DELETE FROM auth.users WHERE id = '${uid(14)}';
            SELECT pg_temp.assert_true((SELECT created_by IS NULL AND title = repeat('L', 60)
                    AND (SELECT label FROM public.recipe_links WHERE recipe_id = '${authoredId}') = repeat('l', 60)
                FROM public.recipes WHERE id = '${authoredId}'),
                'deleting the author of an over-limit recipe keeps the recipe and its text and clears the author');
            ROLLBACK;
        `);

        sql(container, `
            BEGIN;
            ${helpers}
            ${signup(10, 'limits_other@fcookbook.invalid')};
            ${signup(11, 'limits_pending@fcookbook.invalid')};
            ${signup(12, 'limits_rejected@fcookbook.invalid')};
            ${signup(13, 'limits_blocked@fcookbook.invalid')};
            UPDATE public.profiles SET status = 'approved' WHERE id = '${uid(10)}';
            UPDATE public.profiles SET status = 'rejected' WHERE id = '${uid(12)}';
            UPDATE public.profiles SET status = 'blocked' WHERE id = '${uid(13)}';
            ${asUser(1)}
            SELECT ${saveMixed("repeat('Я', 50)", {
                description: "repeat('Я', 1000)", ingredients: ingredient("repeat('Я', 30)"), links: link("repeat('Я', 30)")
            })} AS recipe_id \\gset
            SELECT pg_temp.assert_true(char_length(${read}->>'title') = 50 AND char_length(${read}->>'description') = 1000
                AND char_length(${read}->'ingredients'->0->>'name') = 30 AND char_length(${read}->'links'->0->>'label') = 30,
                'Cyrillic text at the character limits is saved although it exceeds the old byte limits');
            SELECT ${saveMixed("repeat('🍰', 50)", {
                id: ":'recipe_id'::uuid", ingredients: ingredient("repeat('🍰', 30)"), links: link("repeat('🍰', 30)")
            })};
            SELECT pg_temp.assert_true(char_length(${read}->>'title') = 50 AND char_length(${read}->'links'->0->>'label') = 30,
                'the database counts characters (code points), not bytes');
            SELECT ${read} AS before_invalid \\gset
            ${[
                ["repeat('Я', 51)", {}], ["repeat('a', 51)", {}], ["repeat('🍰', 51)", {}],
                ["'Пирог'", { description: "repeat('Я', 1001)" }],
                ["'Пирог'", { ingredients: ingredient("repeat('Я', 31)") }],
                ["'Пирог'", { ingredients: ingredient("repeat('a', 31)") }],
                ["'Пирог'", { links: link("repeat('Я', 31)") }],
                ["'Пирог'", { links: link("repeat('a', 31)") }]
            ].map(([title, extra]) => `SELECT pg_temp.expect_state(format(${literal(`SELECT ${saveMixed(title, { id: '%L::uuid', ...extra })}`)}, :'recipe_id'), '22023');`).join('\n')}
            SELECT pg_temp.assert_true(${read} = :'before_invalid'::jsonb, 'rejected edits leave the recipe unchanged');
            SELECT pg_temp.expect_state(${literal(`SELECT ${saveMixed("repeat('Я', 51)")}`)}, '22023');

            SELECT pg_temp.expect_state(${literal(`SELECT ${saveMixed("repeat('L', 60)", { id: `'${legacyId}'::uuid` })}`)}, '22023');
            SELECT pg_temp.expect_state(${literal(`SELECT ${saveMixed("'Пирог'", { id: `'${legacyId}'::uuid`, links: link("repeat('l', 60)") })}`)}, '22023');
            SELECT ${saveMixed("'Укороченный'", { id: `'${legacyId}'::uuid`, links: link("'Короткая подпись'") })};
            SELECT pg_temp.assert_true(${legacy}->>'title' = 'Укороченный' AND ${legacy}->'links'->0->>'label' = 'Короткая подпись',
                'the creator can edit an over-limit recipe once its text fits the new limits');
            RESET ROLE;

            SET LOCAL ROLE anon;
            SELECT pg_temp.expect_state(${literal(`SELECT ${saveMixed()}`)}, '42501');
            RESET ROLE;
            ${[11, 12, 13].map(user => `${asUser(user)} SELECT pg_temp.expect_state(${literal(`SELECT ${saveMixed()}`)}, '42501'); RESET ROLE;`).join('\n')}
            ${asUser(10)}
            SELECT pg_temp.expect_state(format(${literal(`SELECT ${saveMixed("'Чужой'", { id: '%L::uuid' })}`)}, :'recipe_id'), '42501');
            SELECT ${saveMixed("repeat('Я', 50)")} AS other_recipe \\gset
            RESET ROLE;
            ${asUser(2)}
            SELECT ${saveMixed("'Правка администратора'", { id: ":'recipe_id'::uuid" })};
            SELECT pg_temp.assert_true(${read}->>'title' = 'Правка администратора', 'an approved administrator edits any recipe');
            RESET ROLE;

            UPDATE public.recipes SET title = repeat('Я', 100) WHERE id = '${legacyId}';
            SELECT pg_temp.expect_state(${literal("UPDATE public.recipes SET title = repeat('Я', 101) WHERE id = '" + legacyId + "'")}, '23514');
            SELECT pg_temp.expect_state(${literal("UPDATE public.recipes SET title = repeat('L', 101) WHERE id = '" + legacyId + "'")}, '23514');
            SELECT pg_temp.expect_state(${literal("UPDATE public.recipes SET description = repeat('Я', 1001) WHERE id = '" + legacyId + "'")}, '23514');
            SELECT pg_temp.expect_state(${literal("UPDATE public.recipe_ingredients SET name = repeat('Я', 31) WHERE recipe_id = '" + legacyId + "'")}, '23514');
            SELECT pg_temp.expect_state(${literal("UPDATE public.recipes SET title = ' x' WHERE id = '" + legacyId + "'")}, '23514');
            SELECT pg_temp.expect_state(${literal("UPDATE public.recipe_ingredients SET name = '' WHERE recipe_id = '" + legacyId + "'")}, '23514');
            UPDATE public.recipes SET title = repeat('Я', 50), description = repeat('Я', 1000) WHERE id = '${legacyId}';
            UPDATE public.recipe_ingredients SET name = repeat('Я', 30) WHERE recipe_id = '${legacyId}';
            SELECT pg_temp.assert_true(NOT EXISTS (
                SELECT FROM pg_constraint WHERE conrelid IN ('public.recipes'::regclass, 'public.recipe_ingredients'::regclass)
                    AND pg_get_constraintdef(oid) LIKE '%octet_length%'), 'no byte-length table constraint remains');
            SELECT pg_temp.assert_true(position('octet_length' IN pg_get_functiondef(
                'public.save_recipe(uuid,text,text,text[],jsonb,jsonb)'::regprocedure)) = 0, 'save_recipe has no byte-length check');
            SELECT pg_temp.assert_true((SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""']
                FROM pg_proc p WHERE p.oid = 'public.save_recipe(uuid,text,text,text[],jsonb,jsonb)'::regprocedure),
                'save_recipe stays SECURITY DEFINER with an empty search_path');
            SELECT pg_temp.assert_true(has_function_privilege('authenticated', 'public.save_recipe(uuid,text,text,text[],jsonb,jsonb)', 'EXECUTE')
                AND NOT has_function_privilege('anon', 'public.save_recipe(uuid,text,text,text[],jsonb,jsonb)', 'EXECUTE')
                AND NOT has_function_privilege('service_role', 'public.save_recipe(uuid,text,text,text[],jsonb,jsonb)', 'EXECUTE'),
                'save_recipe execute grants are unchanged');
            SELECT pg_temp.assert_true(NOT EXISTS (
                SELECT FROM pg_constraint WHERE conrelid IN ('public.recipes'::regclass, 'public.recipe_ingredients'::regclass)
                    AND NOT convalidated), 'every recipe text constraint is validated');
            ROLLBACK;
        `);
    } finally {
        sql(container, `DELETE FROM public.recipes WHERE id IN ('${legacyId}', '${authoredId}');
            DELETE FROM auth.users WHERE id = '${uid(14)}';`);
    }
});

test('signup through Auth still succeeds and seeds the two default recipe groups (ADR 0014, issue #79)', () => {
    const defaults = "ARRAY['Любимые@0','Попробую@1']";
    const groupsOf = id => `(SELECT array_agg(name || '@' || position ORDER BY position)
        FROM public.recipe_groups WHERE owner_id = '${uid(id)}')`;
    if (existsSync(recipeGroups)) sql(container, readFileSync(recipeGroups, 'utf8'));
    if (existsSync(defaultGroupsChange)) sql(container, readFileSync(defaultGroupsChange, 'utf8'));
    sql(container, `
        BEGIN;
        ${helpers}
        SELECT pg_temp.assert_true(to_regclass('public.recipe_groups') IS NOT NULL, 'recipe groups exist after replay');
        SELECT pg_temp.assert_true(${groupsOf(1)} = ${defaults} AND ${groupsOf(2)} = ${defaults},
            'profiles from before the migration are backfilled with the defaults');
        ${signup(15, 'groups_member@fcookbook.invalid')};
        SELECT pg_temp.assert_true((SELECT username = 'groups_member' AND role = 'member' AND status = 'pending'
            FROM public.profiles WHERE id = '${uid(15)}'), 'signup still creates a pending member profile');
        SELECT pg_temp.assert_true(${groupsOf(15)} = ${defaults},
            'a new Auth user gets exactly the two default groups at positions 0..1');
        SELECT pg_temp.expect_state(${literal(signup(16, 'invalid@example.test'))}, 'P0001');
        SELECT pg_temp.assert_true(NOT EXISTS (SELECT FROM public.recipe_groups WHERE owner_id = '${uid(16)}'),
            'a rejected signup leaves no groups');
        ROLLBACK;
    `);
});

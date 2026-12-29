// Issue #173 (ADR 0014, amendment "group colours"): a stored colour 1-8 per group, chosen on create and changed by the
// owner, and the read of one group's recipes. Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal } from './support.mjs';

const container = process.env.RECIPE_GROUP_COLORS_TEST_CONTAINER;
const target = '20261227120000_recipe_group_colors.sql';
// Groups per user: 20 at the target migration, 100 since 20261228140000_recipe_groups_dialog (issue #164); the suite runs
// against the full chain.
const GROUP_LIMIT = 100;
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member;
// 7 blocked admin; 8 has no profile.
const MISSING = '99999999-0000-4000-8000-000000000000';
const recipe = n => `50001730-0000-4000-8000-${String(n).padStart(12, '0')}`;
const createTwo = 'public.create_recipe_group(text,integer)';
const setColor = 'public.set_recipe_group_color(uuid,integer)';

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
// The statement is a format() template filled with psql variables (%L placeholders); expected is 'SQLSTATE:message'.
const expectError = (template, variables, expected) => `SELECT pg_temp.assert_true(
    pg_temp.error_of(format(${[literal(template), ...variables.map(name => `:'${name}'`)].join(', ')})) = ${literal(expected)},
    ${literal(`${template} fails with ${expected}`)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regprocedure('${createTwo}') IS NULL OR to_regprocedure('${setColor}') IS NULL THEN
        RAISE EXCEPTION 'Recipe group colours missing: expected create_recipe_group(text, integer) and set_recipe_group_color';
    END IF;
END $$;`;
const errorOf = `CREATE FUNCTION pg_temp.error_of(statement text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE state text; message text;
BEGIN
    BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS state = RETURNED_SQLSTATE, message = MESSAGE_TEXT; END;
    RETURN coalesce(state || ':' || message, 'success');
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${errorOf} ${body} ROLLBACK;`);
/** psql variables g<user>_<position> with the ids of the user's default groups; run before switching roles. */
const groupIds = (...users) => `SELECT ${users.flatMap(user => [0, 1].map(position =>
    `(SELECT id FROM public.recipe_groups WHERE owner_id='${uid(user)}' AND position=${position}) AS g${user}_${position}`)).join(', ')} \\gset\n`;
const colorsOf = user => `(SELECT coalesce(array_agg(name || '=' || color ORDER BY position), ARRAY[]::text[])
    FROM public.recipe_groups WHERE owner_id = '${uid(user)}')`;
const invalidColor = '22003:Invalid group color';
const notFound = 'P0002:Recipe group not found';
const denied = '42501:Recipe group access denied';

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
    // Groups that exist before the migration: the defaults of every profile and one group created by user 1.
    sql(container, `BEGIN; ${asUser(1)} SELECT public.create_recipe_group('Супы'); COMMIT;`);
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
});

test('existing groups become yellow 7; the column is NOT NULL smallint, default 7, CHECK 1-8; new profiles are seeded in 7', () => {
    isolated(`
        ${check(`${colorsOf(1)} = ARRAY['Любимые=7', 'Попробую=7', 'Супы=7'] AND ${colorsOf(2)} = ARRAY['Любимые=7', 'Попробую=7']`,
            'existing groups and defaults are 7')}
        ${check(`(SELECT format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull || '|' || pg_get_expr(d.adbin, d.adrelid)
            FROM pg_attribute a JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
            WHERE a.attrelid = 'public.recipe_groups'::regclass AND a.attname = 'color') = 'smallint|true|7'`,
            'recipe_groups.color is smallint NOT NULL DEFAULT 7')}
        INSERT INTO auth.users(id) VALUES ('${uid(11)}');
        INSERT INTO public.profiles(id, username) VALUES ('${uid(11)}', 'late_eleven');
        ${check(`${colorsOf(11)} = ARRAY['Любимые=7', 'Попробую=7']`, 'a new profile gets both defaults in 7')}
        ${[0, 9, -1].map(color => expectError(`INSERT INTO public.recipe_groups(owner_id, name, position, color) VALUES ('${uid(1)}', 'Цвет ${color}', 50, ${color})`,
            [], '23514:new row for relation "recipe_groups" violates check constraint "recipe_groups_color_check"')).join('\n')}
        ${expectError(`INSERT INTO public.recipe_groups(owner_id, name, position, color) VALUES ('${uid(1)}', 'Без цвета', 50, NULL)`,
            [], '23502:null value in column "color" of relation "recipe_groups" violates not-null constraint')}
        INSERT INTO public.recipe_groups(owner_id, name, position, color) VALUES ('${uid(1)}', 'Один', 51, 1), ('${uid(1)}', 'Восемь', 52, 8);
        ${check(`(SELECT array_agg(color ORDER BY position) FROM public.recipe_groups WHERE position > 50) = ARRAY[1, 8]::smallint[]`,
            'colours 1 and 8 are stored')}`);
});

test('the new RPCs are SECURITY DEFINER functions executable only by authenticated; the table stays read-only', () => {
    isolated(`
        ${[createTwo, setColor].map(fn => check(`
            has_function_privilege('authenticated', '${fn}', 'EXECUTE') AND NOT has_function_privilege('anon', '${fn}', 'EXECUTE')
            AND NOT has_function_privilege('service_role', '${fn}', 'EXECUTE')
            AND NOT EXISTS (SELECT FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid = '${fn}'::regprocedure)) WHERE grantee = 0)
            AND (SELECT prosecdef AND proconfig = ARRAY['search_path=""'] FROM pg_proc WHERE oid = '${fn}'::regprocedure)`,
            `${fn} is a SECURITY DEFINER function executable only by authenticated`)).join('\n')}
        ${check(`NOT has_table_privilege('authenticated', 'public.recipe_groups', 'INSERT,UPDATE,DELETE,TRUNCATE')`,
            'recipe_groups has no direct write grants')}
        ${groupIds(1)}
        ${asUser(1)}
        ${expectError('UPDATE public.recipe_groups SET color = 1 WHERE id = %L', ['g1_0'], '42501:permission denied for table recipe_groups')}`);
});

test('create: the colour is stored and returned; the old one-argument call still works and gives 7', () => {
    isolated(`${asUser(1)}
        SELECT public.create_recipe_group('  Красная ', 1) AS red \\gset
        ${check(`:'red'::jsonb = jsonb_build_object('id', (SELECT id FROM public.recipe_groups WHERE name = 'Красная'),
            'name', 'Красная', 'color', 1)`, 'the result has exactly id, trimmed name and colour')}
        SELECT public.create_recipe_group('Синяя', 8);
        ${check(`(public.create_recipe_group('Старая') - 'id') = '{"name": "Старая", "color": 7}'::jsonb`,
            'the one-argument call returns the default colour')}
        ${check(`${colorsOf(1)} = ARRAY['Любимые=7', 'Попробую=7', 'Супы=7', 'Красная=1', 'Синяя=8', 'Старая=7']`,
            'colours are stored after the last group')}`);
});

test('create: an invalid colour is rejected with its own error; the name and limit rules are unchanged', () => {
    isolated(`${asUser(1)}
        ${['0', '9', '-1', 'NULL'].map(color => expectError(`SELECT public.create_recipe_group('Новая', ${color})`, [], invalidColor)).join('\n')}
        ${expectError("SELECT public.create_recipe_group('   ', 3)", [], '22023:Invalid group name')}
        ${expectError("SELECT public.create_recipe_group(' супы ', 3)", [], '23505:Recipe group name already exists')}
        SELECT public.create_recipe_group('Группа ' || n, 2) FROM generate_series(1, ${GROUP_LIMIT - 3}) n;
        ${expectError("SELECT public.create_recipe_group('Лишняя', 2)", [], '54000:Recipe group limit reached')}
        ${check(`(SELECT count(*) FROM public.recipe_groups WHERE owner_id = '${uid(1)}') = ${GROUP_LIMIT}
            AND NOT EXISTS (SELECT FROM public.recipe_groups WHERE name = 'Новая')`, 'failed creates leave nothing behind')}`);
});

test('set colour: only the approved owner; invalid colour, foreign and unknown groups are rejected; nothing else changes', () => {
    const others = [4, 5, 6, 7, 8];
    isolated(`${groupIds(1, 2, 6)}
        SELECT md5(string_agg(concat_ws('|', id, owner_id, name, position, created_at), ',' ORDER BY id)) AS rest
            FROM public.recipe_groups \\gset
        ${asUser(1)}
        ${check(`(SELECT prorettype = 'void'::regtype FROM pg_proc WHERE oid = '${setColor}'::regprocedure)`, 'the result is void')}
        SELECT public.set_recipe_group_color(:'g1_0', 1);
        SELECT public.set_recipe_group_color(:'g1_1', 8);
        ${check(`${colorsOf(1)} = ARRAY['Любимые=1', 'Попробую=8', 'Супы=7']`, 'colours 1 and 8 are stored')}
        SELECT public.set_recipe_group_color(:'g1_1', 8);
        ${check(`${colorsOf(1)}[2] = 'Попробую=8'`, 'setting the current colour again succeeds')}
        ${['0', '9', 'NULL'].map(color => expectError(`SELECT public.set_recipe_group_color(%L, ${color})`, ['g1_0'], invalidColor)).join('\n')}
        ${expectError('SELECT public.set_recipe_group_color(%L, 3)', ['g2_0'], notFound)}
        ${expectError(`SELECT public.set_recipe_group_color('${MISSING}', 3)`, [], notFound)}
        ${expectError('SELECT public.set_recipe_group_color(NULL, 3)', [], notFound)}
        RESET ROLE; ${asUser(3)}
        ${expectError('SELECT public.set_recipe_group_color(%L, 3)', ['g1_0'], notFound)}
        RESET ROLE;
        ${others.map(user => `${asUser(user)} ${expectError('SELECT public.set_recipe_group_color(%L, 3)', ['g6_0'], denied)} RESET ROLE;`).join('\n')}
        ${anonymous}
        ${expectError(`SELECT public.set_recipe_group_color('${MISSING}', 3)`, [], '42501:permission denied for function set_recipe_group_color')}
        ${expectError("SELECT public.create_recipe_group('Аноним', 3)", [], '42501:permission denied for function create_recipe_group')}
        RESET ROLE;
        ${others.map(user => `${asUser(user)} ${expectError("SELECT public.create_recipe_group('Чужая', 3)", [], denied)} RESET ROLE;`).join('\n')}
        ${check(`${colorsOf(1)} = ARRAY['Любимые=1', 'Попробую=8', 'Супы=7'] AND ${colorsOf(2)} = ARRAY['Любимые=7', 'Попробую=7']
            AND ${colorsOf(6)} = ARRAY['Любимые=7', 'Попробую=7']`, 'failed changes leave every colour as it was')}
        ${check(`(SELECT md5(string_agg(concat_ws('|', id, owner_id, name, position, created_at), ',' ORDER BY id))
            FROM public.recipe_groups) = :'rest'`, 'only the colour column changed')}`);
});

test('reads: the owner sees the colour and the readable recipes of the own group; nobody else sees the group or its contents', () => {
    // Memberships are inserted directly: one group may later hold other users' recipes (#155), which save_recipe
    // does not allow yet. Recipe 1 is user 1's hidden, 2 user 2's published, 3 user 2's hidden.
    const groupRecipes = `(SELECT coalesce(array_agg(r.id ORDER BY r.created_at DESC, r.id), ARRAY[]::uuid[]) FROM public.recipes r
        JOIN public.recipe_group_memberships m ON m.recipe_id = r.id WHERE m.group_id = :'g1_0')`;
    const nothing = label => check(`NOT EXISTS (SELECT FROM public.recipe_groups WHERE id = :'g1_0') AND ${groupRecipes} = ARRAY[]::uuid[]`,
        `${label} sees neither the group nor its recipes`);
    isolated(`${groupIds(1)}
        INSERT INTO public.recipes(id, title, description, created_by, is_published, created_at) VALUES
            ('${recipe(1)}', 'Своя скрытая', '', '${uid(1)}', false, now() - interval '3 hours'),
            ('${recipe(2)}', 'Чужая опубликованная', '', '${uid(2)}', true, now() - interval '1 hour'),
            ('${recipe(3)}', 'Чужая скрытая', '', '${uid(2)}', false, now() - interval '2 hours');
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id) SELECT :'g1_0', id FROM public.recipes
            WHERE id IN ('${recipe(1)}', '${recipe(2)}', '${recipe(3)}');
        UPDATE public.recipe_groups SET color = 4 WHERE id = :'g1_0';
        ${asUser(1)}
        ${check(`(SELECT name || '=' || color FROM public.recipe_groups WHERE id = :'g1_0') = 'Любимые=4'`, 'the owner reads the colour')}
        ${check(`${groupRecipes} = ARRAY['${recipe(2)}', '${recipe(1)}']::uuid[]`,
            'the owner reads the own hidden and the foreign published recipe, newest first, not the foreign hidden one')}
        RESET ROLE;
        ${[[2, 'another member'], [3, 'an approved admin'], [4, 'a pending user'], [5, 'a rejected user'], [6, 'a blocked member']]
            .map(([user, label]) => `${asUser(user)} ${nothing(label)} RESET ROLE;`).join('\n')}
        UPDATE public.profiles SET status = 'blocked' WHERE id = '${uid(1)}';
        ${asUser(1)} ${nothing('the blocked owner')} RESET ROLE;
        ${anonymous}
        ${expectError('SELECT id FROM public.recipe_groups', [], '42501:permission denied for table recipe_groups')}
        RESET ROLE;`);
});

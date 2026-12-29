// ADR 0014 / issue #49: personal recipe groups. Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal, selections } from './support.mjs';

const container = process.env.RECIPE_GROUPS_TEST_CONTAINER;
const target = '20261209140000_recipe_groups.sql';
const unitRewrite = '20261229120000_wizard_units.sql';
const dropSaveRecipe = '20261229130000_drop_save_recipe.sql'; // #197: this suite covers save_recipe, which it drops.
// Issue #79: the defaults change from four groups to two, and every group is emptied.
const defaultsChange = '20261210090000_change_default_recipe_groups.sql';
// legacy.sql stands in for the Auth/profile baseline; every other migration replays in release order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
const defaults = ['Любимые', 'Попробую'];
const oldDefaults = ['На неделю', 'Любимые', 'Для гостей', 'Попробовать'];
// legacy.sql accounts (exist before the migration): 1, 2 approved members; 3 approved admin; 4 pending;
// 5 rejected; 6 blocked member; 7 blocked admin; 8 has no profile. Created after the migration: 9, 10.
const lateAccounts = [[9, 'member', 'approved'], [10, 'member', 'pending']];
const preMigrationTitle = 'Рецепт до групп';
// Captured before the defaults change: "owner=id" of every "Любимые" group, and a digest of all recipe data.
// Recipe rows are digested by their pre-#79 columns, because later migrations (ADR 0015) add columns to recipes.
const favouritesOf = owners => `SELECT string_agg(owner_id || '=' || id, ',' ORDER BY owner_id) FROM public.recipe_groups
    WHERE name = 'Любимые'${owners ? ` AND position = 0 AND owner_id = ANY(ARRAY[${owners.map(literal).join(',')}]::uuid[])` : ''};`;
const recipeDigest = `SELECT md5(string_agg(row, ';' ORDER BY row)) FROM (
    SELECT (r.id, r.title, r.description, r.created_by, r.created_at, r.updated_at)::text FROM public.recipes r UNION ALL SELECT (i.id, i.recipe_id, i.name, i.quantity, i.unit, i.ordinal)::text FROM public.recipe_ingredients i
    UNION ALL SELECT m::text FROM public.recipe_category_memberships m UNION ALL SELECT l::text FROM public.recipe_links l) AS data(row);`;
const beforeChange = {};

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
// Like expectState, but the statement is a format() template filled with psql variables (%L placeholders).
const expectStateWith = (template, variables, state) =>
    `SELECT pg_temp.expect_state(format(${[literal(template), ...variables.map(name => `:'${name}'`)].join(', ')}), ${literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regclass('public.recipe_groups') IS NULL
        OR to_regclass('public.recipe_group_memberships') IS NULL
        OR to_regprocedure('public.can_edit_recipe_group(uuid)') IS NULL
        OR to_regprocedure('public.save_recipe(uuid,text,text,text[],jsonb,jsonb,uuid[])') IS NULL THEN
        RAISE EXCEPTION 'Recipe groups missing: expected group tables, can_edit_recipe_group and save_recipe with p_group_ids';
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
const ids = (...names) => names.length ? `ARRAY[${names.map(name => `:'${name}'::uuid`).join(',')}]` : 'ARRAY[]::uuid[]';
const recipeArgs = (extra = {}) => `p_recipe_id => ${extra.id ?? 'NULL'}, p_title => ${extra.title ?? "'Пирог'"}, p_description => '',
        p_category_ids => ARRAY['dessert']::text[], p_ingredients => ${selections([{ name: 'Мука', quantity: 1, unit: 'шт' }])},
        p_links => '[]'::jsonb`;
const saveWithGroups = (groups, extra = {}) => `public.save_recipe(${recipeArgs(extra)}, p_group_ids => ${groups})`;
const saveWithoutGroups = (extra = {}) => `public.save_recipe(${recipeArgs(extra)})`;
const read = (variable = 'recipe_id') => `public.get_recipe(:'${variable}'::uuid)`;
const groupsOf = (variable = 'recipe_id') => `(${read(variable)}->'groups')`;
const expectedGroups = (user, positions) => positions.length
    ? `jsonb_build_array(${positions.map(position =>
        `jsonb_build_object('id', :'g${user}_${position}', 'name', ${literal(defaults[position])})`).join(', ')})`
    : `'[]'::jsonb`;
const membershipCount = (variable = 'recipe_id') =>
    `(SELECT count(*) FROM public.recipe_group_memberships WHERE recipe_id = :'${variable}'::uuid)`;
const defaultsArray = `ARRAY[${defaults.map(literal).join(',')}]::text[]`;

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
    // A recipe that exists before the groups release.
    sql(container, `BEGIN; ${asUser(1)} SELECT ${saveWithoutGroups({ title: literal(preMigrationTitle) })}; COMMIT;`);
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target && name < defaultsChange)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    // State before the defaults change (issue #79): members 1, 2 and administrator 3 put the recipe into every
    // group they own; member 2 has lost "Любимые" (its memberships went with it).
    sql(container, `BEGIN;
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id, added_by)
            SELECT g.id, r.id, g.owner_id FROM public.recipe_groups g CROSS JOIN public.recipes r
            WHERE g.owner_id IN ('${uid(1)}', '${uid(2)}', '${uid(3)}');
        DELETE FROM public.recipe_groups WHERE owner_id = '${uid(2)}' AND name = 'Любимые';
        COMMIT;`);
    beforeChange.groups = sql(container, `SELECT string_agg(owner_id || ':' || name || '@' || position, ',' ORDER BY owner_id, position)
        FROM public.recipe_groups WHERE owner_id IN ('${uid(1)}', '${uid(2)}');`);
    beforeChange.memberships = Number(sql(container, 'SELECT count(*) FROM public.recipe_group_memberships;'));
    beforeChange.favourites = sql(container, favouritesOf());
    beforeChange.favouriteOwners = beforeChange.favourites.split(',').map(pair => pair.split('=')[0]);
    beforeChange.recipes = sql(container, recipeDigest);
    // The digest after the defaults change is taken before the approved unit rewrite (issue #195) changes stored units.
    for (const name of migrations.filter(name => name >= defaultsChange && name < unitRewrite)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    beforeChange.recipesAfter = sql(container, recipeDigest);
    for (const name of migrations.filter(name => name >= unitRewrite && name < dropSaveRecipe)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `BEGIN;
        INSERT INTO auth.users(id) VALUES ${lateAccounts.map(([n]) => `('${uid(n)}')`).join(',')};
        INSERT INTO public.profiles(id,username,role,status) VALUES ${lateAccounts.map(([n, role, status]) =>
            `('${uid(n)}','late_${n}','${role}','${status}')`).join(',')};
        COMMIT;`);
});

test('every existing and new profile owns exactly the two default groups in order, and seeding is idempotent', () => {
    const ownsDefaults = user => `(SELECT array_agg(name ORDER BY position) = ${defaultsArray}
        AND array_agg(position ORDER BY position) = ARRAY[0,1] FROM public.recipe_groups WHERE owner_id='${uid(user)}')`;
    isolated(`
        ${check(`NOT EXISTS (SELECT FROM public.profiles p WHERE (SELECT array_agg(g.name ORDER BY g.position)
            FROM public.recipe_groups g WHERE g.owner_id = p.id) IS DISTINCT FROM ${defaultsArray})`, 'backfill and trigger seeded every profile')}
        ${check('(SELECT count(*) FROM public.recipe_groups) = 2 * (SELECT count(*) FROM public.profiles)', 'exactly two groups per profile')}
        ${check('(SELECT count(*) FROM public.profiles) = 9', 'seven existing and two new profiles')}
        ${[1, 2, 3, 4, 5, 6, 7, 9, 10].map(user => check(ownsDefaults(user), `profile ${user} owns the defaults at positions 0..1`)).join('\n')}
        ${check(`NOT EXISTS (SELECT FROM public.recipe_groups WHERE owner_id='${uid(8)}')`, 'an Auth user without a profile owns no groups')}
        INSERT INTO auth.users(id) VALUES ('${uid(11)}');
        INSERT INTO public.profiles(id, username) VALUES ('${uid(11)}', 'late_eleven');
        ${check(ownsDefaults(11), 'a pending profile created later is seeded by the trigger')}
        SELECT public.create_default_recipe_groups('${uid(1)}');
        ${check(ownsDefaults(1), 'seeding again adds nothing')}
        UPDATE public.recipe_groups SET name = 'ЛЮБИМЫЕ', position = 7 WHERE owner_id = '${uid(2)}' AND position = 0;
        SELECT public.create_default_recipe_groups('${uid(2)}');
        ${check(`(SELECT array_agg(name || '@' || position ORDER BY position) FROM public.recipe_groups WHERE owner_id='${uid(2)}')
            = ARRAY['Попробую@1','ЛЮБИМЫЕ@7']`, 'a case-folded name conflict is skipped, not duplicated')}`);
});

test('the defaults change empties every group, keeps each "Любимые" row and leaves recipes untouched (issue #79)', () => {
    assert.equal(beforeChange.groups, [1, 2].flatMap(user => oldDefaults.map((name, position) => [user, name, position])
        .filter(([owner, name]) => !(owner === 2 && name === 'Любимые'))
        .map(([owner, name, position]) => `${uid(owner)}:${name}@${position}`)).join(','), 'fixture holds the old defaults');
    assert.equal(beforeChange.memberships, 11, 'fixture grouped the recipe for three owners');
    assert.ok(!beforeChange.favouriteOwners.includes(uid(2)), 'fixture member 2 has no "Любимые"');
    assert.equal(sql(container, 'SELECT count(*) FROM public.recipe_group_memberships;'), '0', 'every membership is removed');
    assert.equal(sql(container, favouritesOf(beforeChange.favouriteOwners)), beforeChange.favourites,
        'every "Любимые" keeps its id and moves to position 0');
    assert.equal(beforeChange.recipesAfter, beforeChange.recipes, 'recipes and their contents are untouched');
    assert.equal(sql(container, `SELECT count(*) FROM public.recipe_groups WHERE name IN (${oldDefaults.map(literal).join(',')})
        AND name <> 'Любимые';`), '0', 'the retired default groups are deleted');
    assert.equal(sql(container, `SELECT string_agg(name || '@' || position, ',' ORDER BY position) FROM public.recipe_groups
        WHERE owner_id = '${uid(2)}';`), 'Любимые@0,Попробую@1', 'a profile without "Любимые" gets both groups');
});

test('group rows enforce trimmed 1-50 character names unique per owner and unique non-negative positions', () => {
    const insert = (user, name, position) => `INSERT INTO public.recipe_groups(owner_id, name, position) VALUES ('${uid(user)}', ${name}, ${position})`;
    isolated(`
        ${insert(1, "repeat('Я', 50)", 10)}; ${insert(1, "repeat('🍰', 50)", 11)}; ${insert(1, "'A'", 12)};
        ${insert(2, "'A'", 12)};
        ${check(`(SELECT count(*) FROM public.recipe_groups WHERE owner_id='${uid(1)}') = 5`, 'boundary names accepted')}
        ${expectState(insert(1, "repeat('Я', 51)", 20), '23514')}
        ${expectState(insert(1, "repeat('a', 51)", 20), '23514')}
        ${expectState(insert(1, "''", 20), '23514')}
        ${expectState(insert(1, "' x'", 20), '23514')}
        ${expectState(insert(1, "'x '", 20), '23514')}
        ${expectState(insert(1, 'NULL', 20), '23502')}
        ${expectState(insert(1, "'любимые'", 20), '23505')}
        ${expectState(insert(1, "'a'", 20), '23505')}
        ${expectState(insert(1, "'Новая'", 0), '23505')}
        ${expectState(insert(1, "'Новая'", -1), '23514')}
        ${expectState(`INSERT INTO public.recipe_groups(owner_id, name, position) VALUES ('${uid(8)}', 'Без профиля', 0)`, '23503')}`);
});

test('approved users read only their own groups and memberships; nobody writes the tables directly', () => {
    const tables = ['recipe_groups', 'recipe_group_memberships'];
    const denied = [[4, 'pending'], [5, 'rejected'], [6, 'blocked'], [7, 'blocked admin'], [8, 'missing profile']];
    isolated(`${groupIds(1, 2, 3, 6)}
        ${asUser(1)} SELECT ${saveWithGroups(ids('g1_0', 'g1_1'))} AS recipe_id \\gset
        RESET ROLE; ${asUser(2)} SELECT ${saveWithGroups(ids('g2_0'))} AS other_recipe \\gset
        RESET ROLE; ${asUser(1)}
        ${check(`(SELECT array_agg(name ORDER BY position) FROM public.recipe_groups) = ${defaultsArray}`, 'member reads exactly their own two groups')}
        ${check(`(SELECT count(*) FROM public.recipe_group_memberships) = 2 AND NOT EXISTS (SELECT FROM public.recipe_group_memberships WHERE recipe_id = :'other_recipe')`, 'member reads only memberships of their own groups')}
        ${check(`public.can_edit_recipe_group(:'g1_0') AND NOT public.can_edit_recipe_group(:'g2_0') AND NOT public.can_edit_recipe_group(NULL)
            AND NOT public.can_edit_recipe_group('99999999-0000-4000-8000-000000000000')`, 'helper allows only own groups')}
        ${expectState(`INSERT INTO public.recipe_groups(owner_id, name, position) VALUES ('${uid(1)}', 'Своя', 9)`, '42501')}
        ${expectState("UPDATE public.recipe_groups SET name = 'Другое'", '42501')}
        ${expectState('DELETE FROM public.recipe_groups', '42501')}
        ${expectStateWith('INSERT INTO public.recipe_group_memberships(group_id, recipe_id) VALUES (%L, %L)', ['g1_1', 'recipe_id'], '42501')}
        ${expectState('UPDATE public.recipe_group_memberships SET added_by = NULL', '42501')}
        ${expectState('DELETE FROM public.recipe_group_memberships', '42501')}
        RESET ROLE; ${asUser(3)}
        ${check(`(SELECT array_agg(id ORDER BY position) FROM public.recipe_groups) = ARRAY[:'g3_0', :'g3_1']::uuid[]`, 'administrator reads only own groups')}
        ${check('(SELECT count(*) FROM public.recipe_group_memberships) = 0', 'administrator reads no memberships of others')}
        ${check(`NOT public.can_edit_recipe_group(:'g1_0')`, 'administrator cannot edit others groups')}
        RESET ROLE;
        ${denied.map(([user, label]) => `${asUser(user)}
            ${check(`(SELECT count(*) FROM public.recipe_groups) = 0 AND (SELECT count(*) FROM public.recipe_group_memberships) = 0`, `${label} reads no groups`)}
            ${check(`NOT public.can_edit_recipe_group(:'g6_0')`, `${label} cannot edit even an own group`)}
            ${expectStateWith(`SELECT ${saveWithGroups('ARRAY[%L::uuid]')}`, ['g6_0'], '42501')}
            ${expectState(`SELECT ${saveWithGroups('NULL')}`, '42501')}
            RESET ROLE;`).join('\n')}
        ${anonymous}
        ${tables.map(table => expectState(`SELECT * FROM public.${table}`, '42501')).join('\n')}
        ${expectStateWith('SELECT public.can_edit_recipe_group(%L)', ['g1_0'], '42501')}
        ${expectState(`SELECT ${saveWithGroups('NULL')}`, '42501')}
        RESET ROLE;
        UPDATE public.profiles SET status = 'blocked' WHERE id = '${uid(1)}';
        ${asUser(1)}
        ${check(`NOT public.can_edit_recipe_group(:'g1_0') AND (SELECT count(*) FROM public.recipe_groups) = 0`, 'revoked approval removes group access at once')}
        RESET ROLE;
        ${tables.map(table => check(`has_table_privilege('authenticated', 'public.${table}', 'SELECT')
            AND NOT has_table_privilege('authenticated', 'public.${table}', 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
            AND NOT has_table_privilege('anon', 'public.${table}', 'SELECT,INSERT,UPDATE,DELETE')
            AND NOT has_table_privilege('service_role', 'public.${table}', 'SELECT,INSERT,UPDATE,DELETE')`, `${table} grants are minimal`)).join('\n')}
        ${tables.map(table => check(`(SELECT relrowsecurity FROM pg_class WHERE oid = 'public.${table}'::regclass)`, `${table} has RLS enabled`)).join('\n')}
        ${['public.can_edit_recipe_group(uuid)', 'public.save_recipe(uuid,text,text,text[],jsonb,jsonb,uuid[])'].map(fn => check(`
            has_function_privilege('authenticated', '${fn}', 'EXECUTE') AND NOT has_function_privilege('anon', '${fn}', 'EXECUTE')
            AND NOT has_function_privilege('service_role', '${fn}', 'EXECUTE')
            AND NOT EXISTS (SELECT FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid = '${fn}'::regprocedure)) WHERE grantee = 0)
            AND (SELECT prosecdef AND proconfig = ARRAY['search_path=""'] FROM pg_proc WHERE oid = '${fn}'::regprocedure)`,
            `${fn} is a SECURITY DEFINER function executable only by authenticated`)).join('\n')}
        ${check(`NOT has_function_privilege('authenticated', 'public.create_default_recipe_groups(uuid)', 'EXECUTE')
            AND NOT has_function_privilege('anon', 'public.create_default_recipe_groups(uuid)', 'EXECUTE')
            AND NOT has_function_privilege('service_role', 'public.create_default_recipe_groups(uuid)', 'EXECUTE')
            AND NOT EXISTS (SELECT FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid = 'public.create_default_recipe_groups(uuid)'::regprocedure))
                WHERE grantee = 0)
            AND (SELECT NOT prosecdef AND proconfig = ARRAY['search_path=""'] FROM pg_proc
                WHERE oid = 'public.create_default_recipe_groups(uuid)'::regprocedure)`, 'seeding is not callable through the API')}`);
});

test('the creator sets, reorders, replaces, keeps and clears groups atomically with the save', () => {
    isolated(`${groupIds(1)} ${asUser(1)}
        SELECT ${saveWithGroups('NULL')} AS plain \\gset
        ${check(`${groupsOf('plain')} = '[]'::jsonb AND ${membershipCount('plain')} = 0`, 'a new recipe saved with NULL has no groups')}
        SELECT ${saveWithGroups(ids('g1_1', 'g1_0'))} AS recipe_id \\gset
        ${check(`${groupsOf()} = ${expectedGroups(1, [0, 1])}`, 'groups are returned by position, not by input order')}
        RESET ROLE;
        ${check(`(SELECT bool_and(added_by = '${uid(1)}') FROM public.recipe_group_memberships WHERE recipe_id = :'recipe_id')`, 'added_by is the caller')}
        UPDATE public.recipe_group_memberships SET added_at = '2000-01-01T00:00:00Z' WHERE recipe_id = :'recipe_id';
        ${asUser(1)}
        SELECT ${saveWithGroups(ids('g1_0'), { id: ":'recipe_id'::uuid" })};
        ${check(`${groupsOf()} = ${expectedGroups(1, [0])}`, 'replacement removes unlisted groups')}
        SELECT ${saveWithGroups(ids('g1_1', 'g1_0'), { id: ":'recipe_id'::uuid" })};
        ${check(`${groupsOf()} = ${expectedGroups(1, [0, 1])}`, 'replacement adds new groups')}
        ${check(`(SELECT added_at FROM public.recipe_group_memberships WHERE recipe_id = :'recipe_id' AND group_id = :'g1_0') = '2000-01-01T00:00:00Z'
            AND (SELECT added_at FROM public.recipe_group_memberships WHERE recipe_id = :'recipe_id' AND group_id = :'g1_1') > '2000-01-01T00:00:00Z'`,
            'a kept membership keeps its added_at')}
        SELECT ${saveWithGroups('NULL', { id: ":'recipe_id'::uuid", title: "'Без смены групп'" })};
        ${check(`${read()}->>'title' = 'Без смены групп' AND ${groupsOf()} = ${expectedGroups(1, [0, 1])}`, 'NULL saves the recipe and leaves groups')}
        SELECT ${saveWithoutGroups({ id: ":'recipe_id'::uuid", title: "'Старый клиент'" })};
        ${check(`${read()}->>'title' = 'Старый клиент' AND ${groupsOf()} = ${expectedGroups(1, [0, 1])}`, 'the previous six-argument save keeps groups')}
        SELECT ${read()}->'ingredients'->0->>'id' AS ingredient_id \\gset
        SELECT public.save_recipe(:'recipe_id'::uuid, 'Совсем старый клиент', '', ARRAY['dessert'], ARRAY[:'ingredient_id'::uuid], '[]'::jsonb);
        ${check(`${read()}->>'title' = 'Совсем старый клиент' AND ${groupsOf()} = ${expectedGroups(1, [0, 1])}`, 'the uuid[] save keeps groups')}
        SELECT ${saveWithGroups(ids(), { id: ":'recipe_id'::uuid" })};
        ${check(`${groupsOf()} = '[]'::jsonb AND ${membershipCount()} = 0`, 'an empty list clears the groups')}
        SELECT ${saveWithGroups(ids('g1_0', 'g1_1'), { id: ":'recipe_id'::uuid" })};
        ${check(`${groupsOf()} = ${expectedGroups(1, [0, 1])}`, 'a recipe can be in all groups')}
        ${expectStateWith(`SELECT ${saveWithGroups('ARRAY[%L::uuid]', { id: '%L::uuid', title: "''" })}`, ['recipe_id', 'g1_0'], '22023')}
        ${check(`${groupsOf()} = ${expectedGroups(1, [0, 1])}`, 'a rejected recipe save does not change groups')}`);
});

test('administrators get no group rights over another member recipe; NULL edits keep the author groups', () => {
    isolated(`${groupIds(1, 3)} ${asUser(1)}
        SELECT ${saveWithGroups(ids('g1_1'))} AS recipe_id \\gset
        RESET ROLE; ${asUser(3)}
        ${check(`${groupsOf()} = '[]'::jsonb`, 'administrator sees none of the author groups')}
        ${expectStateWith(`SELECT ${saveWithGroups('ARRAY[%L::uuid]', { id: '%L::uuid', title: "'Захват'" })}`, ['recipe_id', 'g3_0'], '42501')}
        ${expectStateWith(`SELECT ${saveWithGroups('ARRAY[]::uuid[]', { id: '%L::uuid' })}`, ['recipe_id'], '42501')}
        ${check(`${read()}->>'title' = 'Пирог'`, 'a denied save changes nothing')}
        SELECT ${saveWithGroups('NULL', { id: ":'recipe_id'::uuid", title: "'Правка администратора'" })};
        ${check(`${read()}->>'title' = 'Правка администратора' AND ${groupsOf()} = '[]'::jsonb`, 'administrator edits with NULL groups')}
        SELECT ${saveWithoutGroups({ id: ":'recipe_id'::uuid", title: "'Правка старым клиентом'" })};
        SELECT ${saveWithGroups(ids('g3_0'))} AS admin_recipe \\gset
        ${check(`${groupsOf('admin_recipe')} = ${expectedGroups(3, [0])}`, 'administrator groups their own recipe')}
        RESET ROLE; ${asUser(1)}
        ${check(`${read()}->>'title' = 'Правка старым клиентом' AND ${groupsOf()} = ${expectedGroups(1, [1])}`, 'author groups survive administrator edits')}
        RESET ROLE; ${asUser(2)}
        ${expectStateWith(`SELECT ${saveWithGroups('NULL', { id: '%L::uuid' })}`, ['recipe_id'], '42501')}
        RESET ROLE;
        DELETE FROM auth.users WHERE id = '${uid(1)}';
        ${asUser(3)}
        ${check(`${read()}->'created_by' = 'null'::jsonb`, 'recipe survives author deletion')}
        ${expectStateWith(`SELECT ${saveWithGroups('ARRAY[%L::uuid]', { id: '%L::uuid' })}`, ['recipe_id', 'g3_0'], '42501')}
        SELECT ${saveWithGroups('NULL', { id: ":'recipe_id'::uuid", title: "'Сирота'" })};
        ${check(`${read()}->>'title' = 'Сирота'`, 'administrator edits an orphan recipe with NULL groups')}`);
});

test('foreign, unknown, duplicate and malformed group lists fail with one indistinguishable 22023', () => {
    const missing = '99999999-0000-4000-8000-000000000000';
    const invalid = [
        ['g2_0'], [`'${missing}'`], ['g1_1', 'g1_1'], ['g1_1', 'g2_0'], ['g1_1', 'NULL'], ['g6_0']
    ];
    const asArray = items => `ARRAY[${items.map(item => item.startsWith("'") || item === 'NULL' ? `${item}::uuid` : '%L::uuid').join(',')}]`;
    const variablesOf = items => items.filter(item => !item.startsWith("'") && item !== 'NULL');
    isolated(`${groupIds(1, 2, 6)} ${asUser(1)}
        SELECT ${saveWithGroups(ids('g1_0'))} AS recipe_id \\gset
        SELECT ${read()} AS before \\gset
        ${invalid.map(items => [
            expectStateWith(`SELECT ${saveWithGroups(asArray(items), { title: "'Новый'" })}`, variablesOf(items), '22023'),
            expectStateWith(`SELECT ${saveWithGroups(asArray(items), { id: '%L::uuid', title: "'Изменённый'" })}`, ['recipe_id', ...variablesOf(items)], '22023')
        ].join('\n')).join('\n')}
        ${expectStateWith(`SELECT ${saveWithGroups('ARRAY[[%L::uuid],[%L::uuid]]', { id: '%L::uuid' })}`, ['recipe_id', 'g1_1', 'g1_0'], '22023')}
        ${check(`pg_temp.error_of(format(${literal(`SELECT ${saveWithGroups('ARRAY[%L::uuid]')}`)}, :'g2_0'))
            = pg_temp.error_of(${literal(`SELECT ${saveWithGroups(`ARRAY['${missing}'::uuid]`)}`)})
            AND pg_temp.error_of(${literal(`SELECT ${saveWithGroups(`ARRAY['${missing}'::uuid]`)}`)}) = '22023:Invalid group selection'`,
            'a foreign group is reported exactly like an unknown one')}
        ${check(`${read()} = :'before'::jsonb`, 'rejected edits leave the recipe and its groups unchanged')}
        ${check(`(SELECT count(*) FROM public.recipes WHERE title = 'Новый') = 0`, 'rejected creations leave no recipe')}
        RESET ROLE;
        ${check(`(SELECT count(*) FROM public.recipe_group_memberships WHERE group_id IN (:'g2_0', :'g6_0')) = 0`, 'no membership in foreign groups')}`);
});

test('get_recipe shows each caller only their own groups, and a save never touches groups the caller cannot edit', () => {
    isolated(`${groupIds(1, 2)}
        ${check(`(SELECT count(*) FROM public.recipes WHERE title = ${literal(preMigrationTitle)}) = 1`, 'pre-migration recipe exists')}
        SELECT id AS old_recipe FROM public.recipes WHERE title = ${literal(preMigrationTitle)} \\gset
        ${asUser(1)}
        ${check(`${groupsOf('old_recipe')} = '[]'::jsonb AND ${read('old_recipe')}->>'title' = ${literal(preMigrationTitle)}`, 'a recipe from before the migration reads with empty groups')}
        SELECT ${saveWithGroups(ids('g1_1'))} AS recipe_id \\gset
        RESET ROLE;
        -- Published explicitly: the other member may read only published recipes (ADR 0016). New rows are already published by the column default (decision 7); this states it independently of that default.
        UPDATE public.recipes SET is_published = true WHERE id = :'recipe_id';
        -- A membership of another owner's group, as the planned context menu (ADR 0014, extension 1) will create.
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id, added_by) VALUES (:'g2_0', :'recipe_id', '${uid(2)}');
        ${asUser(2)}
        ${check(`${groupsOf()} = ${expectedGroups(2, [0])}`, 'the other member sees only their own group')}
        ${check(`(SELECT count(*) FROM public.recipe_group_memberships) = 1`, 'the other member reads only their own membership')}
        RESET ROLE; ${asUser(1)}
        ${check(`${groupsOf()} = ${expectedGroups(1, [1])}`, 'the author sees only their own group')}
        SELECT ${saveWithGroups(ids(), { id: ":'recipe_id'::uuid" })};
        RESET ROLE;
        ${check(`(SELECT array_agg(group_id) FROM public.recipe_group_memberships WHERE recipe_id = :'recipe_id') = ARRAY[:'g2_0']::uuid[]`,
            'clearing the author groups keeps the other member membership')}`);
});

test('deleting a recipe removes its memberships; deleting a user removes their groups and keeps recipes', () => {
    isolated(`${groupIds(1, 2)} ${asUser(1)}
        SELECT ${saveWithGroups(ids('g1_0', 'g1_1'))} AS first_recipe \\gset
        SELECT ${saveWithGroups(ids('g1_0'))} AS second_recipe \\gset
        ${check(`public.delete_recipe(:'first_recipe'::uuid)`, 'recipe deleted')}
        RESET ROLE;
        ${check(`${membershipCount('first_recipe')} = 0 AND ${membershipCount('second_recipe')} = 1`, 'only the deleted recipe left the groups')}
        ${check(`(SELECT count(*) FROM public.recipe_groups WHERE owner_id = '${uid(1)}') = 2`, 'groups survive recipe deletion')}
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id, added_by) VALUES (:'g1_1', :'second_recipe', '${uid(2)}');
        DELETE FROM auth.users WHERE id = '${uid(2)}';
        ${check(`(SELECT added_by IS NULL FROM public.recipe_group_memberships WHERE group_id = :'g1_1' AND recipe_id = :'second_recipe')`,
            'deleting the adding user keeps the membership and clears added_by')}
        DELETE FROM auth.users WHERE id = '${uid(1)}';
        ${check(`NOT EXISTS (SELECT FROM public.recipe_groups WHERE owner_id IN ('${uid(1)}', '${uid(2)}'))`, 'deleted users lose their groups')}
        ${check(`${membershipCount('second_recipe')} = 0`, 'their memberships are gone')}
        ${check(`(SELECT created_by IS NULL FROM public.recipes WHERE id = :'second_recipe')`, 'the recipe survives with a cleared creator')}`);
});

// ADR 0014, amendment "group management": users create, rename and delete their own recipe groups (at most 20;
// 100 since 20261228140000_recipe_groups_dialog, issue #164).
// Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, session, waitForLock, uid, asUser, helpers, literal, selections } from './support.mjs';

const container = process.env.RECIPE_GROUP_MANAGEMENT_TEST_CONTAINER;
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// Groups per user in the final schema (issue #164); the suite runs against the full chain.
const GROUP_LIMIT = 100;
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member;
// 7 blocked admin; 8 has no profile. Created after the migrations: 9 (approved member, concurrency only).
const MISSING = '99999999-0000-4000-8000-000000000000';
const fns = ['public.create_recipe_group(text)', 'public.rename_recipe_group(uuid,text)', 'public.delete_recipe_group(uuid)'];

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
// The statement is a format() template filled with psql variables (%L placeholders); expected is 'SQLSTATE:message'.
const expectError = (template, variables, expected) => `SELECT pg_temp.assert_true(
    pg_temp.error_of(format(${[literal(template), ...variables.map(name => `:'${name}'`)].join(', ')})) = ${literal(expected)},
    ${literal(`${template} fails with ${expected}`)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regprocedure('public.create_recipe_group(text)') IS NULL
        OR to_regprocedure('public.rename_recipe_group(uuid,text)') IS NULL
        OR to_regprocedure('public.delete_recipe_group(uuid)') IS NULL THEN
        RAISE EXCEPTION 'Recipe group management missing: expected create_recipe_group, rename_recipe_group and delete_recipe_group';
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
const groupsOf = user => `(SELECT coalesce(array_agg(name || '@' || position ORDER BY position), ARRAY[]::text[])
    FROM public.recipe_groups WHERE owner_id = '${uid(user)}')`;
const create = name => `public.create_recipe_group(${name})`;
const createdId = (name, variable) => `SELECT (${create(name)})->>'id' AS ${variable} \\gset\n`;
const invalidName = '22023:Invalid group name';
const notFound = 'P0002:Recipe group not found';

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
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `BEGIN;
        INSERT INTO auth.users(id) VALUES ('${uid(9)}');
        INSERT INTO public.profiles(id, username, role, status) VALUES ('${uid(9)}', 'late_9', 'member', 'approved');
        COMMIT;`);
});

test('the RPCs are SECURITY DEFINER functions executable only by authenticated; the tables stay read-only', () => {
    isolated(`
        ${fns.map(fn => check(`
            has_function_privilege('authenticated', '${fn}', 'EXECUTE') AND NOT has_function_privilege('anon', '${fn}', 'EXECUTE')
            AND NOT has_function_privilege('service_role', '${fn}', 'EXECUTE')
            AND NOT EXISTS (SELECT FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid = '${fn}'::regprocedure)) WHERE grantee = 0)
            AND (SELECT prosecdef AND proconfig = ARRAY['search_path=""'] FROM pg_proc WHERE oid = '${fn}'::regprocedure)`,
            `${fn} is a SECURITY DEFINER function executable only by authenticated`)).join('\n')}
        ${['recipe_groups', 'recipe_group_memberships'].map(table => check(`
            NOT has_table_privilege('authenticated', 'public.${table}', 'INSERT,UPDATE,DELETE,TRUNCATE')`,
            `${table} has no direct write grants`)).join('\n')}
        ${groupIds(1)}
        ${asUser(1)}
        ${expectError(`INSERT INTO public.recipe_groups(owner_id, name, position) VALUES ('${uid(1)}', 'Своя', 9)`, [], '42501:permission denied for table recipe_groups')}
        ${expectError("UPDATE public.recipe_groups SET name = 'Другое' WHERE id = %L", ['g1_0'], '42501:permission denied for table recipe_groups')}
        ${expectError('DELETE FROM public.recipe_groups WHERE id = %L', ['g1_0'], '42501:permission denied for table recipe_groups')}`);
});

test('create: trimmed name, returned id and name, position after the last group even after gaps', () => {
    isolated(`${asUser(1)}
        ${check(`(${create("'  Супы  '")})->>'name' = 'Супы'`, 'the name is trimmed and returned')}
        ${check(`(SELECT position FROM public.recipe_groups WHERE name = 'Супы') = 2`, 'the first own group goes after the defaults')}
        ${createdId(literal(`${'\u3000'}Выпечка${'\u00a0'}`), 'baking')}
        ${check(`(SELECT name = 'Выпечка' AND position = 3 AND owner_id = '${uid(1)}' FROM public.recipe_groups WHERE id = :'baking')`,
            'the id belongs to the new row; Unicode spaces are trimmed like recipe_trim')}
        ${check(`(SELECT jsonb_object_keys(${create("'Салаты'")}) ORDER BY 1 LIMIT 1) = 'color'
            AND (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(${create("'Супы на неделю'")}) k) = ARRAY['color', 'id', 'name']`,
            'the result has exactly id, name and (since issue #173) color')}
        SELECT public.delete_recipe_group((SELECT id FROM public.recipe_groups WHERE name = 'Супы'));
        ${createdId("'После дыры'", 'after_gap')}
        ${check(`(SELECT position FROM public.recipe_groups WHERE id = :'after_gap') = 6`, 'a gap left by a deletion is not reused')}
        ${check(`${groupsOf(1)} = ARRAY['Любимые@0', 'Попробую@1', 'Выпечка@3', 'Салаты@4', 'Супы на неделю@5', 'После дыры@6']`,
            'the caller sees their groups in creation order')}
        SELECT public.delete_recipe_group(id) FROM public.recipe_groups;
        SELECT ${create("'Снова'")};
        ${check(`${groupsOf(1)} = ARRAY['Снова@0']`, 'with no groups the next one is at 0')}
        RESET ROLE; ${asUser(2)}
        ${check(`(${create("'снова'")})->>'name' = 'снова'`, 'names are unique per owner only')}`);
});

test('create: name length 1-30 characters, case-insensitive duplicates rejected', () => {
    const thirty = 'Я'.repeat(30);
    isolated(`${asUser(1)}
        ${['', '   ', '\u3000', 'NULL'].map(name => expectError(`SELECT public.create_recipe_group(${name === 'NULL' ? 'NULL' : literal(name)})`, [], invalidName)).join('\n')}
        ${expectError(`SELECT public.create_recipe_group(${literal(thirty + 'я')})`, [], invalidName)}
        ${check(`(${create(literal(` ${thirty} `))})->>'name' = ${literal(thirty)}`, '30 Cyrillic characters fit')}
        ${check(`(${create("'А'")})->>'name' = 'А'`, 'one character fits')}
        ${expectError("SELECT public.create_recipe_group(' любимые ')", [], '23505:Recipe group name already exists')}
        ${expectError(`SELECT public.create_recipe_group(${literal(thirty.toLowerCase())})`, [], '23505:Recipe group name already exists')}
        ${check(`cardinality(${groupsOf(1)}) = 4`, 'failed creates leave nothing behind')}`);
});

test(`create: at most ${GROUP_LIMIT} groups per user; a deletion frees a place`, () => {
    isolated(`${asUser(1)}
        SELECT ${create("'Группа ' || n")} FROM generate_series(1, ${GROUP_LIMIT - 2}) n;
        ${check(`cardinality(${groupsOf(1)}) = ${GROUP_LIMIT}`, `${GROUP_LIMIT} groups are allowed`)}
        ${expectError("SELECT public.create_recipe_group('Лишняя')", [], '54000:Recipe group limit reached')}
        ${expectError("SELECT public.create_recipe_group('Любимые')", [], '54000:Recipe group limit reached')}
        SELECT public.delete_recipe_group((SELECT id FROM public.recipe_groups WHERE name = 'Группа 1'));
        SELECT ${create("'Последняя снова'")};
        ${check(`cardinality(${groupsOf(1)}) = ${GROUP_LIMIT} AND ${groupsOf(1)}[${GROUP_LIMIT}] = 'Последняя снова@${GROUP_LIMIT}'`,
            'after a deletion the user can create again')}
        RESET ROLE; ${asUser(2)}
        ${check(`(${create("'Своя'")})->>'name' = 'Своя'`, 'the limit is per user')}`);
});

test('callers without an approved profile cannot create, rename or delete, not even their own groups', () => {
    const denied = [[4, 'pending'], [5, 'rejected'], [6, 'blocked'], [7, 'blocked admin'], [8, 'missing profile']];
    const all = `${expectError("SELECT public.create_recipe_group('Новая')", [], '42501:Recipe group access denied')}
        ${expectError("SELECT public.rename_recipe_group(%L, 'Новая')", ['g6_0'], '42501:Recipe group access denied')}
        ${expectError('SELECT public.delete_recipe_group(%L)', ['g6_0'], '42501:Recipe group access denied')}`;
    isolated(`${groupIds(6)}
        SELECT md5(string_agg(g::text, ',' ORDER BY id)) AS before_digest FROM public.recipe_groups g \\gset
        ${denied.map(([user]) => `${asUser(user)} ${all} RESET ROLE;`).join('\n')}
        ${anonymous}
        ${fns.map(fn => expectError(`SELECT ${fn.replace('(text)', "('x')").replace('(uuid,text)', `('${MISSING}', 'x')`).replace('(uuid)', `('${MISSING}')`)}`,
            [], `42501:permission denied for function ${fn.slice('public.'.length, fn.indexOf('('))}`)).join('\n')}
        RESET ROLE;
        ${check(`(SELECT md5(string_agg(g::text, ',' ORDER BY id)) FROM public.recipe_groups g) = :'before_digest'`,
            'nothing was created, renamed or deleted')}`);
});

test('rename: only the owner; trimmed, validated, case-only change allowed; foreign and unknown fail alike', () => {
    isolated(`${groupIds(1, 2)}
        ${asUser(1)}
        SELECT public.rename_recipe_group(:'g1_1', '  Хочу попробовать ');
        ${check(`${groupsOf(1)} = ARRAY['Любимые@0', 'Хочу попробовать@1']`, 'the owner renames; the name is trimmed, the position kept')}
        SELECT public.rename_recipe_group(:'g1_0', 'ЛЮБИМЫЕ');
        ${check(`(SELECT name FROM public.recipe_groups WHERE id = :'g1_0') = 'ЛЮБИМЫЕ'`, 'a case-only rename of the own name works')}
        SELECT public.rename_recipe_group(:'g1_0', 'ЛЮБИМЫЕ');
        ${check(`(SELECT name FROM public.recipe_groups WHERE id = :'g1_0') = 'ЛЮБИМЫЕ'`, 'an unchanged name is accepted')}
        ${expectError("SELECT public.rename_recipe_group(%L, ' хочу ПОПРОБОВАТЬ ')", ['g1_0'], '23505:Recipe group name already exists')}
        ${['', '  ', 'Я'.repeat(31)].map(name => expectError(`SELECT public.rename_recipe_group(%L, ${literal(name)})`, ['g1_0'], invalidName)).join('\n')}
        ${expectError('SELECT public.rename_recipe_group(%L, NULL)', ['g1_0'], invalidName)}
        ${expectError("SELECT public.rename_recipe_group(%L, 'Чужая')", ['g2_0'], notFound)}
        ${expectError(`SELECT public.rename_recipe_group('${MISSING}', 'Чужая')`, [], notFound)}
        ${expectError("SELECT public.rename_recipe_group(NULL, 'Чужая')", [], notFound)}
        RESET ROLE; ${asUser(3)}
        ${expectError("SELECT public.rename_recipe_group(%L, 'Админская')", ['g1_0'], notFound)}
        RESET ROLE;
        ${check(`${groupsOf(1)} = ARRAY['ЛЮБИМЫЕ@0', 'Хочу попробовать@1'] AND ${groupsOf(2)} = ARRAY['Любимые@0', 'Попробую@1']`,
            'failed renames change nothing')}`);
});

test('delete: only the owner; memberships go, recipes stay; foreign and unknown fail alike', () => {
    isolated(`${groupIds(1, 2)}
        ${asUser(1)}
        SELECT public.save_recipe(p_recipe_id => NULL, p_title => 'Пирог', p_description => '',
            p_category_ids => ARRAY['dessert']::text[], p_ingredients => ${selections([{ name: 'Мука', quantity: 1, unit: 'шт' }])},
            p_links => '[]'::jsonb, p_group_ids => ARRAY[:'g1_0', :'g1_1']::uuid[]) AS recipe_id \\gset
        SELECT public.delete_recipe_group(:'g1_0');
        ${check(`${groupsOf(1)} = ARRAY['Попробую@1']`, 'the owner deletes a default group')}
        ${check(`(SELECT array_agg(group_id) FROM public.recipe_group_memberships WHERE recipe_id = :'recipe_id') = ARRAY[:'g1_1']::uuid[]`,
            'the membership of the deleted group is gone, the other stays')}
        ${check(`EXISTS (SELECT FROM public.recipes WHERE id = :'recipe_id')`, 'the recipe stays')}
        ${expectError('SELECT public.delete_recipe_group(%L)', ['g1_0'], notFound)}
        ${expectError('SELECT public.delete_recipe_group(%L)', ['g2_0'], notFound)}
        ${expectError(`SELECT public.delete_recipe_group('${MISSING}')`, [], notFound)}
        ${expectError('SELECT public.delete_recipe_group(NULL)', [], notFound)}
        RESET ROLE; ${asUser(3)}
        ${expectError('SELECT public.delete_recipe_group(%L)', ['g1_1'], notFound)}
        RESET ROLE;
        ${check(`${groupsOf(1)} = ARRAY['Попробую@1'] AND ${groupsOf(2)} = ARRAY['Любимые@0', 'Попробую@1']`,
            'failed deletes change nothing')}`);
});

test('deleted defaults are not recreated; new profiles are still seeded', () => {
    isolated(`${groupIds(1)}
        ${asUser(1)}
        SELECT public.delete_recipe_group(:'g1_0'); SELECT public.delete_recipe_group(:'g1_1');
        ${check(`${groupsOf(1)} = ARRAY[]::text[]`, 'the user has no groups')}
        SELECT ${create("'Своя'")};
        ${check(`${groupsOf(1)} = ARRAY['Своя@0']`, 'creating a group does not bring the defaults back')}
        RESET ROLE;
        INSERT INTO auth.users(id) VALUES ('${uid(11)}');
        INSERT INTO public.profiles(id, username) VALUES ('${uid(11)}', 'late_eleven');
        ${check(`${groupsOf(11)} = ARRAY['Любимые@0', 'Попробую@1']`, 'a new profile gets both defaults')}
        ${check(`${groupsOf(1)} = ARRAY['Своя@0']`, 'the existing user is not reseeded')}`);
});

test(`parallel creates of one user serialize: never more than ${GROUP_LIMIT} groups and no position conflict`, async () => {
    const reset = `DELETE FROM public.recipe_groups WHERE owner_id = '${uid(9)}' AND position > 1;`;
    sql(container, `BEGIN; ${asUser(9)} SELECT ${create("'Группа ' || n")} FROM generate_series(1, ${GROUP_LIMIT - 4}) n; COMMIT;`);
    const a = session(container, `BEGIN; ${asUser(9)} SELECT ${create("'Левая'")}; SELECT 'GROUP_CREATED';`, 'GROUP_CREATED', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_group_b'; ${helpers} ${errorOf} ${asUser(9)}
            SELECT 'B:' || pg_temp.error_of('SELECT public.create_recipe_group(''Правая'')');
            SELECT 'B2:' || pg_temp.error_of('SELECT public.create_recipe_group(''Третья'')'); COMMIT;`);
        await waitForLock(container, 'fcookbook_group_b');
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:success$/m, 'the waiting create runs after the first one commits');
        assert.match(right, /^B2:54000:Recipe group limit reached$/m, 'the create over the limit fails');
        assert.equal(sql(container, `SELECT count(*) || ':' || count(DISTINCT position) || ':' || max(position)
            FROM public.recipe_groups WHERE owner_id = '${uid(9)}';`), `${GROUP_LIMIT}:${GROUP_LIMIT}:${GROUP_LIMIT - 1}`);
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, reset);
    }
});

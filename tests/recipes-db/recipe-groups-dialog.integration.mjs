// Issues #155, #164, #165 (ADR 0014, amendment 2026-12-28): other users' published recipes in the caller's groups
// (set_recipe_group_memberships), at most 100 groups per user, at most 50 readable recipes per group (save_recipe and the
// new RPC), and ghosts of hidden recipes in groups (list_unavailable_group_recipes, remove_unavailable_group_recipe) on the
// recipe_snapshots of ADR 0024. Runs only against the guarded disposable container.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, session, waitForLock, uid, asUser, helpers, literal, saveV2 } from './support.mjs';

const container = process.env.GROUPS_DIALOG_TEST_CONTAINER;
const target = '20261228140000_recipe_groups_dialog.sql';
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts (username test_<n>): 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected;
// 6 blocked member; 7 blocked admin. Account 8 is an approved member added here.
const pad = n => String(n).padStart(12, '0');
const recipe = n => `5000155a-0000-4000-8000-${pad(n)}`;
const group = n => `6000155a-0000-4000-8000-${pad(n)}`;
// R1PUB, R1HID: member 1, published and hidden. R2PUB (with facts, one dish type, one ingredient), R2HID, R2OLD: member 2.
// FILL(0..49): published recipes of member 2 used to fill groups.
const R1PUB = recipe(1), R1HID = recipe(2), R2PUB = recipe(3), R2HID = recipe(4), R2OLD = recipe(5), MISSING = recipe(99);
const FILL = n => recipe(100 + n);
// Groups besides the seeded defaults: G1A, G1B of member 1; G2A of member 2 (the creator); G3A of the admin; G8A of member 8.
const G1A = group(1), G1B = group(2), G2A = group(3), G3A = group(4), G8A = group(5), GMISSING = group(99);
const bucket = 'recipe-images';
const snapshotPath = id => `snapshots/${id}/thumb.webp`;
const unapproved = [4, 5, 6, 7];

const setter = 'public.set_recipe_group_memberships(uuid,uuid[])';
const lister = 'public.list_unavailable_group_recipes(uuid)';
const remover = 'public.remove_unavailable_group_recipe(uuid,uuid)';
const internals = ['public.assert_recipe_groups_have_room(uuid,uuid[])', 'public.recipe_has_ghost_references(uuid)'];

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
// expected is 'SQLSTATE:message'.
const expectError = (statement, expected) => `SELECT pg_temp.assert_true(pg_temp.error_of(${literal(statement)}) = ${literal(expected)},
    ${literal(`${statement.slice(0, 120)} fails with ${expected}`)});`;
const errorOf = `CREATE FUNCTION pg_temp.error_of(statement text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE state text; message text;
BEGIN
    BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS state = RETURNED_SQLSTATE, message = MESSAGE_TEXT; END;
    RETURN coalesce(state || ':' || message, 'success');
END $$;`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regprocedure('${setter}') IS NULL OR to_regprocedure('${lister}') IS NULL OR to_regprocedure('${remover}') IS NULL THEN
        RAISE EXCEPTION 'Missing recipe groups dialog capability: ${setter}, ${lister} or ${remover}';
    END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${errorOf} ${body} ROLLBACK;`);

const full = 'FC001:Recipe group is full';
const recipeNotFound = 'P0002:Recipe not found';
const invalidGroups = '22023:Invalid group selection';
const groupDenied = '42501:Recipe group access denied';
const groupNotFound = 'P0002:Recipe group not found';

const ids = list => list === null ? 'NULL::uuid[]' : `ARRAY[${list.map(id => id === null ? 'NULL' : `'${id}'`).join(', ')}]::uuid[]`;
const as = (user, body) => `${asUser(user)} ${body} RESET ROLE;`;
const setGroups = (recipeId, groups) => `SELECT public.set_recipe_group_memberships(${recipeId ? `'${recipeId}'` : 'NULL'}, ${ids(groups)})`;
const saveWithGroups = (recipeId, groups, title = 'Пирог') => `SELECT ${saveV2({ id: recipeId ? `'${recipeId}'` : 'NULL',
    title: literal(title), categories: "ARRAY['salad']::text[]", groups: ids(groups) })}`;
const hide = (user, id) => as(user, `SELECT public.set_recipe_published('${id}', false);`);
const publish = (user, id) => as(user, `SELECT public.set_recipe_published('${id}', true);`);
// As the superuser: every membership, readable or not.
const groupsOf = id => `(SELECT coalesce(array_agg(group_id::text ORDER BY group_id), ARRAY[]::text[])
    FROM public.recipe_group_memberships WHERE recipe_id = '${id}')`;
const sorted = list => `ARRAY[${[...list].sort().map(id => `'${id}'`).join(', ')}]::text[]`;
const size = groupId => `(SELECT count(*) FROM public.recipe_group_memberships WHERE group_id = '${groupId}')`;
const fill = (groupId, count, from = 0) => `INSERT INTO public.recipe_group_memberships(group_id, recipe_id)
    SELECT '${groupId}', ('5000155a-0000-4000-8000-' || lpad((100 + n)::text, 12, '0'))::uuid FROM generate_series(${from}, ${from + count - 1}) n;`;
const member = (groupId, id, addedAt) => `INSERT INTO public.recipe_group_memberships(group_id, recipe_id${addedAt ? ', added_at' : ''})
    VALUES ('${groupId}', '${id}'${addedAt ? `, ${literal(addedAt)}` : ''});`;
const snapshots = id => `(SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${id}')`;
const ghosts = groupId => `public.list_unavailable_group_recipes('${groupId}')`;
const ghostIds = groupId => `(SELECT coalesce(array_agg(e->>'id' ORDER BY n), ARRAY[]::text[])
    FROM jsonb_array_elements(${ghosts(groupId)}) WITH ORDINALITY AS t(e, n))`;
const ghostOf = (groupId, id) => `(SELECT e FROM jsonb_array_elements(${ghosts(groupId)}) e WHERE e->>'id' = '${id}')`;
const visibleMemberships = groupId => `(SELECT count(*) FROM public.recipe_group_memberships WHERE group_id = '${groupId}')`;
const remove = (groupId, id) => `public.remove_unavailable_group_recipe(${groupId ? `'${groupId}'` : 'NULL'}, ${id ? `'${id}'` : 'NULL'})`;
// As the superuser: the ghost rows of a deleted recipe, '<group>|<added_by>|<added_at>' by group.
const ghostRows = id => `(SELECT coalesce(array_agg(group_id::text ORDER BY group_id), ARRAY[]::text[])
    FROM public.recipe_group_ghosts WHERE recipe_id = '${id}')`;
const ghostTable = check(`to_regclass('public.recipe_group_ghosts') IS NOT NULL`, 'recipe_group_ghosts exists');
const deleteRecipe = (user, id) => as(user, `SELECT public.delete_recipe('${id}');`);
const snapshotValue = (id, column) => `(SELECT ${column} FROM public.recipe_snapshots WHERE recipe_id = '${id}')`;
const visible = name => `EXISTS (SELECT FROM storage.objects WHERE bucket_id = '${bucket}' AND name = ${literal(name)})`;

// Everything the migration must leave as it was, apart from the functions it defines or redefines and its trigger.
const ownFunctions = ['create_recipe_group(text,integer)', 'save_recipe(uuid,text,text,text[],jsonb,jsonb,uuid[])',
    'write_recipe_snapshot(uuid,text,uuid)', 'snapshot_recipe_on_publication_change()', 'drop_recipe_snapshot_without_ghosts()',
    'can_read_recipe_snapshot_image(text)', 'set_recipe_group_memberships(uuid,uuid[])', 'list_unavailable_group_recipes(uuid)',
    'remove_unavailable_group_recipe(uuid,uuid)', 'assert_recipe_groups_have_room(uuid,uuid[])', 'recipe_has_ghost_references(uuid)',
    'snapshot_recipe_on_delete()', 'recipe_snapshot_pending_image(uuid)'];
// The objects the migration adds: the ghost table of deleted recipes and the snapshot triggers.
const ownTables = ['recipe_group_ghosts'];
const ownTriggers = ['recipe_group_memberships_drop_snapshot_without_ghosts', 'recipe_group_ghosts_drop_snapshot_without_ghosts'];
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')
            AND p.oid::regprocedure::text NOT IN (${ownFunctions.map(literal).join(', ')})),
    (SELECT string_agg(concat_ws('|', schemaname, tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY schemaname, tablename, policyname)
        FROM pg_policies WHERE schemaname IN ('public', 'storage')),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v')
            AND c.relname NOT IN (${ownTables.map(literal).join(', ')})),
    (SELECT string_agg(t.tgrelid::regclass::text || ':' || t.tgname, ',' ORDER BY 1)
        FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgname NOT IN (${ownTriggers.map(literal).join(', ')}))));`;
let untouchedBefore, untouchedAfter;

before(() => {
    assertTestContainer(container);
    assert.equal(sql(container, 'SELECT current_database();'), 'recipes_test');
    sql(container, readFileSync(new URL('./legacy.sql', import.meta.url), 'utf8'));
    sql(container, `DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $$;`);
    const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
    const migrations = readdirSync(dir).filter(name => /^\d{14}_[a-z0-9_]+\.sql$/.test(name) && name !== authBaseline).sort();
    for (const name of migrations.filter(name => name < target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    untouchedBefore = sql(container, untouched);
    // Hosted Supabase grants EXECUTE on new functions by default; the migration must revoke it explicitly.
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;');
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    // The fingerprint is taken around the target migration alone; later migrations may rewrite these functions
    // (20261229100000_recipe_save_v2 moves the save checks into helpers).
    sql(container, readFileSync(`${dir}/${target}`, 'utf8'));
    untouchedAfter = sql(container, untouched);
    for (const name of migrations.filter(name => name > target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `BEGIN;
        INSERT INTO auth.users VALUES ('${uid(8)}');
        INSERT INTO public.profiles(id, username, status) VALUES ('${uid(8)}', 'test_8', 'approved');
        INSERT INTO public.recipes(id, title, description, created_by, is_published, created_at, cooking_time_minutes, servings,
            difficulty, image_thumb_path, image_full_path) VALUES
            ('${R1PUB}', 'Пирог', '', '${uid(1)}', true, '2026-01-01T00:00:00Z', NULL, 4, 'medium', NULL, NULL),
            ('${R1HID}', 'Тайна', '', '${uid(1)}', false, '2026-01-02T00:00:00Z', NULL, 4, 'medium', NULL, NULL),
            ('${R2PUB}', 'Каша', '', '${uid(2)}', true, '2026-02-01T00:00:00Z', 20, 2, 'easy', '${R2PUB}/u2/thumb.webp', '${R2PUB}/u2/full.webp'),
            ('${R2HID}', 'Секрет', '', '${uid(2)}', false, '2026-02-02T00:00:00Z', NULL, 4, 'medium', NULL, NULL),
            ('${R2OLD}', 'Суп', '', '${uid(2)}', true, '2025-12-01T00:00:00Z', NULL, 4, 'medium', NULL, NULL);
        INSERT INTO public.recipes(id, title, description, created_by, is_published, created_at)
            SELECT ('5000155a-0000-4000-8000-' || lpad((100 + n)::text, 12, '0'))::uuid, 'Блюдо ' || n, '', '${uid(2)}', true,
                '2025-01-01T00:00:00Z'::timestamptz + n * interval '1 minute' FROM generate_series(0, 49) n;
        INSERT INTO public.recipe_category_memberships(recipe_id, category_id) VALUES ('${R2PUB}', 'salad');
        INSERT INTO public.recipe_ingredients(recipe_id, name, ordinal) VALUES ('${R2PUB}', 'Крупа', 0);
        INSERT INTO public.recipe_groups(id, owner_id, name, position) VALUES
            ('${G1A}', '${uid(1)}', 'Супы', 2), ('${G1B}', '${uid(1)}', 'Салаты', 3), ('${G2A}', '${uid(2)}', 'Ужины', 2),
            ('${G3A}', '${uid(3)}', 'Админ', 2), ('${G8A}', '${uid(8)}', 'Гости', 2);
        COMMIT;`);
});

after(() => {
    if (container) sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;');
});

test('the new functions are definer with an empty search_path, executable only by authenticated; helpers are internal', () => {
    const attributes = (signature, volatility, result) => check(`(SELECT p.prosecdef AND p.provolatile = '${volatility}'
        AND p.proconfig = ARRAY['search_path=""'] AND p.prorettype = '${result}'::regtype FROM pg_proc p
        WHERE p.oid = to_regprocedure('${signature}'))`, `${signature}: definer, ${volatility}, empty search_path, ${result}`);
    const executable = (signature, allowed) => ['anon', 'authenticated', 'service_role'].map(role => check(
        `${allowed && role === 'authenticated' ? '' : 'NOT '}has_function_privilege('${role}', '${signature}', 'EXECUTE')`,
        `${role} ${allowed && role === 'authenticated' ? 'executes' : 'does not execute'} ${signature}`)).join('\n') + check(
        `NOT EXISTS (SELECT FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = to_regprocedure('${signature}') AND a.grantee = 0)`,
        `PUBLIC does not execute ${signature}`);
    isolated(`
        ${attributes(setter, 'v', 'void')} ${attributes(lister, 's', 'jsonb')} ${attributes(remover, 'v', 'text')}
        ${[setter, lister, remover].map(signature => executable(signature, true)).join('\n')}
        ${internals.map(signature => check(`to_regprocedure('${signature}') IS NOT NULL`, `${signature} exists`)
            + executable(signature, false)).join('\n')}
        ${check(`(SELECT format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull FROM pg_attribute a
            WHERE a.attrelid = 'public.recipe_snapshots'::regclass AND a.attname = 'recipe_created_at') = 'timestamp with time zone|false'`,
            'recipe_snapshots.recipe_created_at is a nullable timestamptz')}`);
});

test('groups per user: at most 100 in both create overloads; a deletion frees a place', () => {
    isolated(`
        INSERT INTO public.recipe_groups(owner_id, name, position) SELECT '${uid(1)}', 'Группа ' || n, 10 + n FROM generate_series(1, 95) n;
        ${as(1, `
            ${check(`(public.create_recipe_group('Сотая'))->>'name' = 'Сотая'`, 'the hundredth group is created')}
            ${expectError(`SELECT public.create_recipe_group('Лишняя')`, '54000:Recipe group limit reached')}
            ${expectError(`SELECT public.create_recipe_group('Лишняя', 2)`, '54000:Recipe group limit reached')}`)}
        ${check(`(SELECT count(*) FROM public.recipe_groups WHERE owner_id = '${uid(1)}') = 100`, 'one hundred groups')}
        DELETE FROM public.recipe_groups WHERE owner_id = '${uid(1)}' AND name = 'Группа 1';
        ${as(1, check(`(public.create_recipe_group('Лишняя', 2))->>'color' = '2'`, 'a freed place takes a new group'))}
        ${check(`(SELECT count(*) FROM public.recipe_groups WHERE owner_id = '${uid(1)}') = 100`, 'still one hundred')}`);
});

test('set_recipe_group_memberships puts own and published recipes into the caller\'s groups and replaces only those', () => {
    isolated(`
        ${member(G2A, R2PUB)}
        ${as(1, `${setGroups(R1PUB, [G1A, G1B])}; ${setGroups(R1HID, [G1A])}; ${setGroups(R2PUB, [G1A])};`)}
        ${check(`${groupsOf(R1PUB)} = ${sorted([G1A, G1B])} AND ${groupsOf(R1HID)} = ${sorted([G1A])}`, 'own recipes, published or hidden')}
        ${check(`${groupsOf(R2PUB)} = ${sorted([G1A, G2A])}`, 'another user\'s published recipe, the creator\'s membership kept')}
        ${check(`(SELECT added_by FROM public.recipe_group_memberships WHERE group_id = '${G1A}' AND recipe_id = '${R2PUB}') = '${uid(1)}'`,
            'added_by is the caller')}
        UPDATE public.recipe_group_memberships SET added_at = '2026-01-05T00:00:00Z' WHERE group_id = '${G1B}' AND recipe_id = '${R1PUB}';
        ${as(1, `${setGroups(R1PUB, [G1B])};
            ${check(`NOT public.can_edit_recipe('${R2PUB}')`, 'a membership gives no right on the recipe')}
            ${check(`(SELECT count(*) FROM public.recipe_group_memberships WHERE recipe_id = '${R2PUB}') = 1`,
                'the caller reads only memberships of their own groups')}`)}
        ${check(`${groupsOf(R1PUB)} = ${sorted([G1B])}`, 'an unlisted group loses the recipe')}
        ${check(`(SELECT added_at FROM public.recipe_group_memberships WHERE group_id = '${G1B}' AND recipe_id = '${R1PUB}')
            = '2026-01-05T00:00:00Z'::timestamptz`, 'a kept membership keeps its date')}
        ${as(1, `${setGroups(R2PUB, [])};`)}
        ${check(`${groupsOf(R2PUB)} = ${sorted([G2A])}`, 'an empty list removes only the caller\'s memberships')}
        ${as(3, `${setGroups(R2PUB, [G3A])}; ${setGroups(R1PUB, [G3A])};`)}
        ${check(`${groupsOf(R2PUB)} = ${sorted([G2A, G3A])} AND ${groupsOf(R1PUB)} = ${sorted([G1B, G3A])}`,
            'the administrator puts published recipes into their own groups')}
        ${as(2, check(`(SELECT count(*) FROM public.recipe_group_memberships WHERE recipe_id = '${R2PUB}') = 1`,
            'the creator sees only their own group\'s membership'))}`);
});

// Since #199 (20261231100000_admin_hidden_recipe_groups) an administrator adds other users' hidden recipes too; that
// suite covers it, so the administrator is refused only a missing recipe here.
test('set_recipe_group_memberships refuses hidden, missing and malformed input alike and unapproved callers', () => {
    isolated(`
        ${as(1, `
            ${expectError(setGroups(R2HID, [G1A]), recipeNotFound)}
            ${expectError(setGroups(MISSING, [G1A]), recipeNotFound)}
            ${expectError(setGroups(null, [G1A]), recipeNotFound)}
            ${expectError(setGroups(R1PUB, [G2A]), invalidGroups)}
            ${expectError(setGroups(R1PUB, [GMISSING]), invalidGroups)}
            ${expectError(setGroups(R1PUB, [G1A, G2A]), invalidGroups)}
            ${expectError(setGroups(R1PUB, null), invalidGroups)}
            ${expectError(setGroups(R1PUB, [G1A, G1A]), invalidGroups)}
            ${expectError(setGroups(R1PUB, [null]), invalidGroups)}
            ${expectError(`SELECT public.set_recipe_group_memberships('${R1PUB}', ARRAY[ARRAY['${G1A}']]::uuid[])`, invalidGroups)}`)}
        ${as(3, expectError(setGroups(MISSING, [G3A]), recipeNotFound))}
        ${unapproved.map(user => as(user, expectError(setGroups(R1PUB, [G1A]), groupDenied))).join('\n')}
        ${check(`${groupsOf(R1PUB)} = ARRAY[]::text[] AND ${groupsOf(R2HID)} = ARRAY[]::text[]`, 'nothing changed')}
        ${anonymous} ${expectState(setGroups(R1PUB, [G1A]), '42501')}`);
});

test('recipes per group: 50; a full group takes no new recipe on any path, keeps and removes freely', () => {
    isolated(`
        ${fill(G1A, 49)}
        ${as(1, `
            ${setGroups(R1PUB, [G1A])};
            ${expectError(setGroups(R2PUB, [G1A]), full)}
            ${expectError(setGroups(R2PUB, [G1B, G1A]), full)}
            ${expectError(saveWithGroups(null, [G1A], 'Новый'), full)}
            ${expectError(saveWithGroups(R1HID, [G1B, G1A]), full)}`)}
        ${check(`${size(G1A)} = 50 AND ${groupsOf(R2PUB)} = ARRAY[]::text[] AND ${groupsOf(R1HID)} = ARRAY[]::text[]`,
            'a call with one full group changes nothing')}
        ${check(`NOT EXISTS (SELECT FROM public.recipes WHERE title = 'Новый')`, 'the refused save creates no recipe')}
        ${check(`(SELECT title FROM public.recipes WHERE id = '${R1HID}') = 'Тайна'`, 'the refused save changes no recipe')}
        ${as(1, `
            ${setGroups(R1PUB, [G1A, G1B])};
            ${saveWithGroups(R1PUB, [G1A])};
            ${setGroups(FILL(0), [G1A])};`)}
        ${check(`${groupsOf(R1PUB)} = ${sorted([G1A])} AND ${size(G1A)} = 50`, 'keeping a recipe in a full group works on both paths')}
        ${as(1, `${setGroups(R1PUB, [])}; ${setGroups(R2PUB, [G1A])}; ${expectError(setGroups(R1PUB, [G1A]), full)}`)}
        ${check(`${size(G1A)} = 50 AND ${groupsOf(R2PUB)} = ${sorted([G1A])}`, 'a removal frees a place for one recipe')}
        ${member(G1A, R2OLD)} ${member(G1A, FILL(49))}
        ${as(1, `
            ${expectError(setGroups(R1PUB, [G1A]), full)}
            ${setGroups(FILL(0), [G1A])};
            ${setGroups(FILL(0), [])};
            ${expectError(setGroups(R1PUB, [G1A]), full)}`)}
        ${check(`${size(G1A)} = 51`, 'an over-full group keeps its recipes and frees a place only below 50')}`);
});

test('the limit counts recipes the owner can read: ghosts are not counted and a republished recipe may overfill a group', () => {
    isolated(`
        ${fill(G1A, 50)}
        ${hide(2, FILL(0))}
        ${as(1, `${setGroups(R1PUB, [G1A])};`)}
        ${publish(2, FILL(0))}
        ${check(`${size(G1A)} = 51`, 'the republished recipe is back; 51 readable members')}
        ${as(1, expectError(setGroups(R1HID, [G1A]), full))}
        DELETE FROM public.recipe_group_memberships WHERE group_id = '${G1A}';
        ${fill(G1A, 49)}
        ${as(1, `${setGroups(R1HID, [G1A])}; ${expectError(setGroups(R1PUB, [G1A]), full)}`)}
        ${check(`${size(G1A)} = 50`, 'the owner\'s own hidden recipe counts')}`);
});

test('parallel adds to one group serialize: never more than 50 recipes, on save_recipe_v2 and the RPC alike', async () => {
    const cleanup = `DELETE FROM public.recipe_group_memberships WHERE group_id = '${G1A}';
        DELETE FROM public.recipes WHERE title = 'Параллельный';`;
    sql(container, `BEGIN; ${fill(G1A, 49)} COMMIT;`);
    const a = session(container, `BEGIN; ${asUser(1)} ${saveWithGroups(null, [G1A], 'Параллельный')}; SELECT 'A_SAVED';`,
        'A_SAVED', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_group_limit_b'; ${errorOf} ${asUser(1)}
            SELECT 'B:' || pg_temp.error_of(${literal(setGroups(R2PUB, [G1A]))}); COMMIT;`);
        await waitForLock(container, 'fcookbook_group_limit_b');
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, new RegExp(`^B:${full}$`, 'm'), 'the waiting add sees the group full');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_group_memberships WHERE group_id = '${G1A}';`), '50');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

test('hiding a recipe in another user\'s group snapshots it; only that group\'s owner gets a ghost, newest recipe first', () => {
    isolated(`
        ${member(G1A, R2PUB, '2026-03-01T00:00:00Z')} ${member(G2A, R2PUB)} ${member(G3A, R2PUB)} ${member(G1A, R2OLD)}
        ${hide(2, R2PUB)} ${hide(2, R2OLD)}
        ${check(`${snapshots(R2PUB)} = 1 AND (SELECT recipe_created_at FROM public.recipe_snapshots WHERE recipe_id = '${R2PUB}')
            = '2026-02-01T00:00:00Z'::timestamptz`, 'the snapshot records the recipe creation time')}
        ${check(`${groupsOf(R2PUB)} = ${sorted([G1A, G2A, G3A])}`, 'every membership stays')}
        ${asUser(1)}
        ${check(`${ghostIds(G1A)} = ARRAY['${R2PUB}', '${R2OLD}']`, 'member 1 has both ghosts in the group, newest recipe first')}
        ${check(`${ghostOf(G1A, R2PUB)} - 'categories' - 'created_at' - 'added_at' = jsonb_build_object('id', '${R2PUB}',
            'title', 'Каша', 'cooking_time_minutes', 20, 'servings', 2, 'difficulty', 'easy', 'ingredient_count', 1,
            'creator_name', 'test_2', 'image_thumb_path', NULL::text, 'is_unavailable', true)`, 'the ghost has the card fields')}
        ${check(`(${ghostOf(G1A, R2PUB)}->>'created_at')::timestamptz = '2026-02-01T00:00:00Z'
            AND (${ghostOf(G1A, R2PUB)}->>'added_at')::timestamptz = '2026-03-01T00:00:00Z'
            AND (${ghostOf(G1A, R2PUB)}->'categories'->0->>'id') = 'salad'`, 'creation time, membership date and dish types')}
        ${check(`${visibleMemberships(G1A)} = 0`, 'the regular membership read does not return ghosts')}
        ${check(`${ghostIds(G1B)} = ARRAY[]::text[]`, 'another own group has no ghost')}
        ${expectError(`SELECT ${ghosts(G2A)}`, groupNotFound)}
        ${expectError(`SELECT ${ghosts(GMISSING)}`, groupNotFound)}
        ${expectError(`SELECT public.list_unavailable_group_recipes(NULL)`, groupNotFound)}
        RESET ROLE;
        ${as(2, check(`${ghostIds(G2A)} = ARRAY[]::text[] AND ${visibleMemberships(G2A)} = 1`, 'the creator keeps a normal card'))}
        ${as(3, check(`${ghostIds(G3A)} = ARRAY[]::text[] AND ${visibleMemberships(G3A)} = 1`, 'the administrator keeps a normal card'))}
        ${unapproved.map(user => as(user, expectError(`SELECT ${ghosts(G1A)}`, groupDenied))).join('\n')}
        ${anonymous} ${expectState(`SELECT ${ghosts(G1A)}`, '42501')}`);
});

test('hiding and editing in one save_recipe_v2 call leaves a group ghost with the published card', () => {
    isolated(`
        ${member(G1A, R2PUB)}
        ${as(2, `SELECT ${saveV2({ id: `'${R2PUB}'`, title: literal('Каша 2'), published: 'false' })};`)}
        ${check(`${snapshotValue(R2PUB, 'source_thumb_path')} = '${R2PUB}/u2/thumb.webp'`, 'the snapshot keeps the photo source')}
        ${as(1, check(`${ghostOf(G1A, R2PUB)} - 'created_at' - 'added_at' = jsonb_build_object('id', '${R2PUB}',
            'title', 'Каша', 'cooking_time_minutes', 20, 'servings', 2, 'difficulty', 'easy', 'ingredient_count', 1,
            'categories', jsonb_build_array(jsonb_build_object('id', 'salad', 'name', 'Салат')),
            'creator_name', 'test_2', 'image_thumb_path', NULL::text, 'is_unavailable', true)`,
            'the group ghost shows the published card, not the edits'))}`);
});

test('a save_recipe_v2 hide-and-edit refused by a full own group rolls the early hide back: published, old title, no snapshot', () => {
    isolated(`
        ${member(G1A, R2PUB)} ${fill(G2A, 50)}
        ${as(2, expectError(`SELECT ${saveV2({ id: `'${R2PUB}'`, title: literal('Каша 2'), groups: ids([G2A]), published: 'false' })}`, full))}
        ${check(`(SELECT is_published AND title = 'Каша' FROM public.recipes WHERE id = '${R2PUB}')`,
            'the refused save leaves the recipe published with its old title')}
        ${check(`${snapshots(R2PUB)} = 0`, 'the refused save writes no snapshot')}`);
});

test('a recipe only in its creator\'s groups gets no snapshot; republishing deletes the snapshot and restores the card', () => {
    isolated(`
        ${member(G2A, R2PUB)}
        ${hide(2, R2PUB)}
        ${check(`${snapshots(R2PUB)} = 0`, 'only the creator\'s group: no snapshot')}
        ${publish(2, R2PUB)}
        ${member(G1A, R2PUB)}
        ${hide(2, R2PUB)}
        ${check(`${snapshots(R2PUB)} = 1`, 'another user\'s group: snapshot')}
        ${publish(2, R2PUB)}
        ${check(`${snapshots(R2PUB)} = 0 AND ${groupsOf(R2PUB)} = ${sorted([G1A, G2A])}`, 'republished: no snapshot, memberships kept')}
        ${as(1, check(`${ghostIds(G1A)} = ARRAY[]::text[] AND ${visibleMemberships(G1A)} = 1`, 'a normal card again'))}`);
});

test('removing a ghost works only in the caller\'s group; the snapshot goes with the last reference, like or membership', () => {
    const path = snapshotPath(R2PUB);
    isolated(`
        ${member(G1A, R2PUB)} ${member(G8A, R2PUB)}
        INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(1)}', '${R2PUB}');
        ${hide(2, R2PUB)}
        UPDATE public.recipe_snapshots SET image_thumb_path = '${path}' WHERE recipe_id = '${R2PUB}';
        ${as(1, `
            ${check(`public.remove_unavailable_favourite('${R2PUB}') IS NULL`, 'removing the like leaves the group ghosts')}
            ${expectError(`SELECT ${remove(G2A, R2PUB)}`, groupNotFound)}
            ${expectError(`SELECT ${remove(GMISSING, R2PUB)}`, groupNotFound)}
            ${expectError(`SELECT ${remove(null, R2PUB)}`, groupNotFound)}
            ${expectError(`SELECT ${remove(G1A, null)}`, '22023:Recipe is required')}
            ${check(`${remove(G1A, R2PUB)} IS NULL`, 'not the last ghost: null')}
            ${check(`${remove(G1A, R2PUB)} IS NULL`, 'repeating is a no-op')}
            ${check(`${ghostIds(G1A)} = ARRAY[]::text[]`, 'the ghost is gone for member 1')}`)}
        ${check(`${snapshots(R2PUB)} = 1 AND ${groupsOf(R2PUB)} = ${sorted([G8A])}`, 'the other group keeps its ghost and the snapshot')}
        ${unapproved.map(user => as(user, expectError(`SELECT ${remove(G8A, R2PUB)}`, groupDenied))).join('\n')}
        ${as(8, check(`${remove(G8A, R2PUB)} = '${path}'`, 'the last ghost returns the photo path'))}
        ${check(`${snapshots(R2PUB)} = 0 AND ${groupsOf(R2PUB)} = ARRAY[]::text[]`, 'no snapshot and no membership left')}
        ${member(G1A, R1PUB)}
        ${as(1, check(`${remove(G1A, R1PUB)} IS NULL`, 'a readable membership is removed too'))}
        ${check(`${groupsOf(R1PUB)} = ARRAY[]::text[]`, 'the readable membership is gone')}`);
    isolated(`
        ${member(G1A, R2PUB)}
        INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(8)}', '${R2PUB}');
        ${hide(2, R2PUB)}
        UPDATE public.recipe_snapshots SET image_thumb_path = '${path}' WHERE recipe_id = '${R2PUB}';
        ${as(1, check(`${remove(G1A, R2PUB)} IS NULL`, 'a like still references the snapshot'))}
        ${check(`${snapshots(R2PUB)} = 1`, 'the snapshot stays for the like')}
        ${as(8, check(`public.remove_unavailable_favourite('${R2PUB}') = '${path}'`, 'the last like deletes it'))}
        ${check(`${snapshots(R2PUB)} = 0`, 'no snapshot left')}`);
});

test('deleting a group or a profile removes its ghosts and the snapshot with the last one', () => {
    isolated(`
        ${member(G1A, R2PUB)}
        ${hide(2, R2PUB)}
        ${check(`${snapshots(R2PUB)} = 1`, 'the ghost has a snapshot')}
        ${as(1, `SELECT public.delete_recipe_group('${G1A}');`)}
        ${check(`${snapshots(R2PUB)} = 0`, 'the group deletion removed the last ghost and the snapshot')}`);
    isolated(`
        ${member(G8A, R2PUB)}
        ${hide(2, R2PUB)}
        ${check(`${snapshots(R2PUB)} = 1`, 'the ghost has a snapshot')}
        DELETE FROM auth.users WHERE id = '${uid(8)}';
        ${check(`${snapshots(R2PUB)} = 0 AND ${groupsOf(R2PUB)} = ARRAY[]::text[]`, 'the profile deletion removed the last ghost')}`);
});

test('snapshot photos are readable by the owner of a ghost in a group, and no longer after its removal', () => {
    const path = snapshotPath(R2PUB);
    isolated(`
        ${member(G8A, R2PUB)}
        ${hide(2, R2PUB)}
        INSERT INTO storage.objects(bucket_id, name) VALUES ('${bucket}', '${path}');
        UPDATE public.recipe_snapshots SET image_thumb_path = '${path}' WHERE recipe_id = '${R2PUB}';
        ${as(8, check(visible(path), 'the group ghost owner reads the copy'))}
        ${as(1, check(`NOT ${visible(path)}`, 'a user without a ghost does not'))}
        ${as(2, check(visible(path), 'the creator does'))}
        ${as(8, `SELECT ${remove(G8A, R2PUB)};`)}
        ${as(8, check(`NOT ${visible(path)}`, 'the former ghost owner no longer reads it'))}`);
});

test('a hide that waits for a concurrent add keeps the membership and snapshots the recipe', async () => {
    const cleanup = `DELETE FROM public.recipe_group_memberships WHERE recipe_id = '${R2PUB}'; DELETE FROM public.recipe_snapshots;
        UPDATE public.recipes SET is_published = true WHERE id = '${R2PUB}';`;
    const a = session(container, `BEGIN; ${asUser(1)} ${setGroups(R2PUB, [G1A])}; SELECT 'ADDED';`, 'ADDED', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_group_hide'; ${asUser(2)}
            SELECT public.set_recipe_published('${R2PUB}', false); SELECT 'B:hidden'; COMMIT;`);
        await waitForLock(container, 'fcookbook_group_hide');
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:hidden$/m);
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_group_memberships WHERE group_id = '${G1A}' AND recipe_id = '${R2PUB}';`), '1');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${R2PUB}';`), '1');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

test('recipe_group_ghosts: RLS on, no policies, no client grants, indexed by recipe; the group cascade, added_by set null', () => {
    isolated(`
        ${ghostTable}
        ${check(`(SELECT relrowsecurity FROM pg_class WHERE oid = 'public.recipe_group_ghosts'::regclass)`, 'RLS on')}
        ${check(`NOT EXISTS (SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = 'recipe_group_ghosts')`, 'no policies')}
        ${['anon', 'authenticated', 'service_role'].map(role => check(
            `NOT has_table_privilege('${role}', 'public.recipe_group_ghosts', 'SELECT,INSERT,UPDATE,DELETE')`, `${role} has no grant`)).join('\n')}
        ${check(`(SELECT string_agg(conname || ':' || confdeltype::text, ',' ORDER BY conname) FROM pg_constraint
            WHERE conrelid = 'public.recipe_group_ghosts'::regclass AND contype = 'f') =
            'recipe_group_ghosts_added_by_fkey:n,recipe_group_ghosts_group_id_fkey:c'`, 'group cascade, added_by set null, no recipe key')}
        ${check(`(SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid = 'public.recipe_group_ghosts'::regclass
            AND contype = 'p') = 'PRIMARY KEY (group_id, recipe_id)'`, 'primary key (group_id, recipe_id)')}
        ${check(`EXISTS (SELECT FROM pg_index i WHERE i.indrelid = 'public.recipe_group_ghosts'::regclass
            AND i.indkey[0] = (SELECT attnum FROM pg_attribute WHERE attrelid = i.indrelid AND attname = 'recipe_id'))`, 'recipe_id index')}
        ${check(`EXISTS (SELECT FROM pg_index i WHERE i.indrelid = 'public.recipe_group_ghosts'::regclass
            AND i.indkey[0] = (SELECT attnum FROM pg_attribute WHERE attrelid = i.indrelid AND attname = 'added_by'))`, 'added_by index')}`);
});

test('deleting a recipe moves memberships of groups not owned by the deleter to ghost rows, which list as ghosts', () => {
    isolated(`
        ${ghostTable}
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id, added_by, added_at) VALUES
            ('${G1A}', '${R2PUB}', '${uid(1)}', '2026-03-01T00:00:00Z'), ('${G8A}', '${R2PUB}', '${uid(8)}', '2026-03-02T00:00:00Z'),
            ('${G2A}', '${R2PUB}', '${uid(2)}', '2026-03-03T00:00:00Z'), ('${G3A}', '${R2PUB}', '${uid(3)}', '2026-03-04T00:00:00Z');
        ${deleteRecipe(2, R2PUB)}
        ${check(`${ghostRows(R2PUB)} = ${sorted([G1A, G8A, G3A])}`, 'other users\' memberships became ghost rows; the deleter\'s went')}
        ${check(`(SELECT added_by::text || '|' || added_at::text FROM public.recipe_group_ghosts WHERE group_id = '${G1A}' AND recipe_id = '${R2PUB}')
            = '${uid(1)}|' || '2026-03-01T00:00:00Z'::timestamptz::text`, 'the ghost row keeps added_by and added_at')}
        ${check(`${snapshots(R2PUB)} = 1 AND ${snapshotValue(R2PUB, 'deleted_by')} = '${uid(2)}'
            AND ${snapshotValue(R2PUB, 'source_thumb_path')} = '${R2PUB}/u2/thumb.webp'
            AND ${snapshotValue(R2PUB, 'ingredient_count')} = 1
            AND ${snapshotValue(R2PUB, 'recipe_created_at')} = '2026-02-01T00:00:00Z'::timestamptz`,
            'the snapshot of the published recipe is written from the full row, with the deleter and the photo source')}
        ${as(1, `
            ${check(`${ghostIds(G1A)} = ARRAY['${R2PUB}']`, 'the ghost row lists as a ghost of the group')}
            ${check(`${ghostOf(G1A, R2PUB)} - 'categories' - 'created_at' - 'added_at' = jsonb_build_object('id', '${R2PUB}',
                'title', 'Каша', 'cooking_time_minutes', 20, 'servings', 2, 'difficulty', 'easy', 'ingredient_count', 1,
                'creator_name', 'test_2', 'image_thumb_path', NULL::text, 'is_unavailable', true)`, 'the same card fields')}
            ${check(`(${ghostOf(G1A, R2PUB)}->>'created_at')::timestamptz = '2026-02-01T00:00:00Z'
                AND (${ghostOf(G1A, R2PUB)}->>'added_at')::timestamptz = '2026-03-01T00:00:00Z'`, 'creation time and membership date')}
            ${check(`${ghostIds(G1B)} = ARRAY[]::text[]`, 'another own group has none')}`)}
        ${as(3, check(`${ghostIds(G3A)} = ARRAY['${R2PUB}']`, 'the administrator\'s group keeps a ghost'))}
        ${as(2, check(`${ghostIds(G2A)} = ARRAY[]::text[]`, 'the deleter has none'))}
        ${member(G2A, R2OLD)} ${member(G3A, R2OLD)}
        ${deleteRecipe(3, R2OLD)}
        ${check(`${ghostRows(R2OLD)} = ${sorted([G2A])} AND ${snapshots(R2OLD)} = 1`,
            'an administrator\'s deletion leaves the creator a ghost and drops the administrator\'s own membership')}
        ${member(G2A, R2HID)}
        ${deleteRecipe(2, R2HID)}
        ${check(`${ghostRows(R2HID)} = ARRAY[]::text[] AND ${snapshots(R2HID)} = 0`, 'only the deleter\'s groups: no ghost, no snapshot')}`);
});

test('ghost rows and ghost memberships merge in one list, newest recipe first; hide then delete keeps the hide snapshot', () => {
    const path = snapshotPath(R2PUB);
    isolated(`
        ${ghostTable}
        ${member(G1A, R2PUB, '2026-03-01T00:00:00Z')} ${member(G1A, R2OLD)} ${member(G1A, FILL(0))}
        ${hide(2, R2PUB)} ${hide(2, R2OLD)}
        UPDATE public.recipe_snapshots SET image_thumb_path = '${path}' WHERE recipe_id = '${R2PUB}';
        ${deleteRecipe(2, R2PUB)} ${deleteRecipe(2, FILL(0))}
        ${check(`${ghostRows(R2PUB)} = ${sorted([G1A])} AND ${groupsOf(R2OLD)} = ${sorted([G1A])}`,
            'the deleted hidden recipe moved to a ghost row, the hidden one stays a membership')}
        ${check(`${snapshotValue(R2PUB, 'image_thumb_path')} = '${path}' AND ${snapshotValue(R2PUB, 'source_thumb_path')} = '${R2PUB}/u2/thumb.webp'
            AND ${snapshotValue(R2PUB, 'deleted_by')} = '${uid(2)}'`, 'the hide snapshot is kept, with its photo and the deleter')}
        ${as(1, `${check(`${ghostIds(G1A)} = ARRAY['${R2PUB}', '${R2OLD}', '${FILL(0)}']`, 'one list, newest recipe first')}
            ${check(`(${ghostOf(G1A, R2PUB)}->>'image_thumb_path') = '${path}'
                AND (${ghostOf(G1A, R2PUB)}->>'added_at')::timestamptz = '2026-03-01T00:00:00Z'`, 'the deleted ghost keeps its photo and date')}`)}`);
});

test('removing a ghost row works only in the caller\'s group; the snapshot goes with the last reference of any kind', () => {
    const path = snapshotPath(R2PUB);
    isolated(`
        ${ghostTable}
        ${member(G1A, R2PUB)} ${member(G8A, R2PUB)}
        ${deleteRecipe(2, R2PUB)}
        UPDATE public.recipe_snapshots SET image_thumb_path = '${path}' WHERE recipe_id = '${R2PUB}';
        ${as(2, expectError(`SELECT ${remove(G1A, R2PUB)}`, groupNotFound))}
        ${unapproved.map(user => as(user, expectError(`SELECT ${remove(G1A, R2PUB)}`, groupDenied))).join('\n')}
        ${as(1, `
            ${check(`${remove(G1A, R2PUB)} IS NULL`, 'not the last ghost: null')}
            ${check(`${remove(G1A, R2PUB)} IS NULL`, 'repeating is a no-op')}
            ${check(`${ghostIds(G1A)} = ARRAY[]::text[]`, 'the ghost is gone for member 1')}`)}
        ${check(`${ghostRows(R2PUB)} = ${sorted([G8A])} AND ${snapshots(R2PUB)} = 1`, 'the other ghost row keeps the snapshot')}
        ${as(8, check(`${remove(G8A, R2PUB)} = '${path}'`, 'the last ghost row returns the photo path'))}
        ${check(`${snapshots(R2PUB)} = 0 AND ${ghostRows(R2PUB)} = ARRAY[]::text[]`, 'no snapshot and no ghost row left')}`);
    isolated(`
        ${ghostTable}
        ${member(G1A, R2PUB)}
        INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(8)}', '${R2PUB}');
        ${deleteRecipe(2, R2PUB)}
        UPDATE public.recipe_snapshots SET image_thumb_path = '${path}' WHERE recipe_id = '${R2PUB}';
        ${as(8, check(`public.remove_unavailable_favourite('${R2PUB}') IS NULL`, 'the ghost row still references the snapshot'))}
        ${check(`${snapshots(R2PUB)} = 1`, 'the snapshot stays for the ghost row')}
        ${as(1, check(`${remove(G1A, R2PUB)} = '${path}'`, 'the last reference, a ghost row, deletes it'))}
        ${check(`${snapshots(R2PUB)} = 0`, 'no snapshot left')}`);
    isolated(`
        ${ghostTable}
        ${member(G1A, R2PUB)}
        INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(8)}', '${R2PUB}');
        ${deleteRecipe(2, R2PUB)}
        ${as(1, check(`${remove(G1A, R2PUB)} IS NULL`, 'a like still references the snapshot'))}
        ${check(`${snapshots(R2PUB)} = 1`, 'the snapshot stays for the like')}`);
});

test('deleting a group or a profile removes its ghost rows and the snapshot with the last one', () => {
    isolated(`
        ${ghostTable}
        ${member(G1A, R2PUB)}
        ${deleteRecipe(2, R2PUB)}
        ${check(`${snapshots(R2PUB)} = 1`, 'the ghost row has a snapshot')}
        ${as(1, `SELECT public.delete_recipe_group('${G1A}');`)}
        ${check(`${ghostRows(R2PUB)} = ARRAY[]::text[] AND ${snapshots(R2PUB)} = 0`, 'the group deletion removed the ghost row and the snapshot')}`);
    isolated(`
        ${ghostTable}
        ${member(G8A, R2PUB)} ${member(G1A, R2PUB)}
        ${deleteRecipe(2, R2PUB)}
        DELETE FROM auth.users WHERE id = '${uid(8)}';
        ${check(`${ghostRows(R2PUB)} = ${sorted([G1A])} AND ${snapshots(R2PUB)} = 1`, 'the profile deletion removed only its ghost row')}
        DELETE FROM public.recipe_groups WHERE id = '${G1A}';
        ${check(`${snapshots(R2PUB)} = 0`, 'the last ghost row went with its group')}`);
});

test('the deleting client gets the photo to copy when another user\'s group holds the recipe', () => {
    const thumb = `${R2PUB}/u2/thumb.webp`;
    isolated(`
        ${ghostTable}
        ${member(G3A, R2PUB)}
        ${as(3, check(`public.recipe_snapshot_pending_image('${R2PUB}') IS NULL`, 'only the caller\'s own group: no copy'))}
        ${as(2, check(`public.recipe_snapshot_pending_image('${R2PUB}') = '${thumb}'`, 'the administrator\'s group needs a copy when the creator deletes'))}
        DELETE FROM public.recipe_group_memberships WHERE group_id = '${G3A}';
        ${member(G2A, R2PUB)}
        ${as(2, check(`public.recipe_snapshot_pending_image('${R2PUB}') IS NULL`, 'only the creator\'s own group: no copy for the creator'))}
        ${as(3, check(`public.recipe_snapshot_pending_image('${R2PUB}') = '${thumb}'`, 'the creator\'s group needs a copy when the administrator deletes'))}`);
});

test('snapshot photos of a deleted recipe are readable by the owner of a ghost row, and no longer after its removal', () => {
    const path = snapshotPath(R2PUB);
    isolated(`
        ${ghostTable}
        ${member(G8A, R2PUB)} ${member(G1B, R2PUB)}
        ${deleteRecipe(2, R2PUB)}
        INSERT INTO storage.objects(bucket_id, name) VALUES ('${bucket}', '${path}');
        UPDATE public.recipe_snapshots SET image_thumb_path = '${path}' WHERE recipe_id = '${R2PUB}';
        ${as(8, check(visible(path), 'the ghost row owner reads the copy'))}
        ${as(3, check(`NOT ${visible(path)}`, 'a user without a ghost does not'))}
        ${as(8, `SELECT ${remove(G8A, R2PUB)};`)}
        ${check(`${snapshots(R2PUB)} = 1`, 'the other ghost row keeps the snapshot')}
        ${as(8, check(`NOT ${visible(path)}`, 'the former ghost owner no longer reads it'))}
        ${as(1, check(visible(path), 'the remaining ghost owner still does'))}`);
});

test('a delete that waits for a concurrent add moves the new membership to a ghost row', async () => {
    const cleanup = `DELETE FROM public.recipe_group_memberships WHERE recipe_id = '${R2OLD}';
        DELETE FROM public.recipe_group_ghosts; DELETE FROM public.recipe_snapshots;
        INSERT INTO public.recipes(id, title, description, created_by, is_published, created_at, servings, difficulty)
            VALUES ('${R2OLD}', 'Суп', '', '${uid(2)}', true, '2025-12-01T00:00:00Z', 4, 'medium') ON CONFLICT DO NOTHING;`;
    assert.equal(sql(container, `SELECT to_regclass('public.recipe_group_ghosts') IS NOT NULL;`), 't', 'recipe_group_ghosts exists');
    const a = session(container, `BEGIN; ${asUser(1)} ${setGroups(R2OLD, [G1A])}; SELECT 'ADDED';`, 'ADDED', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_group_delete'; ${asUser(2)}
            SELECT public.delete_recipe('${R2OLD}'); SELECT 'B:deleted'; COMMIT;`);
        await waitForLock(container, 'fcookbook_group_delete');
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:deleted$/m);
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_group_ghosts WHERE group_id = '${G1A}' AND recipe_id = '${R2OLD}';`), '1');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${R2OLD}';`), '1');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

// A hide and a deletion of the only other user's group holding the recipe, in either order, leave no snapshot behind.
const RACE = group(6);
const raceSetup = `INSERT INTO public.recipe_groups(id, owner_id, name, position) VALUES ('${RACE}', '${uid(1)}', 'Гонка', 4);
    ${member(RACE, R2PUB)}`;
const raceCleanup = `DELETE FROM public.recipe_groups WHERE id = '${RACE}'; DELETE FROM public.recipe_group_memberships WHERE recipe_id = '${R2PUB}';
    DELETE FROM public.recipe_snapshots; UPDATE public.recipes SET is_published = true WHERE id = '${R2PUB}';`;
const hideStatement = `${asUser(2)} SELECT public.set_recipe_published('${R2PUB}', false);`;
const groupDeleteStatement = `${asUser(1)} SELECT public.delete_recipe_group('${RACE}');`;

async function raceHideAndGroupDelete(first, second, applicationName) {
    sql(container, raceSetup);
    const a = session(container, `BEGIN; ${first} SELECT 'FIRST_DONE';`, 'FIRST_DONE', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='${applicationName}'; ${second} SELECT 'B:done'; COMMIT;`);
        const waited = await waitForLock(container, applicationName).then(() => true, () => false);
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:done$/m);
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_groups WHERE id = '${RACE}';`), '0', 'the group is gone');
        assert.equal(sql(container, `SELECT is_published FROM public.recipes WHERE id = '${R2PUB}';`), 'f', 'the recipe is hidden');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${R2PUB}';`), '0',
            'no snapshot without a ghost reference remains');
        assert.ok(waited, 'the second transaction waits for the first');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, raceCleanup);
    }
}

test('a group deletion that waits for a concurrent hide removes the snapshot with the last membership', async () => {
    await raceHideAndGroupDelete(hideStatement, groupDeleteStatement, 'fcookbook_group_race_delete');
});

test('a hide that waits for a concurrent group deletion writes no snapshot', async () => {
    await raceHideAndGroupDelete(groupDeleteStatement, hideStatement, 'fcookbook_group_race_hide');
});

test('the migration changes no other function, policy, grant or trigger', () => {
    assert.equal(untouchedAfter, untouchedBefore);
});

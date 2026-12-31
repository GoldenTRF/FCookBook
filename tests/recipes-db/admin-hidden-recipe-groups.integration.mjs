// Issue #199 (ADR 0014, owner decisions 2026-12-27 and 2026-12-31): an approved administrator puts into and removes from
// their own groups any recipe they can read, other users' hidden recipes included; other callers keep own and published
// recipes only. A hidden recipe that enters a group of a user other than its creator gets its snapshot at once, so it
// becomes a normal group ghost (ADR 0024) when the administrator later loses the role. Runs only against the guarded
// disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, session, waitForLock, uid, asUser, helpers, literal } from './support.mjs';

const container = process.env.ADMIN_HIDDEN_GROUPS_TEST_CONTAINER;
const target = '20261231100000_admin_hidden_recipe_groups.sql';
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member; 7 blocked admin.
const pad = n => String(n).padStart(12, '0');
const recipe = n => `5000199a-0000-4000-8000-${pad(n)}`;
const group = n => `6000199a-0000-4000-8000-${pad(n)}`;
// Rn = own recipe of account n (hidden); R1PUB published of member 1; R2PUB published, R2HID hidden (with a photo) of member 2.
const own = n => recipe(n);
const R1PUB = recipe(11), R2PUB = recipe(21), R2HID = recipe(22), MISSING = recipe(99);
const FILL = n => recipe(100 + n);
// Gn: a group of account n; G3B a second group of the administrator.
const G = n => group(n), G3B = group(13);
const unapproved = [4, 5, 6, 7];
const photo = `${R2HID}/u2/thumb.webp`;

const setter = 'public.set_recipe_group_memberships(uuid,uuid[])';
const trigger = 'recipe_group_memberships_snapshot_hidden_recipe';
const recipeNotFound = 'P0002:Recipe not found';
const groupDenied = '42501:Recipe group access denied';
const full = 'FC001:Recipe group is full';

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition}, ${literal(message)});`;
const errorOf = `CREATE FUNCTION pg_temp.error_of(statement text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE state text; message text;
BEGIN
    BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS state = RETURNED_SQLSTATE, message = MESSAGE_TEXT; END;
    RETURN coalesce(state || ':' || message, 'success');
END $$;`;
const expectError = (statement, expected) => check(`pg_temp.error_of(${literal(statement)}) = ${literal(expected)}`,
    `${statement.slice(0, 120)} fails with ${expected}`);
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const isolated = body => sql(container, `BEGIN; ${helpers} ${errorOf} ${body} ROLLBACK;`);
const as = (user, body) => `${asUser(user)} ${body} RESET ROLE;`;
const ids = list => `ARRAY[${list.map(id => `'${id}'`).join(', ')}]::uuid[]`;
const setGroups = (recipeId, groups) => `SELECT public.set_recipe_group_memberships('${recipeId}', ${ids(groups)})`;
const member = (groupId, id) => `INSERT INTO public.recipe_group_memberships(group_id, recipe_id) VALUES ('${groupId}', '${id}');`;
// As the superuser: every membership of a recipe, readable or not.
const groupsOf = id => `(SELECT coalesce(array_agg(group_id::text ORDER BY group_id), ARRAY[]::text[])
    FROM public.recipe_group_memberships WHERE recipe_id = '${id}')`;
const inGroups = (id, list) => `${groupsOf(id)} = ARRAY[${[...list].sort().map(g => `'${g}'`).join(', ')}]::text[]`;
const snapshots = id => `(SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${id}')`;
const snapshotValue = (id, column) => `(SELECT ${column} FROM public.recipe_snapshots WHERE recipe_id = '${id}')`;
const ghostIds = groupId => `(SELECT coalesce(array_agg(e->>'id' ORDER BY n), ARRAY[]::text[])
    FROM jsonb_array_elements(public.list_unavailable_group_recipes('${groupId}')) WITH ORDINALITY AS t(e, n))`;
const remove = (groupId, id) => `public.remove_unavailable_group_recipe('${groupId}', '${id}')`;
const demote = n => `UPDATE public.profiles SET role = 'member' WHERE id = '${uid(n)}';`;
const block = n => `UPDATE public.profiles SET status = 'blocked' WHERE id = '${uid(n)}';`;

// Everything the migration must leave as it was, apart from the function it redefines and the trigger it adds.
const ownFunctions = ['set_recipe_group_memberships(uuid,uuid[])', 'snapshot_hidden_recipe_on_group_add()'];
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')
            AND p.oid::regprocedure::text NOT IN (${ownFunctions.map(literal).join(', ')})),
    (SELECT string_agg(concat_ws('|', schemaname, tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY schemaname, tablename, policyname)
        FROM pg_policies WHERE schemaname IN ('public', 'storage')),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v')),
    (SELECT string_agg(t.tgrelid::regclass::text || ':' || t.tgname, ',' ORDER BY 1)
        FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgname <> '${trigger}')));`;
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
    // A missing target migration shows as failing behavior, never as a missing file.
    if (existsSync(`${dir}/${target}`)) sql(container, readFileSync(`${dir}/${target}`, 'utf8'));
    untouchedAfter = sql(container, untouched);
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;');
    for (const name of migrations.filter(name => name > target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `BEGIN;
        INSERT INTO public.recipes(id, title, description, created_by, is_published, created_at, image_thumb_path, image_full_path) VALUES
            ${[1, 2, 3, 4, 5, 6, 7].map(n => `('${own(n)}', 'Своё ${n}', '', '${uid(n)}', false, '2026-01-0${n}T00:00:00Z', NULL, NULL)`).join(', ')},
            ('${R1PUB}', 'Пирог', '', '${uid(1)}', true, '2026-02-01T00:00:00Z', NULL, NULL),
            ('${R2PUB}', 'Каша', '', '${uid(2)}', true, '2026-02-02T00:00:00Z', NULL, NULL),
            ('${R2HID}', 'Секрет', '', '${uid(2)}', false, '2026-02-03T00:00:00Z', '${photo}', '${R2HID}/u2/full.webp');
        INSERT INTO public.recipes(id, title, description, created_by, is_published, created_at)
            SELECT ('5000199a-0000-4000-8000-' || lpad((100 + n)::text, 12, '0'))::uuid, 'Блюдо ' || n, '', '${uid(2)}', true,
                '2025-01-01T00:00:00Z'::timestamptz + n * interval '1 minute' FROM generate_series(0, 48) n;
        INSERT INTO public.recipe_category_memberships(recipe_id, category_id) VALUES ('${R2HID}', 'salad');
        INSERT INTO public.recipe_groups(id, owner_id, name, position) VALUES
            ${[1, 2, 3, 4, 5, 6, 7].map(n => `('${G(n)}', '${uid(n)}', 'Группа ${n}', 20)`).join(', ')},
            ('${G3B}', '${uid(3)}', 'Вторая', 21);
        COMMIT;`);
});

test('the setter keeps its signature and grants; the snapshot trigger is a definer function nobody executes directly', () => {
    isolated(`
        ${check(`has_function_privilege('authenticated', '${setter}', 'EXECUTE') AND NOT has_function_privilege('anon', '${setter}', 'EXECUTE')
            AND NOT has_function_privilege('service_role', '${setter}', 'EXECUTE')`, 'the setter is executable only by authenticated')}
        ${check(`(SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = to_regprocedure('${setter}'))`,
            'the setter is definer with an empty search_path')}
        ${check(`EXISTS (SELECT FROM pg_trigger t WHERE t.tgname = '${trigger}' AND t.tgrelid = 'public.recipe_group_memberships'::regclass
            AND t.tgfoid = to_regprocedure('public.snapshot_hidden_recipe_on_group_add()') AND t.tgenabled = 'O')`,
            'an insert trigger on memberships runs snapshot_hidden_recipe_on_group_add')}
        ${check(`(SELECT p.prosecdef AND p.proconfig = ARRAY['search_path=""'] FROM pg_proc p
            WHERE p.oid = to_regprocedure('public.snapshot_hidden_recipe_on_group_add()'))`, 'the trigger function is definer with an empty search_path')}
        ${['anon', 'authenticated', 'service_role'].map(role => check(
            `NOT has_function_privilege('${role}', 'public.snapshot_hidden_recipe_on_group_add()', 'EXECUTE')`,
            `${role} does not execute the trigger function`)).join('\n')}`);
});

test('adding: members put own and published recipes; the administrator also other users\' hidden ones; others are refused', () => {
    isolated(`
        ${as(1, `${setGroups(own(1), [G(1)])}; ${setGroups(R2PUB, [G(1)])};
            ${expectError(setGroups(R2HID, [G(1)]), recipeNotFound)}
            ${expectError(setGroups(MISSING, [G(1)]), recipeNotFound)}`)}
        ${as(3, `${setGroups(own(3), [G(3)])}; ${setGroups(R2PUB, [G(3)])}; ${setGroups(R2HID, [G(3), G3B])};
            ${expectError(setGroups(MISSING, [G(3)]), recipeNotFound)}`)}
        ${check(`${inGroups(own(1), [G(1)])} AND ${inGroups(R2PUB, [G(1), G(3)])} AND ${inGroups(own(3), [G(3)])}`,
            'own and published recipes are added by members and the administrator')}
        ${check(inGroups(R2HID, [G(3), G3B]), 'the administrator adds another user\'s hidden recipe to their own groups only')}
        ${unapproved.map(n => as(n, [own(n), R2PUB, R2HID].map(id => expectError(setGroups(id, [G(n)]), groupDenied)).join('\n'))).join('\n')}
        ${anonymous} ${[R1PUB, R2PUB, R2HID].map(id => check(`pg_temp.error_of(${literal(setGroups(id, [G(1)]))}) LIKE '42501:%'`,
            `anonymous is refused for ${id}`)).join('\n')}`);
});

test('removing: members remove own and published recipes; the administrator also other users\' hidden ones', () => {
    isolated(`
        ${[own(1), R2PUB, R2HID].map(id => member(G(1), id)).join('\n')}
        ${[own(3), R2PUB, R2HID].map(id => member(G(3), id)).join('\n')}
        ${unapproved.map(n => [own(n), R2PUB, R2HID].map(id => member(G(n), id)).join('\n')).join('\n')}
        ${as(1, `${setGroups(own(1), [])}; ${setGroups(R2PUB, [])};
            ${expectError(setGroups(R2HID, []), recipeNotFound)}`)}
        ${check(`${inGroups(own(1), [])} AND ${groupsOf(R2HID)} @> ARRAY['${G(1)}']`, 'a member removes readable recipes, not a hidden foreign one')}
        ${as(3, `${setGroups(own(3), [])}; ${setGroups(R2PUB, [])}; ${setGroups(R2HID, [])};`)}
        ${check(`NOT ${groupsOf(R2HID)} @> ARRAY['${G(3)}'] AND NOT ${groupsOf(R2PUB)} @> ARRAY['${G(3)}'] AND ${inGroups(own(3), [])}`,
            'the administrator removes own, published and other users\' hidden recipes')}
        ${unapproved.map(n => as(n, [own(n), R2PUB, R2HID].map(id => expectError(setGroups(id, []), groupDenied)).join('\n'))).join('\n')}
        ${check(unapproved.map(n => `${groupsOf(own(n))} = ARRAY['${G(n)}']`).join(' AND '), 'unapproved callers removed nothing')}
        ${anonymous} ${check(`pg_temp.error_of(${literal(setGroups(R2PUB, []))}) LIKE '42501:%'`, 'anonymous is refused')}`);
});

test('a hidden recipe the administrator can read counts toward the 50; after losing the role it is a ghost, not counted', () => {
    isolated(`
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id)
            SELECT '${G(3)}', ('5000199a-0000-4000-8000-' || lpad((100 + n)::text, 12, '0'))::uuid FROM generate_series(0, 48) n;
        ${as(3, `${setGroups(R2HID, [G(3)])}; ${expectError(setGroups(R2PUB, [G(3)]), full)}`)}
        ${demote(3)}
        ${as(3, `${setGroups(R2PUB, [G(3)])};
            ${check(`${ghostIds(G(3))} = ARRAY['${R2HID}']`, 'the former administrator sees the hidden recipe as a ghost')}`)}
        ${check(`(SELECT count(*) FROM public.recipe_group_memberships WHERE group_id = '${G(3)}') = 51`, 'the ghost was not counted')}`);
});

test('adding an already hidden recipe to another user\'s group writes its snapshot without a photo; other adds write none', () => {
    isolated(`
        ${as(1, setGroups(own(1), [G(1)]) + ';')}
        ${as(3, `${setGroups(own(3), [G(3)])}; ${setGroups(R2PUB, [G(3)])};`)}
        ${check(`${snapshots(own(1))} = 0 AND ${snapshots(own(3))} = 0 AND ${snapshots(R2PUB)} = 0`,
            'own hidden recipes in own groups and published recipes get no snapshot')}
        ${as(3, `${setGroups(R2HID, [G(3)])};
            ${check(`${ghostIds(G(3))} = ARRAY[]::text[]`, 'the administrator still reads the recipe: no ghost')}
            ${check(`public.recipe_snapshot_pending_image('${R2HID}') IS NULL`, 'a never-public photo is not offered for a copy')}`)}
        ${check(`${snapshots(R2HID)} = 1 AND ${snapshotValue(R2HID, 'title')} = 'Секрет'
            AND ${snapshotValue(R2HID, 'categories')} = '[{"id":"salad","name":"Салат"}]'::jsonb
            AND ${snapshotValue(R2HID, 'creator_name')} = 'test_2'
            AND ${snapshotValue(R2HID, 'recipe_created_at')} = '2026-02-03T00:00:00Z'::timestamptz
            AND ${snapshotValue(R2HID, 'source_thumb_path')} IS NULL AND ${snapshotValue(R2HID, 'image_thumb_path')} IS NULL
            AND ${snapshotValue(R2HID, 'deleted_by')} IS NULL`, 'the snapshot of the hidden recipe, without a photo source')}
        ${as(2, check(`public.recipe_snapshot_pending_image('${R2HID}') IS NULL`, 'the creator is not offered a copy either'))}`);
});

test('an existing snapshot is kept as it is when the administrator adds the recipe', () => {
    isolated(`
        UPDATE public.recipes SET is_published = true WHERE id = '${R2HID}';
        INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(1)}', '${R2HID}');
        ${as(2, `SELECT public.set_recipe_published('${R2HID}', false);`)}
        ${check(`${snapshotValue(R2HID, 'source_thumb_path')} = '${photo}'`, 'hiding a liked recipe snapshots it with the published photo')}
        ${as(3, setGroups(R2HID, [G(3)]) + ';')}
        ${check(`${snapshots(R2HID)} = 1 AND ${snapshotValue(R2HID, 'source_thumb_path')} = '${photo}'`, 'the existing snapshot is unchanged')}`);
});

test('the administrator moving a hidden recipe between own groups keeps the snapshot made at hide time', () => {
    const row = `(SELECT to_jsonb(s) FROM public.recipe_snapshots s WHERE s.recipe_id = '${R2HID}')`;
    isolated(`
        UPDATE public.recipes SET is_published = true WHERE id = '${R2HID}';
        ${as(3, setGroups(R2HID, [G(3)]) + ';')}
        ${as(2, `SELECT public.set_recipe_published('${R2HID}', false);`)}
        UPDATE public.recipe_snapshots SET image_thumb_path = 'snapshots/${R2HID}/thumb.webp' WHERE recipe_id = '${R2HID}';
        ${check(`${snapshotValue(R2HID, 'source_thumb_path')} = '${photo}'`, 'hiding snapshots the recipe with the published photo')}
        CREATE TEMP TABLE before_move AS SELECT ${row} AS snapshot;
        ${as(3, setGroups(R2HID, [G3B]) + ';')}
        ${check(`${snapshots(R2HID)} = 1 AND ${row} = (SELECT snapshot FROM before_move)`, 'the snapshot row is unchanged by the move')}
        ${check(inGroups(R2HID, [G3B]), 'the recipe is only in the new group')}`);
});

test('after losing the role or being blocked, the recipe stays a ghost; its removal drops the snapshot with the last reference', () => {
    isolated(`
        ${as(3, setGroups(R2HID, [G(3), G3B]) + ';')}
        ${block(3)}
        ${as(3, check(`pg_temp.error_of('SELECT public.list_unavailable_group_recipes(''${G(3)}'')') LIKE '42501:%'`,
            'a blocked administrator reads no group'))}
        ${check(`${snapshots(R2HID)} = 1`, 'blocking keeps the snapshot')}
        UPDATE public.profiles SET status = 'approved', role = 'member' WHERE id = '${uid(3)}';
        ${as(3, `
            ${check(`${ghostIds(G(3))} = ARRAY['${R2HID}'] AND ${ghostIds(G3B)} = ARRAY['${R2HID}']`, 'a ghost in both groups')}
            ${expectError(setGroups(R2HID, []), recipeNotFound)}
            ${check(`${remove(G(3), R2HID)} IS NULL`, 'removing one ghost returns no photo')}`)}
        ${check(`${snapshots(R2HID)} = 1 AND ${inGroups(R2HID, [G3B])}`, 'the other membership keeps the snapshot')}
        ${as(3, check(`${remove(G3B, R2HID)} IS NULL`, 'the last ghost has no photo either'))}
        ${check(`${snapshots(R2HID)} = 0 AND ${inGroups(R2HID, [])}`, 'the snapshot goes with the last reference')}`);
});

test('the administrator removing the recipe drops the snapshot it wrote', () => {
    isolated(`
        ${as(3, `${setGroups(R2HID, [G(3)])}; ${setGroups(R2HID, [])};`)}
        ${check(`${snapshots(R2HID)} = 0`, 'no reference, no snapshot')}`);
});

test('republishing deletes the snapshot and restores the card; hiding again makes a ghost again', () => {
    isolated(`
        ${as(3, setGroups(R2HID, [G(3)]) + ';')}
        ${demote(3)}
        ${as(2, `SELECT public.set_recipe_published('${R2HID}', true);`)}
        ${check(`${snapshots(R2HID)} = 0`, 'republishing deletes the snapshot')}
        ${as(3, check(`${ghostIds(G(3))} = ARRAY[]::text[] AND public.can_read_recipe('${R2HID}')`, 'a normal card again'))}
        ${as(2, `SELECT public.set_recipe_published('${R2HID}', false);`)}
        ${as(3, check(`${ghostIds(G(3))} = ARRAY['${R2HID}']`, 'hidden again: a ghost again'))}`);
});

test('the author deleting the hidden recipe leaves a ghost row in the administrator\'s group', () => {
    isolated(`
        ${as(3, setGroups(R2HID, [G(3)]) + ';')}
        ${as(2, `SELECT public.delete_recipe('${R2HID}');`)}
        ${check(`(SELECT array_agg(group_id::text) FROM public.recipe_group_ghosts WHERE recipe_id = '${R2HID}') = ARRAY['${G(3)}']
            AND ${snapshotValue(R2HID, 'deleted_by')} = '${uid(2)}'`, 'a ghost row and the snapshot with the deleter')}
        ${as(3, `${check(`${ghostIds(G(3))} = ARRAY['${R2HID}']`, 'the administrator gets the ghost')}
            ${check(`${remove(G(3), R2HID)} IS NULL`, 'removable, no photo')}`)}
        ${check(`${snapshots(R2HID)} = 0`, 'the snapshot goes with the ghost row')}`);
});

// Committed state between the two sessions: the hidden recipe of member 2 in no group and without a snapshot.
async function raceAdminAddAndPublish(first, second, applicationName) {
    const cleanup = `DELETE FROM public.recipe_group_memberships WHERE recipe_id = '${R2HID}';
        DELETE FROM public.recipe_snapshots WHERE recipe_id = '${R2HID}';
        UPDATE public.recipes SET is_published = false WHERE id = '${R2HID}';`;
    const a = session(container, `BEGIN; ${first} SELECT 'FIRST_DONE';`, 'FIRST_DONE', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='${applicationName}'; ${second} SELECT 'B:done'; COMMIT;`);
        const waited = await waitForLock(container, applicationName).then(() => true, () => false);
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:done$/m);
        assert.equal(sql(container, `SELECT is_published FROM public.recipes WHERE id = '${R2HID}';`), 't', 'the recipe is published');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_group_memberships WHERE group_id = '${G(3)}' AND recipe_id = '${R2HID}';`),
            '1', 'the administrator\'s membership is kept');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${R2HID}';`), '0',
            'no snapshot of a published recipe remains');
        assert.ok(waited, 'the second transaction waits for the first');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
}
const adminAdd = `${asUser(3)} ${setGroups(R2HID, [G(3)])};`;
const authorPublish = `${asUser(2)} SELECT public.set_recipe_published('${R2HID}', true);`;

test('an administrator add that waits for a concurrent publication writes no snapshot', async () => {
    await raceAdminAddAndPublish(authorPublish, adminAdd, 'fcookbook_admin_add_after_publish');
});

test('a publication that waits for a concurrent administrator add removes the snapshot the add wrote', async () => {
    await raceAdminAddAndPublish(adminAdd, authorPublish, 'fcookbook_publish_after_admin_add');
});

test('the migration changes no other function, policy, grant or trigger', () => {
    assert.equal(untouchedAfter, untouchedBefore);
});

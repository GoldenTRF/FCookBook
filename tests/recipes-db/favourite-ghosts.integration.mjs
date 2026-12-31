// Issue #202, ADR 0024: unavailable recipes in «Избранное» (ghost cards): recipe_snapshots, likes that outlive a hidden or
// deleted recipe, list_unavailable_favourites, remove_unavailable_favourite, recipe_snapshot_pending_image,
// set_recipe_snapshot_image and the snapshot folder of the recipe-images bucket. Runs only against the guarded disposable
// container.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, session, waitForLock, uid, asUser, helpers, literal, saveV2 } from './support.mjs';

const container = process.env.GHOSTS_TEST_CONTAINER;
const target = '20261228120000_favourite_ghosts.sql';
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts (username test_<n>): 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected;
// 6 blocked member; 7 blocked admin. Account 8 is an approved member added here, with no likes.
const recipe = n => `5000202a-0000-4000-8000-${String(n).padStart(12, '0')}`;
// PUB: published by member 1, with facts, two dish types, two ingredients and a photo. OWN2: published by member 2.
const PUB = recipe(1), OWN2 = recipe(2), MISSING = recipe(99);
const PUB_THUMB = `${PUB}/u1/thumb.webp`, PUB_FULL = `${PUB}/u1/full.webp`;
const snapshotPath = (id, ext = 'webp') => `snapshots/${id}/thumb.${ext}`;
const bucket = 'recipe-images';

const lister = 'public.list_unavailable_favourites()';
const remover = 'public.remove_unavailable_favourite(uuid)';
const pending = 'public.recipe_snapshot_pending_image(uuid)';
const attacher = 'public.set_recipe_snapshot_image(uuid,text)';

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regclass('public.recipe_snapshots') IS NULL OR to_regprocedure('${lister}') IS NULL
        OR to_regprocedure('${remover}') IS NULL OR to_regprocedure('${pending}') IS NULL OR to_regprocedure('${attacher}') IS NULL THEN
        RAISE EXCEPTION 'Missing favourite ghost capability: recipe_snapshots, ${lister}, ${remover}, ${pending} or ${attacher}';
    END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${body} ROLLBACK;`);

const ghosts = `public.list_unavailable_favourites()`;
const ghostIds = `(SELECT coalesce(array_agg(e->>'id' ORDER BY n), ARRAY[]::text[]) FROM jsonb_array_elements(${ghosts}) WITH ORDINALITY AS t(e, n))`;
const ghostOf = id => `(SELECT e FROM jsonb_array_elements(${ghosts}) e WHERE e->>'id' = '${id}')`;
// The readable «Избранное» read as the service sends it (ADR 0023).
const readableList = `(SELECT coalesce(array_agg(r.id::text ORDER BY public.favorited_at(r) DESC, r.id), ARRAY[]::text[])
    FROM public.recipes r WHERE public.favorited_at(r) IS NOT NULL)`;
const snapshots = id => `(SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${id}')`;
const snapshotValue = (id, column) => `(SELECT ${column} FROM public.recipe_snapshots WHERE recipe_id = '${id}')`;
const likes = (where = 'true') => `(SELECT count(*) FROM public.recipe_favorites WHERE ${where})`;
const likedBy = (user, id) => likes(`user_id = '${uid(user)}' AND recipe_id = '${id}'`);
const seedLikes = rows => `INSERT INTO public.recipe_favorites(user_id, recipe_id, created_at) VALUES ${rows.map(([user, id, at]) =>
    `('${uid(user)}', '${id}', ${at ? literal(at) : 'now()'})`).join(', ')};`;
const as = (user, body) => `${asUser(user)} ${body} RESET ROLE;`;
const hide = (user, id) => as(user, `SELECT public.set_recipe_published('${id}', false);`);
const publish = (user, id) => as(user, `SELECT public.set_recipe_published('${id}', true);`);
const remove = (user, id) => as(user, `SELECT public.remove_unavailable_favourite('${id}');`);
const deleteRecipe = (user, id) => as(user, `SELECT public.delete_recipe('${id}');`);
const savePublished = (id, title, published) => saveV2({ id: `'${id}'`, title: literal(title),
    categories: "ARRAY['salad']::text[]", published: String(published) });
// Storage rows as the Storage API writes and reads them, under the caller's policies.
const insertObject = name => `INSERT INTO storage.objects(bucket_id, name) VALUES ('${bucket}', ${literal(name)})`;
const seedObject = name => `INSERT INTO storage.objects(bucket_id, name) VALUES ('${bucket}', ${literal(name)});`;
const visible = name => `EXISTS (SELECT FROM storage.objects WHERE bucket_id = '${bucket}' AND name = ${literal(name)})`;
const deleteObject = name => `DELETE FROM storage.objects WHERE bucket_id = '${bucket}' AND name = ${literal(name)};`;
const stored = name => `(SELECT count(*) FROM storage.objects WHERE bucket_id = '${bucket}' AND name = ${literal(name)})`;
const unapproved = [4, 5, 6, 7];

// Everything the migration must leave as it was, apart from its own objects and the hide trigger it replaces.
const ownFunctions = ['list_unavailable_favourites', 'remove_unavailable_favourite', 'recipe_snapshot_pending_image',
    'set_recipe_snapshot_image', 'reset_recipe_favorites_on_hide', 'write_recipe_snapshot', 'snapshot_recipe_on_publication_change',
    'snapshot_recipe_on_delete', 'drop_recipe_snapshot_without_ghosts', 'recipe_snapshot_image_recipe_id', 'can_delete_recipe_snapshot_image',
    'can_read_recipe_snapshot_image'];
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')
            AND p.proname NOT IN (${ownFunctions.map(literal).join(', ')})),
    (SELECT string_agg(concat_ws('|', schemaname, tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY schemaname, tablename, policyname)
        FROM pg_policies WHERE schemaname = 'public' OR (schemaname = 'storage' AND policyname NOT LIKE 'recipe_snapshot_images_%')),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v') AND c.relname <> 'recipe_snapshots'),
    (SELECT string_agg(t.tgrelid::regclass::text || ':' || t.tgname, ',' ORDER BY 1)
        FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgname NOT IN ('recipes_reset_favorites_on_hide',
            'recipes_snapshot_on_publication_change', 'recipes_snapshot_on_delete', 'recipe_favorites_drop_snapshot_without_ghosts'))));`;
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
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;');
    // The fingerprint is taken around the target migration alone; the suite then runs against the full chain, whose later
    // migrations may rewrite these functions (20261228140000_recipe_groups_dialog adds group ghosts).
    sql(container, readFileSync(`${dir}/${target}`, 'utf8'));
    untouchedAfter = sql(container, untouched);
    for (const name of migrations.filter(name => name > target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `BEGIN;
        INSERT INTO auth.users VALUES ('${uid(8)}');
        INSERT INTO public.profiles(id, username, status) VALUES ('${uid(8)}', 'test_8', 'approved');
        INSERT INTO public.recipes(id, title, description, created_by, is_published, cooking_time_minutes, servings, difficulty,
            image_thumb_path, image_full_path) VALUES
            ('${PUB}', 'Пирог', '', '${uid(1)}', true, 45, 4, 'hard', '${PUB_THUMB}', '${PUB_FULL}'),
            ('${OWN2}', 'Каша', '', '${uid(2)}', true, NULL, 1, 'medium', NULL, NULL);
        INSERT INTO public.recipe_category_memberships(recipe_id, category_id) VALUES ('${PUB}', 'baking'), ('${PUB}', 'dessert');
        INSERT INTO public.recipe_ingredients(recipe_id, name, ordinal) VALUES ('${PUB}', 'Мука', 0), ('${PUB}', 'Сахар', 1);
        ${seedObject(PUB_THUMB)} ${seedObject(PUB_FULL)}
        COMMIT;`);
});

after(() => {
    if (container) sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;');
});

test('the snapshot table has no client access; the functions are definer, empty search_path, executable only by authenticated', () => {
    const attributes = (signature, volatility, result) => check(`(SELECT p.prosecdef AND p.provolatile = '${volatility}'
        AND p.proconfig = ARRAY['search_path=""'] AND p.prorettype = '${result}'::regtype FROM pg_proc p
        WHERE p.oid = to_regprocedure('${signature}'))`, `${signature}: definer, ${volatility}, empty search_path, ${result}`);
    const executable = signature => ['anon', 'authenticated', 'service_role'].map(role => check(
        `${role === 'authenticated' ? '' : 'NOT '}has_function_privilege('${role}', '${signature}', 'EXECUTE')`,
        `${role} ${role === 'authenticated' ? 'executes' : 'does not execute'} ${signature}`)).join('\n') + check(
        `NOT EXISTS (SELECT FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = to_regprocedure('${signature}') AND a.grantee = 0)`,
        `PUBLIC does not execute ${signature}`);
    isolated(`
        ${attributes(lister, 's', 'jsonb')} ${attributes(remover, 'v', 'text')} ${attributes(pending, 's', 'text')} ${attributes(attacher, 'v', 'boolean')}
        ${[lister, remover, pending, attacher].map(executable).join('\n')}
        ${check(`(SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.recipe_snapshots'::regclass)`, 'row-level security is on')}
        ${check(`NOT EXISTS (SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = 'recipe_snapshots')`, 'no policies')}
        ${['anon', 'authenticated', 'service_role'].map(role => ['SELECT', 'INSERT', 'UPDATE', 'DELETE'].map(privilege =>
            check(`NOT has_table_privilege('${role}', 'public.recipe_snapshots', '${privilege}')`, `${role} has no ${privilege}`)).join('\n')).join('\n')}
        ${check(`NOT EXISTS (SELECT FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prorettype = 'trigger'::regtype
            AND p.proname IN ('snapshot_recipe_on_publication_change', 'snapshot_recipe_on_delete', 'drop_recipe_snapshot_without_ghosts')
            AND (has_function_privilege('authenticated', p.oid, 'EXECUTE') OR has_function_privilege('anon', p.oid, 'EXECUTE')))`,
            'trigger functions are not executable by clients')}
        ${check(`to_regprocedure('public.reset_recipe_favorites_on_hide()') IS NULL`, 'the hide reset is gone')}
        ${check(`NOT EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'public.recipe_favorites'::regclass AND contype = 'f'
            AND confrelid = 'public.recipes'::regclass)`, 'likes no longer reference recipes')}
        ${check(`EXISTS (SELECT FROM pg_constraint WHERE conrelid = 'public.recipe_favorites'::regclass AND contype = 'f'
            AND confrelid = 'public.profiles'::regclass AND confdeltype = 'c')`, 'likes still cascade from profiles')}
        ${asUser(2)} ${expectState('SELECT count(*) FROM public.recipe_snapshots', '42501')} RESET ROLE;`);
});

test('hiding keeps every like, snapshots the card, and shows a ghost only to likers who can no longer read it', () => {
    isolated(`
        ${seedLikes([[1, PUB, null], [2, PUB, '2026-03-01T10:00:00Z'], [3, PUB, null], [7, PUB, null], [8, OWN2, null]])}
        ${hide(1, PUB)}
        ${check(`${likes(`recipe_id = '${PUB}'`)} = 4`, 'every like stays')}
        ${check(`${snapshots(PUB)} = 1`, 'a snapshot is written')}
        ${check(`${snapshotValue(PUB, 'deleted_by')} IS NULL AND ${snapshotValue(PUB, 'image_thumb_path')} IS NULL`, 'no deleter, no photo yet')}
        ${asUser(2)}
        ${check(`${ghostIds} = ARRAY['${PUB}']`, 'member 2 has one ghost')}
        ${check(`${ghostOf(PUB)} - 'favorited_at' - 'categories' = jsonb_build_object('id', '${PUB}', 'title', 'Пирог',
            'cooking_time_minutes', 45, 'servings', 4, 'difficulty', 'hard', 'ingredient_count', 2, 'creator_name', 'test_1',
            'image_thumb_path', NULL::text, 'is_unavailable', true)`, 'the ghost has the card fields as they were')}
        ${check(`ARRAY(SELECT c->>'id' FROM jsonb_array_elements(${ghostOf(PUB)}->'categories') c) = ARRAY['dessert', 'baking']
            AND NOT EXISTS (SELECT FROM jsonb_array_elements(${ghostOf(PUB)}->'categories') c WHERE coalesce(c->>'name', '') = '')`,
            'the dish types keep their ids and names, in display order')}
        ${check(`(${ghostOf(PUB)}->>'favorited_at')::timestamptz = '2026-03-01T10:00:00Z'::timestamptz`, 'the ghost keeps the like date')}
        ${check(`${readableList} = ARRAY[]::text[]`, 'the readable list no longer has it')}
        RESET ROLE;
        ${as(1, `${check(`${ghostIds} = ARRAY[]::text[] AND ${readableList} = ARRAY['${PUB}']`, 'the creator keeps a normal card')}`)}
        ${as(3, `${check(`${ghostIds} = ARRAY[]::text[] AND ${readableList} = ARRAY['${PUB}']`, 'the admin keeps a normal card')}`)}
        ${as(8, `${check(`${ghostIds} = ARRAY[]::text[]`, 'a user without a like on it has no ghost')}`)}
        ${unapproved.map(user => as(user, expectState(`SELECT ${ghosts}`, '42501'))).join('\n')}
        ${anonymous} ${expectState(`SELECT ${ghosts}`, '42501')}`);
});

test('hiding through save_recipe_v2 snapshots too; a recipe liked only by its creator gets no snapshot', () => {
    isolated(`
        ${seedLikes([[2, OWN2, null], [1, OWN2, null]])}
        ${as(2, `SELECT ${savePublished(OWN2, 'Каша 2', false)};`)}
        ${check(`${snapshots(OWN2)} = 1 AND ${snapshotValue(OWN2, 'title')} = 'Каша'
            AND ${snapshotValue(OWN2, 'ingredient_count')} = 0 AND ${snapshotValue(OWN2, 'categories')} = '[]'::jsonb`,
            'save_recipe hiding writes the snapshot of the published content, not of this call\'s edits')}
        ${as(1, check(`${ghostIds} = ARRAY['${OWN2}']`, 'member 1 sees the ghost'))}
        ${publish(2, OWN2)}
        RESET ROLE; DELETE FROM public.recipe_favorites WHERE user_id = '${uid(1)}';
        ${hide(2, OWN2)}
        ${check(`${snapshots(OWN2)} = 0 AND ${likedBy(2, OWN2)} = 1`, 'only the creator\'s like: no snapshot, the like stays')}`);
});

test('hiding and editing in one save_recipe_v2 call snapshots the published card; the ghost never shows the edits', () => {
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${as(1, `SELECT ${savePublished(PUB, 'Новый пирог', false)};`)}
        ${check(`(SELECT title FROM public.recipes WHERE id = '${PUB}') = 'Новый пирог'`, 'the edit is saved')}
        ${check(`${snapshotValue(PUB, 'title')} = 'Пирог' AND ${snapshotValue(PUB, 'cooking_time_minutes')} = 45
            AND ${snapshotValue(PUB, 'servings')} = 4 AND ${snapshotValue(PUB, 'difficulty')} = 'hard'
            AND ${snapshotValue(PUB, 'ingredient_count')} = 2 AND ${snapshotValue(PUB, 'source_thumb_path')} = '${PUB_THUMB}'
            AND ARRAY(SELECT c->>'id' FROM jsonb_array_elements(${snapshotValue(PUB, 'categories')}) c) = ARRAY['dessert', 'baking']`,
            'the snapshot holds the published facts, dish types, ingredient count and photo')}
        ${as(2, check(`${ghostOf(PUB)}->>'title' = 'Пирог' AND (${ghostOf(PUB)}->>'servings')::integer = 4
            AND (${ghostOf(PUB)}->>'ingredient_count')::integer = 2`, 'the ghost shows the published card'))}`);
});

test('editing a hidden recipe does not change its snapshot', () => {
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${hide(1, PUB)}
        ${as(1, `SELECT ${savePublished(PUB, 'Новый пирог', null)};`)}
        UPDATE public.recipes SET servings = 9 WHERE id = '${PUB}';
        ${hide(3, PUB)}
        ${check(`${snapshotValue(PUB, 'title')} = 'Пирог' AND ${snapshotValue(PUB, 'servings')} = 4
            AND ${snapshotValue(PUB, 'ingredient_count')} = 2`, 'the snapshot keeps the hidden-time card')}
        ${as(2, check(`${ghostOf(PUB)}->>'title' = 'Пирог'`, 'the ghost shows the last public title'))}`);
});

test('republishing deletes the snapshot and the ghost becomes a normal card with its like', () => {
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${hide(1, PUB)} ${publish(1, PUB)}
        ${check(`${snapshots(PUB)} = 0 AND ${likedBy(2, PUB)} = 1`, 'no snapshot, the like stays')}
        ${as(2, check(`${ghostIds} = ARRAY[]::text[] AND ${readableList} = ARRAY['${PUB}']`, 'member 2 has a normal card again'))}
        UPDATE public.recipes SET title = 'Пирог' WHERE id = '${PUB}';
        ${check(`${snapshots(PUB)} = 0`, 'a content change of a published recipe writes nothing')}`);
});

test('deleting a recipe leaves a ghost for other likers, not for the deleter', () => {
    isolated(`
        ${seedLikes([[1, PUB, null], [2, PUB, null], [8, PUB, null]])}
        ${deleteRecipe(1, PUB)}
        ${check(`NOT EXISTS (SELECT FROM public.recipes WHERE id = '${PUB}')`, 'the recipe is really deleted')}
        ${check(`${likedBy(1, PUB)} = 0 AND ${likedBy(2, PUB)} = 1 AND ${likedBy(8, PUB)} = 1`, 'the deleter\'s like goes, the others stay')}
        ${check(`${snapshots(PUB)} = 1 AND ${snapshotValue(PUB, 'deleted_by')} = '${uid(1)}' AND ${snapshotValue(PUB, 'title')} = 'Пирог'
            AND ${snapshotValue(PUB, 'ingredient_count')} = 2`, 'the snapshot has the card and the deleter')}
        ${as(2, check(`${ghostIds} = ARRAY['${PUB}']`, 'member 2 sees the ghost'))}
        ${as(1, check(`${ghostIds} = ARRAY[]::text[]`, 'the deleter has no ghost'))}`);
    isolated(`
        ${seedLikes([[1, PUB, null]])}
        ${deleteRecipe(1, PUB)}
        ${check(`${snapshots(PUB)} = 0 AND ${likes()} = 0`, 'no other liker: no snapshot and no like')}`);
});

test('a recipe hidden and then deleted keeps the snapshot taken when it was hidden', () => {
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${hide(1, PUB)}
        UPDATE public.recipes SET title = 'Тайный пирог' WHERE id = '${PUB}';
        ${deleteRecipe(1, PUB)}
        ${check(`${snapshotValue(PUB, 'title')} = 'Пирог' AND ${snapshotValue(PUB, 'deleted_by')} = '${uid(1)}'`,
            'the hidden-time snapshot stays and records the deleter')}
        ${as(2, check(`${ghostOf(PUB)}->>'title' = 'Пирог'`, 'the ghost shows the hidden-time title'))}
        ${seedObject(snapshotPath(PUB))}
        ${as(1, check(`public.set_recipe_snapshot_image('${PUB}', '${snapshotPath(PUB)}')`,
            'the deleter attaches a copy of the hidden-time photo, which was still the recipe photo'))}`);
});

// The ghost may show only a photo that was public (ADR 0024 decision 5): the thumbnail of the recipe when its snapshot
// was written. A photo added or replaced while hidden is never a source, on the hide, a stale repeated hide or the delete.
const NEW_THUMB = `${PUB}/u2/thumb.webp`, NEW_FULL = `${PUB}/u2/full.webp`;
const changePhoto = (thumb, full) => `UPDATE public.recipes SET image_thumb_path = ${thumb ? literal(thumb) : 'NULL'},
    image_full_path = ${full ? literal(full) : 'NULL'} WHERE id = '${PUB}';`;

test('a photo added while hidden is never offered or attached, whoever deletes the recipe', () => {
    for (const deleter of [1, 3]) {
        isolated(`
            ${seedLikes([[2, PUB, null]])}
            ${changePhoto(null, null)}
            ${hide(1, PUB)}
            ${changePhoto(NEW_THUMB, NEW_FULL)} ${seedObject(NEW_THUMB)} ${seedObject(NEW_FULL)}
            ${as(deleter, check(`public.recipe_snapshot_pending_image('${PUB}') IS NULL`, 'a photo added while hidden is not offered'))}
            ${hide(deleter, PUB)}
            ${as(deleter, check(`public.recipe_snapshot_pending_image('${PUB}') IS NULL`, 'a stale repeated hide does not offer it either'))}
            ${seedObject(snapshotPath(PUB))}
            ${deleteRecipe(deleter, PUB)}
            ${as(deleter, check(`NOT public.set_recipe_snapshot_image('${PUB}', '${snapshotPath(PUB)}')`,
                `the deleter (account ${deleter}) cannot attach a copy: nothing was public`))}
            ${check(`${snapshotValue(PUB, 'image_thumb_path')} IS NULL`, 'the snapshot has no photo')}
            ${as(2, check(`${ghostOf(PUB)}->>'image_thumb_path' IS NULL`, 'the ghost shows the placeholder'))}`);
    }
});

test('a photo replaced while hidden: the ghost keeps the hide-time copy or the placeholder, never the new photo', () => {
    // The hide-time copy was attached: it stays through the replacement and the delete.
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${hide(1, PUB)}
        ${as(1, check(`public.recipe_snapshot_pending_image('${PUB}') = '${PUB_THUMB}'`, 'the hide offers the public photo'))}
        ${seedObject(snapshotPath(PUB))}
        ${as(1, `SELECT public.set_recipe_snapshot_image('${PUB}', '${snapshotPath(PUB)}');`)}
        ${changePhoto(NEW_THUMB, NEW_FULL)} ${seedObject(NEW_THUMB)}
        ${hide(1, PUB)}
        ${as(1, check(`public.recipe_snapshot_pending_image('${PUB}') IS NULL`, 'a snapshot with a photo offers nothing'))}
        ${deleteRecipe(1, PUB)}
        ${as(2, check(`${ghostOf(PUB)}->>'image_thumb_path' = '${snapshotPath(PUB)}'`, 'the ghost keeps the hide-time copy'))}`);
    // No copy was attached at hide time (an old client or a failed copy): the replaced photo is never offered.
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${hide(1, PUB)}
        ${as(1, check(`public.recipe_snapshot_pending_image('${PUB}') = '${PUB_THUMB}'`,
            'a stale repeated hide still offers the hide-time photo while it is the recipe photo'))}
        ${changePhoto(NEW_THUMB, NEW_FULL)} ${seedObject(NEW_THUMB)}
        ${hide(1, PUB)}
        ${as(1, check(`public.recipe_snapshot_pending_image('${PUB}') IS NULL`, 'the photo replaced while hidden is not offered'))}
        ${seedObject(snapshotPath(PUB))}
        ${deleteRecipe(1, PUB)}
        ${as(1, check(`NOT public.set_recipe_snapshot_image('${PUB}', '${snapshotPath(PUB)}')`,
            'the deleter cannot attach a copy: the hide-time photo is gone'))}
        ${as(2, check(`${ghostOf(PUB)}->>'image_thumb_path' IS NULL`, 'the ghost shows the placeholder'))}`);
});

test('an administrator hiding or deleting someone else\'s recipe leaves the same ghost', () => {
    isolated(`
        ${seedLikes([[2, PUB, null], [3, PUB, null]])}
        ${hide(3, PUB)}
        ${as(2, check(`${ghostIds} = ARRAY['${PUB}']`, 'ghost after the administrator hides'))}
        ${as(3, check(`${ghostIds} = ARRAY[]::text[]`, 'the administrator still reads it'))}
        ${deleteRecipe(3, PUB)}
        ${check(`${likedBy(3, PUB)} = 0 AND ${snapshotValue(PUB, 'deleted_by')} = '${uid(3)}'`, 'the administrator\'s own like goes')}
        ${as(2, check(`${ghostIds} = ARRAY['${PUB}']`, 'ghost after the administrator deletes'))}`);
});

test('remove_unavailable_favourite removes only the caller\'s like and deletes the snapshot with the last ghost', () => {
    isolated(`
        ${seedLikes([[2, PUB, null], [8, PUB, null], [2, OWN2, null]])}
        ${deleteRecipe(1, PUB)}
        UPDATE public.recipe_snapshots SET image_thumb_path = '${snapshotPath(PUB)}' WHERE recipe_id = '${PUB}';
        ${asUser(2)}
        ${check(`public.remove_unavailable_favourite('${PUB}') IS NULL`, 'not the last ghost: null')}
        ${check(`public.remove_unavailable_favourite('${PUB}') IS NULL`, 'repeating is a no-op')}
        ${check(`${ghostIds} = ARRAY[]::text[]`, 'the ghost is gone for member 2')}
        RESET ROLE;
        ${check(`${snapshots(PUB)} = 1 AND ${likedBy(8, PUB)} = 1 AND ${likedBy(2, OWN2)} = 1`, 'the other ghost and likes stay')}
        ${as(8, check(`public.remove_unavailable_favourite('${PUB}') = '${snapshotPath(PUB)}'`, 'the last ghost returns the photo path'))}
        ${check(`${snapshots(PUB)} = 0 AND ${likes(`recipe_id = '${PUB}'`)} = 0`, 'no snapshot and no likes left')}
        ${as(2, check(`public.remove_unavailable_favourite('${OWN2}') IS NULL`, 'a readable recipe: the like is removed, null'))}
        ${check(`${likedBy(2, OWN2)} = 0`, 'the readable like is gone')}
        ${as(2, `${expectState(`SELECT public.remove_unavailable_favourite(NULL)`, '22023')}
            ${check(`public.remove_unavailable_favourite('${MISSING}') IS NULL`, 'an unknown recipe is a no-op')}`)}
        ${unapproved.map(user => as(user, expectState(`SELECT public.remove_unavailable_favourite('${PUB}')`, '42501'))).join('\n')}
        ${anonymous} ${expectState(`SELECT public.remove_unavailable_favourite('${PUB}')`, '42501')}`);
});

test('removing the last ghost of a hidden recipe deletes the snapshot even if the creator\'s like stays', () => {
    isolated(`
        ${seedLikes([[1, PUB, null], [2, PUB, null]])}
        ${hide(1, PUB)}
        ${as(2, check(`public.remove_unavailable_favourite('${PUB}') IS NULL`, 'no photo: null'))}
        ${check(`${snapshots(PUB)} = 0 AND ${likedBy(1, PUB)} = 1`, 'snapshot deleted, the creator\'s like stays')}`);
});

test('a profile deletion removes its likes and the snapshot of its last ghost', () => {
    isolated(`
        ${seedLikes([[2, PUB, null], [8, PUB, null]])}
        ${deleteRecipe(1, PUB)}
        DELETE FROM auth.users WHERE id = '${uid(8)}';
        ${check(`${snapshots(PUB)} = 1`, 'another ghost remains')}
        DELETE FROM auth.users WHERE id = '${uid(2)}';
        ${check(`${snapshots(PUB)} = 0 AND ${likes()} = 0`, 'the last ghost owner gone: no snapshot')}`);
});

test('recipe_snapshot_pending_image returns the photo to copy only to editors while the snapshot has none', () => {
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${as(1, check(`public.recipe_snapshot_pending_image('${PUB}') = '${PUB_THUMB}'`,
            'published: the public photo a delete would snapshot'))}
        ${as(2, expectState(`SELECT public.recipe_snapshot_pending_image('${PUB}')`, '42501'))}
        ${hide(1, PUB)}
        ${as(1, check(`public.recipe_snapshot_pending_image('${PUB}') = '${PUB_THUMB}'`, 'the creator gets the thumbnail path'))}
        ${as(3, check(`public.recipe_snapshot_pending_image('${PUB}') = '${PUB_THUMB}'`, 'the administrator gets it too'))}
        ${as(2, expectState(`SELECT public.recipe_snapshot_pending_image('${PUB}')`, '42501'))}
        ${as(1, expectState(`SELECT public.recipe_snapshot_pending_image('${MISSING}')`, '42501'))}
        ${unapproved.map(user => as(user, expectState(`SELECT public.recipe_snapshot_pending_image('${PUB}')`, '42501'))).join('\n')}
        UPDATE public.recipe_snapshots SET image_thumb_path = '${snapshotPath(PUB)}';
        ${as(1, check(`public.recipe_snapshot_pending_image('${PUB}') IS NULL`, 'a snapshot with a photo: null'))}
        UPDATE public.recipe_snapshots SET image_thumb_path = NULL;
        UPDATE public.recipes SET image_thumb_path = NULL, image_full_path = NULL WHERE id = '${PUB}';
        ${as(1, check(`public.recipe_snapshot_pending_image('${PUB}') IS NULL`, 'a recipe without a photo: null'))}
        ${hide(2, OWN2)} UPDATE public.recipes SET image_thumb_path = '${OWN2}/u2/thumb.webp', image_full_path = '${OWN2}/u2/full.webp' WHERE id = '${OWN2}';
        ${as(2, check(`public.recipe_snapshot_pending_image('${OWN2}') IS NULL`, 'hidden without a snapshot: null'))}`);
});

test('recipe_snapshot_pending_image offers the photo of a published recipe only when a delete by the caller writes a snapshot', () => {
    // [likers, caller, photo offered]: the delete trigger keeps a snapshot when a like of anyone but the caller remains.
    const cases = [
        [[], 1, false], [[], 3, false],
        [[1], 1, false], [[1], 3, true],
        [[3], 3, false], [[3], 1, true],
        [[1, 3], 1, true], [[1, 3], 3, true],
        [[2], 1, true], [[2], 3, true],
    ];
    for (const [likers, caller, offered] of cases) {
        const label = `liked by [${likers.join(', ')}], caller ${caller}`;
        isolated(`
            ${likers.length ? seedLikes(likers.map(user => [user, PUB, null])) : ''}
            ${as(caller, check(`public.recipe_snapshot_pending_image('${PUB}') ${offered ? `= '${PUB_THUMB}'` : 'IS NULL'}`,
                `${label}: photo ${offered ? 'offered' : 'not offered'}`))}
            ${deleteRecipe(caller, PUB)}
            ${check(`${snapshots(PUB)} = ${offered ? 1 : 0}`, `${label}: the delete ${offered ? 'writes' : 'writes no'} snapshot`)}`);
    }
});

test('set_recipe_snapshot_image attaches an existing copy once, for an editor or the deleter', () => {
    const path = snapshotPath(PUB);
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${hide(1, PUB)}
        ${seedObject(path)} ${seedObject(snapshotPath(OWN2))} ${seedObject(`snapshots/${PUB}/x/thumb.webp`)}
        ${as(2, expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', '${path}')`, '42501'))}
        ${unapproved.map(user => as(user, expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', '${path}')`, '42501'))).join('\n')}
        ${as(1, `
            ${expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', '${snapshotPath(OWN2)}')`, '22023')}
            ${expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', '${PUB_THUMB}')`, '22023')}
            ${expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', '${snapshotPath(PUB, 'jpg')}')`, '22023')}
            ${expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', 'snapshots/${PUB}/x/thumb.webp')`, '22023')}
            ${expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', NULL)`, '22023')}
            ${check(`public.set_recipe_snapshot_image('${PUB}', '${path}')`, 'the creator attaches the copy')}
            ${check(`NOT public.set_recipe_snapshot_image('${PUB}', '${path}')`, 'a second attach returns false')}`)}
        ${check(`${snapshotValue(PUB, 'image_thumb_path')} = '${path}'`, 'the snapshot has the photo')}
        ${as(2, check(`${ghostOf(PUB)}->>'image_thumb_path' = '${path}'`, 'the ghost lists the photo path'))}
        ${as(3, check(`NOT public.set_recipe_snapshot_image('${OWN2}', '${snapshotPath(OWN2)}')`, 'no snapshot: false'))}`);
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${seedObject(path)}
        ${deleteRecipe(1, PUB)}
        ${as(3, expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', '${path}')`, '42501'))}
        ${as(2, expectState(`SELECT public.set_recipe_snapshot_image('${PUB}', '${path}')`, '42501'))}
        ${as(1, check(`public.set_recipe_snapshot_image('${PUB}', '${path}')`, 'the deleter attaches the copy'))}
        ${check(`${snapshotValue(PUB, 'image_thumb_path')} = '${path}'`, 'the snapshot of the deleted recipe has the photo')}`);
    isolated(`
        ${seedObject(path)}
        ${deleteRecipe(1, PUB)}
        ${as(1, check(`NOT public.set_recipe_snapshot_image('${PUB}', '${path}')`, 'deleted without other likers: false'))}`);
});

test('snapshot files: editors upload; ghost owners and editors read; unreferenced files are readable and deletable only by editors, or by anyone once the recipe is gone', () => {
    const path = snapshotPath(PUB);
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${hide(1, PUB)}
        ${as(1, `${insertObject(path)};`)}
        ${as(3, `${insertObject(snapshotPath(PUB, 'jpg'))};`)}
        ${as(2, expectState(insertObject(`snapshots/${PUB}/other.webp`), '42501'))}
        ${as(8, expectState(insertObject(`snapshots/${PUB}/other.webp`), '42501'))}
        ${unapproved.map(user => as(user, expectState(insertObject(`snapshots/${PUB}/u${user}.webp`), '42501'))).join('\n')}
        ${as(1, `${expectState(insertObject(`snapshots/${MISSING}/thumb.webp`), '42501')}
            ${expectState(insertObject('snapshots/not-a-uuid/thumb.webp'), '42501')}
            ${expectState(insertObject(`snapshots/${PUB.toUpperCase()}/thumb.webp`), '42501')}`)}
        ${as(2, `${check(`NOT ${visible(path)}`, 'an unattached copy of a still-hidden recipe stays private to its editors')}
            ${deleteObject(path)}`)}
        ${as(8, `${check(`NOT ${visible(path)}`, 'also for an approved user without a like')} ${deleteObject(path)}`)}
        ${check(`${stored(path)} = 1`, 'non-readers cannot delete an unattached copy of an existing recipe')}
        ${as(1, check(`public.set_recipe_snapshot_image('${PUB}', '${path}')`, 'attached'))}
        ${as(2, check(`${visible(path)} AND NOT ${visible(PUB_THUMB)}`, 'the ghost owner reads the copy, not the original'))}
        ${as(8, check(`NOT ${visible(path)}`, 'an approved user without a like does not read it'))}
        ${as(1, check(visible(path), 'the creator reads it'))}
        ${as(3, check(visible(path), 'the administrator reads it'))}
        ${unapproved.map(user => as(user, check(`NOT ${visible(path)}`, `account ${user} does not read it`))).join('\n')}
        ${as(1, deleteObject(path))} ${as(3, deleteObject(path))}
        ${check(`${stored(path)} = 1`, 'a referenced copy is not deletable')}
        ${as(2, check(`public.remove_unavailable_favourite('${PUB}') = '${path}'`, 'the last ghost returns the path'))}
        ${as(2, `${check(`NOT ${visible(path)}`, 'the former ghost owner no longer reads the copy of the hidden recipe')}
            ${deleteObject(path)}`)}
        ${check(`${stored(path)} = 1`, 'the former ghost owner\'s cleanup is refused while the recipe exists (TD-18)')}
        ${as(1, deleteObject(path))}
        ${check(`${stored(path)} = 0`, 'the creator deletes an unreferenced copy')}
        ${as(1, `${insertObject(path)};`)}
        ${deleteRecipe(1, PUB)}
        ${as(2, deleteObject(path))}
        ${check(`${stored(path)} = 0`, 'once the recipe is gone the former ghost owner removes the leftover copy')}`);
    isolated(`
        ${seedLikes([[2, PUB, null]])}
        ${as(1, `${insertObject(path)};`)}
        ${deleteRecipe(1, PUB)}
        ${as(1, `SELECT public.set_recipe_snapshot_image('${PUB}', '${path}');`)}
        ${as(2, check(visible(path), 'the ghost owner of a deleted recipe reads the copy'))}
        ${as(8, `${check(`NOT ${visible(path)}`, 'others do not')} ${deleteObject(path)}`)}
        ${check(`${stored(path)} = 1`, 'still referenced')}
        ${as(2, `SELECT public.remove_unavailable_favourite('${PUB}');`)}
        ${as(8, deleteObject(path))}
        ${check(`${stored(path)} = 0`, 'any approved user removes an unreferenced copy of a deleted recipe')}`);
    isolated(`
        ${as(1, `${insertObject(path)};`)}
        ${publish(1, PUB)}
        ${as(2, `${check(`NOT ${visible(path)}`, 'a stray copy of a published recipe stays private')} ${deleteObject(path)}`)}
        ${check(`${stored(path)} = 1`, 'members cannot delete it')}
        ${as(1, deleteObject(path))}
        ${check(`${stored(path)} = 0`, 'the creator removes it after publishing')}`);
});

test('concurrent removal of the last two ghosts deletes the snapshot exactly once', async () => {
    const setup = `${seedLikes([[2, PUB, null], [8, PUB, null]])} UPDATE public.recipes SET is_published = false WHERE id = '${PUB}';
        UPDATE public.recipe_snapshots SET image_thumb_path = '${snapshotPath(PUB)}' WHERE recipe_id = '${PUB}';`;
    const cleanup = `DELETE FROM public.recipe_favorites WHERE recipe_id = '${PUB}'; DELETE FROM public.recipe_snapshots;
        UPDATE public.recipes SET is_published = true WHERE id = '${PUB}';`;
    sql(container, setup);
    const a = session(container, `BEGIN; ${asUser(2)} SELECT 'A:' || coalesce(public.remove_unavailable_favourite('${PUB}'), 'null');
        SELECT 'A_DONE';`, 'A_DONE', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_ghost_remove_b'; ${asUser(8)}
            SELECT 'B:' || coalesce(public.remove_unavailable_favourite('${PUB}'), 'null'); COMMIT;`);
        await waitForLock(container, 'fcookbook_ghost_remove_b');
        a.finish('COMMIT;'); released = true;
        const [left, right] = await Promise.all([a.done, b.done]);
        assert.match(left, /^A:null$/m, 'the first removal leaves the other ghost');
        assert.match(right, new RegExp(`^B:${snapshotPath(PUB)}$`, 'm'), 'the waiting removal deletes the snapshot');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${PUB}';`), '0');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

test('a hide that waits for a concurrent like keeps that like and snapshots the recipe', async () => {
    const cleanup = `DELETE FROM public.recipe_favorites WHERE recipe_id = '${PUB}'; DELETE FROM public.recipe_snapshots;
        UPDATE public.recipes SET is_published = true WHERE id = '${PUB}';`;
    const a = session(container, `BEGIN; ${asUser(2)} SELECT 'A:' || public.set_recipe_favorite('${PUB}', true); SELECT 'LIKE_SET';`,
        'LIKE_SET', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_ghost_hide'; ${asUser(1)}
            SELECT public.set_recipe_published('${PUB}', false); SELECT 'B:hidden'; COMMIT;`);
        await waitForLock(container, 'fcookbook_ghost_hide');
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:hidden$/m);
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_favorites WHERE user_id = '${uid(2)}' AND recipe_id = '${PUB}';`), '1');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_snapshots WHERE recipe_id = '${PUB}';`), '1');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

test('the migration changes no other function, policy, grant or trigger', () => {
    assert.equal(untouchedAfter, untouchedBefore);
});

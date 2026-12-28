// Issue #158, ADR 0023: recipe favourites («Избранное»): the computed field recipes.favorited_at, get_recipe.favorited_at,
// set_recipe_favorite and the reset of other users' likes when a recipe is hidden. Runs only against the guarded
// disposable container.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, session, waitForLock, uid, asUser, helpers, literal, selections } from './support.mjs';

const container = process.env.FAVORITES_TEST_CONTAINER;
const target = '20261228100000_recipe_favorites.sql';
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// ADR 0024 replaces the hide reset and the cascade from recipes; favourite-ghosts.integration.mjs covers that migration.
const favouriteGhosts = '20261228120000_favourite_ghosts.sql';
// legacy.sql accounts (username test_<n>): 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected;
// 6 blocked member; 7 blocked admin.
const recipe = n => `5000158a-0000-4000-8000-${String(n).padStart(12, '0')}`;
// PUB/HIDDEN: published/hidden by member 1. OWN2/OWN2_HIDDEN: member 2. ADMIN_OWN: hidden by the admin.
// OWN_<n>: published by account n (4-7), to show that even an own recipe gives no right. MISSING: no such recipe.
const PUB = recipe(1), HIDDEN = recipe(2), OWN2 = recipe(3), OWN2_HIDDEN = recipe(4), ADMIN_OWN = recipe(5), MISSING = recipe(99);
const ownOf = n => recipe(10 + n);
const field = 'public.favorited_at(public.recipes)';
const setter = 'public.set_recipe_favorite(uuid,boolean)';
const triggerFunction = 'public.reset_recipe_favorites_on_hide()';

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regprocedure('${field}') IS NULL OR to_regprocedure('${setter}') IS NULL THEN
        RAISE EXCEPTION 'Missing favourites capability: ${field} or ${setter}';
    END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${body} ROLLBACK;`);
const favorite = (id, value) => `public.set_recipe_favorite(${id === null ? 'NULL' : `'${id}'`}, ${value === null ? 'NULL' : value})`;
// The computed field as PostgREST reads it: through the recipes table, under the caller's row-level security.
const listed = id => `(SELECT public.favorited_at(r) FROM public.recipes r WHERE r.id = '${id}')`;
// A direct call with a row built by the caller, bypassing the recipes table and its policy.
const constructed = id => `public.favorited_at(jsonb_populate_record(NULL::public.recipes, '{"id": "${id}"}'))`;
const detail = id => `(public.get_recipe('${id}')->>'favorited_at')`;
// The «Избранное» read as the service sends it: favorited_at not null, newest first, ties by id.
const favouritesList = `(SELECT coalesce(array_agg(r.id::text ORDER BY public.favorited_at(r) DESC, r.id), ARRAY[]::text[])
    FROM public.recipes r WHERE public.favorited_at(r) IS NOT NULL)`;
const rows = (where = 'true') => `(SELECT count(*) FROM public.recipe_favorites WHERE ${where})`;
const likedBy = (user, id) => rows(`user_id = '${uid(user)}' AND recipe_id = '${id}'`);
// Row checks run as the table owner, then switch back to the caller.
const rowsAs = (user, condition, message) => `RESET ROLE; ${check(condition, message)} ${asUser(user)}`;
// Likes inserted as the table owner, with explicit dates for the order checks.
const seedLikes = likes => `INSERT INTO public.recipe_favorites(user_id, recipe_id, created_at) VALUES ${likes.map(([user, id, at]) =>
    `('${uid(user)}', '${id}', ${at ? literal(at) : 'now()'})`).join(', ')};`;
const savePublished = (id, published) => `public.save_recipe(p_recipe_id => '${id}', p_title => 'Пирог', p_description => '',
    p_category_ids => ARRAY['dessert']::text[], p_ingredients => ${selections([{ name: 'Мука', quantity: 1, unit: 'шт' }])},
    p_links => '[]'::jsonb, p_group_ids => NULL::uuid[], p_is_published => ${published})`;

// Everything the migration must leave as it was, apart from get_recipe and its own new objects.
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')
            AND p.proname NOT IN ('get_recipe', 'favorited_at', 'set_recipe_favorite', 'reset_recipe_favorites_on_hide')),
    (SELECT string_agg(concat_ws('|', tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY tablename, policyname)
        FROM pg_policies WHERE schemaname = 'public'),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v')),
    (SELECT string_agg(t.tgrelid::regclass::text || ':' || t.tgname, ',' ORDER BY 1)
        FROM pg_trigger t WHERE NOT t.tgisinternal AND t.tgname <> 'recipes_reset_favorites_on_hide')));`;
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
    sql(container, `INSERT INTO public.recipes(id, title, description, created_by, is_published) VALUES
        ('${PUB}', 'Пирог', '', '${uid(1)}', true), ('${HIDDEN}', 'Суп', '', '${uid(1)}', false),
        ('${OWN2}', 'Каша', '', '${uid(2)}', true), ('${OWN2_HIDDEN}', 'Блины', '', '${uid(2)}', false),
        ('${ADMIN_OWN}', 'Компот', '', '${uid(3)}', false),
        ${[4, 5, 6, 7].map(n => `('${ownOf(n)}', 'Рецепт ${n}', '', '${uid(n)}', true)`).join(', ')};`);
    untouchedBefore = sql(container, untouched);
    securityBefore = sql(container, getRecipeSecurity);
    // Hosted Supabase grants EXECUTE on every new function in public to anon, authenticated and service_role.
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;');
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target && name < favouriteGhosts)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
});

after(() => {
    if (container) sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;');
});

test('the functions are security definer with an empty search_path; only the field and the RPC are executable, by authenticated', () => {
    const attributes = (signature, volatility, result) => check(`(SELECT p.prosecdef AND p.provolatile = '${volatility}'
        AND p.proconfig = ARRAY['search_path=""'] AND p.prorettype = '${result}'::regtype FROM pg_proc p
        WHERE p.oid = to_regprocedure('${signature}'))`, `${signature}: definer, ${volatility}, empty search_path, ${result}`);
    const executable = (signature, roles) => ['anon', 'authenticated', 'service_role'].map(role => check(
        `${roles.includes(role) ? '' : 'NOT '}has_function_privilege('${role}', '${signature}', 'EXECUTE')`,
        `${role} ${roles.includes(role) ? 'executes' : 'does not execute'} ${signature}`)).join('\n') + check(
        `NOT EXISTS (SELECT FROM pg_proc p, aclexplode(p.proacl) a WHERE p.oid = to_regprocedure('${signature}') AND a.grantee = 0)`,
        `PUBLIC does not execute ${signature}`);
    isolated(`
        ${attributes(field, 's', 'timestamptz')} ${attributes(setter, 'v', 'boolean')} ${attributes(triggerFunction, 'v', 'trigger')}
        ${executable(field, ['authenticated'])} ${executable(setter, ['authenticated'])} ${executable(triggerFunction, [])}
        ${check(`(SELECT count(*) = 1 FROM pg_trigger t WHERE t.tgrelid = 'public.recipes'::regclass
            AND t.tgname = 'recipes_reset_favorites_on_hide' AND t.tgfoid = to_regprocedure('${triggerFunction}')
            AND t.tgenabled = 'O' AND pg_get_triggerdef(t.oid) LIKE '%AFTER UPDATE OF is_published ON public.recipes FOR EACH ROW%')`,
            'an AFTER UPDATE OF is_published row trigger on recipes')}`);
});

test('the table keeps no client privileges; neither authenticated nor anonymous callers read or write it directly', () => {
    isolated(`
        ${['anon', 'authenticated', 'service_role'].map(role => ['SELECT', 'INSERT', 'UPDATE', 'DELETE'].map(privilege =>
            check(`NOT has_table_privilege('${role}', 'public.recipe_favorites', '${privilege}')`, `${role} has no ${privilege}`)).join('\n')).join('\n')}
        ${check(`(SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.recipe_favorites'::regclass)`, 'row-level security stays on')}`);
    for (const caller of [asUser(1), asUser(3), anonymous]) {
        isolated(`${caller}
            ${expectState('SELECT count(*) FROM public.recipe_favorites', '42501')}
            ${expectState(`INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(1)}', '${PUB}')`, '42501')}
            ${expectState('DELETE FROM public.recipe_favorites', '42501')}`);
    }
});

test('a member adds and removes a like by target state; repeats are no-ops and keep one row and its date', () => {
    isolated(`${asUser(2)}
        ${check(`${favorite(PUB, true)} = true`, 'adding returns true')}
        ${rowsAs(2, `${rows()} = 1 AND ${likedBy(2, PUB)} = 1`, 'one row for member 2 and PUB')}
        RESET ROLE; UPDATE public.recipe_favorites SET created_at = '2026-01-01'; ${asUser(2)}
        ${check(`${favorite(PUB, true)} = true`, 'adding again returns true')}
        ${rowsAs(2, `${rows()} = 1 AND (SELECT created_at = '2026-01-01' FROM public.recipe_favorites)`, 'adding again keeps the row and its date')}
        ${check(`${favorite(PUB, false)} = false`, 'removing returns false')}
        ${rowsAs(2, `${rows()} = 0`, 'removing deletes the row')}
        ${check(`${favorite(PUB, false)} = false`, 'removing again returns false')}
        ${rowsAs(2, `${rows()} = 0`, 'removing again leaves no row')}
        ${expectState(`SELECT ${favorite(PUB, null)}`, '22023')}
        ${rowsAs(2, `${rows()} = 0`, 'a null state writes nothing')}`);
});

test('role matrix: members like own and published recipes, administrators also hidden ones; others are denied', () => {
    const allowed = (user, ids) => `${asUser(user)} ${ids.map(id => check(`${favorite(id, true)} = true AND ${favorite(id, false)} = false
        AND ${favorite(id, true)} = true`, `account ${user} likes ${id}`)).join('\n')} RESET ROLE;
        ${ids.map(id => check(`${likedBy(user, id)} = 1`, `account ${user} has a row for ${id}`)).join('\n')}`;
    const denied = (caller, ids, label) => `${caller} ${ids.map(id => `${expectState(`SELECT ${favorite(id, true)}`, '42501')}
        ${expectState(`SELECT ${favorite(id, false)}`, '42501')}`).join('\n')} RESET ROLE;
        ${check(`${rows(`recipe_id IN (${ids.filter(Boolean).map(id => `'${id}'`).join(', ')})
            AND user_id NOT IN ('${uid(1)}', '${uid(2)}', '${uid(3)}')`)} = 0`, `${label}: no row written`)}`;
    isolated(`
        ${allowed(2, [OWN2, OWN2_HIDDEN, PUB])}
        ${allowed(1, [PUB, HIDDEN])}
        ${allowed(3, [ADMIN_OWN, PUB, HIDDEN, OWN2_HIDDEN])}
        ${asUser(2)} ${[HIDDEN, ADMIN_OWN, MISSING, null].map(id => `${expectState(`SELECT ${favorite(id, true)}`, '42501')}
            ${expectState(`SELECT ${favorite(id, false)}`, '42501')}`).join('\n')} RESET ROLE;
        ${check(`${rows(`user_id = '${uid(2)}' AND recipe_id IN ('${HIDDEN}', '${ADMIN_OWN}')`)} = 0`, 'member 2 has no row on hidden recipes of others')}
        ${asUser(3)} ${expectState(`SELECT ${favorite(MISSING, true)}`, '42501')} RESET ROLE;
        ${[4, 5, 6, 7].map(user => denied(asUser(user), [ownOf(user), PUB, HIDDEN], `account ${user}`)).join('\n')}
        ${denied(anonymous, [PUB, HIDDEN], 'anonymous')}`);
});

test('favorited_at returns only the caller\'s own like, in the field, a built row and get_recipe', () => {
    isolated(`
        ${seedLikes([[2, PUB, '2026-03-01T10:00:00Z'], [1, PUB, '2026-02-01T10:00:00Z'], [1, HIDDEN, null], [3, HIDDEN, null]])}
        ${asUser(2)}
        ${check(`${listed(PUB)} = '2026-03-01T10:00:00Z'::timestamptz`, 'member 2 reads their own date in the field')}
        ${check(`${detail(PUB)}::timestamptz = '2026-03-01T10:00:00Z'::timestamptz`, 'member 2 reads their own date in get_recipe')}
        ${check(`${listed(OWN2)} IS NULL AND ${detail(OWN2)} IS NULL AND (public.get_recipe('${OWN2}') ? 'favorited_at')`,
            'a recipe without the caller\'s like has null, and get_recipe still has the key')}
        ${check(`${constructed(HIDDEN)} IS NULL AND ${constructed(MISSING)} IS NULL`, 'built rows never reveal other users\' likes')}
        RESET ROLE; ${asUser(3)}
        ${check(`${listed(PUB)} IS NULL AND ${detail(PUB)} IS NULL`, 'the admin does not see the likes of members')}
        ${check(`${listed(HIDDEN)} IS NOT NULL`, 'the admin sees their own like on a hidden recipe')}
        RESET ROLE; ${asUser(1)}
        ${check(`${listed(PUB)} = '2026-02-01T10:00:00Z'::timestamptz`, 'the creator sees only their own date')}
        RESET ROLE; ${anonymous} ${expectState(`SELECT ${constructed(PUB)}`, '42501')}`);
});

test('the «Избранное» read lists only the caller\'s readable liked recipes, newest like first, ties by id', () => {
    isolated(`
        ${seedLikes([[2, PUB, '2026-03-01'], [2, OWN2, '2026-04-01'], [2, OWN2_HIDDEN, '2026-02-01'], [2, HIDDEN, '2026-05-01'],
            [1, PUB, '2026-06-01'], [3, ADMIN_OWN, '2026-06-01'], [3, PUB, '2026-06-01'], [3, OWN2, '2026-06-01']])}
        ${asUser(2)}
        ${check(`${favouritesList} = ARRAY['${OWN2}', '${PUB}', '${OWN2_HIDDEN}']`,
            'member 2: own likes only, unreadable hidden recipe excluded, newest first')}
        RESET ROLE; ${asUser(3)}
        ${check(`${favouritesList} = ARRAY['${PUB}', '${OWN2}', '${ADMIN_OWN}']`, 'equal dates are ordered by id')}
        RESET ROLE; INSERT INTO auth.users VALUES ('${uid(8)}');
        INSERT INTO public.profiles(id, username, status) VALUES ('${uid(8)}', 'test_8', 'approved');
        ${asUser(8)} ${check(`${favouritesList} = ARRAY[]::text[]`, 'a user without likes has an empty list')}
        RESET ROLE; ${[4, 5, 6, 7].map(user => `${seedLikes([[user, ownOf(user), null]])} ${asUser(user)}
            ${check(`${favouritesList} = ARRAY[]::text[]`, `account ${user} lists nothing`)} RESET ROLE;`).join('\n')}`);
});

test('get_recipe keeps its fields and security attributes and adds only favorited_at', () => {
    const keys = ['author_username', 'categories', 'cooking_time_minutes', 'created_at', 'created_by', 'description', 'difficulty',
        'favorited_at', 'groups', 'id', 'image_full_path', 'image_thumb_path', 'ingredient_groups', 'ingredients', 'is_published',
        'links', 'reactions', 'servings', 'steps', 'title', 'updated_at'];
    isolated(`${asUser(2)}
        ${check(`(SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(public.get_recipe('${PUB}')) k) = ARRAY[${keys.map(literal).join(',')}]::text[]`,
            'detail has exactly the previous keys plus favorited_at')}
        ${check(`public.get_recipe('${HIDDEN}') IS NULL`, 'an unreadable recipe stays null')}
        RESET ROLE; ${asUser(4)} ${expectState(`SELECT public.get_recipe('${PUB}')`, '42501')}`);
    assert.equal(sql(container, getRecipeSecurity), securityBefore);
});

test('hiding with set_recipe_published deletes every like except the creator\'s and approved administrators\'; other recipes keep theirs', () => {
    isolated(`
        ${seedLikes([[1, PUB, null], [2, PUB, null], [3, PUB, null], [7, PUB, null], [2, OWN2, null], [3, HIDDEN, null]])}
        ${asUser(1)} SELECT public.set_recipe_published('${PUB}', false); RESET ROLE;
        ${check(`${likedBy(1, PUB)} = 1 AND ${likedBy(3, PUB)} = 1 AND ${rows(`recipe_id = '${PUB}'`)} = 2`,
            'the creator\'s and the approved administrator\'s likes stay; the member\'s and the blocked administrator\'s go')}
        ${check(`${likedBy(2, OWN2)} = 1 AND ${likedBy(3, HIDDEN)} = 1`, 'likes on other recipes stay')}
        ${asUser(1)} ${check(`${favouritesList} = ARRAY['${PUB}']`, 'the creator still lists the hidden recipe')} RESET ROLE;
        ${asUser(3)} ${check(`${favouritesList} @> ARRAY['${PUB}']`, 'the administrator still lists the hidden recipe')} RESET ROLE;
        ${asUser(1)} SELECT public.set_recipe_published('${PUB}', true); RESET ROLE;
        ${check(`${rows(`recipe_id = '${PUB}'`)} = 2`, 'publishing again restores nothing')}`);
});

test('hiding with save_recipe deletes every like except the creator\'s and approved administrators\'', () => {
    isolated(`
        ${seedLikes([[2, OWN2, null], [1, OWN2, null], [3, OWN2, null], [7, OWN2, null]])}
        ${asUser(2)} SELECT ${savePublished(OWN2, false)}; RESET ROLE;
        ${check(`${likedBy(2, OWN2)} = 1 AND ${likedBy(3, OWN2)} = 1 AND ${rows(`recipe_id = '${OWN2}'`)} = 2`,
            'the creator\'s and the approved administrator\'s likes stay')}`);
});

test('an administrator hiding a recipe keeps their own like; an administrator who is no longer approved, or no longer an administrator, loses it', () => {
    isolated(`
        ${seedLikes([[1, PUB, null], [3, PUB, null], [2, PUB, null], [7, PUB, null]])}
        ${asUser(3)} SELECT public.set_recipe_published('${PUB}', false); RESET ROLE;
        ${check(`${likedBy(1, PUB)} = 1 AND ${likedBy(3, PUB)} = 1 AND ${rows(`recipe_id = '${PUB}'`)} = 2`,
            'the creator\'s and the hiding administrator\'s likes stay')}
        UPDATE public.recipes SET is_published = true WHERE id = '${PUB}';
        UPDATE public.profiles SET role = 'member' WHERE id = '${uid(3)}';
        UPDATE public.recipes SET is_published = false WHERE id = '${PUB}';
        ${check(`${likedBy(3, PUB)} = 0 AND ${rows(`recipe_id = '${PUB}'`)} = 1`, 'a former administrator\'s like is deleted')}`);
});

test('no reset without a published-to-hidden change; a recipe without a creator keeps only administrators\' likes', () => {
    isolated(`
        ${seedLikes([[1, PUB, null], [2, PUB, null], [1, HIDDEN, null], [3, HIDDEN, null]])}
        UPDATE public.recipes SET is_published = true WHERE id = '${PUB}';
        UPDATE public.recipes SET title = 'Пирог 2' WHERE id = '${PUB}';
        UPDATE public.recipes SET is_published = false WHERE id = '${HIDDEN}';
        ${check(`${rows(`recipe_id = '${PUB}'`)} = 2 AND ${rows(`recipe_id = '${HIDDEN}'`)} = 2`, 'no change, no reset')}
        UPDATE public.recipes SET is_published = true WHERE id = '${HIDDEN}';
        ${check(`${rows(`recipe_id = '${HIDDEN}'`)} = 2`, 'publishing keeps the administrator\'s like')}
        ${seedLikes([[2, ADMIN_OWN, null], [3, ADMIN_OWN, null]])}
        UPDATE public.recipes SET is_published = true WHERE id = '${ADMIN_OWN}';
        UPDATE public.recipes SET created_by = NULL, is_published = false WHERE id = '${ADMIN_OWN}';
        ${check(`${rows(`recipe_id = '${ADMIN_OWN}'`)} = 1 AND ${likedBy(3, ADMIN_OWN)} = 1`,
            'without a creator only the approved administrator keeps a like')}`);
});

test('a like gives no rights on the recipe', () => {
    isolated(`${asUser(2)}
        SELECT ${favorite(PUB, true)};
        ${expectState(`SELECT public.set_recipe_published('${PUB}', false)`, '42501')}
        ${expectState(`SELECT public.delete_recipe('${PUB}')`, '42501')}
        ${expectState(`SELECT ${savePublished(PUB, true)}`, '42501')}
        RESET ROLE; ${asUser(1)} SELECT public.set_recipe_published('${PUB}', false); RESET ROLE; ${asUser(2)}
        ${check(`public.get_recipe('${PUB}') IS NULL AND ${favouritesList} = ARRAY[]::text[]`, 'the hidden recipe is unreadable and gone from the list')}
        ${expectState(`SELECT ${favorite(PUB, false)}`, '42501')}`);
});

test('deleting a recipe or a profile deletes its likes', () => {
    isolated(`
        ${seedLikes([[1, PUB, null], [2, PUB, null], [1, HIDDEN, null], [2, OWN2, null]])}
        ${asUser(1)} SELECT public.delete_recipe('${PUB}'); RESET ROLE;
        ${check(`${rows(`recipe_id = '${PUB}'`)} = 0 AND ${rows()} = 2`, 'recipe deletion cascades')}
        DELETE FROM auth.users WHERE id = '${uid(1)}';
        ${check(`${rows()} = 1 AND ${likedBy(2, OWN2)} = 1`, 'profile deletion cascades')}`);
});

test('parallel likes of one user on one recipe leave exactly one row and both return true', async () => {
    const cleanup = `DELETE FROM public.recipe_favorites WHERE recipe_id = '${PUB}';`;
    const a = session(container, `BEGIN; ${asUser(2)} SELECT ${favorite(PUB, true)}; SELECT 'LIKE_SET';`, 'LIKE_SET', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_favorite_b'; ${asUser(2)}
            SELECT 'B:' || ${favorite(PUB, true)}; COMMIT;`);
        await waitForLock(container, 'fcookbook_favorite_b');
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:true$/m, 'the waiting call returns true');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_favorites WHERE user_id = '${uid(2)}' AND recipe_id = '${PUB}';`), '1');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

test('a like that waits for a concurrent hide is denied and leaves no row', async () => {
    const cleanup = `DELETE FROM public.recipe_favorites WHERE recipe_id = '${PUB}'; UPDATE public.recipes SET is_published = true WHERE id = '${PUB}';`;
    const a = session(container, `BEGIN; ${asUser(1)} SELECT public.set_recipe_published('${PUB}', false); SELECT 'HIDDEN_SET';`, 'HIDDEN_SET', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; ${helpers} SET LOCAL application_name='fcookbook_favorite_hide'; ${asUser(2)}
            SELECT pg_temp.expect_state(${literal(`SELECT ${favorite(PUB, true)}`)}, '42501'); SELECT 'B:denied'; COMMIT;`);
        await waitForLock(container, 'fcookbook_favorite_hide');
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:denied$/m, 'the waiting like is denied');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_favorites WHERE recipe_id = '${PUB}';`), '0');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

// ADR 0023 item 3, the mirror order: the like holds its FOR SHARE lock, the hide waits, and the reset trigger,
// with a fresh READ COMMITTED snapshot after the wait, still deletes the like committed meanwhile.
test('a hide that waits for a concurrent like deletes that like once it proceeds', async () => {
    const cleanup = `DELETE FROM public.recipe_favorites WHERE recipe_id = '${PUB}'; UPDATE public.recipes SET is_published = true WHERE id = '${PUB}';`;
    const a = session(container, `BEGIN; ${asUser(2)} SELECT 'A:' || ${favorite(PUB, true)}; SELECT 'LIKE_SET';`, 'LIKE_SET', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_favorite_like_first'; ${asUser(1)}
            SELECT public.set_recipe_published('${PUB}', false); SELECT 'B:hidden'; COMMIT;`);
        await waitForLock(container, 'fcookbook_favorite_like_first');
        a.finish('COMMIT;'); released = true;
        const [left, right] = await Promise.all([a.done, b.done]);
        assert.match(left, /^A:true$/m, 'the like was set before the hide');
        assert.match(right, /^B:hidden$/m, 'the waiting hide completes');
        assert.equal(sql(container, `SELECT is_published FROM public.recipes WHERE id = '${PUB}';`), 'f');
        assert.equal(sql(container, `SELECT count(*) FROM public.recipe_favorites WHERE user_id = '${uid(2)}' AND recipe_id = '${PUB}';`), '0',
            'the like committed while the hide waited is deleted');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

test('the migration changes no other table, policy, grant, trigger or function', () => {
    assert.equal(sql(container, untouched), untouchedBefore);
});

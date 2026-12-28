// Issue #179, ADR 0022: emoji reactions on recipes (recipe_reactions, the computed field recipes.reactions,
// get_recipe.reactions and set_recipe_reaction). Runs only against the guarded disposable container.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, session, waitForLock, uid, asUser, helpers, literal } from './support.mjs';

const container = process.env.REACTIONS_TEST_CONTAINER;
const target = '20261227100000_recipe_reactions.sql';
// Issue #173 adds a group column and functions; its own suite (group-colors) covers that, so the replay stops before it.
const groupColors = '20261227120000_recipe_group_colors.sql';
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts (username test_<n>): 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected;
// 6 blocked member; 7 blocked admin.
const recipe = n => `5000179a-0000-4000-8000-${String(n).padStart(12, '0')}`;
// PUB: published by member 1. HIDDEN: hidden by member 1. MISSING: no such recipe.
const PUB = recipe(1), HIDDEN = recipe(2), MISSING = recipe(99);
const field = 'public.reactions(public.recipes)';
const setter = 'public.set_recipe_reaction(uuid,text)';
const summaryHelper = 'public.recipe_reaction_summary(uuid)';
const codes = ['like', 'dislike', 'love', 'skull', 'star'];

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regprocedure('${field}') IS NULL OR to_regprocedure('${setter}') IS NULL
        OR to_regclass('public.recipe_reactions') IS NULL THEN
        RAISE EXCEPTION 'Missing reactions capability: recipe_reactions, ${field} or ${setter}';
    END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${body} ROLLBACK;`);
const json = value => `${literal(JSON.stringify(value))}::jsonb`;
const summary = (counts = {}, own = null) => ({
    counts: Object.fromEntries(codes.map(code => [code, counts[code] ?? 0])), own
});
const react = (id, code) => `public.set_recipe_reaction('${id}', ${code === null ? 'NULL' : literal(code)})`;
// The computed field as PostgREST reads it: through the recipes table, under the caller's row-level security.
const listed = id => `(SELECT public.reactions(r) FROM public.recipes r WHERE r.id = '${id}')`;
// A direct call with a row built by the caller, bypassing the recipes table and its policy.
const constructed = id => `public.reactions(jsonb_populate_record(NULL::public.recipes, '{"id": "${id}"}'))`;
const detail = id => `(public.get_recipe('${id}')->'reactions')`;
const rows = (where = 'true') => `(SELECT count(*) FROM public.recipe_reactions WHERE ${where})`;
// Row checks run as the table owner, then switch back to the caller.
const rowsAs = (user, condition, message) => `RESET ROLE; ${check(condition, message)} ${asUser(user)}`;
const summaryIs = (expression, value, message) => check(`${expression} = ${json(value)}`, message);

// Everything the migration must leave as it was, apart from get_recipe and its own new objects.
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')
            AND p.proname NOT IN ('get_recipe', 'reactions', 'set_recipe_reaction', 'recipe_reaction_summary')),
    (SELECT string_agg(concat_ws('|', tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY tablename, policyname)
        FROM pg_policies WHERE schemaname = 'public'),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v') AND c.relname <> 'recipe_reactions')));`;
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
        ('${PUB}', 'Пирог', '', '${uid(1)}', true), ('${HIDDEN}', 'Суп', '', '${uid(1)}', false);`);
    untouchedBefore = sql(container, untouched);
    securityBefore = sql(container, getRecipeSecurity);
    // Hosted Supabase grants EXECUTE on every new function in public to anon, authenticated and service_role.
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;');
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target && name < groupColors)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
});

after(() => {
    if (container) sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;');
});

test('the table has one row per user and recipe, cascading keys, a code check and no client privileges', () => {
    isolated(`
        ${check(`(SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.recipe_reactions'::regclass)`, 'row-level security is enabled')}
        ${check(`(SELECT array_agg(a.attname::text ORDER BY k.n) FROM pg_constraint x
            CROSS JOIN LATERAL unnest(x.conkey) WITH ORDINALITY k(attnum, n)
            JOIN pg_attribute a ON a.attrelid = x.conrelid AND a.attnum = k.attnum
            WHERE x.conrelid = 'public.recipe_reactions'::regclass AND x.contype = 'p') = ARRAY['user_id', 'recipe_id']`,
            'primary key (user_id, recipe_id)')}
        ${check(`(SELECT array_agg(x.confrelid::regclass::text || ':' || x.confdeltype::text ORDER BY x.confrelid::regclass::text) FROM pg_constraint x
            WHERE x.conrelid = 'public.recipe_reactions'::regclass AND x.contype = 'f') = ARRAY['profiles:c', 'recipes:c']`,
            'both foreign keys cascade on delete')}
        ${check(`EXISTS (SELECT FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = i.indkey[0]
            WHERE i.indrelid = 'public.recipe_reactions'::regclass AND a.attname = 'recipe_id')`, 'an index leads with recipe_id')}
        ${check(`(SELECT array_agg(a.attname::text ORDER BY a.attname) FROM pg_attribute a
            WHERE a.attrelid = 'public.recipe_reactions'::regclass AND a.attnum > 0 AND NOT a.attisdropped AND a.attnotnull)
            = ARRAY['created_at', 'reaction', 'recipe_id', 'updated_at', 'user_id']`, 'every column is NOT NULL')}
        ${['anon', 'authenticated', 'service_role'].map(role => ['SELECT', 'INSERT', 'UPDATE', 'DELETE'].map(privilege =>
            check(`NOT has_table_privilege('${role}', 'public.recipe_reactions', '${privilege}')`, `${role} has no ${privilege}`)).join('\n')).join('\n')}
        ${check(`(SELECT c.relacl IS NULL OR NOT EXISTS (SELECT FROM aclexplode(c.relacl) a WHERE a.grantee = 0)
            FROM pg_class c WHERE c.oid = 'public.recipe_reactions'::regclass)`, 'PUBLIC has no table privilege')}
        ${[...codes].map(code => `INSERT INTO public.recipe_reactions(user_id, recipe_id, reaction) VALUES ('${uid(codes.indexOf(code) + 1)}', '${PUB}', '${code}');`).join('\n')}
        ${expectState(`INSERT INTO public.recipe_reactions(user_id, recipe_id, reaction) VALUES ('${uid(1)}', '${HIDDEN}', 'heart')`, '23514')}
        ${expectState(`INSERT INTO public.recipe_reactions(user_id, recipe_id, reaction) VALUES ('${uid(1)}', '${PUB}', 'star')`, '23505')}`);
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
        ${attributes(field, 's', 'jsonb')} ${attributes(setter, 'v', 'jsonb')}
        ${check(`(SELECT p.proconfig = ARRAY['search_path=""'] FROM pg_proc p WHERE p.oid = to_regprocedure('${summaryHelper}'))`,
            'the summary helper has an empty search_path')}
        ${executable(field, ['authenticated'])} ${executable(setter, ['authenticated'])} ${executable(summaryHelper, [])}`);
});

test('neither authenticated nor anonymous callers read or write the table directly', () => {
    for (const caller of [asUser(1), asUser(3), anonymous]) {
        isolated(`${caller}
            ${expectState('SELECT count(*) FROM public.recipe_reactions', '42501')}
            ${expectState(`INSERT INTO public.recipe_reactions(user_id, recipe_id, reaction) VALUES ('${uid(1)}', '${PUB}', 'like')`, '42501')}
            ${expectState("UPDATE public.recipe_reactions SET reaction = 'love'", '42501')}
            ${expectState('DELETE FROM public.recipe_reactions', '42501')}`);
    }
});

test('a member sets, replaces and removes a reaction; repeated removal is a no-op; one row at most', () => {
    isolated(`${asUser(2)}
        ${summaryIs(react(PUB, 'like'), summary({ like: 1 }, 'like'), 'set returns the new summary')}
        ${rowsAs(2, `${rows()} = 1 AND ${rows(`user_id = '${uid(2)}' AND recipe_id = '${PUB}' AND reaction = 'like'`)} = 1`, 'one like row')}
        ${summaryIs(react(PUB, 'like'), summary({ like: 1 }, 'like'), 'setting the same code again keeps one reaction')}
        ${summaryIs(react(PUB, 'love'), summary({ love: 1 }, 'love'), 'replace returns the new summary')}
        ${rowsAs(2, `${rows()} = 1 AND ${rows("reaction = 'love'")} = 1`, 'replace keeps exactly one row')}
        ${summaryIs(react(PUB, null), summary(), 'removal returns an empty summary')}
        ${rowsAs(2, `${rows()} = 0`, 'removal deletes the row')}
        ${summaryIs(react(PUB, null), summary(), 'repeated removal succeeds')}
        ${rowsAs(2, `${rows()} = 0`, 'repeated removal leaves no row')}`);
});

test('a replace refreshes updated_at and keeps created_at', () => {
    isolated(`
        INSERT INTO public.recipe_reactions(user_id, recipe_id, reaction, created_at, updated_at)
            VALUES ('${uid(2)}', '${PUB}', 'like', '2026-01-01', '2026-01-01');
        ${asUser(2)} SELECT ${react(PUB, 'star')}; RESET ROLE;
        ${check(`(SELECT created_at = '2026-01-01' AND updated_at = now() FROM public.recipe_reactions WHERE user_id = '${uid(2)}')`,
            'created_at kept, updated_at set')}`);
});

test('every code is accepted and an unknown code fails with 22023 without a row', () => {
    isolated(`${asUser(2)}
        ${codes.map(code => summaryIs(react(PUB, code), summary({ [code]: 1 }, code), `${code} is accepted`)).join('\n')}
        SELECT ${react(PUB, null)};
        ${['heart', '', 'LIKE', ' like'].map(code => expectState(`SELECT ${react(PUB, code)}`, '22023')).join('\n')}
        ${rowsAs(2, `${rows()} = 0`, 'no row after unknown codes')}`);
});

test('the creator reacts to an own recipe and another member to a published recipe of someone else', () => {
    isolated(`
        ${asUser(1)} ${summaryIs(react(PUB, 'star'), summary({ star: 1 }, 'star'), 'creator on own published recipe')} RESET ROLE;
        ${asUser(1)} ${summaryIs(react(HIDDEN, 'skull'), summary({ skull: 1 }, 'skull'), 'creator on own hidden recipe')} RESET ROLE;
        ${asUser(2)} ${summaryIs(react(PUB, 'dislike'), summary({ star: 1, dislike: 1 }, 'dislike'), 'other member on published recipe')}`);
});

test('a hidden recipe accepts reactions from an approved administrator but not from another member; unknown is the same', () => {
    isolated(`
        ${asUser(3)} ${summaryIs(react(HIDDEN, 'love'), summary({ love: 1 }, 'love'), 'admin on hidden recipe')} RESET ROLE;
        ${asUser(2)}
        ${expectState(`SELECT ${react(HIDDEN, 'like')}`, '42501')}
        ${expectState(`SELECT ${react(HIDDEN, null)}`, '42501')}
        ${expectState(`SELECT ${react(MISSING, 'like')}`, '42501')}
        ${expectState("SELECT public.set_recipe_reaction(NULL, 'like')", '42501')}
        RESET ROLE;
        ${check(`${rows(`user_id = '${uid(2)}'`)} = 0`, 'the other member has no row')}`);
});

test('anonymous, pending, rejected and blocked callers cannot react', () => {
    isolated(`
        ${[4, 5, 6, 7].map(user => `${asUser(user)} ${expectState(`SELECT ${react(PUB, 'like')}`, '42501')}
            ${expectState(`SELECT ${react(PUB, null)}`, '42501')} RESET ROLE;`).join('\n')}
        ${anonymous} ${expectState(`SELECT ${react(PUB, 'like')}`, '42501')} RESET ROLE;
        ${check(`${rows()} = 0`, 'no row was written')}`);
});

test('counts aggregate every user while own is the caller\'s reaction, in the field, get_recipe and the RPC', () => {
    isolated(`
        ${asUser(1)} SELECT ${react(PUB, 'like')}; RESET ROLE;
        ${asUser(2)} SELECT ${react(PUB, 'like')}; RESET ROLE;
        ${asUser(3)} SELECT ${react(PUB, 'star')}; RESET ROLE;
        ${asUser(2)}
        ${summaryIs(listed(PUB), summary({ like: 2, star: 1 }, 'like'), 'member 2 field')}
        ${summaryIs(detail(PUB), summary({ like: 2, star: 1 }, 'like'), 'member 2 get_recipe')}
        RESET ROLE; ${asUser(3)}
        ${summaryIs(listed(PUB), summary({ like: 2, star: 1 }, 'star'), 'admin field')}
        ${summaryIs(react(PUB, 'love'), summary({ like: 2, love: 1 }, 'love'), 'admin replace sees the others')}
        RESET ROLE;
        INSERT INTO auth.users VALUES ('${uid(8)}');
        INSERT INTO public.profiles(id, username, status) VALUES ('${uid(8)}', 'test_8', 'approved');
        ${asUser(8)}
        ${summaryIs(listed(PUB), summary({ like: 2, love: 1 }), 'a user without a reaction has own null')}
        ${check(`${listed(HIDDEN)} IS NULL AND ${constructed(HIDDEN)} IS NULL`, 'an unreadable hidden recipe has no field value')}`);
});

test('a recipe without reactions has an empty summary in the field and in get_recipe', () => {
    isolated(`${asUser(2)}
        ${summaryIs(listed(PUB), summary(), 'empty field')} ${summaryIs(detail(PUB), summary(), 'empty detail')}`);
});

test('reactions is null for an unreadable recipe, and the listing does not return it', () => {
    isolated(`
        ${asUser(1)} SELECT ${react(HIDDEN, 'like')}; RESET ROLE;
        ${asUser(2)}
        ${check(`(SELECT count(*) FROM public.recipes WHERE id = '${HIDDEN}') = 0`, 'member 2 does not list the hidden recipe')}
        ${check(`${constructed(HIDDEN)} IS NULL AND ${constructed(MISSING)} IS NULL`, 'a built row reveals nothing')}
        ${check(`${constructed(PUB)} = ${json(summary())}`, 'a readable built row has its summary')}
        RESET ROLE;
        ${[4, 5, 6, 7].map(user => `${asUser(user)} ${check(`${constructed(PUB)} IS NULL`, `account ${user} gets null`)} RESET ROLE;`).join('\n')}
        ${anonymous} ${expectState(`SELECT ${constructed(PUB)}`, '42501')}`);
});

test('no result identifies who reacted', () => {
    isolated(`
        ${asUser(2)} SELECT ${react(PUB, 'like')}; RESET ROLE;
        ${asUser(3)}
        CREATE TEMP TABLE results AS SELECT ${react(PUB, 'star')} AS value
            UNION ALL SELECT ${listed(PUB)} UNION ALL SELECT ${detail(PUB)};
        RESET ROLE;
        ${check(`(SELECT bool_and((SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(value) k) = ARRAY['counts', 'own']
            AND (SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(value->'counts') k) = ARRAY['dislike', 'like', 'love', 'skull', 'star'])
            FROM results)`, 'only counts and own, and only the five codes')}
        ${check(`(SELECT bool_and(value::text NOT LIKE '%${uid(2)}%' AND value::text NOT LIKE '%${uid(3)}%' AND value::text NOT LIKE '%test_%')
            FROM results)`, 'no user id or username')}`);
});

test('get_recipe keeps its fields and security attributes and adds only reactions', () => {
    const keys = ['author_username', 'categories', 'cooking_time_minutes', 'created_at', 'created_by', 'description', 'difficulty',
        'groups', 'id', 'image_full_path', 'image_thumb_path', 'ingredient_groups', 'ingredients', 'is_published', 'links',
        'reactions', 'servings', 'steps', 'title', 'updated_at'];
    isolated(`${asUser(2)}
        ${check(`(SELECT array_agg(k ORDER BY k) FROM jsonb_object_keys(public.get_recipe('${PUB}')) k) = ARRAY[${keys.map(literal).join(',')}]::text[]`,
            'detail has exactly the previous keys plus reactions')}
        ${check(`public.get_recipe('${HIDDEN}') IS NULL`, 'an unreadable recipe stays null')}
        RESET ROLE; ${asUser(4)} ${expectState(`SELECT public.get_recipe('${PUB}')`, '42501')}`);
    assert.equal(sql(container, getRecipeSecurity), securityBefore);
});

test('deleting a recipe or a profile deletes its reactions', () => {
    isolated(`
        ${asUser(1)} SELECT ${react(PUB, 'like')}; SELECT ${react(HIDDEN, 'like')}; RESET ROLE;
        ${asUser(2)} SELECT ${react(PUB, 'love')}; RESET ROLE;
        ${asUser(1)} SELECT public.delete_recipe('${PUB}'); RESET ROLE;
        ${check(`${rows(`recipe_id = '${PUB}'`)} = 0 AND ${rows(`recipe_id = '${HIDDEN}'`)} = 1`, 'recipe deletion cascades')}
        DELETE FROM auth.users WHERE id = '${uid(1)}';
        ${check(`${rows()} = 0`, 'profile deletion cascades')}`);
});

test('parallel reactions of one user to one recipe leave exactly one row with the later reaction', async () => {
    const cleanup = `DELETE FROM public.recipe_reactions WHERE recipe_id = '${PUB}';`;
    const a = session(container, `BEGIN; ${asUser(2)} SELECT ${react(PUB, 'like')}; SELECT 'REACTION_SET';`, 'REACTION_SET', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_reaction_b'; ${asUser(2)}
            SELECT 'B:' || (${react(PUB, 'love')})::text; COMMIT;`);
        await waitForLock(container, 'fcookbook_reaction_b');
        a.finish('COMMIT;'); released = true;
        const [, right] = await Promise.all([a.done, b.done]);
        assert.match(right, /^B:.*"own": "love"/m, 'the waiting call returns its own reaction');
        assert.equal(sql(container, `SELECT count(*) || ':' || string_agg(reaction, ',') FROM public.recipe_reactions
            WHERE user_id = '${uid(2)}' AND recipe_id = '${PUB}';`), '1:love');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, cleanup);
    }
});

test('the migration changes no other table, policy, grant or function', () => {
    assert.equal(sql(container, untouched), untouchedBefore);
});

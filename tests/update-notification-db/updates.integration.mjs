// Issue #19: per-account "seen News version" persistence. Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, session, waitForLock, uid, asUser, helpers, literal } from '../recipes-db/support.mjs';

const container = process.env.UPDATE_TEST_CONTAINER;
const target = '20261209120000_update_acknowledgements.sql';
// legacy.sql stands in for the Auth/profile baseline; every other migration replays in release order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
const backfillVersion = '0.3.0';
// Fixture accounts from legacy.sql (exist before the migration): 1, 2 approved members; 3 approved admin;
// 4 pending; 5 rejected; 6 blocked member; 7 blocked admin. 8 has no profile.
// Accounts created after the migration: 9 approved member, 10 approved admin, 11 pending member.
const lateAccounts = [[9, 'member', 'approved'], [10, 'admin', 'approved'], [11, 'member', 'pending']];

const read = 'public.get_update_acknowledgement()';
const acknowledge = version => `public.acknowledge_update(${version === null ? 'NULL' : literal(version)})`;
const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const rowsOf = user => `(SELECT count(*) FROM public.update_acknowledgements WHERE user_id='${uid(user)}')`;
const capabilities = `DO $$ BEGIN
    IF to_regclass('public.update_acknowledgements') IS NULL
        OR to_regprocedure('public.get_update_acknowledgement()') IS NULL
        OR to_regprocedure('public.acknowledge_update(text)') IS NULL THEN
        RAISE EXCEPTION 'Update notification persistence missing: expected own-account acknowledgement table and RPCs';
    END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${body} ROLLBACK;`);
const cleanupLate = () => sql(container,
    `DELETE FROM public.update_acknowledgements WHERE user_id IN ('${uid(9)}','${uid(10)}');`);
const snapshot = `SELECT jsonb_build_object(
    'profiles', (SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) FROM public.profiles p),
    'users', (SELECT jsonb_agg(u.id ORDER BY u.id) FROM auth.users u),
    'helpers', (SELECT jsonb_agg(jsonb_build_object('name',proname,'definition',pg_get_functiondef(oid),'acl',proacl::text) ORDER BY proname)
        FROM pg_proc WHERE oid IN ('public.is_approved()'::regprocedure,'public.is_admin()'::regprocedure)),
    'profile_security', (SELECT jsonb_build_object('rls',relrowsecurity,'acl',relacl::text) FROM pg_class WHERE oid='public.profiles'::regclass),
    'profile_policies', (SELECT jsonb_agg(policyname ORDER BY policyname) FROM pg_policies WHERE schemaname='public' AND tablename='profiles')
)::text;`;
let beforeUpgrade;

before(() => {
    assertTestContainer(container);
    assert.equal(sql(container, 'SELECT current_database();'), 'recipes_test');
    sql(container, readFileSync(new URL('../recipes-db/legacy.sql', import.meta.url), 'utf8'));
    // Supabase provides service_role; later migrations revoke from it, so the fixture cluster needs the role.
    sql(container, `DO $$ BEGIN
        IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
    END $$;`);
    const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
    const migrations = readdirSync(dir).filter(name => /^\d{14}_[a-z0-9_]+\.sql$/.test(name) && name !== authBaseline).sort();
    for (const name of migrations.filter(name => name < target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    beforeUpgrade = sql(container, snapshot);
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `BEGIN;
        INSERT INTO auth.users(id) VALUES ${lateAccounts.map(([n]) => `('${uid(n)}')`).join(',')};
        INSERT INTO public.profiles(id,username,role,status) VALUES ${lateAccounts.map(([n, role, status]) =>
            `('${uid(n)}','test_${n}','${role}','${status}')`).join(',')};
        COMMIT;`);
});

test('guarded harness establishes approved/denied identities before update capabilities', () => {
    sql(container, `BEGIN; ${helpers} ${asUser(9)}
        ${check(`auth.uid()='${uid(9)}'::uuid AND public.is_approved() AND NOT public.is_admin()`, 'approved member fixture')}
        RESET ROLE; ${asUser(10)} ${check('public.is_admin()', 'approved administrator fixture')}
        RESET ROLE; ${asUser(7)} ${check('NOT public.is_approved() AND NOT public.is_admin()', 'blocked administrator fixture')}
        RESET ROLE; ${anonymous} ${check('auth.uid() IS NULL', 'anonymous fixture')}
        ROLLBACK;`);
});

test('update migration preserves existing profiles, accounts and auth helper contracts', () => {
    sql(container, capabilities);
    assert.equal(sql(container, `BEGIN; DELETE FROM public.profiles WHERE id IN (${lateAccounts.map(([n]) => `'${uid(n)}'`).join(',')});
        DELETE FROM auth.users WHERE id IN (${lateAccounts.map(([n]) => `'${uid(n)}'`).join(',')});
        ${snapshot} ROLLBACK;`).split('\n').find(line => line.startsWith('{')), beforeUpgrade);
});

test(`backfill marks accounts approved at migration time as having seen ${backfillVersion} and skips the rest`, () => {
    isolated(`
        ${check(`(SELECT array_agg(user_id ORDER BY user_id)=ARRAY['${uid(1)}','${uid(2)}','${uid(3)}']::uuid[]
            FROM public.update_acknowledgements WHERE user_id NOT IN ('${uid(9)}','${uid(10)}'))`, 'exactly the approved legacy accounts are backfilled')}
        ${check(`(SELECT bool_and(version=${literal(backfillVersion)}) FROM public.update_acknowledgements
            WHERE user_id IN ('${uid(1)}','${uid(2)}','${uid(3)}'))`, `backfilled version is ${backfillVersion}`)}
        ${[4, 5, 6, 7, 11].map(user => check(`${rowsOf(user)}=0`, `non-approved account ${user} is not backfilled`)).join('\n')}
        ${asUser(1)} ${check(`${read}=${literal(backfillVersion)}`, 'approved member reads the backfilled version')}
        RESET ROLE; ${asUser(3)} ${check(`${read}=${literal(backfillVersion)}`, 'approved administrator reads the backfilled version')}
        ${check(`${acknowledge('0.2.1')}=${literal(backfillVersion)}`, 'an older acknowledgement never lowers the backfill')}
        ${check(`${acknowledge('0.3.1')}='0.3.1'`, 'a newer acknowledgement replaces the backfill')}`);
});

for (const [label, user] of [['approved member', 9], ['approved administrator', 10]]) {
    test(`${label} approved after the migration reads null on first visit and acknowledges a version for itself`, () => {
        isolated(`${asUser(user)}
            ${check(`${read} IS NULL`, 'first visit has no implicit acknowledgement')}
            ${check(`${acknowledge('0.2.1')}='0.2.1'`, 'canonical version returned')}
            ${check(`${read}='0.2.1'`, 'version is persisted for this caller')}`);
    });
}

test('acknowledgements persist between sessions and remain isolated between accounts', () => {
    sql(container, capabilities);
    try {
        sql(container, `BEGIN; ${asUser(9)} SELECT ${acknowledge('0.4.0')}; COMMIT;`);
        sql(container, `BEGIN; ${helpers} ${asUser(9)}
            ${check(`${read}='0.4.0'`, 'same account new connection reads durable state')}
            RESET ROLE; ${asUser(10)} ${check(`${read} IS NULL`, 'administrator has no shared preference or override')}
            ${check(`${acknowledge('9.0.0')}='9.0.0'`, 'administrator writes only its own state')}
            RESET ROLE; ${asUser(1)} ${check(`${read}=${literal(backfillVersion)}`, 'other member keeps independent state')}
            RESET ROLE; ${asUser(9)} ${check(`${read}='0.4.0'`, 'another account cannot replace the first acknowledgement')}
            ROLLBACK;`);
    } finally { cleanupLate(); }
});

for (const [label, user] of [
    ['pending member', 4], ['rejected member', 5], ['blocked member', 6], ['blocked administrator', 7],
    ['missing profile', 8], ['pending member created after the migration', 11], ['anonymous', null]
]) {
    test(`denies ${label} acknowledgement reads and writes`, () => {
        isolated(`${user === null ? anonymous : asUser(user)}
            ${expectState(`SELECT ${read}`, '42501')}
            ${expectState(`SELECT ${acknowledge('0.2.1')}`, '42501')}
            RESET ROLE;
            ${user === null ? '' : check(`${rowsOf(user)}=0`, 'denial creates no acknowledgement')}
            ${check(`(SELECT count(*) FROM public.update_acknowledgements)=3`, 'denial changes no stored acknowledgement')}`);
    });
}

test('checks authoritative approval after access is revoked for a previously approved administrator', () => {
    isolated(`${asUser(10)} SELECT ${acknowledge('0.2.1')}; RESET ROLE;
        UPDATE public.profiles SET status='blocked' WHERE id='${uid(10)}';
        ${asUser(10)}
        ${expectState(`SELECT ${read}`, '42501')}
        ${expectState(`SELECT ${acknowledge('0.2.2')}`, '42501')}
        RESET ROLE; UPDATE public.profiles SET status='approved' WHERE id='${uid(10)}';
        ${asUser(10)} ${check(`${read}='0.2.1'`, 'revoked write did not alter previous acknowledgement')}`);
});

test('RLS and grants deny any direct browser table access', () => {
    isolated(`${check(`(SELECT relrowsecurity FROM pg_class WHERE oid='public.update_acknowledgements'::regclass)`, 'RLS enabled')}
        ${['authenticated', 'anon', 'service_role'].map(role => check(
            `NOT (has_table_privilege('${role}','public.update_acknowledgements','SELECT')
                OR has_table_privilege('${role}','public.update_acknowledgements','INSERT')
                OR has_table_privilege('${role}','public.update_acknowledgements','UPDATE')
                OR has_table_privilege('${role}','public.update_acknowledgements','DELETE'))`, `${role} has no direct table grants`)).join('\n')}
        ${asUser(1)}
        ${expectState('SELECT * FROM public.update_acknowledgements', '42501')}
        ${expectState(`INSERT INTO public.update_acknowledgements(user_id,version) VALUES ('${uid(1)}','9.9.9')`, '42501')}
        ${expectState(`UPDATE public.update_acknowledgements SET version='9.9.9'`, '42501')}
        ${expectState('DELETE FROM public.update_acknowledgements', '42501')}
        RESET ROLE; ${asUser(3)}
        ${expectState('SELECT * FROM public.update_acknowledgements', '42501')}
        RESET ROLE; ${anonymous}
        ${expectState('SELECT * FROM public.update_acknowledgements', '42501')}
        RESET ROLE;
        ${check(`(SELECT bool_and(version=${literal(backfillVersion)}) FROM public.update_acknowledgements)`, 'denied writes changed nothing')}`);
});

test('RPC signatures cannot target another user and use fixed-search-path security-definer functions', () => {
    isolated(`${check(`(SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname IN ('get_update_acknowledgement','acknowledge_update'))=2`, 'only the two own-account RPC signatures exist')}
        ${check(`(SELECT bool_and(prosecdef AND EXISTS(SELECT FROM unnest(proconfig) setting WHERE setting IN ('search_path=""','search_path=pg_catalog'))) FROM pg_proc WHERE oid IN ('public.get_update_acknowledgement()'::regprocedure,'public.acknowledge_update(text)'::regprocedure))`, 'RPC functions exclude mutable schemas from their fixed search path')}
        ${check(`(SELECT proargnames=ARRAY['p_version']::text[] FROM pg_proc WHERE oid='public.acknowledge_update(text)'::regprocedure)`, 'write accepts only version, never target account')}
        ${['anon', 'service_role', 'public'].map(role => check(`NOT has_function_privilege('${role}','public.get_update_acknowledgement()','EXECUTE') AND NOT has_function_privilege('${role}','public.acknowledge_update(text)','EXECUTE')`, `${role} execute privilege revoked`)).join('\n')}
        ${check(`has_function_privilege('authenticated','public.get_update_acknowledgement()','EXECUTE') AND has_function_privilege('authenticated','public.acknowledge_update(text)','EXECUTE')`, 'authenticated own-account RPCs explicitly available')}`);
});

for (const version of [null, '', ' ', 'v.1.2.3', '1.2', '1.2.3.4', '-1.2.3', '01.2.3', '1.02.3', '1.2.03', '1.2.3-beta', '1.2.3+build', '1.2.3 ', ' 1.2.3', '1.2.a', '1.2.3\n']) {
    test(`rejects malformed/unsupported version ${JSON.stringify(version)} with 22023 without changing state`, () => {
        isolated(`${asUser(9)} SELECT ${acknowledge('0.2.1')};
            ${expectState(`SELECT ${acknowledge(version)}`, '22023')}
            ${check(`${read}='0.2.1'`, 'invalid version preserves previous acknowledgement')}
            RESET ROLE; ${check(`${rowsOf(9)}=1`, 'invalid write adds no rows')}`);
    });
}

test('compares numeric major/minor/patch, is idempotent and never lowers acknowledged version', () => {
    isolated(`${asUser(9)}
        ${check(`${acknowledge('0.2.9')}='0.2.9'`, 'initial patch')}
        ${check(`${acknowledge('0.2.10')}='0.2.10'`, 'numeric patch ten newer than nine')}
        ${check(`${acknowledge('0.2.9')}='0.2.10'`, 'stale patch returns canonical highest')}
        ${check(`${acknowledge('0.2.10')}='0.2.10'`, 'same version is idempotent')}
        ${check(`${acknowledge('0.10.0')}='0.10.0'`, 'numeric minor')}
        ${check(`${acknowledge('1.0.0')}='1.0.0'`, 'major dominates minor')}
        ${check(`${acknowledge('0.99.999')}='1.0.0'`, 'rollback does not overwrite new version')}
        ${check(`${acknowledge('99999999999999999999.0.0')}='99999999999999999999.0.0'`, 'long components compare without overflow')}
        ${check(`${read}='99999999999999999999.0.0'`, 'read returns highest version')}
        RESET ROLE; ${check(`${rowsOf(9)}=1`, 'one row per account')}`);
});

test('rolling back acknowledgement leaves no committed state', () => {
    isolated(`${asUser(9)} SAVEPOINT before_ack;
        SELECT ${acknowledge('0.2.1')}; ROLLBACK TO before_ack;
        ${check(`${read} IS NULL`, 'transaction rollback restores no-acknowledgement state')}`);
});

test('Auth account deletion cascades acknowledgement without deleting other users state', () => {
    isolated(`${asUser(9)} SELECT ${acknowledge('0.2.1')}; RESET ROLE;
        ${asUser(10)} SELECT ${acknowledge('0.2.2')}; RESET ROLE;
        DELETE FROM auth.users WHERE id='${uid(9)}';
        ${check(`${rowsOf(9)}=0`, 'deleted account acknowledgement removed')}
        ${check('(SELECT count(*) FROM public.update_acknowledgements)=4', 'other acknowledgements remain')}
        ${asUser(10)} ${check(`${read}='0.2.2'`, 'other account acknowledgement remains')}`);
});

for (const [first, second, expected] of [
    ['0.2.1', '0.2.1', '0.2.1'], ['0.2.9', '0.2.10', '0.2.10'], ['0.2.10', '0.2.9', '0.2.10']
]) {
    for (const existing of [false, true]) {
        test(`concurrent ${existing ? 'existing-row' : 'first-insert'} acknowledgements ${first} then ${second} retain ${expected}`, async () => {
            sql(container, capabilities);
            if (existing) sql(container, `BEGIN; ${asUser(9)} SELECT ${acknowledge('0.1.0')}; COMMIT;`);
            const a = session(container, `BEGIN; ${asUser(9)} SELECT ${acknowledge(first)}; SELECT 'ACK_WRITE_HELD';`, 'ACK_WRITE_HELD', { keepOpen: true });
            let b, released = false;
            try {
                await a.ready;
                b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_ack_waiter'; ${helpers} ${asUser(9)}
                    ${check(`${acknowledge(second)}=${literal(expected)}`, 'waiting writer returns canonical highest')}
                    COMMIT;`);
                await waitForLock(container, 'fcookbook_ack_waiter');
                a.finish('COMMIT;'); released = true;
                await Promise.all([a.done, b.done]);
                sql(container, `BEGIN; ${helpers} ${asUser(9)} ${check(`${read}=${literal(expected)}`, 'canonical maximum after both commits')}
                    RESET ROLE; ${check(`${rowsOf(9)}=1`, 'concurrent writes retain one account row')}
                    ROLLBACK;`);
            } finally {
                if (!released) a.finish('ROLLBACK;');
                await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
                cleanupLate();
            }
        });
    }
}

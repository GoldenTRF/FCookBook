import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, session, waitForLock, uid, asUser, capabilities, helpers, save, literal, caseSql } from './support.mjs';

const container = process.env.RECIPE_TEST_CONTAINER;
before(() => {
    assertTestContainer(container);
    assert.equal(sql(container, "SELECT current_database();"), 'recipes_test');
    sql(container, readFileSync(new URL('./legacy.sql', import.meta.url), 'utf8'));
    const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
    // Missing feature migration intentionally proceeds to observable capability assertions.
    for (const name of existsSync(dir) ? readdirSync(dir).filter(name => /^\d+.*recipe.*\.sql$/.test(name)).sort() : []) {
        sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    }
});
const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},'${state}');`;
const create = `SELECT ${save()} AS recipe_id \\gset\n`;
const read = `(public.get_recipe(:'recipe_id'::uuid)::jsonb)`;

test('isolated legacy harness executes authenticated and anonymous assertions before feature gates', () => {
    sql(container, `BEGIN; ${helpers}
        ${check("current_database()='recipes_test'", 'dedicated test database')}
        ${asUser(1)} ${check(`auth.uid()='${uid(1)}'::uuid AND current_user='authenticated' AND public.is_approved() AND NOT public.is_admin()`, 'authenticated identity and approved member helpers')}
        ${expectState("SELECT 1/0", '22012')}
        RESET ROLE; ${asUser(3)} ${check('public.is_admin()', 'approved administrator helper')}
        RESET ROLE; SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);
        ${check("auth.uid() IS NULL AND current_user='anon'", 'anonymous identity and invoker assertions')}
        ${expectState('SELECT * FROM public.profiles','42501')}
        ROLLBACK;`);
});

// Independent transactions ensure negative cases cannot leak dictionary or membership changes.
test('approved member creates and reads complete normalized ordered canonical recipe', () => {
    caseSql(container, `${asUser(1)}
        SELECT (public.create_ingredient('  Мука  ')->>'id') AS flour_id \\gset
        SELECT (public.create_ingredient('Яйцо')->>'id') AS egg_id \\gset
        SELECT ${save("'  Пирог  яблочный  '", { description: "'  Описание  '", categories: "ARRAY['dessert','breakfast']", ingredients: "ARRAY[:'egg_id'::uuid,:'flour_id'::uuid]", links: `'[{"url":"https://example.test/2","label":"  Второй  "},{"url":"http://example.test/1","label":""}]'::jsonb` })} AS recipe_id \\gset
        ${check(`${read}->>'title' = 'Пирог  яблочный' AND ${read}->>'description' = 'Описание'`, 'trim without internal whitespace loss')}
        ${check(`${read}->>'created_by' = '${uid(1)}'`, 'server assigns current creator')}
        ${check(`${read}->>'created_at' IS NOT NULL AND ${read}->>'updated_at' IS NOT NULL`, 'timestamps persisted')}
        ${check(`${read}->'categories'->0->>'id' = 'breakfast' AND jsonb_array_length(${read}->'categories') = 2`, 'fixed category order and multiplicity')}
        ${check(`${read}->'ingredients'->0->>'id' = :'egg_id' AND ${read}->'ingredients'->1->>'id' = :'flour_id'`, 'selected ingredient order')}
        ${check(`${read}->'links' = '[{"url":"https://example.test/2","label":"Второй"},{"url":"http://example.test/1","label":""}]'::jsonb`, 'link order and labels persist')}
        RESET ROLE; ${asUser(2)}
        ${check(`${read}->>'title' = 'Пирог  яблочный'`, 'other approved member can read')}
    `);
});
test('seeds exactly the agreed categories', () => {
    caseSql(container, `${asUser(1)} ${check(`(SELECT jsonb_object_agg(id,name) FROM public.recipe_categories) = '{"breakfast":"Завтрак","lunch":"Обед","dinner":"Ужин","first-course":"Первое","main-course":"Второе","appetizer":"Закуска","snack":"Перекус","dessert":"Десерт","drink":"Напиток"}'::jsonb`, 'nine exact category identities and names')}`);
});
test('reuses a case-insensitive trimmed shared ingredient while retaining display case', () => {
    caseSql(container, `${asUser(1)} SELECT public.create_ingredient('  Мука  ')::jsonb AS ingredient \\gset
        ${check(`public.create_ingredient(' мУкА ')->>'id' = (:'ingredient'::jsonb)->>'id'`, 'same persistent identity')}
        ${check(`public.create_ingredient('МУКА')->>'name' = 'Мука'`, 'retained original display case')}
        ${check(`(SELECT count(*) FROM public.ingredients WHERE lower(btrim(name))='мука')=1`, 'one shared dictionary row')}`);
});
test('shared ingredient survives an independently rolled-back recipe draft', () => {
    caseSql(container, `${asUser(1)} SELECT public.create_ingredient('Корица') AS ingredient \\gset
        SAVEPOINT draft; ${create} ROLLBACK TO draft;
        ${check(`(SELECT count(*) FROM public.recipes)=0`, 'cancelled recipe absent')}
        ${check(`(SELECT count(*) FROM public.ingredients WHERE id=(:'ingredient'::jsonb->>'id')::uuid)=1`, 'immediate ingredient retained')}`);
});
for (const [label, n] of [['pending',4], ['rejected',5], ['blocked',6], ['blocked admin',7], ['missing profile',8], ['anonymous',null]]) {
    test(`denies ${label} table reads and all recipe RPC operations`, () => {
        const role = n === null ? "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);" : asUser(n);
        caseSql(container, `${asUser(1)}
            SELECT ${save("'Пирог'", { links: `'[{"url":"https://example.test","label":""}]'::jsonb` })} AS recipe_id \\gset
            SELECT ${read}->'ingredients'->0->>'id' AS ingredient_id \\gset
            RESET ROLE; ${role}
            SELECT pg_temp.expect_state(format('SELECT public.save_recipe(NULL,%L,%L,ARRAY[%L],ARRAY[%L]::uuid[],%L::jsonb)','X','','dessert',:'ingredient_id','[]'),'42501');
            ${expectState("SELECT public.create_ingredient('Новый')", '42501')}
            SELECT pg_temp.expect_state(format('SELECT public.get_recipe(%L::uuid)',:'recipe_id'),'42501');
            SELECT pg_temp.expect_state(format('SELECT public.delete_recipe(%L::uuid)',:'recipe_id'),'42501');
            SELECT pg_temp.expect_state(format('SELECT public.save_recipe(%L::uuid,%L,%L,ARRAY[%L],ARRAY[]::uuid[],%L::jsonb)',:'recipe_id','X','','dessert','[]'),'42501');
            ${['recipes','ingredients','recipe_categories','recipe_category_memberships','recipe_ingredient_memberships','recipe_links'].map(table => n === null ? expectState(`SELECT * FROM public.${table}`, '42501') : check(`(SELECT count(*) FROM public.${table})=0`, `denied caller sees no ${table}`)).join('\n')}`);
    });
}
test('forbids direct feature mutations including creator forgery and relationship bypass', () => {
    const tables = ['recipes','recipe_categories','ingredients','recipe_category_memberships','recipe_ingredient_memberships','recipe_links'];
    caseSql(container, `${asUser(1)} ${create}
        ${expectState(`INSERT INTO public.recipes(title,description,created_by) VALUES ('Forged','','${uid(2)}')`, '42501')}
        ${expectState(`UPDATE public.recipes SET created_by='${uid(2)}'`, '42501')}
        ${tables.map(table => expectState(`DELETE FROM public.${table}`, '42501')).join('\n')}
        ${check(`${read}->>'created_by'='${uid(1)}'`, 'creator immutable and recipe intact')}
        RESET ROLE;
        ${tables.map(table => check(`NOT has_table_privilege('authenticated','public.${table}','INSERT') AND NOT has_table_privilege('authenticated','public.${table}','UPDATE') AND NOT has_table_privilege('authenticated','public.${table}','DELETE')`, `${table} has no direct write grants`)).join('\n')}`);
});
for (const [label, user] of [['creator',1],['approved admin',3]]) {
    test(`${label} can update and delete while shared dictionary remains`, () => {
        caseSql(container, `${asUser(1)} ${create} RESET ROLE; ${asUser(user)}
            SELECT ${save("'Новый пирог'", { id: ":'recipe_id'::uuid" })};
            ${check(`${read}->>'title'='Новый пирог' AND ${read}->>'created_by'='${uid(1)}'`, 'authorized update preserves creator')}
            ${check(`public.delete_recipe(:'recipe_id'::uuid)=true`, 'confirmed deletion')}
            ${check(`${read} IS NULL`, 'deleted detail absent')}
            ${check(`(SELECT count(*) FROM public.ingredients)=1 AND (SELECT count(*) FROM public.recipe_categories)=9`, 'shared data retained')}
            ${['recipe_category_memberships','recipe_ingredient_memberships','recipe_links'].map(table => check(`(SELECT count(*) FROM public.${table})=0`, `${table} cascades`)).join('\n')}`);
    });
}
test('rejects cross-owner updates and deletion without changing canonical data', () => {
    caseSql(container, `${asUser(1)} ${create} RESET ROLE; ${asUser(2)}
        SELECT pg_temp.expect_state(format('SELECT public.delete_recipe(%L::uuid)',:'recipe_id'),'42501');
        SELECT pg_temp.expect_state(format('SELECT public.save_recipe(%L::uuid,%L,%L,ARRAY[%L],ARRAY[]::uuid[],%L::jsonb)',:'recipe_id','Forged','','dessert','[]'),'42501');
        ${check(`${read}->>'title'='Пирог'`, 'denial preserves original recipe')}`);
});
test('checks current approval and admin role again after revocation', () => {
    caseSql(container, `${asUser(1)} ${create} RESET ROLE; UPDATE public.profiles SET status='blocked' WHERE id='${uid(1)}'; ${asUser(1)}
        SELECT pg_temp.expect_state(format('SELECT public.get_recipe(%L::uuid)',:'recipe_id'),'42501');
        SELECT pg_temp.expect_state(format('SELECT public.delete_recipe(%L::uuid)',:'recipe_id'),'42501');
        RESET ROLE; UPDATE public.profiles SET status='blocked' WHERE id='${uid(3)}'; ${asUser(3)}
        SELECT pg_temp.expect_state(format('SELECT public.delete_recipe(%L::uuid)',:'recipe_id'),'42501');`);
});
test('creator Auth deletion preserves recipes and ingredients; only admin modifies orphan', () => {
    caseSql(container, `${asUser(1)} ${create} RESET ROLE;
        DELETE FROM auth.users WHERE id='${uid(1)}';
        ${check(`NOT EXISTS(SELECT FROM public.profiles WHERE id='${uid(1)}')`, 'existing hard deletion cascades profile')}
        ${asUser(2)} ${check(`${read}->'created_by'='null'::jsonb`, 'orphan recipe readable and nullable author')}
        SELECT pg_temp.expect_state(format('SELECT public.delete_recipe(%L::uuid)',:'recipe_id'),'42501');
        RESET ROLE; ${asUser(3)} SELECT ${save("'Сохранённый пирог'", { id: ":'recipe_id'::uuid" })};
        ${check(`${read}->'created_by'='null'::jsonb`, 'admin cannot claim orphan creator')}
        ${check(`public.delete_recipe(:'recipe_id'::uuid)`, 'admin deletes orphan')}
        ${check(`(SELECT count(*) FROM public.ingredients)=1`, 'shared ingredient retained after account deletion')}`);
});
test('missing update and delete return P0002; missing detail returns null', () => {
    const id = '99999999-0000-4000-8000-000000000000';
    caseSql(container, `${asUser(1)}
        ${expectState(`SELECT ${save("'Missing'", { id: `'${id}'::uuid` })}`, 'P0002')}
        ${expectState(`SELECT public.delete_recipe('${id}')`, 'P0002')}
        ${check(`public.get_recipe('${id}') IS NULL`, 'missing read is null')}`);
});
const invalidDrafts = [
    { title: "''" }, { title: "'  '" }, { title: "repeat('a',101)" }, { title: "repeat('Я',50)||'a'" }, { title: "repeat('🍰',25)||'a'" },
    { description: "repeat('a',301)" }, { description: "repeat('Я',150)||'a'" }, { description: "repeat('🍰',75)||'a'" },
    { categories: 'ARRAY[]::text[]' }, { categories: "ARRAY['unknown']" }, { categories: "ARRAY['dessert','dessert']" }, { categories: 'NULL' },
    { ingredients: 'ARRAY[]::uuid[]' }, { ingredients: "ARRAY['99999999-0000-4000-8000-000000000000']::uuid[]" },
    { ingredients: "ARRAY[(public.create_ingredient('Мука')->>'id')::uuid,(public.create_ingredient('Мука')->>'id')::uuid]" }, { ingredients: 'NULL' },
    ...['javascript:alert(1)','data:text/html,hi','//example.test','/relative','https://',''].map(url => ({ links: `${literal(JSON.stringify([{ url, label: '' }]))}::jsonb` })),
    { links: `jsonb_build_array(jsonb_build_object('url','https://example.test/'||repeat('a',2028),'label',''))` },
    { links: `jsonb_build_array(jsonb_build_object('url','https://example.test','label',repeat('Я',50)||'a'))` },
    { links: `jsonb_build_array(jsonb_build_object('url','https://example.test','label',repeat('🍰',25)||'a'))` },
    { links: "'{}'::jsonb" }, { title: 'NULL' }
];
test('invalid creation payloads are rejected atomically with 22023', () => {
    caseSql(container, `${asUser(1)}
        ${invalidDrafts.map(({ title, ...extra }) => expectState(`SELECT ${save(title ?? "'Invalid'", extra)}`, '22023')).join('\n')}
        ${check(`(SELECT count(*) FROM public.recipes)=0`, 'no partial recipes')}
        ${['recipe_category_memberships','recipe_ingredient_memberships','recipe_links'].map(table => check(`(SELECT count(*) FROM public.${table})=0`, 'no partial children')).join('\n')}`);
});
test('invalid update leaves the complete prior detail unchanged', () => {
    caseSql(container, `${asUser(1)}
        SELECT ${save("'Пирог'", { links: `'[{"url":"https://example.test/original","label":"Оригинал"}]'::jsonb` })} AS recipe_id \\gset
        SELECT ${read} AS before \\gset
        ${[
            { ingredients: "ARRAY['99999999-0000-4000-8000-000000000000']::uuid[]" },
            { categories: "ARRAY['dessert','dessert']" },
            { links: `'[{"url":"javascript:alert(1)","label":""}]'::jsonb` }
        ].map(extra => `SELECT pg_temp.expect_state(format(${literal(`SELECT ${save("'Changed'", { id: '%L::uuid', ...extra })}`)},:'recipe_id'), '22023');`).join('\n')}
        ${check(`${read} = :'before'::jsonb`, 'title categories ingredients links and timestamps unchanged')}`);
});
test('accepts UTF-8 exact boundaries, optional empty fields and 2048 Unicode URL characters', () => {
    caseSql(container, `${asUser(1)}
        SELECT (public.create_ingredient(repeat('Я',15))->>'id') AS ingredient_id \\gset
        SELECT ${save("repeat('🍰',25)", { description: "repeat('Я',150)", ingredients: "ARRAY[:'ingredient_id'::uuid]", links: "jsonb_build_array(jsonb_build_object('url','https://example.test/'||repeat('🍰',2027),'label',repeat('Я',50)))" })} AS recipe_id \\gset
        ${check(`octet_length(${read}->>'title')=100 AND octet_length(${read}->>'description')=300`, 'byte boundaries accepted')}
        ${check(`char_length(${read}->'links'->0->>'url')=2048`, 'URL length counts Unicode characters')}
        SELECT ${save("'Опциональные поля'", { id: ":'recipe_id'::uuid", description: "'   '", links: `'[{"url":"http://example.test","label":"   "}]'::jsonb` })};
        ${check(`${read}->>'description'='' AND ${read}->'links'->0->>'label'=''`, 'optional blanks normalized')}`);
});
test('accepts more than a conventional 100-item cap for ingredients and links', () => {
    caseSql(container, `${asUser(1)}
        SELECT array_agg((public.create_ingredient('Тест '||n)->>'id')::uuid) AS ids FROM generate_series(1,120) n \\gset
        SELECT jsonb_agg(jsonb_build_object('url','https://example.test/'||n,'label','')) AS links FROM generate_series(1,120) n \\gset
        SELECT ${save("'Большой рецепт'", { ingredients: ":'ids'::uuid[]", links: ":'links'::jsonb" })} AS recipe_id \\gset
        ${check(`jsonb_array_length(${read}->'ingredients')=120 AND jsonb_array_length(${read}->'links')=120`, 'no silent truncation or arbitrary 100-item cap')}`);
});
test('rejects blank and overbyte shared ingredients before inserting', () => {
    caseSql(container, `${asUser(1)}
        ${["''", "'  '", "repeat('a',31)", "repeat('Я',15)||'a'", "repeat('🍰',8)", 'NULL'].map(name => expectState(`SELECT public.create_ingredient(${name})`, '22023')).join('\n')}
        ${check('(SELECT count(*) FROM public.ingredients)=0', 'invalid ingredients absent')}`);
});
test('feature preserves legacy profile read and approved-admin contracts', () => {
    caseSql(container, `${asUser(1)}
        ${check('public.is_approved() AND NOT public.is_admin()', 'approved member semantics unchanged')}
        ${check('(SELECT count(*) FROM public.profiles)=1', 'member reads only self')}
        RESET ROLE; ${asUser(3)} ${check('public.is_admin()', 'approved admin remains admin')}
        ${check('(SELECT count(*) FROM public.profiles)=7', 'admin reads all profiles')}
        RESET ROLE; ${asUser(7)} ${check('NOT public.is_admin() AND NOT public.is_approved()', 'blocked admin unprivileged')}`);
});
test('concurrent normalized ingredient creation returns one persistent identity', async () => {
    sql(container, capabilities);
    const a = session(container, `BEGIN; ${asUser(1)} SELECT public.create_ingredient('Конкурентная'); SELECT 'INGREDIENT_LOCKED';`, 'INGREDIENT_LOCKED', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_ingredient_b'; ${asUser(2)} SELECT public.create_ingredient('  конкурентная  '); COMMIT;`);
        await waitForLock(container, 'fcookbook_ingredient_b');
        a.finish('COMMIT;'); released = true;
        const [left, right] = await Promise.all([a.done, b.done]);
        const jsonLine = output => JSON.parse(output.split('\n').find(line => line.startsWith('{')));
        assert.equal(jsonLine(left).id, jsonLine(right).id);
        assert.equal(sql(container, "SELECT count(*) FROM public.ingredients WHERE lower(btrim(name))='конкурентная';"), '1');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, "DELETE FROM public.ingredients WHERE lower(btrim(name))='конкурентная';");
    }
});
test('concurrent deletion serializes with update and leaves no partial replacement', async () => {
    sql(container, capabilities);
    // asUser also prints a UUID; mark the recipe result to avoid locking the caller ID.
    const output = sql(container, `BEGIN; ${asUser(1)} SELECT 'RECIPE_ID:' || ${save()}; COMMIT;`);
    const id = output.split('\n').find(line => /^RECIPE_ID:[a-f0-9-]{36}$/.test(line))?.slice('RECIPE_ID:'.length);
    assert.ok(id, 'created recipe UUID returned');
    const a = session(container, `BEGIN; SELECT id FROM public.recipes WHERE id='${id}' FOR UPDATE; SELECT 'RECIPE_LOCKED';`, 'RECIPE_LOCKED', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_update_b'; ${helpers} ${asUser(1)} ${expectState(`SELECT ${save("'Concurrent update'", { id: `'${id}'::uuid` })}`, 'P0002')} COMMIT;`);
        await waitForLock(container, 'fcookbook_update_b');
        a.finish(`${asUser(1)} SELECT public.delete_recipe('${id}'); COMMIT;`); released = true;
        await Promise.all([a.done, b.done]);
        assert.equal(sql(container, `SELECT count(*) FROM public.recipes WHERE id='${id}';`), '0');
        for (const table of ['recipe_category_memberships','recipe_ingredient_memberships','recipe_links']) {
            assert.equal(sql(container, `SELECT count(*) FROM public.${table} WHERE recipe_id='${id}';`), '0');
        }
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, `DELETE FROM public.recipes WHERE id='${id}'; DELETE FROM public.ingredients WHERE lower(btrim(name))='мука';`);
    }
});

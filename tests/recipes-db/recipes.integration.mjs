import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
    assertTestContainer, sql, session, waitForLock, uid, asUser, capabilities, mixedCapabilities,
    adminIngredientCapabilities, helpers, save, saveMixed, selections, literal, caseSql, flourId, seedFlour
} from './support.mjs';

const container = process.env.RECIPE_TEST_CONTAINER;
const upgradeRows = ['Тест до миграции', 'Неиспользуемый'];
let preservedUpgradeRows;
before(() => {
    assertTestContainer(container);
    assert.equal(sql(container, "SELECT current_database();"), 'recipes_test');
    sql(container, readFileSync(new URL('./legacy.sql', import.meta.url), 'utf8'));
    const dir = fileURLToPath(new URL('../../supabase/migrations/', import.meta.url));
    // Missing feature migration intentionally proceeds to observable capability assertions.
    // This suite covers the shared ingredient catalog API, which 20261208100000 replaced. Later migrations are
    // replayed by tests/supabase-baseline/auth-profiles.integration.mjs (through 20261209100000 and
    // 20261209140000), tests/recipes-db/groups.integration.mjs and tests/update-notification-db (all of them).
    const catalogEra = name => /^\d+.*recipe.*\.sql$/.test(name) && name < '20261208100000';
    for (const name of existsSync(dir) ? readdirSync(dir).filter(catalogEra).sort() : []) {
        sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
        if (name === '20261204000100_recipes.sql') {
            sql(container, `BEGIN; INSERT INTO public.ingredients (id, name) VALUES ('${flourId}', '${upgradeRows[0]}'),(gen_random_uuid(), '${upgradeRows[1]}');
                ${asUser(1)} SELECT ${save("'Рецепт до миграции'")}; COMMIT;`);
        }
    }
    if (sql(container, "SELECT to_regclass('public.ingredients') IS NOT NULL;") === 't') {
        preservedUpgradeRows = sql(container, `
            SELECT string_agg(i.name || ':' || (EXISTS(SELECT 1 FROM public.recipe_ingredient_memberships m
                JOIN public.recipes r ON r.id=m.recipe_id WHERE m.ingredient_id=i.id AND r.title='Рецепт до миграции'))::text, ',' ORDER BY i.name COLLATE "C")
            FROM public.ingredients i WHERE i.name IN ('${upgradeRows.join("','")}');`);
        sql(container, `DELETE FROM public.recipes WHERE title='Рецепт до миграции';
            DELETE FROM public.ingredients WHERE name IN ('${upgradeRows.join("','")}');`);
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
test('preserves the existing recipe link and unused ingredient when the migration is applied', () => {
    assert.equal(preservedUpgradeRows, 'Неиспользуемый:false,Тест до миграции:true');
});

// Independent transactions ensure negative cases cannot leak dictionary or membership changes.
test('legacy RPC saves and reads complete normalized ordered canonical recipes with existing IDs', () => {
    caseSql(container, `
        INSERT INTO public.ingredients(name) VALUES ('Яйцо') RETURNING id AS egg_id \\gset
        ${asUser(1)}
        SELECT ${save("'  Пирог  яблочный  '", { description: "'  Описание  '", categories: "ARRAY['dessert','breakfast']", ingredients: `ARRAY[:'egg_id'::uuid,'${flourId}'::uuid]`, links: `'[{"url":"https://example.test/2","label":"  Второй  "},{"url":"http://example.test/1","label":""}]'::jsonb` })} AS recipe_id \\gset
        ${check(`${read}->>'title' = 'Пирог  яблочный' AND ${read}->>'description' = 'Описание'`, 'trim without internal whitespace loss')}
        ${check(`${read}->>'created_by' = '${uid(1)}'`, 'server assigns current creator')}
        ${check(`${read}->>'created_at' IS NOT NULL AND ${read}->>'updated_at' IS NOT NULL`, 'timestamps persisted')}
        ${check(`${read}->'categories'->0->>'id' = 'breakfast' AND jsonb_array_length(${read}->'categories') = 2`, 'fixed category order and multiplicity')}
        ${check(`${read}->'ingredients'->0->>'id' = :'egg_id' AND ${read}->'ingredients'->1->>'id' = '${flourId}'`, 'selected ingredient order')}
        ${check(`${read}->'links' = '[{"url":"https://example.test/2","label":"Второй"},{"url":"http://example.test/1","label":""}]'::jsonb`, 'link order and labels persist')}
        RESET ROLE; ${asUser(2)}
        ${check(`${read}->>'title' = 'Пирог  яблочный'`, 'other approved member can read')}
    `);
});
test('seeds exactly the agreed categories', () => {
    caseSql(container, `${asUser(1)} ${check(`(SELECT jsonb_object_agg(id,name) FROM public.recipe_categories) = '{"breakfast":"Завтрак","lunch":"Обед","dinner":"Ужин","first-course":"Первое","main-course":"Второе","appetizer":"Закуска","snack":"Перекус","dessert":"Десерт","drink":"Напиток"}'::jsonb`, 'nine exact category identities and names')}`);
});
test('mixed save resolves equivalent catalog names and persists new names with recipe order', () => {
    const eggId = '20000000-0000-4000-8000-000000000002';
    caseSql(container, `${mixedCapabilities}
        INSERT INTO public.ingredients (id, name) VALUES ('${eggId}', 'Яйцо');
        ${asUser(1)}
        SELECT ${saveMixed("'Пирог с корицей'", { ingredients: selections([{ name: '  Корица  ' }, { id: eggId }, { name: ' мУкА ' }]) })} AS recipe_id \\gset
        ${check(`${read}->'ingredients'->0->>'name'='Корица'`, 'new name trimmed and in first position')}
        ${check(`${read}->'ingredients'->1 = jsonb_build_object('id','${eggId}','name','Яйцо')`, 'selected existing ID in second position')}
        ${check(`${read}->'ingredients'->2 = jsonb_build_object('id','${flourId}','name','Мука')`, 'existing name resolved to its original ID and spelling')}
        ${check('(SELECT count(*) FROM public.ingredients)=3', 'two existing rows and one new row')}
        RESET ROLE; ${asUser(2)}
        ${check(`${read}->'ingredients'->0->>'name'='Корица'`, 'approved member sees canonical recipe ingredients')}`);
});
test('rolling back a mixed recipe save removes its new ingredients and memberships together', () => {
    caseSql(container, `${mixedCapabilities} ${asUser(1)}
        SAVEPOINT draft; SELECT ${saveMixed()} AS recipe_id \\gset
        ${check(`${read}->'ingredients'->0->>'name'='Корица'`, 'new ingredient included before rollback')}
        ROLLBACK TO draft;
        ${check('(SELECT count(*) FROM public.recipes)=0', 'aborted recipe absent')}
        ${check('(SELECT count(*) FROM public.recipe_ingredient_memberships)=0', 'aborted ingredient links absent')}
        ${check(`(SELECT id FROM public.ingredients)='${flourId}'::uuid`, 'new row is gone and original dictionary retained')}`);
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
    { ingredients: `ARRAY['${flourId}','${flourId}']::uuid[]` }, { ingredients: 'NULL' },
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
    caseSql(container, `
        INSERT INTO public.ingredients(name) VALUES (repeat('Я',15)) RETURNING id AS ingredient_id \\gset
        ${asUser(1)}
        SELECT ${save("repeat('🍰',25)", { description: "repeat('Я',150)", ingredients: "ARRAY[:'ingredient_id'::uuid]", links: "jsonb_build_array(jsonb_build_object('url','https://example.test/'||repeat('🍰',2027),'label',repeat('Я',50)))" })} AS recipe_id \\gset
        ${check(`octet_length(${read}->>'title')=100 AND octet_length(${read}->>'description')=300`, 'byte boundaries accepted')}
        ${check(`char_length(${read}->'links'->0->>'url')=2048`, 'URL length counts Unicode characters')}
        SELECT ${save("'Опциональные поля'", { id: ":'recipe_id'::uuid", description: "'   '", links: `'[{"url":"http://example.test","label":"   "}]'::jsonb` })};
        ${check(`${read}->>'description'='' AND ${read}->'links'->0->>'label'=''`, 'optional blanks normalized')}`);
});
test('accepts more than a conventional 100-item cap for ingredients and links', () => {
    caseSql(container, `
        WITH fixtures AS (INSERT INTO public.ingredients(name) SELECT 'Тест ' || n FROM generate_series(1,120) n RETURNING id)
        SELECT array_agg(id) AS ids FROM fixtures \\gset
        ${asUser(1)}
        SELECT jsonb_agg(jsonb_build_object('url','https://example.test/'||n,'label','')) AS links FROM generate_series(1,120) n \\gset
        SELECT ${save("'Большой рецепт'", { ingredients: ":'ids'::uuid[]", links: ":'links'::jsonb" })} AS recipe_id \\gset
        ${check(`jsonb_array_length(${read}->'ingredients')=120 AND jsonb_array_length(${read}->'links')=120`, 'no silent truncation or arbitrary 100-item cap')}`);
});
test('rejects blank and overbyte shared ingredients before inserting', () => {
    caseSql(container, `${mixedCapabilities} ${asUser(1)}
        ${["''", "'  '", "repeat('a',31)", "repeat('Я',15)||'a'", "repeat('🍰',8)", 'NULL'].map(name => expectState(`SELECT ${saveMixed(undefined, { ingredients: `jsonb_build_array(jsonb_build_object('name',${name}))` })}`, '22023')).join('\n')}
        ${check(`(SELECT id FROM public.ingredients)='${flourId}'::uuid`, 'invalid ingredients absent')}
        ${check('(SELECT count(*) FROM public.recipes)=0', 'invalid recipes absent')}`);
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
    sql(container, `${capabilities} ${mixedCapabilities}`);
    const saveAndReadId = (title, name) => `
        SELECT ${saveMixed(literal(title), { ingredients: selections([{ name }]) })} AS recipe_id \\gset
        SELECT 'INGREDIENT_ID:' || (${read}->'ingredients'->0->>'id');`;
    const a = session(container, `BEGIN; ${asUser(1)} ${saveAndReadId('Левая заявка', 'Конкурентная')} SELECT 'INGREDIENT_LOCKED';`, 'INGREDIENT_LOCKED', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_ingredient_b'; ${asUser(2)} ${saveAndReadId('Правая заявка', '  конкурентная  ')} COMMIT;`);
        await waitForLock(container, 'fcookbook_ingredient_b');
        a.finish('COMMIT;'); released = true;
        const [left, right] = await Promise.all([a.done, b.done]);
        const ingredientLine = output => output.split('\n').find(line => /^INGREDIENT_ID:[0-9a-f-]{36}$/.test(line));
        assert.ok(ingredientLine(left), 'first recipe has a persistent ingredient');
        assert.equal(ingredientLine(left), ingredientLine(right));
        assert.equal(sql(container, "SELECT count(*) FROM public.ingredients WHERE lower(btrim(name))='конкурентная';"), '1');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, "DELETE FROM public.recipes WHERE title IN ('Левая заявка', 'Правая заявка'); DELETE FROM public.ingredients WHERE lower(btrim(name))='конкурентная';");
    }
});
test('concurrent deletion serializes with update and leaves no partial replacement', async () => {
    sql(container, capabilities);
    // asUser also prints a UUID; mark the recipe result to avoid locking the caller ID.
    const output = sql(container, `BEGIN; ${seedFlour} ${asUser(1)} SELECT 'RECIPE_ID:' || ${save()}; COMMIT;`);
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

test('denies standalone creation even to approved members and administrators', () => {
    const attempt = expectState("SELECT public.create_ingredient('Запрещено')", '42501');
    caseSql(container, `${asUser(1)} ${attempt} RESET ROLE; ${asUser(3)} ${attempt}
        ${check("(SELECT count(*) FROM public.ingredients WHERE name='Запрещено')=0", 'no standalone ingredient persisted')}`);
});

test('rejects malformed or duplicate mixed selections atomically', () => {
    const invalidSelections = [
        null, {}, [], [null], ['Корица'], [{ name: 'Корица', id: flourId }],
        [{ name: 'Корица', extra: true }], [{ id: 'invalid' }], [{ id: flourId }, { id: flourId }],
        [{ name: 'Корица' }, { name: ' кОРИЦА ' }], [{ name: 'Мука' }, { id: flourId }]
    ];
    caseSql(container, `${mixedCapabilities} ${asUser(1)}
        ${invalidSelections.map(rows => expectState(`SELECT ${saveMixed(undefined, { ingredients: selections(rows) })}`, '22023')).join('\n')}
        ${expectState(`SELECT ${saveMixed(undefined, { ingredients: 'NULL' })}`, '22023')}
        ${check('(SELECT count(*) FROM public.recipes)=0', 'malformed selections created no recipe')}
        ${check('(SELECT count(*) FROM public.recipe_ingredient_memberships)=0', 'malformed selections created no memberships')}
        ${check(`(SELECT id FROM public.ingredients)='${flourId}'::uuid`, 'spurious names did not persist')}`);
});

test('invalid mixed create and edit keep dictionary, recipe and relationships intact', () => {
    caseSql(container, `${mixedCapabilities} ${asUser(1)}
        ${expectState(`SELECT ${saveMixed("''")}`, '22023')}
        ${check("(SELECT count(*) FROM public.ingredients WHERE name='Корица')=0", 'invalid recipe did not add its name')}
        ${check('(SELECT count(*) FROM public.recipes)=0', 'invalid create left no recipe')}
        ${create}
        SELECT ${read} AS before \\gset
        SELECT pg_temp.expect_state(format(${literal(`SELECT ${saveMixed("'Не сохранять'", { id: '%L::uuid', links: selections([{ url: 'javascript:alert(1)', label: '' }]) })}`)},:'recipe_id'), '22023');
        ${check(`${read} = :'before'::jsonb`, 'failed edit preserved complete existing detail')}
        ${check("(SELECT count(*) FROM public.ingredients WHERE name='Корица')=0", 'failed edit did not add its name')}`);
});

test('mixed editor save replaces only recipe memberships and leaves detached catalog rows', () => {
    caseSql(container, `${mixedCapabilities} ${asUser(1)} ${create}
        SELECT ${saveMixed("'Новый пирог'", { id: ":'recipe_id'::uuid" })};
        ${check(`${read}->>'title'='Новый пирог' AND ${read}->'ingredients' @> '[{"name":"Корица"}]'::jsonb
            AND jsonb_array_length(${read}->'ingredients')=1`, 'updated recipe contains only its newly selected ingredient')}
        ${check(`EXISTS(SELECT 1 FROM public.ingredients WHERE id='${flourId}')`, 'detached catalog entry still exists')}`);
});

test('mixed save is forbidden to guests, nonapproved users and other recipe owners', () => {
    const denied = expectState(`SELECT ${saveMixed()}`, '42501');
    const crossOwner = literal(`SELECT ${saveMixed("'Перехваченный рецепт'", { id: '%L::uuid' })}`);
    caseSql(container, `${mixedCapabilities}
        SET LOCAL ROLE anon; ${denied} RESET ROLE;
        ${[4, 5, 6, 7, 8].map(user => `${asUser(user)} ${denied} RESET ROLE;`).join('\n')}
        ${asUser(1)} ${create} RESET ROLE; ${asUser(2)}
        SELECT pg_temp.expect_state(format(${crossOwner},:'recipe_id'),'42501');
        ${check(`${read}->>'title'='Пирог'`, 'cross-owner edit preserved recipe')}
        ${check("(SELECT count(*) FROM public.ingredients WHERE name='Корица')=0", 'denied callers created no ingredients')}`);
});

const renameFlour = name => `public.rename_ingredient('${flourId}'::uuid,${name})`;
const deleteFlour = `public.delete_ingredient('${flourId}'::uuid)`;

test('ingredient admin RPCs require a current approved administrator without direct table access', () => {
    const denied = `${expectState(`SELECT ${renameFlour("'Новое имя'")}`, '42501')} ${expectState(`SELECT ${deleteFlour}`, '42501')}`;
    caseSql(container, `${adminIngredientCapabilities}
        SET LOCAL ROLE anon; ${denied} RESET ROLE;
        ${[1, 2, 4, 5, 6, 7, 8].map(user => `${asUser(user)} ${denied} RESET ROLE;`).join('\n')}
        ${asUser(3)}
        ${expectState("UPDATE public.ingredients SET name='Новое имя'", '42501')}
        ${expectState('DELETE FROM public.ingredients', '42501')}
        ${check("(SELECT name FROM public.ingredients)='Мука'", 'denied calls kept ingredient')}
        RESET ROLE; UPDATE public.profiles SET status='blocked' WHERE id='${uid(3)}';
        ${asUser(3)} ${denied}`);
});

test('administrator renames shared ID and recipe reads reflect it with the existing edit timestamps', () => {
    caseSql(container, `${adminIngredientCapabilities} ${asUser(1)} ${create}
        SELECT ${save("'Второй рецепт'")} AS second_id \\gset
        SELECT ${read}->>'updated_at' AS first_edited, public.get_recipe(:'second_id')->>'updated_at' AS second_edited \\gset
        RESET ROLE; ${asUser(3)}
        ${check(`${renameFlour("'  мУКа  '")} = jsonb_build_object('id','${flourId}','name','мУКа')`, 'case-only rename is accepted')}
        ${check(`${renameFlour("repeat('Я',15)")} = jsonb_build_object('id','${flourId}','name',repeat('Я',15))`, 'exact byte limit is accepted')}
        RESET ROLE; ${asUser(2)}
        ${check(`${read}->'ingredients'->0 = jsonb_build_object('id','${flourId}','name',repeat('Я',15))`, 'first recipe uses same ID and new name')}
        ${check(`public.get_recipe(:'second_id')->'ingredients'->0 = ${read}->'ingredients'->0`, 'second recipe reads same renamed ID')}
        ${check(`${read}->>'updated_at'=:'first_edited' AND public.get_recipe(:'second_id')->>'updated_at'=:'second_edited'`, 'recipe edit timestamps preserved')}`);
});

test('admin rename rejects existing normalized names and invalid or missing targets without mutation', () => {
    const missing = '99999999-0000-4000-8000-000000000000';
    caseSql(container, `${adminIngredientCapabilities}
        INSERT INTO public.ingredients (name) VALUES ('Корица');
        ${asUser(3)}
        ${expectState(`SELECT ${renameFlour("' кОРИЦА '")}`, '23505')}
        ${["' '", "repeat('Я',15)||'a'", 'NULL'].map(name => expectState(`SELECT ${renameFlour(name)}`, '22023')).join('\n')}
        ${expectState(`SELECT public.rename_ingredient('${missing}', 'Сахар')`, 'P0002')}
        ${expectState(`SELECT public.delete_ingredient('${missing}')`, 'P0002')}
        ${check(`(SELECT name FROM public.ingredients WHERE id='${flourId}')='Мука'`, 'failed rename kept original name')}
        ${check('(SELECT count(*) FROM public.ingredients)=2', 'failed actions kept both entries')}`);
});

test('admin deletion detaches ordered references across recipes including their last ingredient', () => {
    caseSql(container, `${adminIngredientCapabilities} ${mixedCapabilities}
        INSERT INTO public.ingredients (name) VALUES ('Яйцо') RETURNING id AS egg_id \\gset
        INSERT INTO public.ingredients (name) VALUES ('Сахар') RETURNING id AS sugar_id \\gset
        INSERT INTO public.ingredients (name) VALUES ('Не используется') RETURNING id AS unused_id \\gset
        ${asUser(1)} ${create}
        SELECT ${read} AS original \\gset
        SELECT ${save("'Составной рецепт'", { ingredients: `ARRAY[:'egg_id'::uuid,'${flourId}'::uuid,:'sugar_id'::uuid]` })} AS second_id \\gset
        RESET ROLE; ${asUser(3)} ${check(deleteFlour, 'administrator confirms delete')}
        ${check("public.delete_ingredient(:'unused_id'::uuid)", 'administrator can remove an unused entry')}
        RESET ROLE; ${asUser(1)}
        ${check(`NOT EXISTS (SELECT 1 FROM public.ingredients WHERE id = '${flourId}' OR id = :'unused_id'::uuid)`, 'both entries deleted')}
        ${check(`NOT EXISTS (SELECT 1 FROM public.recipe_ingredient_memberships WHERE ingredient_id = '${flourId}')`, 'all references detached')}
        ${check(`${read} = jsonb_set(:'original'::jsonb,'{ingredients}','[]'::jsonb)`, 'recipe with last ingredient deleted is readable and otherwise unchanged')}
        ${check(`public.get_recipe(:'second_id')->'ingredients' = jsonb_build_array(
            jsonb_build_object('id',:'egg_id','name','Яйцо'),
            jsonb_build_object('id',:'sugar_id','name','Сахар'))`, 'remaining ingredients stay in order')}
        SELECT pg_temp.expect_state(format(${literal(`SELECT ${saveMixed("'Нельзя сохранить пустым'", { id: '%L::uuid', ingredients: selections([]) })}`)},:'recipe_id'), '22023');
        SELECT ${saveMixed("'Рецепт с заменой'", { id: ":'recipe_id'::uuid" })};
        ${check(`${read}->'ingredients'->0->>'name'='Корица'`, 'editor can replace the deleted ingredient')}`);
});

test('stale saved ID reports 23503 and rolls back new names and recipe changes', () => {
    caseSql(container, `${adminIngredientCapabilities} ${mixedCapabilities} ${asUser(1)} ${create}
        RESET ROLE; ${asUser(3)} SELECT ${deleteFlour};
        RESET ROLE; ${asUser(1)} SELECT ${read} AS before \\gset
        SELECT pg_temp.expect_state(format(${literal(`SELECT ${saveMixed("'Не менять'", {
            id: '%L::uuid', ingredients: selections([{ name: 'Корица' }, { id: flourId }])
        })}`)},:'recipe_id'), '23503');
        ${check(`${read} = :'before'::jsonb`, 'stale edit retained detail after removal')}
        ${check('(SELECT count(*) FROM public.ingredients)=0', 'stale edit did not persist unrelated new name')}`);
});

test('an overlapping admin deletion and recipe edit do not resurrect the catalog entry or partially save', async () => {
    sql(container, `${capabilities} ${adminIngredientCapabilities} ${mixedCapabilities}`);
    const output = sql(container, `BEGIN; ${seedFlour} ${asUser(1)} SELECT 'RECIPE_ID:' || ${save()}; COMMIT;`);
    const id = output.split('\n').find(line => /^RECIPE_ID:[a-f0-9-]{36}$/.test(line))?.slice('RECIPE_ID:'.length);
    assert.ok(id, 'fixture recipe UUID returned');
    const a = session(container, `BEGIN; ${asUser(3)} SELECT ${deleteFlour}; SELECT 'CATALOG_DELETE_HELD';`,
        'CATALOG_DELETE_HELD', { keepOpen: true });
    let b, released = false;
    try {
        await a.ready;
        const update = saveMixed("'Параллельное изменение'", {
            id: literal(id), ingredients: selections([{ id: flourId }, { name: 'Корица' }])
        });
        b = session(container, `BEGIN; SET LOCAL application_name='fcookbook_catalog_edit'; ${helpers} ${asUser(1)}
            ${expectState(`SELECT ${update}`, '23503')} COMMIT;`);
        await waitForLock(container, 'fcookbook_catalog_edit');
        a.finish('COMMIT;'); released = true;
        await Promise.all([a.done, b.done]);
        const detail = sql(container, `BEGIN; ${asUser(1)}
            SELECT 'DETAIL:' || public.get_recipe('${id}')::text; ROLLBACK;`);
        const detailLine = detail.split('\n').find(line => line.startsWith('DETAIL:'));
        assert.ok(detailLine, 'affected recipe remains readable');
        const canonical = JSON.parse(detailLine.slice('DETAIL:'.length));
        assert.equal(canonical.title, 'Пирог');
        assert.deepEqual(canonical.ingredients, []);
        assert.equal(sql(container, "SELECT count(*) FROM public.ingredients WHERE name IN ('Мука','Корица');"), '0');
    } finally {
        if (!released) a.finish('ROLLBACK;');
        await Promise.allSettled([a.done, ...(b ? [b.done] : [])]);
        sql(container, `DELETE FROM public.recipes WHERE id='${id}';
            DELETE FROM public.ingredients WHERE name IN ('Мука','Корица');`);
    }
});

// Issue #130: 0.5.0 database objects, «по вкусу» and text limits. Runs only against the guarded disposable container.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal } from './support.mjs';

const container = process.env.RECIPE_SCHEMA_TEST_CONTAINER;
const target = '20261223100000_recipe_redesign_schema.sql';
// Issue #146 backfills and constrains the columns added here; its own suite (recipe-defaults) covers that state.
const cardFactDefaults = '20261224110000_recipe_card_fact_defaults.sql';
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member; 7 blocked admin.
const recipe = n => `5000130d-0000-4000-8000-${String(n).padStart(12, '0')}`;
const newTables = ['recipe_ingredient_groups', 'recipe_steps', 'recipe_favorites'];
const pad = n => literal('я'.repeat(n));

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${state === null ? 'NULL' : literal(state)});`;
const accepts = statement => expectState(statement, null);
const rejects = statement => expectState(statement, '23514');
const isolated = body => sql(container, `BEGIN; ${helpers} ${body} ROLLBACK;`);
// "type|NOT NULL|default" of a column, read from the catalog.
const column = (table, name) => `(SELECT format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull || '|'
    || coalesce(pg_get_expr(d.adbin, d.adrelid), '') FROM pg_attribute a
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attrelid = 'public.${table}'::regclass AND a.attname = '${name}' AND NOT a.attisdropped)`;
const hasColumn = (table, name, expected) => check(`${column(table, name)} IS NOT DISTINCT FROM ${literal(expected)}`,
    `${table}.${name} is ${expected}`);
// Definition of a constraint of the given type and columns, or NULL.
const constraint = (table, type, columns) => `(SELECT string_agg(pg_get_constraintdef(c.oid), ';') FROM pg_constraint c
    WHERE c.conrelid = 'public.${table}'::regclass AND c.contype = '${type}'
    AND (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(c.conkey) WITH ORDINALITY k(num, ord)
        JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = k.num) = ARRAY[${columns.map(literal).join(',')}]::text[])`;
const hasConstraint = (table, type, columns, expected) => check(`${constraint(table, type, columns)} IS NOT DISTINCT FROM ${literal(expected)}`,
    `${table} ${type} (${columns.join(', ')}) is ${expected}`);
// An index whose leading key columns are exactly the given ones (serves FK lookups and cascades).
const hasIndex = (table, columns) => check(`EXISTS (SELECT FROM pg_index i WHERE i.indrelid = 'public.${table}'::regclass
    AND (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(i.indkey) WITH ORDINALITY k(num, ord)
        JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k.num WHERE k.ord <= ${columns.length})
        = ARRAY[${columns.map(literal).join(',')}]::text[])`, `index on ${table} (${columns.join(', ')})`);

// Everything the migration must leave as it was: function bodies, policies and grants of existing objects.
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')),
    (SELECT string_agg(concat_ws('|', tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY tablename, policyname)
        FROM pg_policies WHERE schemaname = 'public'),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v')
        AND c.relname <> ALL (ARRAY[${newTables.map(literal).join(',')}]))));`;
// Values of the rows that exist before the release.
const existingRows = `SELECT concat_ws('#',
    (SELECT string_agg(concat_ws('|', id, title, description, created_by, updated_at), ',' ORDER BY id) FROM public.recipes),
    (SELECT string_agg(concat_ws('|', id, recipe_id, name, quantity, unit, ordinal), ',' ORDER BY id) FROM public.recipe_ingredients),
    (SELECT string_agg(concat_ws('|', id, owner_id, name, position), ',' ORDER BY id) FROM public.recipe_groups));`;
let untouchedBefore, untouchedAfter, rowsBefore;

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
    // Recipes and ingredients that exist before the release.
    sql(container, `BEGIN;
        INSERT INTO public.recipes(id, title, description, created_by, updated_at) VALUES
            ('${recipe(1)}', 'Пирог', 'Старый рецепт', '${uid(1)}', '2026-01-01T00:00:00Z'),
            ('${recipe(2)}', 'Суп', '', '${uid(2)}', '2026-01-02T00:00:00Z');
        INSERT INTO public.recipe_ingredients(recipe_id, name, quantity, unit, ordinal) VALUES
            ('${recipe(1)}', 'Мука', 200, 'г', 0), ('${recipe(1)}', 'Сахар', 1, E'ч\\\\л', 1), ('${recipe(2)}', 'Вода', 1.5, 'л', 0);
        COMMIT;`);
    untouchedBefore = sql(container, untouched);
    rowsBefore = sql(container, existingRows);
    // Hosted Supabase grants every new table in public to anon, authenticated and service_role by default privileges.
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;');
    // A missing target migration is an observable failure of the assertions below, never a missing file/import failure.
    for (const name of migrations.filter(name => name === target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    // Snapshot right after the target, so later migrations that add functions (issue #138) do not count as changes here.
    untouchedAfter = sql(container, untouched);
    for (const name of migrations.filter(name => name > target && name < cardFactDefaults)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
});

after(() => {
    if (container) sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated, service_role;');
});

test('existing recipes, ingredients and groups keep their values; new columns are NULL or defaults', () => {
    assert.equal(sql(container, existingRows), rowsBefore);
    isolated(`
        ${check(`(SELECT count(*) FROM public.recipes WHERE id IN ('${recipe(1)}', '${recipe(2)}')
            AND cooking_time_minutes IS NULL AND servings IS NULL AND difficulty IS NULL) = 2`, 'recipes: new columns NULL')}
        ${check(`(SELECT count(*) FROM public.recipe_ingredients
            WHERE note = '' AND is_optional = false AND is_to_taste = false AND group_id IS NULL) = 3`, 'ingredients: new columns default')}`);
});

test('functions, policies and grants of existing objects are unchanged', () => {
    assert.equal(untouchedAfter, untouchedBefore);
});

test('recipes get optional cooking time, servings and difficulty', () => {
    isolated(`
        ${hasColumn('recipes', 'cooking_time_minutes', 'integer|false|')}
        ${hasColumn('recipes', 'servings', 'integer|false|')}
        ${hasColumn('recipes', 'difficulty', 'recipe_difficulty|false|')}
        ${check(`(SELECT string_agg(e.enumlabel, ',' ORDER BY e.enumsortorder) FROM pg_enum e
            WHERE e.enumtypid = to_regtype('public.recipe_difficulty')) = 'easy,medium,hard'`, 'difficulty enum easy, medium, hard')}
        ${accepts(`UPDATE public.recipes SET cooking_time_minutes = 120, servings = 4, difficulty = 'hard' WHERE id = '${recipe(1)}'`)}
        ${expectState(`UPDATE public.recipes SET difficulty = 'expert' WHERE id = '${recipe(1)}'`, '22P02')}`);
});

test('recipe ingredients get note, optional and to-taste flags, a group and nullable amounts', () => {
    isolated(`
        ${hasColumn('recipe_ingredients', 'note', "text|true|''::text")}
        ${hasColumn('recipe_ingredients', 'is_optional', 'boolean|true|false')}
        ${hasColumn('recipe_ingredients', 'is_to_taste', 'boolean|true|false')}
        ${hasColumn('recipe_ingredients', 'group_id', 'uuid|false|')}
        ${hasColumn('recipe_ingredients', 'quantity', "numeric|false|1")}
        ${hasColumn('recipe_ingredients', 'unit', `text|false|${"'ч\\л'::text"}`)}
        ${hasConstraint('recipe_ingredients', 'f', ['group_id'], 'FOREIGN KEY (group_id) REFERENCES recipe_ingredient_groups(id) ON DELETE CASCADE')}
        ${hasIndex('recipe_ingredients', ['group_id'])}`);
});

test('ingredient groups, steps and favourites exist with their columns, keys and indexes', () => {
    isolated(`
        ${hasColumn('recipe_ingredient_groups', 'id', 'uuid|true|gen_random_uuid()')}
        ${hasColumn('recipe_ingredient_groups', 'recipe_id', 'uuid|true|')}
        ${hasColumn('recipe_ingredient_groups', 'ordinal', 'integer|true|')}
        ${hasColumn('recipe_ingredient_groups', 'name', "text|true|''::text")}
        ${hasConstraint('recipe_ingredient_groups', 'p', ['id'], 'PRIMARY KEY (id)')}
        ${hasConstraint('recipe_ingredient_groups', 'u', ['recipe_id', 'ordinal'], 'UNIQUE (recipe_id, ordinal)')}
        ${hasConstraint('recipe_ingredient_groups', 'f', ['recipe_id'], 'FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE')}
        ${hasColumn('recipe_steps', 'id', 'uuid|true|gen_random_uuid()')}
        ${hasColumn('recipe_steps', 'recipe_id', 'uuid|true|')}
        ${hasColumn('recipe_steps', 'ordinal', 'integer|true|')}
        ${hasColumn('recipe_steps', 'title', "text|true|''::text")}
        ${hasColumn('recipe_steps', 'body', "text|true|''::text")}
        ${hasConstraint('recipe_steps', 'p', ['id'], 'PRIMARY KEY (id)')}
        ${hasConstraint('recipe_steps', 'u', ['recipe_id', 'ordinal'], 'UNIQUE (recipe_id, ordinal)')}
        ${hasConstraint('recipe_steps', 'f', ['recipe_id'], 'FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE')}
        ${hasColumn('recipe_favorites', 'user_id', 'uuid|true|')}
        ${hasColumn('recipe_favorites', 'recipe_id', 'uuid|true|')}
        ${hasColumn('recipe_favorites', 'created_at', 'timestamp with time zone|true|now()')}
        ${hasConstraint('recipe_favorites', 'p', ['user_id', 'recipe_id'], 'PRIMARY KEY (user_id, recipe_id)')}
        ${hasConstraint('recipe_favorites', 'f', ['user_id'], 'FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE')}
        ${hasConstraint('recipe_favorites', 'f', ['recipe_id'], 'FOREIGN KEY (recipe_id) REFERENCES recipes(id) ON DELETE CASCADE')}
        ${hasIndex('recipe_favorites', ['recipe_id'])}
        ${accepts(`INSERT INTO public.recipe_steps(recipe_id, ordinal) VALUES ('${recipe(1)}', 0)`)}
        ${expectState(`INSERT INTO public.recipe_steps(recipe_id, ordinal) VALUES ('${recipe(1)}', 0)`, '23505')}
        ${expectState(`INSERT INTO public.recipe_steps(recipe_id, ordinal) VALUES ('${recipe(1)}', -1)`, '23514')}
        ${accepts(`INSERT INTO public.recipe_ingredient_groups(recipe_id, ordinal) VALUES ('${recipe(1)}', 0)`)}
        ${expectState(`INSERT INTO public.recipe_ingredient_groups(recipe_id, ordinal) VALUES ('${recipe(1)}', 0)`, '23505')}
        ${expectState(`INSERT INTO public.recipe_ingredient_groups(recipe_id, ordinal) VALUES ('${recipe(1)}', -1)`, '23514')}
        ${accepts(`INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(1)}', '${recipe(1)}')`)}
        ${expectState(`INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(1)}', '${recipe(1)}')`, '23505')}`);
});

test('recipe title is 1-50 trimmed characters, replaced under its existing name', () => {
    const title = value => `UPDATE public.recipes SET title = ${value} WHERE id = '${recipe(1)}'`;
    isolated(`
        ${check(`${constraint('recipes', 'c', ['title'])} = 'CHECK (((title = recipe_trim(title)) AND ((char_length(title) >= 1) AND (char_length(title) <= 50))))'
            AND EXISTS (SELECT FROM pg_constraint WHERE conname = 'recipes_title_check' AND conrelid = 'public.recipes'::regclass)`,
            'recipes_title_check is 1-50')}
        ${accepts(title(pad(50)))} ${accepts(title(pad(1)))}
        ${rejects(title(pad(51)))} ${rejects(title("''"))} ${rejects(title("' Пирог'"))}`);
});

test('recipe ingredient name is 1-50 and note 0-50 trimmed characters', () => {
    const set = assignment => `UPDATE public.recipe_ingredients SET ${assignment} WHERE recipe_id = '${recipe(2)}'`;
    isolated(`
        ${check(`EXISTS (SELECT FROM pg_constraint WHERE conname = 'recipe_ingredients_name_check'
            AND pg_get_constraintdef(oid) LIKE '%char_length(name) <= 50%')`, 'recipe_ingredients_name_check is 1-50')}
        ${accepts(set(`name = ${pad(50)}`))} ${rejects(set(`name = ${pad(51)}`))}
        ${rejects(set("name = ''"))} ${rejects(set("name = 'Вода '"))}
        ${accepts(set(`note = ${pad(50)}`))} ${accepts(set("note = ''"))}
        ${rejects(set(`note = ${pad(51)}`))} ${rejects(set("note = ' холодное'"))}`);
});

test('personal recipe group name is 1-50 trimmed characters, replaced under its existing name', () => {
    const insert = value => `INSERT INTO public.recipe_groups(owner_id, name, position) VALUES ('${uid(2)}', ${value}, 900)`;
    isolated(`
        ${check(`EXISTS (SELECT FROM pg_constraint WHERE conname = 'recipe_groups_name_check'
            AND pg_get_constraintdef(oid) LIKE '%char_length(name) <= 50%')`, 'recipe_groups_name_check is 1-50')}
        ${accepts(insert(pad(50)))} ${rejects(insert(pad(51)))} ${rejects(insert("''"))} ${rejects(insert("'Ужины '"))}`);
});

test('step title is 0-50 and step body 0-150 trimmed characters', () => {
    let ordinal = 0;
    const insert = (field, value) => `INSERT INTO public.recipe_steps(recipe_id, ordinal, ${field}) VALUES ('${recipe(1)}', ${ordinal++}, ${value})`;
    isolated(`
        ${accepts(insert('title', pad(50)))} ${accepts(insert('title', "''"))}
        ${rejects(insert('title', pad(51)))} ${rejects(insert('title', "'Тесто '"))}
        ${accepts(insert('body', pad(150)))} ${accepts(insert('body', "''"))}
        ${rejects(insert('body', pad(151)))} ${rejects(insert('body', "E'\\nЗамесить'"))}`);
});

test('ingredient group name is 0-50 trimmed characters', () => {
    let ordinal = 0;
    const insert = value => `INSERT INTO public.recipe_ingredient_groups(recipe_id, ordinal, name) VALUES ('${recipe(1)}', ${ordinal++}, ${value})`;
    isolated(`
        ${accepts(insert(pad(50)))} ${accepts(insert("''"))}
        ${rejects(insert(pad(51)))} ${rejects(insert("' Для теста'"))}`);
});

test('«по вкусу» has neither quantity nor unit; an ingredient may have no amount', () => {
    let ordinal = 10;
    const insert = (name, values) => `INSERT INTO public.recipe_ingredients(recipe_id, name, ordinal, ${Object.keys(values).join(', ')})
        VALUES ('${recipe(2)}', '${name}', ${ordinal++}, ${Object.values(values).join(', ')})`;
    isolated(`
        ${accepts(insert('Соль', { is_to_taste: true, quantity: 'NULL', unit: 'NULL' }))}
        ${rejects(insert('Перец', { is_to_taste: true, quantity: 1, unit: 'NULL' }))}
        ${rejects(insert('Перчик', { is_to_taste: true, quantity: 'NULL', unit: "'г'" }))}
        ${rejects(insert('Укроп', { is_to_taste: true }))}
        ${accepts(insert('Лавровый лист', { quantity: 'NULL', unit: 'NULL' }))}
        ${accepts(insert('Масло', { is_optional: true, note: "'холодное'" }))}`);
});

test('deletes cascade: recipe to groups, steps, favourites; group to its ingredients; profile to favourites', () => {
    const groupA = '6000130a-0000-4000-8000-000000000001', groupB = '6000130a-0000-4000-8000-000000000002';
    const count = (table, where) => `(SELECT count(*) FROM public.${table} WHERE ${where})`;
    isolated(`
        INSERT INTO public.recipe_ingredient_groups(id, recipe_id, ordinal, name) VALUES
            ('${groupA}', '${recipe(1)}', 0, 'Для теста'), ('${groupB}', '${recipe(1)}', 1, 'Для начинки');
        UPDATE public.recipe_ingredients SET group_id = CASE name WHEN 'Мука' THEN '${groupA}'::uuid ELSE '${groupB}'::uuid END
            WHERE recipe_id = '${recipe(1)}';
        INSERT INTO public.recipe_steps(recipe_id, ordinal, body) VALUES ('${recipe(1)}', 0, 'Замесить'), ('${recipe(2)}', 0, 'Варить');
        INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES
            ('${uid(1)}', '${recipe(1)}'), ('${uid(2)}', '${recipe(1)}'), ('${uid(2)}', '${recipe(2)}'), ('${uid(3)}', '${recipe(2)}');
        DELETE FROM public.recipe_ingredient_groups WHERE id = '${groupA}';
        ${check(`${count('recipe_ingredients', `recipe_id = '${recipe(1)}'`)} = 1
            AND ${count('recipe_ingredients', `group_id = '${groupB}'`)} = 1`, 'group deletion removes only its ingredients')}
        DELETE FROM public.profiles WHERE id = '${uid(2)}';
        ${check(`${count('recipe_favorites', `user_id = '${uid(2)}'`)} = 0 AND ${count('recipe_favorites', 'true')} = 2`,
            'profile deletion removes only its favourites')}
        DELETE FROM public.recipes WHERE id = '${recipe(1)}';
        ${check(`${count('recipe_ingredient_groups', `recipe_id = '${recipe(1)}'`)} = 0
            AND ${count('recipe_steps', `recipe_id = '${recipe(1)}'`)} = 0
            AND ${count('recipe_favorites', `recipe_id = '${recipe(1)}'`)} = 0
            AND ${count('recipe_ingredients', `recipe_id = '${recipe(1)}'`)} = 0`, 'recipe deletion removes its groups, steps, favourites')}
        ${check(`${count('recipe_steps', `recipe_id = '${recipe(2)}'`)} = 1 AND ${count('recipe_favorites', `recipe_id = '${recipe(2)}'`)} = 1
            AND ${count('recipe_ingredients', `recipe_id = '${recipe(2)}'`)} = 1`, 'other recipe untouched')}`);
});

test('the new tables have RLS enabled, no policies and no privileges for clients despite default privileges', () => {
    const privileges = 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER';
    isolated(`
        CREATE TABLE public.fixture_default_privileges_probe (id int);
        ${check(`has_table_privilege('anon', 'public.fixture_default_privileges_probe', 'SELECT')`,
            'fixture simulates Supabase default privileges')}
        ${newTables.map(table => check(`(SELECT relrowsecurity FROM pg_class WHERE oid = to_regclass('public.${table}'))
            AND NOT EXISTS (SELECT FROM pg_policies WHERE schemaname = 'public' AND tablename = '${table}')
            AND NOT has_table_privilege('anon', 'public.${table}', '${privileges}')
            AND NOT has_table_privilege('authenticated', 'public.${table}', '${privileges}')
            AND NOT has_table_privilege('service_role', 'public.${table}', '${privileges}')
            AND NOT EXISTS (SELECT FROM pg_class c, aclexplode(c.relacl) a
                WHERE c.oid = 'public.${table}'::regclass AND a.grantee = 0)`, `${table}: RLS on, no policies, no client privileges`)).join('\n')}`);
});

for (const [role, setup] of [['anon', "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);"],
    ['approved member', asUser(1)], ['approved admin', asUser(3)]]) {
    test(`${role} can neither read nor write the new tables`, () => {
        const statements = {
            recipe_ingredient_groups: [`SELECT * FROM public.recipe_ingredient_groups`,
                `INSERT INTO public.recipe_ingredient_groups(recipe_id, ordinal) VALUES ('${recipe(1)}', 5)`,
                `UPDATE public.recipe_ingredient_groups SET name = 'x'`, `DELETE FROM public.recipe_ingredient_groups`],
            recipe_steps: [`SELECT * FROM public.recipe_steps`,
                `INSERT INTO public.recipe_steps(recipe_id, ordinal) VALUES ('${recipe(1)}', 5)`,
                `UPDATE public.recipe_steps SET body = 'x'`, `DELETE FROM public.recipe_steps`],
            recipe_favorites: [`SELECT * FROM public.recipe_favorites`,
                `INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(1)}', '${recipe(1)}')`,
                `UPDATE public.recipe_favorites SET created_at = now()`, `DELETE FROM public.recipe_favorites`]
        };
        isolated(`
            INSERT INTO public.recipe_steps(recipe_id, ordinal) VALUES ('${recipe(1)}', 0);
            INSERT INTO public.recipe_ingredient_groups(recipe_id, ordinal) VALUES ('${recipe(1)}', 0);
            INSERT INTO public.recipe_favorites(user_id, recipe_id) VALUES ('${uid(3)}', '${recipe(1)}');
            ${setup}
            ${Object.values(statements).flat().map(statement => expectState(statement, '42501')).join('\n')}`);
    });
}

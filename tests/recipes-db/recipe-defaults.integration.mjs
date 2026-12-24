// Issue #146: defaults, NOT NULL and CHECKs of the recipe card facts (servings, difficulty, cooking time) and the
// backfill of existing rows. Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal, selections } from './support.mjs';

const container = process.env.RECIPE_DEFAULTS_TEST_CONTAINER;
const target = '20261224110000_recipe_card_fact_defaults.sql';
// Issue #147 replaces get_recipe; its own suite (recipe-page-read) covers that, so the replay here stops before it.
const pageRead = '20261225100000_recipe_page_read.sql';
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin.
const recipe = n => `5000146d-0000-4000-8000-${String(n).padStart(12, '0')}`;
// Rows that exist before the migration. EMPTY: saved before 0.5.0, no facts. SET: every fact set.
// PARTIAL: difficulty set, servings and time not. INVALID: a temporary row that violates a new CHECK.
const EMPTY = recipe(1), SET = recipe(2), PARTIAL = recipe(3), INVALID = recipe(9), FRESH = recipe(10);

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${state === null ? 'NULL' : literal(state)});`;
const accepts = statement => expectState(statement, null);
const isolated = body => sql(container, `BEGIN; ${helpers} ${body} ROLLBACK;`);
const facts = id => `(SELECT concat_ws('|', coalesce(cooking_time_minutes::text, 'NULL'), coalesce(servings::text, 'NULL'),
    coalesce(difficulty::text, 'NULL')) FROM public.recipes WHERE id = '${id}')`;
const hasFacts = (id, expected) => check(`${facts(id)} = ${literal(expected)}`, `${id} has time|servings|difficulty ${expected}`);
// "type|NOT NULL|default" of a recipes column, read from the catalog.
const column = name => `(SELECT format_type(a.atttypid, a.atttypmod) || '|' || a.attnotnull || '|'
    || coalesce(pg_get_expr(d.adbin, d.adrelid), '') FROM pg_attribute a
    LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
    WHERE a.attrelid = 'public.recipes'::regclass AND a.attname = '${name}' AND NOT a.attisdropped)`;
const hasColumn = (name, expected) => check(`${column(name)} IS NOT DISTINCT FROM ${literal(expected)}`, `recipes.${name} is ${expected}`);
const insert = (columns = {}) => {
    const names = ['id', 'title', 'description', 'created_by', ...Object.keys(columns)];
    const values = [`'${FRESH}'`, "'Новый'", "''", `'${uid(1)}'`, ...Object.values(columns)];
    return `INSERT INTO public.recipes(${names.join(', ')}) VALUES (${values.join(', ')})`;
};
const update = assignment => `UPDATE public.recipes SET ${assignment} WHERE id = '${SET}'`;
const saveRecipe = (extra = {}) => `public.save_recipe(p_recipe_id => ${extra.id ?? 'NULL'}, p_title => ${extra.title},
    p_description => '', p_category_ids => ARRAY['dessert']::text[],
    p_ingredients => ${selections([{ name: 'Мука', quantity: 1, unit: 'шт' }])}, p_links => '[]'::jsonb,
    p_group_ids => NULL::uuid[], p_is_published => true)`;

// Everything the migration must leave as it was: functions, policies, table grants and row-level security.
const untouched = `SELECT md5(concat_ws('#',
    (SELECT string_agg(p.oid::regprocedure::text || pg_get_functiondef(p.oid) || coalesce(p.proacl::text, ''), ',' ORDER BY p.oid::regprocedure::text)
        FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.prokind IN ('f', 'p')),
    (SELECT string_agg(concat_ws('|', tablename, policyname, cmd, roles::text, qual, with_check), ',' ORDER BY tablename, policyname)
        FROM pg_policies WHERE schemaname = 'public'),
    (SELECT string_agg(c.relname || coalesce(c.relacl::text, '') || c.relrowsecurity, ',' ORDER BY c.relname)
        FROM pg_class c WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'v'))));`;
// Columns of the existing rows that the backfill must not touch.
const otherColumns = `SELECT string_agg(concat_ws('|', id, title, description, created_by, created_at, updated_at, is_published),
    ',' ORDER BY id) FROM public.recipes;`;
const emptyServings = `SELECT count(*) FROM public.recipes WHERE id IN ('${EMPTY}', '${PARTIAL}') AND servings IS NULL;`;
let untouchedBefore, otherColumnsBefore;
const rejectedApplies = [];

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
    // A missing target migration is an observable failure of the assertions below, never a missing file/import failure.
    const applyTarget = () => {
        for (const name of migrations.filter(name => name >= target && name < pageRead)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    };
    sql(container, `BEGIN;
        INSERT INTO public.recipes(id, title, description, created_by, updated_at, cooking_time_minutes, servings, difficulty) VALUES
            ('${EMPTY}', 'Пирог', 'Старый рецепт', '${uid(1)}', '2026-01-01T00:00:00Z', NULL, NULL, NULL),
            ('${SET}', 'Суп', '', '${uid(1)}', '2026-01-02T00:00:00Z', 45, 4, 'hard'),
            ('${PARTIAL}', 'Каша', '', '${uid(2)}', '2026-01-03T00:00:00Z', NULL, NULL, 'easy');
        COMMIT;`);
    untouchedBefore = sql(container, untouched);
    otherColumnsBefore = sql(container, otherColumns);
    // An existing value outside a new CHECK stops the migration with a clear message; nothing is applied or rewritten.
    for (const [label, assignment] of [['servings 0', 'servings = 0'], ['servings 101', 'servings = 101'],
        ['time 0', 'cooking_time_minutes = 0'], ['time 10081', 'cooking_time_minutes = 10081']]) {
        sql(container, `INSERT INTO public.recipes(id, title, description, created_by) VALUES ('${INVALID}', 'Плохой', '', '${uid(1)}');
            UPDATE public.recipes SET ${assignment} WHERE id = '${INVALID}';`);
        let error = null;
        try { applyTarget(); } catch (caught) { error = caught instanceof Error ? caught.message : String(caught); }
        rejectedApplies.push({ label, error, emptyServings: sql(container, emptyServings),
            defaulted: sql(container, `SELECT ${column('servings')} <> 'integer|false|';`) });
        sql(container, `DELETE FROM public.recipes WHERE id = '${INVALID}';`);
    }
    applyTarget();
});

test('an existing out-of-range value fails the migration loudly and leaves the data and schema unchanged', () => {
    assert.equal(rejectedApplies.length, 4);
    for (const { label, error, emptyServings: nulls, defaulted } of rejectedApplies) {
        assert.match(error ?? 'applied', /1 recipe\(s\) have servings outside 1-100 or cooking_time_minutes outside 1-10080/, label);
        assert.equal(nulls, '2', `${label}: NULL servings are not backfilled`);
        assert.equal(defaulted, 'f', `${label}: servings column unchanged`);
    }
});

test('existing NULL servings become 1 and NULL difficulty becomes medium; set values, time and other columns stay', () => {
    assert.equal(sql(container, otherColumns), otherColumnsBefore);
    isolated(`
        ${hasFacts(EMPTY, 'NULL|1|medium')}
        ${hasFacts(SET, '45|4|hard')}
        ${hasFacts(PARTIAL, 'NULL|1|easy')}`);
});

test('servings and difficulty are NOT NULL with defaults 1 and medium; cooking time stays nullable without a default', () => {
    isolated(`
        ${hasColumn('servings', 'integer|true|1')}
        ${hasColumn('difficulty', "recipe_difficulty|true|'medium'::recipe_difficulty")}
        ${hasColumn('cooking_time_minutes', 'integer|false|')}`);
});

test('a recipe inserted without the facts gets servings 1, difficulty medium and no time', () => {
    isolated(`${insert()}; ${hasFacts(FRESH, 'NULL|1|medium')}`);
});

test('NULL servings or difficulty are rejected on insert and update', () => {
    isolated(`
        ${expectState(insert({ servings: 'NULL' }), '23502')}
        ${expectState(insert({ difficulty: 'NULL' }), '23502')}
        ${expectState(update('servings = NULL'), '23502')}
        ${expectState(update('difficulty = NULL'), '23502')}`);
});

test('servings outside 1-100 and cooking time outside 1-10080 are rejected on insert and update', () => {
    const cases = ['servings = 0', 'servings = -1', 'servings = 101', 'cooking_time_minutes = 0', 'cooking_time_minutes = 10081'];
    isolated(cases.map(assignment => {
        const [name, value] = assignment.split(' = ');
        return `${expectState(insert({ [name]: value }), '23514')} ${expectState(update(assignment), '23514')}`;
    }).join('\n'));
});

test('the boundaries servings 1 and 100, cooking time 1, 10080 and NULL are accepted', () => {
    isolated(`
        ${accepts(update('servings = 1'))} ${accepts(update('servings = 100'))}
        ${accepts(update('cooking_time_minutes = 1'))} ${accepts(update('cooking_time_minutes = 10080'))}
        ${accepts(update('cooking_time_minutes = NULL'))}
        ${hasFacts(SET, 'NULL|100|hard')}
        ${accepts(insert({ cooking_time_minutes: '10080', servings: '100', difficulty: "'easy'" }))}
        ${hasFacts(FRESH, '10080|100|easy')}`);
});

test('the released save_recipe creates recipes with the defaults and keeps set facts on update', () => {
    isolated(`${asUser(1)}
        SELECT ${saveRecipe({ title: "'Компот'" })};
        SELECT ${saveRecipe({ id: `'${SET}'`, title: "'Суп-пюре'" })};
        RESET ROLE;
        ${check(`(SELECT concat_ws('|', coalesce(cooking_time_minutes::text, 'NULL'), servings, difficulty)
            FROM public.recipes WHERE title = 'Компот') = 'NULL|1|medium'`, 'new recipe gets the defaults')}
        ${hasFacts(SET, '45|4|hard')}`);
});

test('the migration changes no function, policy, grant or row-level security', () => {
    assert.equal(sql(container, untouched), untouchedBefore);
});

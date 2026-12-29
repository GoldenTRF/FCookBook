// Issue #187 (epic #185): save_recipe_v2 writes everything the create-recipe wizard collects (facts, steps, ingredient
// groups, per-ingredient note and flags) in one transaction; ingredient names are unique per (recipe, group); the old
// save_recipe signature keeps working and keeps the data it does not show. Runs only against the guarded container.
import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal, selections } from './support.mjs';

const container = process.env.SAVE_V2_TEST_CONTAINER;
const target = '20261229100000_recipe_save_v2.sql';
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member; 7 blocked admin.
const unapproved = [4, 5, 6, 7];
const v2 = 'public.save_recipe_v2(uuid,text,text,text[],integer,integer,text,jsonb,jsonb,jsonb,jsonb,uuid[],boolean)';
const internals = [
    'public.recipe_save_authorize(uuid,uuid[])', 'public.recipe_save_check_text(text,text,text[])',
    'public.recipe_save_links(jsonb)', 'public.recipe_save_memberships(uuid,uuid[])'
];
const G1 = '6000187a-0000-4000-8000-000000000001';

const errorOf = `CREATE FUNCTION pg_temp.error_of(statement text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE state text; message text;
BEGIN
    BEGIN EXECUTE statement; EXCEPTION WHEN OTHERS THEN GET STACKED DIAGNOSTICS state = RETURNED_SQLSTATE, message = MESSAGE_TEXT; END;
    RETURN coalesce(state || ':' || message, 'success');
END $$;`;
// The read-back of get_recipe without generated ids: group references become group positions.
const shape = `CREATE FUNCTION pg_temp.shape(r jsonb) RETURNS jsonb LANGUAGE sql AS $$
SELECT jsonb_build_object(
    'title', r->'title', 'description', r->'description', 'is_published', r->'is_published',
    'cooking_time_minutes', r->'cooking_time_minutes', 'servings', r->'servings', 'difficulty', r->'difficulty',
    'category_ids', (SELECT coalesce(jsonb_agg(c->'id' ORDER BY n), '[]') FROM jsonb_array_elements(r->'categories') WITH ORDINALITY t(c, n)),
    'ingredient_groups', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', g->'name') ORDER BY n), '[]')
        FROM jsonb_array_elements(r->'ingredient_groups') WITH ORDINALITY t(g, n)),
    'ingredients', (SELECT coalesce(jsonb_agg(jsonb_build_object('name', i->'name', 'quantity', i->'quantity', 'unit', i->'unit',
            'note', i->'note', 'is_optional', i->'is_optional', 'is_to_taste', i->'is_to_taste',
            'group', (SELECT to_jsonb(n - 1) FROM jsonb_array_elements(r->'ingredient_groups') WITH ORDINALITY t(g, n)
                WHERE g->>'id' = i->>'group_id')) ORDER BY m), '[]')
        FROM jsonb_array_elements(r->'ingredients') WITH ORDINALITY u(i, m)),
    'steps', (SELECT coalesce(jsonb_agg(jsonb_build_object('title', s->'title', 'body', s->'body') ORDER BY n), '[]')
        FROM jsonb_array_elements(r->'steps') WITH ORDINALITY t(s, n)),
    'links', r->'links')
$$;`;
const capability = `DO $$ BEGIN
    IF to_regprocedure('${v2}') IS NULL THEN RAISE EXCEPTION 'Missing capability: ${v2}'; END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capability} ${helpers} ${errorOf} ${shape} ${body} ROLLBACK;`);
const check = (condition, message) => `SELECT pg_temp.assert_true(${condition}, ${literal(message)});`;
const expectError = (statement, expected) => `SELECT pg_temp.assert_true(pg_temp.error_of(${literal(statement)}) = ${literal(expected)},
    ${literal(`${statement.slice(0, 160)} fails with ${expected}`)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)}, ${literal(state)});`;
const as = (user, body) => `${asUser(user)} ${body} RESET ROLE;`;
const json = value => `${literal(JSON.stringify(value))}::jsonb`;

const ingredient = (name, extra = {}) => ({
    name, quantity: 1, unit: 'шт', note: '', is_optional: false, is_to_taste: false, group: null, ...extra
});
const fullDraft = {
    title: 'Пирог с капустой', description: 'Домашний', category_ids: ['salad', 'dessert'],
    cooking_time_minutes: 90, servings: 6, difficulty: 'hard',
    ingredient_groups: [{ name: 'Для теста' }, { name: 'Для начинки' }],
    ingredients: [
        ingredient('Мука', { quantity: 500, unit: 'гр', note: 'просеянная', group: 0 }),
        ingredient('Соль', { quantity: null, unit: null, is_to_taste: true, group: 0 }),
        ingredient('Соль', { quantity: 1.5, unit: 'щип', is_optional: true, group: 1 }),
        ingredient('Вода', { quantity: null, unit: 'мл', group: null }),
        ingredient('Перец', { quantity: 2, unit: null, group: 1 })
    ],
    steps: [{ title: 'Тесто', body: 'Замесить тесто' }, { title: '', body: 'Выпекать 40 минут' }, { title: 'Подача', body: '' }],
    links: [{ url: 'https://example.com/pie', label: 'Источник' }]
};
const call = (recipeId, draft, groups = null, published = null) => `public.save_recipe_v2(
    p_recipe_id => ${recipeId ?? 'NULL'}, p_title => ${literal(draft.title)}, p_description => ${literal(draft.description)},
    p_category_ids => ARRAY[${draft.category_ids.map(literal).join(', ')}]::text[],
    p_cooking_time_minutes => ${draft.cooking_time_minutes ?? 'NULL'}::integer, p_servings => ${draft.servings ?? 'NULL'}::integer,
    p_difficulty => ${draft.difficulty === null ? 'NULL' : literal(draft.difficulty)}::text,
    p_ingredient_groups => ${json(draft.ingredient_groups)}, p_ingredients => ${json(draft.ingredients)},
    p_steps => ${json(draft.steps)}, p_links => ${json(draft.links)},
    p_group_ids => ${groups === null ? 'NULL' : `ARRAY[${groups.map(literal).join(', ')}]::uuid[]`},
    p_is_published => ${published === null ? 'NULL' : published}::boolean)`;
const variant = patch => ({ ...fullDraft, ...patch });
const saved = name => `current_setting('t.${name}')::uuid`;
const remember = (name, statement) => `SELECT set_config('t.${name}', (SELECT ${statement})::text, true);`;
const readBack = name => `pg_temp.shape(public.get_recipe(${saved(name)}))`;
const expected = (draft, published) => {
    const { category_ids, ...rest } = draft;
    return json({ ...rest, category_ids, is_published: published });
};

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
    // Hosted Supabase grants EXECUTE on new functions by default; the migration must revoke it explicitly.
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;');
    for (const name of migrations.filter(name => name >= target)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `INSERT INTO public.recipe_groups(id, owner_id, name, position) VALUES ('${G1}', '${uid(1)}', 'Пироги', 2);`);
});

after(() => {
    sql(container, 'ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE EXECUTE ON FUNCTIONS FROM anon, authenticated, service_role;');
});

test('save_recipe_v2 is definer with an empty search_path and executable only by authenticated; helpers are internal', () => {
    isolated(`
        ${check(`(SELECT prosecdef AND proconfig = ARRAY['search_path=""'] FROM pg_proc WHERE oid = '${v2}'::regprocedure)`, 'definer, empty search_path')}
        ${check(`has_function_privilege('authenticated', '${v2}', 'EXECUTE')`, 'authenticated executes')}
        ${check(`NOT has_function_privilege('anon', '${v2}', 'EXECUTE') AND NOT has_function_privilege('service_role', '${v2}', 'EXECUTE')`, 'anon and service_role do not')}
        ${internals.map(name => check(`to_regprocedure('${name}') IS NOT NULL AND NOT has_function_privilege('authenticated', '${name}', 'EXECUTE')
            AND NOT has_function_privilege('anon', '${name}', 'EXECUTE')`, `${name} is internal`)).join('\n')}
        ${check(`to_regclass('public.recipe_ingredients_normalized_name') IS NULL`, 'the recipe-wide name index is replaced')}
        ${check(`(SELECT indisunique AND indnullsnotdistinct FROM pg_index WHERE indexrelid = 'public.recipe_ingredients_group_name'::regclass)`,
            'names are unique per group, ungrouped forming one group')}
    `);
});

test('a recipe with all wizard data saves and reads back identically; the status is set on create', () => {
    isolated(as(1, `
        ${remember('a', call(null, fullDraft, [G1], false))}
        ${check(`${readBack('a')} = ${expected(fullDraft, false)}`, 'full round trip')}
        ${check(`(SELECT jsonb_agg(g->>'id') FROM jsonb_array_elements(public.get_recipe(${saved('a')})->'groups') g) = '["${G1}"]'::jsonb`, 'membership written')}
        ${remember('b', call(null, variant({ ingredient_groups: [], steps: [], links: [], cooking_time_minutes: null,
            servings: 1, difficulty: 'medium', ingredients: [ingredient('Яйцо')] })))}
        ${check(`${readBack('b')}->'steps' = '[]' AND ${readBack('b')}->'ingredient_groups' = '[]'
            AND ${readBack('b')}->'cooking_time_minutes' = 'null' AND ${readBack('b')}->'is_published' = 'true'`, 'minimal recipe, column default status')}
    `));
});

test('an update replaces facts, steps, ingredient groups and ingredients; NULL status and groups keep them', () => {
    const next = variant({
        title: 'Пирог', cooking_time_minutes: 10080, servings: 100, difficulty: 'easy',
        ingredient_groups: [{ name: 'Основа' }],
        ingredients: [ingredient('Соль', { group: 0 }), ingredient('Соль', { quantity: null, unit: null, is_to_taste: true })],
        steps: [{ title: '', body: 'Смешать' }], links: []
    });
    isolated(as(1, `
        ${remember('a', call(null, fullDraft, [G1], false))}
        SELECT ${call(saved('a'), next)};
        ${check(`${readBack('a')} = ${expected(next, false)}`, 'replaced on update')}
        ${check(`jsonb_array_length(public.get_recipe(${saved('a')})->'groups') = 1`, 'NULL groups keep memberships')}
        SELECT ${call(saved('a'), variant({ steps: [], ingredient_groups: [], ingredients: [ingredient('Мука')] }))};
        ${check(`${readBack('a')}->'steps' = '[]' AND ${readBack('a')}->'ingredient_groups' = '[]'`, 'steps and groups may become empty')}
    `) + `${check(`(SELECT count(*) FROM public.recipe_ingredient_groups WHERE recipe_id = ${saved('a')}) = 0
        AND (SELECT count(*) FROM public.recipe_steps WHERE recipe_id = ${saved('a')}) = 0`, 'no orphaned rows')}`);
});

test('ingredient names are unique within their group; ungrouped ingredients form one group', () => {
    const notUnique = '22023:Ingredients must be unique within a group';
    isolated(as(1, `
        ${expectError(`SELECT ${call(null, variant({ ingredients: [ingredient('Соль', { group: 0 }), ingredient('соль', { group: 0 })] }))}`, notUnique)}
        ${expectError(`SELECT ${call(null, variant({ ingredients: [ingredient('Соль'), ingredient(' СОЛЬ ')] }))}`, notUnique)}
        ${remember('a', call(null, variant({ ingredients: [ingredient('Соль'), ingredient('Соль', { group: 0 }), ingredient('Соль', { group: 1 })] })))}
    `) + `
        ${expectState(`INSERT INTO public.recipe_ingredients(recipe_id, name, ordinal) VALUES (${saved('a')}, 'СОЛЬ', 9)`, '23505')}
        ${expectState(`INSERT INTO public.recipe_ingredients(recipe_id, name, ordinal, group_id)
            SELECT ${saved('a')}, 'соль', 9, id FROM public.recipe_ingredient_groups WHERE recipe_id = ${saved('a')} AND ordinal = 0`, '23505')}
    `);
});

test('every limit and CHECK is enforced at its boundary with 22023', () => {
    const at = n => 'а'.repeat(n);
    const accepted = [
        variant({ title: at(50), ingredients: [ingredient(at(50), { note: at(50) })], ingredient_groups: [{ name: at(50) }] }),
        variant({ steps: [{ title: at(50), body: at(150) }] }),
        variant({ cooking_time_minutes: 1, servings: 1 }), variant({ cooking_time_minutes: 10080, servings: 100 }),
        variant({ ingredients: [ingredient('Мука', { quantity: null, unit: null })] }),
        variant({ ingredients: [ingredient('Мука', { quantity: null, unit: 'гр' })] }),
        variant({ ingredients: [ingredient('Мука', { quantity: 0.01, unit: null })] }),
        variant({ ingredient_groups: [{ name: 'Пусто' }], ingredients: [ingredient('Мука')] })
    ];
    const rejected = [
        [variant({ title: at(51) }), 'Invalid recipe text'], [variant({ title: '  ' }), 'Invalid recipe text'],
        [variant({ description: at(1001) }), 'Invalid recipe text'], [variant({ category_ids: [] }), 'Invalid category selection'],
        [variant({ cooking_time_minutes: 0 }), 'Invalid recipe facts'], [variant({ cooking_time_minutes: 10081 }), 'Invalid recipe facts'],
        [variant({ servings: 0 }), 'Invalid recipe facts'], [variant({ servings: 101 }), 'Invalid recipe facts'],
        [variant({ servings: null }), 'Invalid recipe facts'], [variant({ difficulty: 'extreme' }), 'Invalid recipe facts'],
        [variant({ difficulty: null }), 'Invalid recipe facts'],
        [variant({ ingredient_groups: [{ name: '' }] }), 'Invalid ingredient groups'],
        [variant({ ingredient_groups: [{ name: at(51) }] }), 'Invalid ingredient groups'],
        [variant({ ingredient_groups: [{ name: 'А', extra: 1 }] }), 'Invalid ingredient groups'],
        [variant({ ingredient_groups: {} }), 'Invalid ingredient groups'],
        [variant({ steps: [{ title: at(51), body: '' }] }), 'Invalid steps'],
        [variant({ steps: [{ title: '', body: at(151) }] }), 'Invalid steps'],
        [variant({ steps: [{ title: ' ', body: '' }] }), 'Invalid steps'],
        [variant({ steps: [{ body: 'Только текст' }] }), 'Invalid steps'],
        [variant({ ingredients: [] }), 'Invalid ingredient selection'],
        [variant({ ingredients: [{ name: 'Мука' }] }), 'Invalid ingredient selection'],
        [variant({ ingredients: [ingredient('Мука', { id: G1 })] }), 'Invalid ingredient selection'],
        [variant({ ingredients: [ingredient('Мука', { group: 2 })] }), 'Invalid ingredient selection'],
        [variant({ ingredients: [ingredient('Мука', { group: -1 })] }), 'Invalid ingredient selection'],
        [variant({ ingredients: [ingredient('Мука', { group: 0.5 })] }), 'Invalid ingredient selection'],
        [variant({ ingredients: [ingredient('Мука', { group: '0' })] }), 'Invalid ingredient selection'],
        [variant({ ingredients: [ingredient(at(51))] }), 'Invalid ingredient name'],
        [variant({ ingredients: [ingredient(' ')] }), 'Invalid ingredient name'],
        [variant({ ingredients: [ingredient('Мука', { note: at(51) })] }), 'Invalid ingredient note'],
        [variant({ ingredients: [ingredient('Мука', { is_optional: 'yes' })] }), 'Invalid ingredient selection'],
        [variant({ ingredients: [ingredient('Мука', { quantity: 0 })] }), 'Invalid ingredient quantity or unit'],
        [variant({ ingredients: [ingredient('Мука', { quantity: -1 })] }), 'Invalid ingredient quantity or unit'],
        [variant({ ingredients: [ingredient('Мука', { quantity: '1' })] }), 'Invalid ingredient quantity or unit'],
        [variant({ ingredients: [ingredient('Мука', { unit: ' ' })] }), 'Invalid ingredient quantity or unit'],
        [variant({ ingredients: [ingredient('Мука', { is_to_taste: true })] }), 'Invalid ingredient quantity or unit'],
        [variant({ ingredients: [ingredient('Мука', { is_to_taste: true, quantity: null })] }), 'Invalid ingredient quantity or unit'],
        [variant({ links: [{ url: 'ftp://example.com', label: '' }] }), 'Invalid link']
    ];
    isolated(as(1, `
        ${accepted.map(draft => check(`${call(null, draft)} IS NOT NULL`, `accepted ${JSON.stringify(draft).slice(0, 200)}`)).join('\n')}
        ${rejected.map(([draft, message]) => expectError(`SELECT ${call(null, draft)}`, `22023:${message}`)).join('\n')}
        ${expectError(`SELECT ${call(null, variant({ ingredients: [ingredient('Мука', { group: 1 })] })).replace('"group":1}', '"group":1.0}')}`,
            '22023:Invalid ingredient selection')}
    `));
});

test('authorization: approved users create; only the creator or an approved administrator updates; groups only by the creator', () => {
    isolated(`
        ${as(1, remember('a', call(null, fullDraft)))}
        SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub', '', true);
        ${expectState(`SELECT ${call(null, fullDraft)}`, '42501')}
        RESET ROLE;
        ${unapproved.map(n => as(n, expectError(`SELECT ${call(null, fullDraft)}`, '42501:Recipe access denied'))).join('\n')}
        ${unapproved.map(n => as(n, expectError(`SELECT ${call(saved('a'), fullDraft)}`, '42501:Recipe access denied'))).join('\n')}
        ${as(2, `${expectError(`SELECT ${call(saved('a'), variant({ title: 'Чужой' }))}`, '42501:Recipe access denied')}
            ${check(`${call(null, fullDraft)} IS NOT NULL`, 'another member creates their own')}`)}
        ${as(3, `SELECT ${call(saved('a'), variant({ title: 'Админ' }))};
            ${expectError(`SELECT ${call(saved('a'), fullDraft, [])}`, '42501:Recipe group access denied')}
            ${expectError(`SELECT ${call(`'${G1}'`, fullDraft)}`, 'P0002:Recipe not found')}`)}
        ${check(`(SELECT title FROM public.recipes WHERE id = ${saved('a')}) = 'Админ'`, 'administrator update stored')}
        ${as(1, `${expectError(`SELECT ${call(null, fullDraft, ['6000187a-0000-4000-8000-000000000099'])}`, '22023:Invalid group selection')}
            SELECT ${call(saved('a'), variant({ title: 'Своё' }), [G1], true)};`)}
        ${check(`(SELECT title = 'Своё' AND is_published FROM public.recipes WHERE id = ${saved('a')})`, 'creator update stored')}
    `);
});

test('a group holding 50 readable recipes takes no new recipe through save_recipe_v2', () => {
    isolated(`
        INSERT INTO public.recipes(id, title, description, created_by)
            SELECT ('5000187a-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid, 'Блюдо ' || n, '', '${uid(1)}' FROM generate_series(1, 50) n;
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id)
            SELECT '${G1}', ('5000187a-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid FROM generate_series(1, 50) n;
        ${as(1, `${expectError(`SELECT ${call(null, fullDraft, [G1])}`, 'FC001:Recipe group is full')}
            ${check(`${call(`'5000187a-0000-4000-8000-000000000001'`, fullDraft, [G1])} IS NOT NULL`, 'a member stays')}`)}
    `);
});

test('the old save_recipe keeps steps, ingredient groups, facts and the kept ingredients\' group, note and flags', () => {
    // Ingredients by position in fullDraft: 0 Мука (group 0, note), 1 Соль (group 0, to taste), 2 Соль (group 1, optional),
    // 3 Вода (ungrouped) is removed by the old form, 4 Перец (group 1).
    const kept = `(SELECT jsonb_agg(jsonb_build_object('id', id, 'quantity', q, 'unit', u) ORDER BY n) FROM (VALUES
        (0, 2, 'кг'), (1, 1, 'шт'), (2, 3, 'щип'), (4, 2, 'шт')) AS v(n, q, u)
        JOIN public.recipe_ingredients i ON i.recipe_id = ${saved('a')} AND i.ordinal = v.n)`;
    const old = `public.save_recipe(${saved('a')}, 'Пирог', 'Новое', ARRAY['salad']::text[],
        current_setting('t.old')::jsonb || ${selections([{ name: 'Яйцо', quantity: 3, unit: 'шт' }, { name: 'Мука', quantity: 1, unit: 'шт' }])},
        '[]'::jsonb, NULL::uuid[])`;
    const after = json({
        title: 'Пирог', description: 'Новое', category_ids: ['salad'], is_published: true,
        cooking_time_minutes: 90, servings: 6, difficulty: 'hard', ingredient_groups: fullDraft.ingredient_groups,
        ingredients: [
            ingredient('Мука', { quantity: 2, unit: 'кг', note: 'просеянная', group: 0 }),
            ingredient('Соль', { quantity: null, unit: null, is_to_taste: true, group: 0 }),
            ingredient('Соль', { quantity: 3, unit: 'щип', is_optional: true, group: 1 }),
            ingredient('Перец', { quantity: 2, unit: 'шт', group: 1 }),
            ingredient('Яйцо', { quantity: 3 }), ingredient('Мука', { quantity: 1 })
        ],
        steps: fullDraft.steps, links: []
    });
    isolated(`
        ${as(1, remember('a', call(null, fullDraft)))}
        ${remember('groups', `string_agg(id::text, ',' ORDER BY ordinal) FROM public.recipe_ingredient_groups WHERE recipe_id = ${saved('a')}`)}
        ${remember('old', kept)}
        ${as(1, `SELECT ${old}; ${check(`${readBack('a')} = ${after}`, 'old form keeps what it does not show')}`)}
        ${check(`(SELECT string_agg(id::text, ',' ORDER BY ordinal) FROM public.recipe_ingredient_groups WHERE recipe_id = ${saved('a')})
            = current_setting('t.groups')`, 'ingredient groups untouched')}
        ${as(1, expectError(`SELECT public.save_recipe(${saved('a')}, 'Пирог', '', ARRAY['salad']::text[],
            current_setting('t.old')::jsonb || ${selections([{ name: 'яйцо', quantity: 1, unit: 'шт' }, { name: 'Яйцо', quantity: 1, unit: 'шт' }])},
            '[]'::jsonb, NULL::uuid[])`, '22023:Ingredients must be unique within a recipe'))}
    `);
});

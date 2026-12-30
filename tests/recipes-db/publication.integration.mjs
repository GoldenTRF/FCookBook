// ADR 0016 / issue #75: published and private recipes. Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal, selections, saveMixed } from './support.mjs';

const container = process.env.RECIPE_PUBLICATION_TEST_CONTAINER;
const target = '20261210150000_recipe_publication.sql';
const dropSaveRecipe = '20261229130000_drop_save_recipe.sql'; // #197: this suite covers save_recipe, which it drops.
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member;
// 7 blocked admin. Fixed recipes: H1 hidden and P1 published by member 1, H6 hidden by the blocked member 6.
const recipe = n => `5000000b-0000-4000-8000-${String(n).padStart(12, '0')}`;
const H1 = recipe(1), P1 = recipe(2), H6 = recipe(6), MISSING = recipe(99);
const preMigrationTitle = 'Рецепт до публикации';
const bucket = 'recipe-images';
const object = (recipeId, file = 'thumb.webp') => `${recipeId}/a/${file}`;

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regprocedure('public.can_read_recipe(uuid)') IS NULL
        OR to_regprocedure('public.set_recipe_published(uuid,boolean)') IS NULL
        OR to_regprocedure('public.save_recipe(uuid,text,text,text[],jsonb,jsonb,uuid[],boolean)') IS NULL
        OR NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'recipes'
            AND column_name = 'is_published') THEN
        RAISE EXCEPTION 'Recipe publication missing: expected is_published, can_read_recipe, set_recipe_published and save_recipe with p_is_published';
    END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${body} ROLLBACK;`);

const recipeArgs = (extra = {}) => `p_recipe_id => ${extra.id ?? 'NULL'}, p_title => ${extra.title ?? "'Пирог'"}, p_description => '',
        p_category_ids => ARRAY['dessert']::text[], p_ingredients => ${selections([{ name: 'Мука', quantity: 1, unit: 'шт' }])},
        p_links => '[]'::jsonb`;
const savePublished = (published, extra = {}) =>
    `public.save_recipe(${recipeArgs(extra)}, p_group_ids => NULL::uuid[], p_is_published => ${published})`;
const saveWithGroups = (extra = {}) => `public.save_recipe(${recipeArgs(extra)}, p_group_ids => NULL::uuid[])`;
const statusOf = id => `(SELECT is_published FROM public.recipes WHERE id = ${id})`;
const visible = (table, recipeId) => `(SELECT count(*) FROM ${table} WHERE recipe_id = '${recipeId}')`;
const visibleObjects = recipeId => `(SELECT count(*) FROM storage.objects WHERE bucket_id = '${bucket}' AND name LIKE '${recipeId}/%')`;
const objectExists = name => `EXISTS (SELECT FROM storage.objects WHERE bucket_id = '${bucket}' AND name = ${literal(name)})`;
const deleteObject = name => `DELETE FROM storage.objects WHERE bucket_id = '${bucket}' AND name = ${literal(name)};`;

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
    // A recipe that exists before the publication release, created by another user than the readers below.
    sql(container, `BEGIN; ${asUser(2)} SELECT ${saveMixed(literal(preMigrationTitle))}; COMMIT;`);
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target && name < dropSaveRecipe)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `BEGIN; ${capabilities}
        INSERT INTO public.recipes(id, title, description, created_by, is_published) VALUES
            ('${H1}', 'Скрытый', '', '${uid(1)}', false), ('${P1}', 'Открытый', '', '${uid(1)}', true),
            ('${H6}', 'Скрытый заблокированного', '', '${uid(6)}', false);
        INSERT INTO public.recipe_category_memberships(recipe_id, category_id)
            SELECT id, 'dessert' FROM public.recipes WHERE id IN ('${H1}', '${P1}', '${H6}');
        INSERT INTO public.recipe_ingredients(recipe_id, name, ordinal)
            SELECT id, 'Мука', 0 FROM public.recipes WHERE id IN ('${H1}', '${P1}', '${H6}');
        INSERT INTO public.recipe_links(recipe_id, ordinal, url, label)
            SELECT id, 0, 'https://example.com', '' FROM public.recipes WHERE id IN ('${H1}', '${P1}', '${H6}');
        -- Memberships in the first group of members 1 and 2 (member 2 added them while the recipes were published).
        INSERT INTO public.recipe_group_memberships(group_id, recipe_id)
            SELECT g.id, r.id FROM public.recipe_groups g CROSS JOIN public.recipes r
            WHERE g.position = 0 AND g.owner_id IN ('${uid(1)}', '${uid(2)}') AND r.id IN ('${H1}', '${P1}');
        INSERT INTO storage.objects(bucket_id, name) VALUES ('${bucket}', ${literal(object(H1))}),
            ('${bucket}', ${literal(object(P1))}), ('${bucket}', ${literal(object(H6))}), ('${bucket}', ${literal(object(MISSING))});
        COMMIT;`);
});

test('the migration publishes existing recipes, keeps the published default for the previous frontend and grants least privilege', () => {
    isolated(`
        ${check(`(SELECT is_published FROM public.recipes WHERE title = ${literal(preMigrationTitle)})`,
            'a recipe from before the migration is published')}
        ${check(`(SELECT data_type = 'boolean' AND is_nullable = 'NO' AND column_default = 'true'
            FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'recipes' AND column_name = 'is_published')`,
            'is_published is a NOT NULL boolean that defaults to true (decision 7)')}
        INSERT INTO public.recipes(title, created_by) VALUES ('Новый', '${uid(1)}');
        ${check(`${statusOf("(SELECT id FROM public.recipes WHERE title = 'Новый')")}`, 'a new row without a status is published')}
        ${['public.can_read_recipe(uuid)', 'public.set_recipe_published(uuid,boolean)',
        'public.save_recipe(uuid,text,text,text[],jsonb,jsonb,uuid[],boolean)', 'public.get_recipe(uuid)'].map(fn => check(`
            has_function_privilege('authenticated', '${fn}', 'EXECUTE') AND NOT has_function_privilege('anon', '${fn}', 'EXECUTE')
            AND NOT has_function_privilege('service_role', '${fn}', 'EXECUTE')
            AND NOT EXISTS (SELECT FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid = '${fn}'::regprocedure)) WHERE grantee = 0)
            AND (SELECT prosecdef AND proconfig = ARRAY['search_path=""'] FROM pg_proc WHERE oid = '${fn}'::regprocedure)`,
            `${fn} is a SECURITY DEFINER function executable only by authenticated`)).join('\n')}
        ${check(`NOT has_column_privilege('authenticated', 'public.recipes', 'is_published', 'UPDATE')
            AND NOT has_table_privilege('authenticated', 'public.recipes', 'INSERT,UPDATE,DELETE')`,
            'clients cannot write the status directly')}`);
});

test('can_read_recipe: published for approved users, hidden only for the creator and approved administrators', () => {
    const reads = (user, expected) => `${asUser(user)}
        ${check(`ARRAY[public.can_read_recipe('${H1}'), public.can_read_recipe('${P1}'), public.can_read_recipe('${H6}'),
            public.can_read_recipe('${MISSING}'), coalesce(public.can_read_recipe(NULL), false)] = ARRAY[${expected}, false, false]`,
            `can_read_recipe for user ${user}`)} RESET ROLE;`;
    isolated(`
        ${reads(1, 'true, true, false')}
        ${reads(2, 'false, true, false')}
        ${reads(3, 'true, true, true')}
        ${[4, 5, 6, 7].map(user => reads(user, 'false, false, false')).join('\n')}
        ${anonymous} ${expectState(`SELECT public.can_read_recipe('${P1}')`, '42501')}`);
});

test('recipes and their directly readable child rows follow readability; ingredient rows stay unreadable', () => {
    const tables = ['public.recipe_category_memberships', 'public.recipe_links'];
    const sees = (user, recipeId, expected, label) => `${asUser(user)}
        ${check(`(SELECT count(*) FROM public.recipes WHERE id = '${recipeId}') = ${expected}
            ${tables.map(table => `AND ${visible(table, recipeId)} = ${expected}`).join(' ')}`, label)} RESET ROLE;`;
    isolated(`
        ${sees(1, H1, 1, 'the creator reads the hidden recipe and its children')}
        ${sees(3, H1, 1, 'an approved administrator reads the hidden recipe and its children')}
        ${sees(3, H6, 1, 'an approved administrator reads the hidden recipe of a blocked creator')}
        ${sees(2, H1, 0, 'another approved user reads neither the hidden recipe nor its children')}
        ${sees(2, P1, 1, 'another approved user reads the published recipe and its children')}
        ${[4, 5, 6, 7].map(user => `${sees(user, P1, 0, `user ${user} reads no published recipe`)}
            ${sees(user, H6, 0, `user ${user} reads no hidden recipe`)}`).join('\n')}
        ${anonymous} ${expectState('SELECT count(*) FROM public.recipes', '42501')} RESET ROLE;
        ${[1, 2, 3].map(user => `${asUser(user)} ${expectState('SELECT count(*) FROM public.recipe_ingredients', '42501')} RESET ROLE;`).join('\n')}
        ${asUser(1)} ${check(`${visible('public.recipe_group_memberships', H1)} = 1
            AND ${visible('public.recipe_group_memberships', P1)} = 1`, 'the creator reads their memberships of both recipes')} RESET ROLE;
        ${asUser(2)} ${check(`${visible('public.recipe_group_memberships', H1)} = 0
            AND ${visible('public.recipe_group_memberships', P1)} = 1`,
            'another user reads their own membership of the published recipe only')} RESET ROLE;
        ${asUser(3)} ${check(`(SELECT count(*) FROM public.recipe_group_memberships) = 0`,
            'an administrator reads no foreign group memberships')} RESET ROLE;
        UPDATE public.recipes SET is_published = true WHERE id = '${H1}';
        ${sees(2, H1, 1, 'after publishing, another approved user reads the recipe and its children')}
        ${asUser(2)} ${check(`${visible('public.recipe_group_memberships', H1)} = 1`, 'and their membership again')} RESET ROLE;`);
});

test('get_recipe returns null for an unreadable recipe and includes is_published', () => {
    isolated(`
        ${asUser(1)}
        ${check(`(public.get_recipe('${H1}')->'is_published') = 'false'::jsonb`, 'the creator reads the hidden recipe')}
        ${check(`(public.get_recipe('${P1}')->'is_published') = 'true'::jsonb`, 'the published flag is returned')}
        ${check(`public.get_recipe('${H6}') IS NULL AND public.get_recipe('${MISSING}') IS NULL`,
            'a foreign hidden recipe is null like an unknown id')}
        RESET ROLE; ${asUser(3)}
        ${check(`(public.get_recipe('${H1}')->>'id') = '${H1}' AND (public.get_recipe('${H6}')->>'id') = '${H6}'`,
            'an approved administrator reads hidden recipes')}
        RESET ROLE; ${asUser(2)}
        ${check(`public.get_recipe('${H1}') IS NULL`, 'another approved user gets null for a hidden recipe')}
        ${check(`(public.get_recipe('${P1}')->>'id') = '${P1}'`, 'another approved user reads a published recipe')}
        RESET ROLE;
        ${[4, 5, 6, 7].map(user => `${asUser(user)} ${expectState(`SELECT public.get_recipe('${P1}')`, '42501')} RESET ROLE;`).join('\n')}
        ${anonymous} ${expectState(`SELECT public.get_recipe('${P1}')`, '42501')}`);
});

test('photo objects follow readability; files of deleted recipes stay removable by approved users', () => {
    const sees = (user, expected, label) => `${asUser(user)} ${check(`ARRAY[${visibleObjects(H1)}, ${visibleObjects(P1)},
        ${visibleObjects(H6)}] = ARRAY[${expected}]::bigint[]`, label)} RESET ROLE;`;
    isolated(`
        ${sees(1, '1, 1, 0', 'the creator reads the photo of the hidden recipe')}
        ${sees(2, '0, 1, 0', 'another approved user reads only the published photo')}
        ${sees(3, '1, 1, 1', 'an approved administrator reads every photo')}
        ${[4, 5, 6, 7].map(user => sees(user, '0, 0, 0', `user ${user} reads no photo`)).join('\n')}
        ${anonymous} ${check(`(SELECT count(*) FROM storage.objects) = 0`, 'anonymous reads nothing')} RESET ROLE;
        ${asUser(2)} ${deleteObject(object(H1))} RESET ROLE;
        ${check(objectExists(object(H1)), 'another user cannot delete the photo of a hidden recipe')}
        ${asUser(2)} ${deleteObject(object(MISSING))} RESET ROLE;
        ${check(`NOT ${objectExists(object(MISSING))}`, 'an approved user removes a file of a recipe that no longer exists')}
        ${asUser(1)} ${deleteObject(object(H1))} RESET ROLE;
        ${check(`NOT ${objectExists(object(H1))}`, 'the creator removes the photo of the hidden recipe')}`);
});

test('set_recipe_published: the creator and approved administrators publish and withdraw; others get 42501', () => {
    const publish = (recipeId, value) => `public.set_recipe_published('${recipeId}', ${value})`;
    isolated(`
        UPDATE public.recipes SET updated_at = '2026-01-01T00:00:00Z' WHERE id IN ('${H1}', '${P1}');
        ${asUser(1)}
        ${check(`${publish(H1, true)} = true`, 'the creator publishes and gets the stored value')}
        ${check(`${publish(H1, true)} = true`, 'publishing again is idempotent')}
        RESET ROLE; ${asUser(2)}
        ${check(`(public.get_recipe('${H1}')->>'id') = '${H1}'`, 'another user reads the published recipe')}
        ${expectState(`SELECT ${publish(H1, false)}`, '42501')}
        ${expectState(`SELECT ${publish(MISSING, true)}`, '42501')}
        RESET ROLE; ${asUser(1)}
        ${check(`${publish(H1, false)} = false`, 'the creator withdraws')}
        RESET ROLE; ${asUser(2)}
        ${check(`public.get_recipe('${H1}') IS NULL`, 'the withdrawn recipe is hidden again')}
        RESET ROLE; ${asUser(3)}
        ${check(`${publish(P1, false)} = false AND ${publish(H6, true)} = true`, 'an approved administrator withdraws and publishes')}
        ${expectState(`SELECT ${publish(MISSING, true)}`, '42501')}
        ${expectState(`SELECT ${publish(H1, 'NULL')}`, '22023')}
        RESET ROLE;
        ${[4, 5, 7].map(user => `${asUser(user)} ${expectState(`SELECT ${publish(H1, true)}`, '42501')} RESET ROLE;`).join('\n')}
        ${asUser(6)} ${expectState(`SELECT ${publish(H6, false)}`, '42501')} RESET ROLE;
        ${anonymous} ${expectState(`SELECT ${publish(H1, true)}`, '42501')} RESET ROLE;
        ${check(`ARRAY[${statusOf(`'${H1}'`)}, ${statusOf(`'${P1}'`)}, ${statusOf(`'${H6}'`)}] = ARRAY[false, false, true]`,
            'denied calls change nothing')}
        ${check(`(SELECT bool_and(updated_at = '2026-01-01T00:00:00Z') FROM public.recipes WHERE id IN ('${H1}', '${P1}'))`,
            'the status change keeps updated_at')}`);
});

test('save_recipe: the new signature creates with the explicit status; previous signatures publish; an update without a status keeps it', () => {
    isolated(`
        ${asUser(1)}
        SELECT ${savePublished('false', { title: "'Без публикации'" })} AS hidden_id \\gset
        SELECT ${savePublished('true', { title: "'С публикацией'" })} AS published_id \\gset
        SELECT ${savePublished('NULL', { title: "'Без статуса'" })} AS default_id \\gset
        SELECT ${saveWithGroups({ title: "'Старый клиент'" })} AS old_client_id \\gset
        SELECT ${saveMixed("'Совсем старый клиент'")} AS oldest_client_id \\gset
        ${check(`NOT ${statusOf(":'hidden_id'::uuid")} AND ${statusOf(":'published_id'::uuid")}`,
            'create with false is hidden, create with true is published')}
        ${check(`${statusOf(":'default_id'::uuid")}`, 'create with null gets the published column default')}
        ${check(`${statusOf(":'old_client_id'::uuid")} AND ${statusOf(":'oldest_client_id'::uuid")}`,
            'previous signatures create published recipes, as before the release (decision 7)')}
        ${expectState(`SELECT ${savePublished('true', { title: "''" })}`, '22023')}
        ${check(`NOT EXISTS (SELECT FROM public.recipes WHERE title = '')`, 'a rejected create leaves nothing')}
        SELECT ${savePublished('NULL', { id: ":'published_id'::uuid", title: "'Правка'" })};
        SELECT ${saveWithGroups({ id: ":'published_id'::uuid", title: "'Правка старым клиентом'" })};
        SELECT ${savePublished('NULL', { id: ":'hidden_id'::uuid", title: "'Правка скрытого'" })};
        ${check(`${statusOf(":'published_id'::uuid")} AND NOT ${statusOf(":'hidden_id'::uuid")}`,
            'updates without a status keep it')}
        SELECT ${savePublished('true', { id: ":'hidden_id'::uuid" })};
        ${check(`${statusOf(":'hidden_id'::uuid")}`, 'an editor may set the status in an update')}
        RESET ROLE; ${asUser(3)}
        SELECT ${savePublished('NULL', { id: ":'published_id'::uuid", title: "'Правка администратора'" })};
        ${check(`${statusOf(":'published_id'::uuid")}`, 'an administrator update keeps the status')}
        RESET ROLE; ${asUser(2)}
        ${expectState(`SELECT ${savePublished('false', { id: `'${P1}'` })}`, '42501')}
        RESET ROLE;
        ${check(`${statusOf(`'${P1}'`)}`, 'a denied update keeps the status')}`);
});

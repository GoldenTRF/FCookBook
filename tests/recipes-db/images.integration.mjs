// ADR 0015 / issue #43: recipe photos in Supabase Storage. Runs only against the guarded disposable container.
import { before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { assertTestContainer, sql, uid, asUser, helpers, literal, saveMixed } from './support.mjs';

const container = process.env.RECIPE_IMAGES_TEST_CONTAINER;
const target = '20261210120000_recipe_images.sql';
const dropSaveRecipe = '20261229130000_drop_save_recipe.sql'; // #197: the previous-client check below needs save_recipe.
// legacy.sql stands in for the Auth/profile baseline and the Storage schema; every other migration replays in order.
const authBaseline = '20261204000000_auth_profiles_baseline.sql';
// legacy.sql accounts: 1, 2 approved members; 3 approved admin; 4 pending; 5 rejected; 6 blocked member;
// 7 blocked admin. Recipes are inserted with fixed ids: R1 by member 1, R2 by member 2, R6 by the blocked member 6.
const recipe = n => `5000000a-0000-4000-8000-${String(n).padStart(12, '0')}`;
const R1 = recipe(1), R2 = recipe(2), R6 = recipe(6), MISSING = recipe(99);
const preMigrationTitle = 'Рецепт до фото';
const bucket = 'recipe-images';

const check = (condition, message) => `SELECT pg_temp.assert_true(${condition},${literal(message)});`;
const expectState = (statement, state) => `SELECT pg_temp.expect_state(${literal(statement)},${literal(state)});`;
const anonymous = "SET LOCAL ROLE anon; SELECT set_config('request.jwt.claim.sub','',true);";
const capabilities = `DO $$ BEGIN
    IF to_regprocedure('public.can_edit_recipe(uuid)') IS NULL
        OR to_regprocedure('public.set_recipe_image(uuid,text,text)') IS NULL
        OR NOT EXISTS (SELECT FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'recipes'
            AND column_name = 'image_thumb_path') THEN
        RAISE EXCEPTION 'Recipe images missing: expected image path columns, can_edit_recipe and set_recipe_image';
    END IF;
END $$;`;
const isolated = body => sql(container, `BEGIN; ${capabilities} ${helpers} ${body} ROLLBACK;`);

const path = (recipeId, folder, file = 'thumb.webp') => `${recipeId}/${folder}/${file}`;
const seed = (...names) => `INSERT INTO storage.objects(bucket_id, name) VALUES ${names.map(name =>
    `('${bucket}', ${literal(name)})`).join(', ')};`;
const insertObject = (name, bucketId = bucket) =>
    `INSERT INTO storage.objects(bucket_id, name) VALUES (${literal(bucketId)}, ${literal(name)})`;
const exists = name => `EXISTS (SELECT FROM storage.objects WHERE bucket_id = '${bucket}' AND name = ${literal(name)})`;
const deleteObject = name => `DELETE FROM storage.objects WHERE bucket_id = '${bucket}' AND name = ${literal(name)};`;
const setImage = (recipeId, thumb, full) =>
    `public.set_recipe_image('${recipeId}', ${thumb === null ? 'NULL' : literal(thumb)}, ${full === null ? 'NULL' : literal(full)})`;
const paths = (thumb, full) => `jsonb_build_object('image_thumb_path', ${thumb === null ? 'NULL::text' : literal(thumb)},
    'image_full_path', ${full === null ? 'NULL::text' : literal(full)})`;
const readPaths = recipeId => `(SELECT jsonb_build_object('image_thumb_path', r->'image_thumb_path', 'image_full_path', r->'image_full_path')
    FROM public.get_recipe('${recipeId}') AS r)`;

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
    // A recipe that exists before the photo release.
    sql(container, `BEGIN; ${asUser(1)} SELECT ${saveMixed(literal(preMigrationTitle))}; COMMIT;`);
    // A missing target migration is an observable capability failure, never a missing file/import failure.
    for (const name of migrations.filter(name => name >= target && name < dropSaveRecipe)) sql(container, readFileSync(`${dir}/${name}`, 'utf8'));
    sql(container, `BEGIN;
        INSERT INTO public.recipes(id, title, description, created_by) VALUES
            ('${R1}', 'Пирог', '', '${uid(1)}'), ('${R2}', 'Суп', '', '${uid(2)}'), ('${R6}', 'Каша', '', '${uid(6)}');
        INSERT INTO storage.buckets(id, name) VALUES ('other', 'other');
        -- Published explicitly, so that the bucket rules here are not narrowed by recipe readability (ADR 0016). New rows are already published by the column default (decision 7); this states it independently of that default.
        UPDATE public.recipes SET is_published = true WHERE id IN ('${R1}', '${R2}', '${R6}');
        COMMIT;`);
});

test('the migration adds empty paired path columns, a private bucket and least-privilege functions', () => {
    isolated(`
        ${check(`(SELECT image_thumb_path IS NULL AND image_full_path IS NULL FROM public.recipes WHERE title = ${literal(preMigrationTitle)})`,
            'a recipe from before the migration has no photo')}
        ${check(`(SELECT count(*) FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'recipes'
            AND column_name IN ('image_thumb_path', 'image_full_path') AND data_type = 'text' AND is_nullable = 'YES') = 2`,
            'both columns are nullable text')}
        ${expectState(`UPDATE public.recipes SET image_thumb_path = '${path(R1, 'a')}' WHERE id = '${R1}'`, '23514')}
        ${expectState(`UPDATE public.recipes SET image_full_path = '${path(R1, 'a', 'full.webp')}' WHERE id = '${R1}'`, '23514')}
        UPDATE public.recipes SET image_thumb_path = '${path(R1, 'a')}', image_full_path = '${path(R1, 'a', 'full.webp')}' WHERE id = '${R1}';
        ${check(`(SELECT id IS NOT NULL AND name = '${bucket}' AND public = false AND file_size_limit = 2097152
            AND allowed_mime_types = ARRAY['image/webp', 'image/jpeg'] FROM storage.buckets WHERE id = '${bucket}')`,
            'the bucket is private, 2 MB, WebP and JPEG only')}
        ${['public.can_edit_recipe(uuid)', 'public.set_recipe_image(uuid,text,text)', 'public.get_recipe(uuid)'].map(fn => check(`
            has_function_privilege('authenticated', '${fn}', 'EXECUTE') AND NOT has_function_privilege('anon', '${fn}', 'EXECUTE')
            AND NOT has_function_privilege('service_role', '${fn}', 'EXECUTE')
            AND NOT EXISTS (SELECT FROM aclexplode((SELECT proacl FROM pg_proc WHERE oid = '${fn}'::regprocedure)) WHERE grantee = 0)
            AND (SELECT prosecdef AND proconfig = ARRAY['search_path=""'] FROM pg_proc WHERE oid = '${fn}'::regprocedure)`,
            `${fn} is a SECURITY DEFINER function executable only by authenticated`)).join('\n')}
        ${check(`NOT has_table_privilege('authenticated', 'public.recipes', 'INSERT,UPDATE,DELETE')
            AND NOT has_column_privilege('authenticated', 'public.recipes', 'image_thumb_path', 'UPDATE')`,
            'clients cannot write the path columns directly')}
        ${check(`NOT EXISTS (SELECT FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND cmd IN ('UPDATE', 'ALL'))`,
            'no policy allows updating objects')}`);
});

test('can_edit_recipe allows only the approved creator and approved administrators', () => {
    const cannot = (user, recipeId, label) => `${asUser(user)} ${check(`NOT public.can_edit_recipe('${recipeId}')`, label)} RESET ROLE;`;
    isolated(`
        ${asUser(1)}
        ${check(`public.can_edit_recipe('${R1}')`, 'the approved creator edits')}
        ${check(`NOT public.can_edit_recipe('${R2}') AND NOT public.can_edit_recipe('${MISSING}') AND NOT public.can_edit_recipe(NULL)`,
            'another recipe, an unknown id and NULL are denied')}
        RESET ROLE; ${asUser(3)}
        ${check(`public.can_edit_recipe('${R1}') AND public.can_edit_recipe('${R2}') AND public.can_edit_recipe('${R6}')`,
            'an approved administrator edits any recipe')}
        ${check(`NOT public.can_edit_recipe('${MISSING}')`, 'an administrator gets false for an unknown id')}
        RESET ROLE;
        ${cannot(2, R1, 'an approved non-creator is denied')}
        ${cannot(4, R1, 'a pending user is denied')}
        ${cannot(5, R1, 'a rejected user is denied')}
        ${cannot(6, R6, 'a blocked creator is denied')}
        ${cannot(7, R1, 'a blocked administrator is denied')}
        ${anonymous}
        ${expectState(`SELECT public.can_edit_recipe('${R1}')`, '42501')}`);
});

test('uploads are allowed only into the folder of a recipe the caller may edit; malformed folders are denied', () => {
    const denied = (name, bucketId) => expectState(insertObject(name, bucketId), '42501');
    isolated(`
        ${asUser(1)}
        ${insertObject(path(R1, 'u1'))};
        ${denied(path(R2, 'u1'))}
        ${denied(path(MISSING, 'u1'))}
        ${denied('not-a-uuid/u1/thumb.webp')}
        ${denied(path(R1.toUpperCase(), 'u1'))}
        ${denied(`${R1}x/u1/thumb.webp`)}
        ${denied(R1)}
        ${denied('thumb.webp')}
        ${denied(path(R1, 'u1'), 'other')}
        RESET ROLE; ${asUser(3)}
        ${insertObject(path(R1, 'u3', 'full.webp'))};
        ${insertObject(path(R2, 'u3'))};
        RESET ROLE; ${asUser(2)}
        ${denied(path(R1, 'u2'))}
        ${insertObject(path(R2, 'u2'))};
        RESET ROLE; ${asUser(4)} ${denied(path(R1, 'u4'))}
        RESET ROLE; ${asUser(5)} ${denied(path(R1, 'u5'))}
        RESET ROLE; ${asUser(6)} ${denied(path(R6, 'u6'))}
        RESET ROLE; ${asUser(7)} ${denied(path(R1, 'u7'))}
        RESET ROLE; ${anonymous} ${denied(path(R1, 'anon'))}
        RESET ROLE;
        ${check(`(SELECT array_agg(name ORDER BY name) FROM storage.objects) = ARRAY[${literal(path(R1, 'u1'))},
            ${literal(path(R1, 'u3', 'full.webp'))}, ${literal(path(R2, 'u2'))}, ${literal(path(R2, 'u3'))}]`, 'only allowed uploads exist')}`);
});

test('approved users read objects of the bucket; nobody updates them', () => {
    const name = path(R1, 'a');
    const visible = `(SELECT count(*) FROM storage.objects)`;
    isolated(`
        ${seed(name)}
        ${insertObject(path(R1, 'a'), 'other')};
        ${[1, 2, 3].map(user => `${asUser(user)} ${check(`${visible} = 1`, `approved user ${user} reads the bucket only`)} RESET ROLE;`).join('\n')}
        ${[4, 5, 6, 7].map(user => `${asUser(user)} ${check(`${visible} = 0`, `user ${user} reads nothing`)} RESET ROLE;`).join('\n')}
        ${anonymous} ${check(`${visible} = 0`, 'anonymous reads nothing')} RESET ROLE;
        ${[1, 3].map(user => `${asUser(user)}
            UPDATE storage.objects SET name = ${literal(path(R1, 'moved'))} WHERE name = ${literal(name)};
            RESET ROLE;`).join('\n')}
        ${check(`${exists(name)} AND NOT ${exists(path(R1, 'moved'))}`, 'creator and administrator updates change nothing')}`);
});

test('deletes follow the edit right, and approved users may delete files of a recipe that no longer exists', () => {
    const own = path(R1, 'a'), byAdmin = path(R1, 'b'), deletedRecipe = path(R2, 'a'), orphan = path(MISSING, 'a');
    const junk = 'not-a-uuid/a/thumb.webp', blocked = path(R6, 'a');
    isolated(`
        ${seed(own, byAdmin, deletedRecipe, orphan, junk, blocked)}
        ${asUser(2)} ${deleteObject(own)} RESET ROLE;
        ${check(exists(own), 'an approved non-creator cannot delete files of an existing recipe')}
        ${[4, 5, 7].map(user => `${asUser(user)} ${deleteObject(orphan)} ${deleteObject(own)} RESET ROLE;`).join('\n')}
        ${anonymous} ${deleteObject(orphan)} ${deleteObject(own)} RESET ROLE;
        ${check(`${exists(orphan)} AND ${exists(own)}`, 'pending, rejected, blocked and anonymous users delete nothing')}
        ${asUser(6)} ${deleteObject(blocked)} RESET ROLE;
        ${check(exists(blocked), 'a blocked creator deletes nothing')}
        ${asUser(1)} ${deleteObject(own)} RESET ROLE;
        ${check(`NOT ${exists(own)}`, 'the creator deletes')}
        ${asUser(3)} ${deleteObject(byAdmin)} RESET ROLE;
        ${check(`NOT ${exists(byAdmin)}`, 'an approved administrator deletes')}
        ${asUser(1)} ${deleteObject(junk)} RESET ROLE; ${asUser(3)} ${deleteObject(junk)} RESET ROLE;
        ${check(exists(junk), 'a malformed folder is never deletable')}
        ${asUser(2)} ${check(`public.delete_recipe('${R2}')`, 'the creator deletes the recipe')} RESET ROLE;
        ${asUser(1)} ${deleteObject(deletedRecipe)} ${deleteObject(orphan)} RESET ROLE;
        ${check(`NOT ${exists(deletedRecipe)} AND NOT ${exists(orphan)}`, 'an approved user removes files of a deleted recipe')}`);
});

test('set_recipe_image stores an existing pair under the recipe, returns the previous pair and clears with NULL, NULL', () => {
    const n1 = [path(R1, 'n1'), path(R1, 'n1', 'full.webp')], n2 = [path(R1, 'n2', 'thumb.jpg'), path(R1, 'n2', 'full.jpg')];
    const foreign = [path(R2, 'x'), path(R2, 'x', 'full.webp')];
    const otherBucket = path(R1, 'o');
    const invalid = [
        [n1[0], null], [null, n1[1]], [path(R1, 'zz'), n1[1]], [n1[0], path(R1, 'zz', 'full.webp')],
        [foreign[0], n1[1]], [n1[0], foreign[1]], [otherBucket, n1[1]], [n1[0], n1[0]], ['', '']
    ];
    isolated(`
        ${seed(...n1, ...n2, ...foreign)}
        INSERT INTO storage.objects(bucket_id, name) VALUES ('other', ${literal(otherBucket)});
        ${asUser(1)}
        ${check(`${readPaths(R1)} = ${paths(null, null)}`, 'get_recipe returns null paths without a photo')}
        ${check(`${setImage(R1, ...n1)} = ${paths(null, null)}`, 'the first photo returns no previous paths')}
        ${check(`${readPaths(R1)} = ${paths(...n1)}`, 'get_recipe returns the stored paths')}
        ${check(`${setImage(R1, ...n2)} = ${paths(...n1)}`, 'a replacement returns the previous pair')}
        ${invalid.map(([thumb, full]) => expectState(`SELECT ${setImage(R1, thumb, full)}`, '22023')).join('\n')}
        ${check(`${readPaths(R1)} = ${paths(...n2)}`, 'rejected calls leave the photo unchanged')}
        SELECT ${saveMixed("'Пирог старым клиентом'", { id: `'${R1}'` })};
        ${check(`${readPaths(R1)} = ${paths(...n2)}`, 'a save by the previous frontend keeps the photo')}
        ${check(`${setImage(R1, null, null)} = ${paths(...n2)}`, 'removal returns the previous pair')}
        ${check(`${readPaths(R1)} = ${paths(null, null)}`, 'removal clears both paths')}
        RESET ROLE; ${asUser(3)}
        ${check(`${setImage(R1, ...n1)} = ${paths(null, null)}`, 'an approved administrator sets the photo')}
        ${expectState(`SELECT ${setImage(MISSING, null, null)}`, 'P0002')}
        RESET ROLE; ${asUser(2)}
        ${expectState(`SELECT ${setImage(R1, null, null)}`, '42501')}
        ${expectState(`SELECT ${setImage(R1, ...n2)}`, '42501')}
        ${check(`${setImage(R2, ...foreign)} = ${paths(null, null)}`, 'a creator sets the photo of their own recipe')}
        RESET ROLE;
        ${[4, 5, 7].map(user => `${asUser(user)} ${expectState(`SELECT ${setImage(R1, null, null)}`, '42501')} RESET ROLE;`).join('\n')}
        ${asUser(6)} ${expectState(`SELECT ${setImage(R6, null, null)}`, '42501')} RESET ROLE;
        ${anonymous} ${expectState(`SELECT ${setImage(R1, null, null)}`, '42501')} RESET ROLE;
        ${check(`(SELECT image_thumb_path = ${literal(n1[0])} AND image_full_path = ${literal(n1[1])} FROM public.recipes WHERE id = '${R1}')`,
            'denied calls leave the administrator photo')}
        ${asUser(1)} ${check(`public.delete_recipe('${R1}')`, 'a recipe with a photo is deleted')}`);
});

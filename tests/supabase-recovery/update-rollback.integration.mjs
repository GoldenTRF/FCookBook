import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { assertTestContainer, asUser, helpers, save, seedFlour, sql } from '../recipes-db/support.mjs';

const container = process.env.RECOVERY_TEST_CONTAINER;
const readSql = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const rollbackFile = new URL('../../docs/operations/sql/rollback-update-acknowledgements.sql', import.meta.url);

before(() => {
    assertTestContainer(container);
    assert.equal(sql(container, 'SELECT current_database();'), 'recipes_test');
});

function installRecipes() {
    sql(container, readSql('../recipes-db/legacy.sql'));
    sql(container, readSql('../../supabase/migrations/20261204000100_recipes.sql'));
    sql(container, readSql('../../supabase/migrations/20261204000200_recipe_ingredients.sql'));
    const recipe = save("'Rollback fixture recipe'", {
        links: `'[{"url":"https://example.test/recipe","label":"Source"}]'::jsonb`
    });
    sql(container, `BEGIN; ${seedFlour} ${asUser(1)} SELECT ${recipe}; COMMIT;`);
}

function databaseDump() {
    const result = spawnSync('docker', ['exec', container, 'pg_dump', '-U', 'postgres', '-d', 'recipes_test'], {
        encoding: 'utf8', timeout: 15000
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr);
    // pg_dump can generate a fresh psql restricted-mode key for each export.
    return result.stdout.replace(/^\\(?:un)?restrict .*\n/gm, '');
}

function installAcknowledgements() {
    sql(container, readSql('./20261204000300_update_acknowledgements.fixture.sql'));
}

function applyRollback() {
    // During Red the current behavior leaves the database unchanged.
    if (existsSync(rollbackFile)) sql(container, readFileSync(rollbackFile, 'utf8'));
}

function recordAcknowledgement() {
    sql(container, `BEGIN; ${asUser(1)} SELECT public.acknowledge_update('0.2.1'); COMMIT;`);
    assert.equal(sql(container, 'SELECT count(*) FROM public.update_acknowledgements;'), '1');
}

test('original update migration records a preference for an approved member and denies a pending member', () => {
    installRecipes();
    installAcknowledgements();
    sql(container, `BEGIN; ${helpers} ${asUser(1)}
        SELECT pg_temp.assert_true(public.get_update_acknowledgement() IS NULL, 'no initial preference');
        SELECT pg_temp.assert_true(public.acknowledge_update('0.2.1') = '0.2.1', 'approved write succeeds');
        SELECT pg_temp.assert_true(public.get_update_acknowledgement() = '0.2.1', 'approved read returns saved version');
        RESET ROLE;
        ${asUser(4)}
        SELECT pg_temp.expect_state('SELECT public.get_update_acknowledgement()', '42501');
        SELECT pg_temp.expect_state('SELECT public.acknowledge_update(''0.2.1'')', '42501');
        ROLLBACK;`);
});

test('rollback removes only the acknowledgement table and its two RPCs', () => {
    installRecipes();
    const beforeUpdate = databaseDump();
    installAcknowledgements();
    recordAcknowledgement();

    applyRollback();

    assert.equal(sql(container, "SELECT to_regclass('public.update_acknowledgements') IS NULL;"),
        't', 'update acknowledgement table still exists');
    assert.equal(sql(container, "SELECT to_regprocedure('public.get_update_acknowledgement()') IS NULL;"),
        't', 'update acknowledgement read RPC still exists');
    assert.equal(sql(container, "SELECT to_regprocedure('public.acknowledge_update(text)') IS NULL;"),
        't', 'update acknowledgement write RPC still exists');
    assert.equal(databaseDump(), beforeUpdate, 'remaining database schema, grants and rows differ from the pre-update state');
});

test('rollback refuses an unexpected dependent view and preserves the database', () => {
    installRecipes();
    installAcknowledgements();
    recordAcknowledgement();
    sql(container, 'CREATE VIEW public.test_acknowledgement_dependency AS SELECT user_id FROM public.update_acknowledgements;');
    const beforeRollback = databaseDump();

    assert.throws(applyRollback, /depend/i, 'rollback must reject the unexpected dependent view');

    assert.equal(databaseDump(), beforeRollback, 'a rejected rollback changed schema, grants or rows');
});

// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Issue #215, criterion 9: the database suite list lives next to the tests, so a PR head runs its own list.
const runner = 'tests/recipes-db/run-all.mjs';
const container = 'fcookbook-recipes-test-fixture';
const recipeSuites = [
    'run.mjs', 'run-groups.mjs', 'run-images.mjs', 'run-publication.mjs', 'run-group-management.mjs', 'run-dish-types.mjs',
    'run-recipe-schema.mjs', 'run-ingredient-count.mjs', 'run-recipe-defaults.mjs', 'run-recipe-page-read.mjs',
    'run-reactions.mjs', 'run-group-colors.mjs', 'run-favorites.mjs', 'run-favourite-ghosts.mjs', 'run-recipe-groups-dialog.mjs',
    'run-recipe-save-v2.mjs', 'run-wizard-units.mjs', 'run-drop-save-recipe.mjs', 'run-admin-hidden-recipe-groups.mjs'
];
const order = ['baseline', ...recipeSuites];

function runSuites(args: string[], { fail = '', suites = recipeSuites } = {}) {
    const root = mkdtempSync(join(tmpdir(), 'database-suites-'));
    try {
        mkdirSync(join(root, 'tests/recipes-db'), { recursive: true });
        mkdirSync(join(root, 'tests/supabase-baseline'), { recursive: true });
        writeFileSync(join(root, runner), existsSync(runner) ? readFileSync(runner, 'utf8') : '');
        const stub = (name: string, check: string) => `
            const fs = require('node:fs');
            ${check}
            fs.appendFileSync(${JSON.stringify(join(root, 'trace'))}, ${JSON.stringify(name)} + '\\n');
            if (process.env.FAIL_SUITE === ${JSON.stringify(name)}) process.exit(41);
        `;
        writeFileSync(join(root, 'tests/supabase-baseline/auth-profiles.integration.mjs'), `import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
${stub('baseline', `if (process.env.BASELINE_TEST_CONTAINER !== ${JSON.stringify(container)}) process.exit(98);`)}`);
        for (const suite of suites) writeFileSync(join(root, 'tests/recipes-db', suite), `import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
${stub(suite, `if (process.argv.slice(2).join(' ') !== '--container ${container}') process.exit(99);`)}`);
        // Run from another directory: the runner resolves suites relative to its own checkout.
        const result = spawnSync(process.execPath, [join(root, runner), ...args], {
            cwd: tmpdir(), encoding: 'utf8', env: { PATH: process.env.PATH, FAIL_SUITE: fail }, timeout: 20_000
        });
        const trace = join(root, 'trace');
        return { ...result, trace: existsSync(trace) ? readFileSync(trace, 'utf8').trim().split('\n') : [] };
    } finally {
        rmSync(root, { recursive: true, force: true });
    }
}

describe('database suite runner', () => {
    it('runs the baseline and every recipe suite in order against the given container', () => {
        const result = runSuites(['--container', container]);
        expect(result.status, result.stderr).toBe(0);
        expect(result.trace).toEqual(order);
    }, 30_000);

    it.each(['baseline', 'run.mjs', 'run-reactions.mjs', 'run-favourite-ghosts.mjs'])('stops at the first failing suite (%s) with its exit code', fail => {
        const result = runSuites(['--container', container], { fail });
        // node --test reports any failing test file as exit 1.
        expect(result.status).toBe(fail === 'baseline' ? 1 : 41);
        expect(result.trace).toEqual(order.slice(0, order.indexOf(fail) + 1));
    }, 30_000);

    it.each([[[]], [['--container']], [['--other', container]], [['--container', container, 'extra']]])('rejects invalid arguments %j before running a suite', args => {
        const result = runSuites(args);
        expect(result.status).not.toBe(0);
        expect(result.trace).toEqual([]);
    }, 30_000);

    it('lists every recipe suite runner in the repository', () => {
        const present = readdirSync('tests/recipes-db').filter(file => /^run(?:-.+)?\.mjs$/.test(file) && file !== 'run-all.mjs');
        expect([...present].sort()).toEqual([...recipeSuites].sort());
        const source = existsSync(runner) ? readFileSync(runner, 'utf8') : '';
        for (const suite of recipeSuites) expect(source).toContain(`'${suite}'`);
    });
});

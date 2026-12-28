// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';

interface Step {
    id?: string;
    name?: string;
    uses?: string;
    run?: string;
    shell?: string;
    env?: Record<string, string>;
    with?: Record<string, unknown>;
    if?: string;
    'continue-on-error'?: boolean;
}
interface Job {
    if?: string;
    needs?: unknown;
    uses?: string;
    with?: Record<string, unknown>;
    permissions?: Record<string, string>;
    secrets?: unknown;
    steps?: Step[];
    'runs-on'?: string;
    'timeout-minutes'?: number;
    defaults?: { run?: { shell?: string } };
}
interface Workflow {
    on?: Record<string, unknown>;
    permissions?: Record<string, string>;
    concurrency?: { group: string; 'cancel-in-progress': boolean | string };
    jobs?: Record<string, Job>;
}
const checkout = 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1';
const setupNode = 'actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce';

function workflow(file: string): Workflow {
    const path = `.github/workflows/${file}.yml`;
    const document = parseDocument(existsSync(path) ? readFileSync(path, 'utf8') : '');
    expect(document.errors, `${path}: valid YAML with no duplicate keys`).toEqual([]);
    return (document.toJS() ?? {}) as Workflow;
}
function expectNoSecretContexts(value: unknown): void {
    if (typeof value === 'string') expect(value).not.toMatch(/\bsecrets\s*(?:\.|\[)/);
    else if (Array.isArray(value)) value.forEach(expectNoSecretContexts);
    else if (value && typeof value === 'object') Object.values(value).forEach(expectNoSecretContexts);
}
function steps(file = 'verify', job = 'verify'): Step[] {
    return workflow(file).jobs?.[job]?.steps ?? [];
}
function shell(script: string, cwd: string, env: Record<string, string> = {}) {
    return spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', script], {
        cwd, env: { PATH: process.env.PATH, ...env }, encoding: 'utf8'
    });
}

describe('reusable exact-revision verification', () => {
    it('executes a full-SHA gate that rejects arbitrary refs before checkout', () => {
        const commands = steps();
        const gate = commands.find(step => step.id === 'validate-revision');
        expect(gate?.run, 'executable revision gate exists').toBeTypeOf('string');
        const directory = mkdtempSync(join(tmpdir(), 'revision-gate-'));
        try {
            for (const revision of ['', 'master', 'refs/heads/master', 'abc123', 'g'.repeat(40), 'a'.repeat(41), `${'a'.repeat(40)}\n`, '$(touch executed)', `${'a'.repeat(40)}; touch executed`]) {
                const result = shell(gate!.run!, directory, { REVISION: revision });
                expect(result.error).toBeUndefined();
                expect(result.status, `reject ${JSON.stringify(revision)}`).toBe(1);
                expect(result.stdout + result.stderr).not.toContain(revision || 'arbitrary-placeholder');
            }
            for (const revision of ['0123456789abcdef0123456789abcdef01234567', 'ABCDEF0123456789ABCDEF0123456789ABCDEF01']) {
                const result = shell(gate!.run!, directory, { REVISION: revision });
                expect(result.status, result.stderr).toBe(0);
            }
            expect(existsSync(join(directory, 'executed'))).toBe(false);
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    });

    it('requires a revision and checks out exactly that input after the gate', () => {
        const verify = workflow('verify');
        expect(verify.permissions).toEqual({ contents: 'read' });
        expect(verify.jobs?.verify).toMatchObject({ 'runs-on': 'ubuntu-24.04', 'timeout-minutes': 15, permissions: { contents: 'read' } });
        expect(verify.on).toEqual({ workflow_call: { inputs: { revision: { description: expect.any(String), required: true, type: 'string' } } } });
        const commands = steps();
        expect(commands[0]).toMatchObject({ id: 'validate-revision', env: { REVISION: '${{ inputs.revision }}' }, shell: 'bash' });
        expect(commands[1]).toMatchObject({ uses: checkout, with: { ref: '${{ inputs.revision }}', 'persist-credentials': false } });
    });
});

const inertBuildEnv = {
    VITE_SUPABASE_URL: 'https://ci-supabase.invalid',
    VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ci_placeholder_not_a_real_key'
};
const verificationCommands = ['npm ci', 'npm run lint', 'npm test', 'npm run build'];

describe('reusable verification pipeline', () => {
    it('uses pinned Node setup and only npm download caching keyed by the lockfile', () => {
        expect(steps()[2]).toMatchObject({ uses: setupNode, with: {
            'node-version-file': '.nvmrc', cache: 'npm', 'cache-dependency-path': 'package-lock.json'
        } });
        expect(workflow('verify').jobs?.verify?.defaults).toEqual({ run: { shell: 'bash' } });
        const checks = steps().filter(step => step.run && step.id !== 'validate-revision');
        expect(checks.map(step => step.run?.trim())).toEqual(verificationCommands);
        expect(checks.slice(0, -1).every(step => step.env === undefined)).toBe(true);
        expect(checks.at(-1)?.env).toEqual(inertBuildEnv);
        for (const step of steps()) {
            expect(step.if).toBeUndefined();
            expect(step['continue-on-error']).toBeUndefined();
        }
    });

    it.each(['none', 'ci', 'lint', 'test', 'build'])('executes actual npm run steps and stops on %s failure', failure => {
        const checks = steps().filter(step => step.run && step.id !== 'validate-revision');
        expect(checks, 'all four verification stages must execute').toHaveLength(4);
        const directory = mkdtempSync(join(tmpdir(), 'verification-pipeline-'));
        try {
            const manifest = { name: 'verification-fixture', version: '1.0.0', private: true,
                scripts: { lint: 'node stage.cjs', test: 'node stage.cjs', build: 'node stage.cjs' } };
            writeFileSync(join(directory, 'package.json'), JSON.stringify(manifest));
            if (failure !== 'ci') writeFileSync(join(directory, 'package-lock.json'), JSON.stringify({
                name: manifest.name, version: manifest.version, lockfileVersion: 3,
                packages: { '': { name: manifest.name, version: manifest.version } }
            }));
            writeFileSync(join(directory, 'stage.cjs'), `
                const fs = require('node:fs');
                const stage = process.env.npm_lifecycle_event;
                fs.appendFileSync('trace', stage + '\\n');
                if (stage === 'build' && (process.env.VITE_SUPABASE_URL !== '${inertBuildEnv.VITE_SUPABASE_URL}' || process.env.VITE_SUPABASE_PUBLISHABLE_KEY !== '${inertBuildEnv.VITE_SUPABASE_PUBLISHABLE_KEY}')) process.exit(19);
                if (process.env.FAIL_STAGE === stage) process.exit(17);
            `);
            writeFileSync(join(directory, 'user.npmrc'), '');
            writeFileSync(join(directory, 'global.npmrc'), '');
            const results = [];
            for (const step of checks) {
                const result = shell(step.run!, directory, {
                    ...step.env, FAIL_STAGE: failure,
                    npm_config_userconfig: join(directory, 'user.npmrc'), npm_config_globalconfig: join(directory, 'global.npmrc'),
                    npm_config_cache: join(directory, 'npm-cache'), npm_config_audit: 'false', npm_config_fund: 'false'
                });
                expect(result.error).toBeUndefined();
                results.push(result);
                if (result.status !== 0) break;
            }
            const trace = existsSync(join(directory, 'trace')) ? readFileSync(join(directory, 'trace'), 'utf8').trim().split('\n') : [];
            const expectedTraces: Record<string, string[]> = {
                none: ['lint', 'test', 'build'], ci: [], lint: ['lint'], test: ['lint', 'test'], build: ['lint', 'test', 'build']
            };
            expect(trace, results.map(result => result.stdout + result.stderr).join('\n')).toEqual(expectedTraces[failure]);
            expect(results).toHaveLength(failure === 'none' ? 4 : ['ci', 'lint', 'test', 'build'].indexOf(failure) + 1);
            if (failure === 'none') expect(results.every(result => result.status === 0), results.map(result => result.stderr).join('\n')).toBe(true);
            else {
                expect(results.at(-1)?.status).toBe(failure === 'ci' ? 1 : 17);
                if (failure === 'ci') expect(results.at(-1)?.stderr).toContain('npm ci');
            }
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    });
});

describe('database verification', () => {
    const container = 'fcookbook-recipes-test-baseline';

    it('uses the validated revision in a required database job', () => {
        const database = workflow('verify').jobs?.database;
        expect(database, 'required database verification job exists').toMatchObject({
            needs: 'verify', 'runs-on': 'ubuntu-24.04', permissions: { contents: 'read' },
            steps: [
                { uses: checkout, with: { ref: '${{ inputs.revision }}', 'persist-credentials': false } },
                { uses: setupNode, with: { 'node-version-file': '.nvmrc', 'package-manager-cache': false } },
                { id: 'verify-database', shell: 'bash', run: expect.any(String) }
            ]
        });
        expect(database?.if).toBeUndefined();
        expect(database?.steps).toHaveLength(3);
        expect(database?.steps?.every(step => step.if === undefined && step.env === undefined)).toBe(true);
    });

    it.each([
        { failure: 'none', status: 0, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'ingredient-count', 'recipe-defaults', 'recipe-page-read', 'reactions', 'group-colors', 'favorites',
            'favourite-ghosts', 'stop'
        ] },
        { failure: 'create', status: 21, events: ['create'] },
        { failure: 'readiness', status: 1, events: ['create', 'ready', 'stop'] },
        { failure: 'baseline', status: 22, events: ['create', 'ready', 'ready', 'baseline', 'stop'] },
        { failure: 'recipes', status: 23, events: ['create', 'ready', 'ready', 'baseline', 'recipes', 'stop'] },
        { failure: 'groups', status: 24, events: ['create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'stop'] },
        { failure: 'images', status: 25, events: ['create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'stop'] },
        { failure: 'publication', status: 26, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'stop'
        ] },
        { failure: 'group-management', status: 27, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'stop'
        ] },
        { failure: 'dish-types', status: 28, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types', 'stop'
        ] },
        { failure: 'recipe-schema', status: 29, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'stop'
        ] },
        { failure: 'ingredient-count', status: 30, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'ingredient-count', 'stop'
        ] },
        { failure: 'recipe-defaults', status: 31, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'ingredient-count', 'recipe-defaults', 'stop'
        ] },
        { failure: 'recipe-page-read', status: 32, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'ingredient-count', 'recipe-defaults', 'recipe-page-read', 'stop'
        ] },
        { failure: 'reactions', status: 33, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'ingredient-count', 'recipe-defaults', 'recipe-page-read', 'reactions', 'stop'
        ] },
        { failure: 'group-colors', status: 34, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'ingredient-count', 'recipe-defaults', 'recipe-page-read', 'reactions', 'group-colors', 'stop'
        ] },
        { failure: 'favorites', status: 35, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'ingredient-count', 'recipe-defaults', 'recipe-page-read', 'reactions', 'group-colors', 'favorites', 'stop'
        ] },
        { failure: 'favourite-ghosts', status: 36, events: [
            'create', 'ready', 'ready', 'baseline', 'recipes', 'groups', 'images', 'publication', 'group-management', 'dish-types',
            'recipe-schema', 'ingredient-count', 'recipe-defaults', 'recipe-page-read', 'reactions', 'group-colors', 'favorites',
            'favourite-ghosts', 'stop'
        ] }
    ])('runs isolated suites and cleans up after $failure', ({ failure, status, events }) => {
        const run = steps('verify', 'database').find(step => step.id === 'verify-database')?.run;
        expect(run, 'executable database check exists').toBeTypeOf('string');
        const directory = mkdtempSync(join(tmpdir(), 'database-verification-'));
        try {
            writeFileSync(join(directory, 'docker'), `#!/bin/bash
case "$1" in
    run)
        echo create >> trace
        if [[ "$FAILURE" == create ]]; then exit 21; fi
        shift
        name= network= labels= database= auth= detached= auto_remove=
        while (( $# > 1 )); do
            case "$1" in
                --detach) detached=true; shift ;;
                --rm) auto_remove=true; shift ;;
                --name) name="$2"; shift 2 ;;
                --network) network="$2"; shift 2 ;;
                --label) labels="$2"; shift 2 ;;
                --env)
                    case "$2" in
                        POSTGRES_DB=recipes_test) database="$2" ;;
                        POSTGRES_HOST_AUTH_METHOD=trust) auth="$2" ;;
                        *) exit 99 ;;
                    esac
                    shift 2 ;;
                *) exit 99 ;;
            esac
        done
        [[ "$name" == '${container}' && "$network" == none && "$labels" == fcookbook.recipe-tests=true &&
           -n "$database" && -n "$auth" && "$detached" == true && "$auto_remove" == true &&
           "$1" == postgres:17-alpine ]] || exit 99
        echo fixture-container-id
        ;;
    exec)
        [[ "$2" == '${container}' && "$3" == pg_isready && " $* " == *' -h 127.0.0.1 '* ]] || exit 99
        echo ready >> trace
        if [[ "$FAILURE" == readiness || ! -e probing ]]; then
            : > probing
            exit 1
        fi
        ;;
    stop)
        [[ "$2" == fixture-container-id && "$#" == 2 ]] || exit 99
        echo stop >> trace
        ;;
    *) exit 99 ;;
esac
`, { mode: 0o700 });
            writeFileSync(join(directory, 'node'), `#!/bin/bash
case "$*" in
    '--test tests/supabase-baseline/auth-profiles.integration.mjs')
        [[ "$BASELINE_TEST_CONTAINER" == '${container}' ]] || exit 99
        echo baseline >> trace
        if [[ "$FAILURE" == baseline ]]; then exit 22; fi
        ;;
    'tests/recipes-db/run.mjs --container ${container}')
        echo recipes >> trace
        if [[ "$FAILURE" == recipes ]]; then exit 23; fi
        ;;
    'tests/recipes-db/run-groups.mjs --container ${container}')
        echo groups >> trace
        if [[ "$FAILURE" == groups ]]; then exit 24; fi
        ;;
    'tests/recipes-db/run-images.mjs --container ${container}')
        echo images >> trace
        if [[ "$FAILURE" == images ]]; then exit 25; fi
        ;;
    'tests/recipes-db/run-publication.mjs --container ${container}')
        echo publication >> trace
        if [[ "$FAILURE" == publication ]]; then exit 26; fi
        ;;
    'tests/recipes-db/run-group-management.mjs --container ${container}')
        echo group-management >> trace
        if [[ "$FAILURE" == group-management ]]; then exit 27; fi
        ;;
    'tests/recipes-db/run-dish-types.mjs --container ${container}')
        echo dish-types >> trace
        if [[ "$FAILURE" == dish-types ]]; then exit 28; fi
        ;;
    'tests/recipes-db/run-recipe-schema.mjs --container ${container}')
        echo recipe-schema >> trace
        if [[ "$FAILURE" == recipe-schema ]]; then exit 29; fi
        ;;
    'tests/recipes-db/run-ingredient-count.mjs --container ${container}')
        echo ingredient-count >> trace
        if [[ "$FAILURE" == ingredient-count ]]; then exit 30; fi
        ;;
    'tests/recipes-db/run-recipe-defaults.mjs --container ${container}')
        echo recipe-defaults >> trace
        if [[ "$FAILURE" == recipe-defaults ]]; then exit 31; fi
        ;;
    'tests/recipes-db/run-recipe-page-read.mjs --container ${container}')
        echo recipe-page-read >> trace
        if [[ "$FAILURE" == recipe-page-read ]]; then exit 32; fi
        ;;
    'tests/recipes-db/run-reactions.mjs --container ${container}')
        echo reactions >> trace
        if [[ "$FAILURE" == reactions ]]; then exit 33; fi
        ;;
    'tests/recipes-db/run-group-colors.mjs --container ${container}')
        echo group-colors >> trace
        if [[ "$FAILURE" == group-colors ]]; then exit 34; fi
        ;;
    'tests/recipes-db/run-favorites.mjs --container ${container}')
        echo favorites >> trace
        if [[ "$FAILURE" == favorites ]]; then exit 35; fi
        ;;
    'tests/recipes-db/run-favourite-ghosts.mjs --container ${container}')
        echo favourite-ghosts >> trace
        if [[ "$FAILURE" == favourite-ghosts ]]; then exit 36; fi
        ;;
    *) exit 99 ;;
esac
`, { mode: 0o700 });
            writeFileSync(join(directory, 'sleep'), '#!/bin/bash\nexit 0\n', { mode: 0o700 });
            const result = shell(run!, directory, { PATH: `${directory}:${process.env.PATH}`, FAILURE: failure });
            expect(result.error).toBeUndefined();
            expect(result.status, result.stderr).toBe(status);
            const trace = readFileSync(join(directory, 'trace'), 'utf8').trim().split('\n');
            if (failure === 'readiness') {
                const probes = trace.filter(event => event === 'ready');
                expect(probes.length).toBeGreaterThan(1);
                expect(probes.length).toBeLessThanOrEqual(60);
                expect(trace.filter((event, index) => index === 0 || event !== trace[index - 1])).toEqual(events);
            } else expect(trace).toEqual(events);
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
        // Spawns the real bash runner with ~15 fixture processes: ~1.4 s isolated, >5 s under full-suite load.
    }, 30_000);
});

describe('CI entry workflow', () => {
    it('runs on every relevant PR-to-master event, integrated master pushes and manual dispatch without path filters', () => {
        expect(workflow('ci').on).toEqual({
            pull_request: { branches: ['master'], types: ['opened', 'synchronize', 'reopened', 'edited', 'ready_for_review'] },
            push: { branches: ['master'] }, workflow_dispatch: null
        });
    });

    it('verifies the exact PR head or the exact push/manual event SHA with an independent local reusable job', () => {
        const ci = workflow('ci');
        expect(ci.permissions).toEqual({ contents: 'read' });
        expect(Object.keys(ci.jobs ?? {}).sort()).toEqual(['pr-title', 'verify']);
        expect(ci.jobs?.verify).toEqual({
            name: 'Verify revision', permissions: { contents: 'read' },
            uses: './.github/workflows/verify.yml',
            with: { revision: "${{ github.event_name == 'pull_request' && github.event.pull_request.head.sha || github.sha }}" }
        });
        expect(workflow('verify').concurrency).toBeUndefined();
    });

    it('checks the current PR title through an env-only Node CLI on the pinned project Node', () => {
        const job = workflow('ci').jobs?.['pr-title'];
        expect(job).toMatchObject({
            if: "github.event_name == 'pull_request'", 'runs-on': 'ubuntu-24.04', 'timeout-minutes': 5,
            permissions: { contents: 'read' }
        });
        expect(job?.needs).toBeUndefined();
        expect(job?.secrets).toBeUndefined();
        expect(job?.steps).toEqual([
            { name: 'Checkout exact PR head', uses: checkout, with: { ref: '${{ github.event.pull_request.head.sha }}', 'persist-credentials': false } },
            { name: 'Setup Node', uses: setupNode, with: { 'node-version-file': '.nvmrc', 'package-manager-cache': false } },
            { name: 'Validate PR title', shell: 'bash', env: { PR_TITLE: '${{ github.event.pull_request.title }}' }, run: 'node scripts/validate-pr-title.mjs' }
        ]);
        const result = shell(job!.steps![2].run!, process.cwd(), { PR_TITLE: 'docs: $(exit 23); ::error::literal' });
        expect(result.error).toBeUndefined();
        expect(result.status, result.stderr).toBe(0);
        expect(result.stdout + result.stderr).not.toContain('::error::');
        const invalid = shell(job!.steps![2].run!, process.cwd(), { PR_TITLE: 'invalid\n::error::literal' });
        expect(invalid.status).toBe(1);
        expect(invalid.stdout + invalid.stderr).not.toContain('::error::');
    });

    it('cancels only superseded runs for the same PR without grouping different pushes or future release callers', () => {
        expect(workflow('ci').concurrency).toEqual({
            group: "${{ github.workflow }}-${{ github.event_name == 'pull_request' && format('pr-{0}', github.event.pull_request.number) || format('run-{0}', github.run_id) }}",
            'cancel-in-progress': "${{ github.event_name == 'pull_request' }}"
        });
    });

    it('allows only pinned official actions, read-only permissions and no privileged deployment inputs', () => {
        for (const file of ['ci', 'verify']) {
            const config = workflow(file);
            expectNoSecretContexts(config);
            expect(Object.keys(config.jobs ?? {}).length).toBeGreaterThan(0);
            expect(config.permissions).toEqual({ contents: 'read' });
            for (const job of Object.values(config.jobs ?? {})) {
                expect(job.permissions).toEqual({ contents: 'read' });
                expect(job.secrets).toBeUndefined();
                expect(job).not.toHaveProperty('environment');
                for (const step of job.steps ?? []) {
                    if (step.uses) expect([checkout, setupNode]).toContain(step.uses);
                    if (step.run) expect(step.run).not.toContain('${{');
                    expect(step['continue-on-error']).toBeUndefined();
                }
            }
        }
    });
});

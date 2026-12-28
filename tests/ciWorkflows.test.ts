// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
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
        expect(verify.on).toEqual({ workflow_call: { inputs: {
            revision: { description: expect.any(String), required: true, type: 'string' },
            code: { description: expect.any(String), required: false, type: 'boolean', default: true },
            database: { description: expect.any(String), required: false, type: 'boolean', default: true }
        } } });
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

describe('selectable verification jobs', () => {
    it('runs both jobs unless a caller explicitly opts out, so skipped jobs keep their check names', () => {
        // Job-level conditions report a skipped job under its usual name, which GitHub treats as passing.
        const jobs = workflow('verify').jobs;
        expect(jobs?.verify?.if).toBe('inputs.code');
        expect(jobs?.database?.if).toBe('inputs.database');
        expect(jobs?.database?.needs).toBe('verify');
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
        expect(database?.steps).toHaveLength(3);
        expect(database?.steps?.every(step => step.if === undefined && step.env === undefined)).toBe(true);
    });

    it('takes the suite list from the checked-out revision, not from the workflow definition', () => {
        // Issue #215, criterion 9: PR runs load verify.yml from the merge ref but check out the PR head.
        const run = steps('verify', 'database').find(step => step.id === 'verify-database')?.run ?? '';
        expect(run).toContain('node tests/recipes-db/run-all.mjs --container "$container"');
        expect(run).not.toMatch(/tests\/recipes-db\/run(?:-(?!all\.mjs)[\w-]+)?\.mjs|auth-profiles\.integration/);
    });

    it.each([
        { failure: 'none', status: 0, events: ['create', 'ready', 'ready', 'suites', 'stop'] },
        { failure: 'create', status: 21, events: ['create'] },
        { failure: 'readiness', status: 1, events: ['create', 'ready', 'stop'] },
        { failure: 'suites', status: 23, events: ['create', 'ready', 'ready', 'suites', 'stop'] }
    ])('runs the repository suite runner in an isolated container and cleans up after $failure', ({ failure, status, events }) => {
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
    'tests/recipes-db/run-all.mjs --container ${container}')
        echo suites >> trace
        if [[ "$FAILURE" == suites ]]; then exit 23; fi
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
        // Spawns the real bash runner with fixture processes: fast in isolation, slower under full-suite load.
    }, 30_000);
});

describe('CI entry workflow', () => {
    it('runs on revision-changing PR events, integrated master pushes and manual dispatch without workflow-level path filters', () => {
        // A title or body edit (`edited`) must not rerun or cancel verification (issue #215).
        expect(workflow('ci').on).toEqual({
            pull_request: { branches: ['master'], types: ['opened', 'synchronize', 'reopened', 'ready_for_review'] },
            push: { branches: ['master'] }, workflow_dispatch: null
        });
    });

    it('validates PR titles in a separate workflow that also runs on edits and cancels only its own superseded runs', () => {
        const title = workflow('pr-title') as Workflow & { name?: string };
        expect(title.name).toBe('PR title');
        expect(title.on).toEqual({
            pull_request: { branches: ['master'], types: ['opened', 'synchronize', 'reopened', 'edited', 'ready_for_review'] }
        });
        expect(title.permissions).toEqual({ contents: 'read' });
        expect(title.concurrency).toEqual({ group: '${{ github.workflow }}-pr-${{ github.event.pull_request.number }}', 'cancel-in-progress': true });
        expect(Object.keys(title.jobs ?? {})).toEqual(['pr-title']);
        expect(workflow('ci').jobs).not.toHaveProperty('pr-title');
    });

    it('verifies the exact PR head or the exact push/manual event SHA with an independent local reusable job', () => {
        const ci = workflow('ci');
        expect(ci.permissions).toEqual({ contents: 'read' });
        expect(Object.keys(ci.jobs ?? {}).sort()).toEqual(['changes', 'verify']);
        expect(ci.jobs?.verify).toEqual({
            name: 'Verify revision', permissions: { contents: 'read' },
            needs: 'changes',
            // Runs on pushes and manual runs, where change detection is skipped, and on PRs once detection succeeded.
            if: "${{ !cancelled() && (github.event_name != 'pull_request' || needs.changes.result == 'success') }}",
            uses: './.github/workflows/verify.yml',
            with: {
                revision: "${{ github.event_name == 'pull_request' && github.event.pull_request.head.sha || github.sha }}",
                // Only PRs may narrow verification; master pushes always verify everything, which staging and release rely on.
                code: "${{ github.event_name != 'pull_request' || needs.changes.outputs.code == 'true' }}",
                database: "${{ github.event_name != 'pull_request' || needs.changes.outputs.database == 'true' }}"
            }
        });
        expect(workflow('verify').concurrency).toBeUndefined();
    });

    it('checks the current PR title through an env-only Node CLI on the pinned project Node', () => {
        const job = workflow('pr-title').jobs?.['pr-title'] as Job & { name?: string } | undefined;
        expect(job).toMatchObject({
            name: 'Conventional PR title', 'runs-on': 'ubuntu-24.04', 'timeout-minutes': 5,
            permissions: { contents: 'read' }
        });
        expect(job?.if).toBeUndefined();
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
        for (const file of ['ci', 'verify', 'pr-title']) {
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

describe('PR change detection', () => {
    function git(cwd: string, ...args: string[]) {
        const result = spawnSync('git', args, { cwd, encoding: 'utf8', env: {
            PATH: process.env.PATH, HOME: cwd, GIT_CONFIG_NOSYSTEM: '1',
            GIT_AUTHOR_NAME: 'fixture', GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
            GIT_COMMITTER_NAME: 'fixture', GIT_COMMITTER_EMAIL: 'fixture@example.invalid'
        } });
        expect(result.status, result.stderr).toBe(0);
        return result.stdout.trim();
    }
    function write(root: string, file: string, content: string) {
        const target = join(root, file);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, content);
    }
    const baseFiles = ['README.md', 'src/main.tsx', 'supabase/migrations/1_base.sql', 'docs/guide.md'];

    function classify(change: (root: string) => void, { base, head }: { base?: string; head?: string } = {}) {
        const run = workflow('ci').jobs?.changes?.steps?.find(step => step.id === 'classify')?.run;
        expect(run, 'executable change detection exists').toBeTypeOf('string');
        const root = mkdtempSync(join(tmpdir(), 'ci-changes-'));
        try {
            git(root, 'init', '--quiet', '--initial-branch=master');
            for (const file of baseFiles) write(root, file, `${file}\n`);
            write(root, 'scripts/ci-changed-paths.mjs', existsSync('scripts/ci-changed-paths.mjs') ? readFileSync('scripts/ci-changed-paths.mjs', 'utf8') : '');
            git(root, 'add', '--all');
            git(root, 'commit', '--quiet', '-m', 'base');
            git(root, 'checkout', '--quiet', '-b', 'feature');
            change(root);
            git(root, 'add', '--all');
            git(root, 'commit', '--quiet', '--allow-empty', '-m', 'change');
            const headSha = git(root, 'rev-parse', 'HEAD');
            // master advances after the branch point: its files must not count as PR changes.
            git(root, 'checkout', '--quiet', 'master');
            write(root, 'supabase/migrations/2_master_only.sql', 'SELECT 2;\n');
            git(root, 'add', '--all');
            git(root, 'commit', '--quiet', '-m', 'master moves on');
            const advancedBase = git(root, 'rev-parse', 'HEAD');
            // Like refs/pull/N/merge: the job checks out a merge of the PR head into the advanced base.
            git(root, '-c', 'merge.directoryRenames=false', 'merge', '--quiet', '--no-ff', '--no-edit', headSha);
            const output = join(root, 'github-output');
            writeFileSync(output, '');
            const result = shell(run!, root, { BASE_SHA: base ?? advancedBase, HEAD_SHA: head ?? headSha, GITHUB_OUTPUT: output });
            expect(result.error).toBeUndefined();
            return { status: result.status, stderr: result.stderr, output: readFileSync(output, 'utf8') };
        } finally {
            rmSync(root, { recursive: true, force: true });
        }
    }

    it('runs a pinned, read-only, PR-only job that checks out the merge commit the workflow came from, with history and no credentials', () => {
        const job = workflow('ci').jobs?.changes as Job & { name?: string; outputs?: Record<string, string> } | undefined;
        expect(job).toMatchObject({
            name: 'Detect changed paths', if: "github.event_name == 'pull_request'", 'runs-on': 'ubuntu-24.04', 'timeout-minutes': 5,
            permissions: { contents: 'read' },
            outputs: { code: '${{ steps.classify.outputs.code }}', database: '${{ steps.classify.outputs.database }}' }
        });
        expect(job?.steps).toEqual([
            // github.sha is the PR merge commit, the revision this workflow definition was loaded from, so the
            // classifier script matches the workflow. The diff still compares PR base and PR head below.
            { name: 'Checkout PR merge commit with history', uses: checkout, with: {
                ref: '${{ github.sha }}', 'fetch-depth': 0, 'persist-credentials': false } },
            { name: 'Setup Node', uses: setupNode, with: { 'node-version-file': '.nvmrc', 'package-manager-cache': false } },
            { name: 'Classify changed paths', id: 'classify', shell: 'bash', env: {
                BASE_SHA: '${{ github.event.pull_request.base.sha }}', HEAD_SHA: '${{ github.event.pull_request.head.sha }}' },
            run: expect.any(String) }
        ]);
    });

    it.each([
        { scenario: 'application code only', files: ['src/components/Card.tsx'], code: true, database: false },
        { scenario: 'documentation only', files: ['docs/new.md', 'AGENTS.md', '.claude/skills/x/SKILL.md', 'nested/notes.md'], code: false, database: false },
        { scenario: 'documentation and code', files: ['docs/new.md', 'src/pages/Home.tsx'], code: true, database: false },
        { scenario: 'workflows only', files: ['.github/workflows/ci.yml'], code: true, database: true },
        { scenario: 'migrations', files: ['supabase/migrations/3_next.sql'], code: true, database: true },
        { scenario: 'database tests', files: ['tests/recipes-db/new.mjs'], code: true, database: true },
        { scenario: 'baseline tests', files: ['tests/supabase-baseline/new.mjs'], code: true, database: true },
        { scenario: 'services', files: ['src/services/recipes.ts'], code: true, database: true },
        { scenario: 'types', files: ['src/types/recipe.ts'], code: true, database: true },
        { scenario: 'scripts', files: ['scripts/tool.mjs'], code: true, database: true },
        { scenario: 'package manifest', files: ['package.json'], code: true, database: true },
        { scenario: 'lockfile', files: ['package-lock.json'], code: true, database: true },
        { scenario: 'Node version', files: ['.nvmrc'], code: true, database: true },
        { scenario: 'non-docs file under .github', files: ['.github/pull_request_template.txt'], code: true, database: false },
        { scenario: 'a file named like docs outside docs/', files: ['src/docs/helper.ts'], code: true, database: false }
    ])('classifies $scenario', ({ files, code, database }) => {
        const result = classify(root => files.forEach(file => write(root, file, `${file} changed\n`)));
        expect(result.status, result.stderr).toBe(0);
        expect(result.output).toBe(`code=${code}\ndatabase=${database}\n`);
    }, 30_000);

    it('counts both sides of a rename and deleted files', () => {
        const renamed = classify(root => git(root, 'mv', 'supabase/migrations/1_base.sql', 'docs/1_base.md'));
        expect(renamed.status, renamed.stderr).toBe(0);
        expect(renamed.output).toBe('code=true\ndatabase=true\n');
        const deleted = classify(root => git(root, 'rm', '--quiet', 'src/main.tsx'));
        expect(deleted.status, deleted.stderr).toBe(0);
        expect(deleted.output).toBe('code=true\ndatabase=false\n');
    }, 30_000);

    it('fails safe to full verification for an empty diff', () => {
        const result = classify(() => undefined);
        expect(result.status, result.stderr).toBe(0);
        expect(result.output).toBe('code=true\ndatabase=true\n');
    }, 30_000);

    it('fails the job without outputs when a revision is unknown', () => {
        const result = classify(root => write(root, 'docs/x.md', 'x\n'), { base: 'f'.repeat(40) });
        expect(result.status).not.toBe(0);
        expect(result.output).toBe('');
    }, 30_000);
});

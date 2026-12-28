// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';

const revision = 'a'.repeat(40);
const stageUser = 'postgres.ysncsphnwaizkeilvcvp';
const host = 'aws-0-eu-west-1.pooler.supabase.com';
const dummyPassword = 'sample%3Apassword';
const target = `postgresql://${stageUser}:${dummyPassword}@${host}:5432/postgres`;
const script = resolve('scripts/deploy-staging-migrations.mjs');
const migrations = [
    { name: '20261204000000_profiles.sql', sql: 'SELECT 1;\n', sha256: 'b4e0497804e46e0a0b0b8c31975b062152d551bac49c3c2e80932567b4085dcd' },
    { name: '20261204000100_recipes.sql', sql: 'SELECT 2;\n', sha256: 'a41109d24069b4822ddc5f367b25d484dc7e839bff338ce7a3e5da641caacda0' }
];

function runDelivery({ url = target, fail = '', sha = revision, files = migrations, release = false, preview = '', verification = 'Remote database is up to date.' } = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'stage-migrations-'));
    try {
        const migrationDir = join(dir, release ? 'release' : '', 'supabase', 'migrations');
        mkdirSync(migrationDir, { recursive: true });
        for (const item of [...files].reverse()) writeFileSync(join(migrationDir, item.name), item.sql);
        writeFileSync(join(dir, 'npx'), `#!/bin/bash
[[ -z "${'$'}{STAGING_DB_URL+x}" ]] || exit 99
printf '%s\\n' "$@" >> commands
printf '%s\\n' --- >> commands
printf '%s\\n' "$@" 'sample:password' >&2
printf '%s\\n' "$@" 'sample:password'
case " $* " in
    *' --dry-run '*)
        [[ '${fail}' != preview ]] || exit 18
        if [[ -f pushed ]]; then printf '%s\n' '${verification}'; else printf '%s\n' '${preview}'; fi ;;
    *' --yes --skip-vault '*) : > pushed; [[ '${fail}' != push ]] || exit 19 ;;
esac
`, { mode: 0o700 });
        const output = join(dir, 'outputs');
        const result = spawnSync(process.execPath, [script, ...(release ? ['release'] : [])], {
            cwd: dir,
            // GITHUB_SHA is the default-branch tip under workflow_run, not the verified revision (issue #215).
            env: { PATH: `${dir}:${process.env.PATH}`, STAGING_DB_URL: url, GITHUB_SHA: 'f'.repeat(40), STAGING_REVISION: sha, RELEASE_REVISION: sha, GITHUB_OUTPUT: output },
            encoding: 'utf8',
            timeout: 5000
        });
        const trace = join(dir, 'commands');
        return {
            ...result, evidence: existsSync(output) ? readFileSync(output, 'utf8').trim() : '',
            calls: existsSync(trace) ? readFileSync(trace, 'utf8').trimEnd().split('\n---').filter(Boolean).map(call => call.trim().split('\n')) : []
        };
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
}

describe('staging migration delivery', () => {
    it.each([0, 19])('gates the staging manifest upload when delivery exits %i', exitCode => {
        const path = '.github/workflows/staging-migrations.yml';
        const document = parseDocument(readFileSync(path, 'utf8'));
        expect(document.errors).toEqual([]);
        const steps = document.toJS().jobs.deploy.steps;
        const deliveryIndex = steps.findIndex((step: { name?: string }) => step.name === 'Apply staging migrations');
        expect(deliveryIndex).toBeGreaterThan(-1);
        const delivery = steps[deliveryIndex];
        const upload = steps[deliveryIndex + 1];
        expect(upload).toMatchObject({
            uses: 'actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9',
            with: {
                name: 'fcookbook-staging-migration-manifest',
                path: '${{ runner.temp }}/staging-migration-manifest.json',
                'if-no-files-found': 'error',
                'retention-days': 14
            }
        });
        expect(upload.if).toBeUndefined();
        expect(upload.env).toBeUndefined();
        expect(delivery.shell).toBe('bash');
        expect(delivery['continue-on-error']).toBeUndefined();

        const directory = mkdtempSync(join(tmpdir(), 'stage-manifest-'));
        try {
            const manifest = { revision, migrations: migrations.map(({ name, sha256 }) => ({ name, sha256 })) };
            const output = JSON.stringify(manifest);
            writeFileSync(join(directory, 'node'), `#!/bin/bash
[[ "$#" == 1 && "$1" == scripts/deploy-staging-migrations.mjs ]] || exit 99
if [[ "${exitCode}" == 0 ]]; then printf '%s\\n' '${output}'; fi
exit ${exitCode}
`, { mode: 0o700 });
            const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', delivery.run], {
                cwd: directory,
                env: { PATH: `${directory}:${process.env.PATH}`, RUNNER_TEMP: directory },
                encoding: 'utf8',
                timeout: 5000
            });
            expect(result.error).toBeUndefined();
            expect(result.status, result.stderr).toBe(exitCode);
            if (exitCode === 0) {
                expect(result.stdout.trim()).toBe(output);
                expect(JSON.parse(readFileSync(join(directory, 'staging-migration-manifest.json'), 'utf8'))).toEqual(manifest);
            }
        } finally {
            rmSync(directory, { recursive: true, force: true });
        }
    });

    it('deploys only the exact revision of a successful master CI push, or a freshly verified manual run, with one secret step', () => {
        const path = '.github/workflows/staging-migrations.yml';
        const parsed = parseDocument(existsSync(path) ? readFileSync(path, 'utf8') : '');
        expect(parsed.errors).toEqual([]);
        const verify = parseDocument(readFileSync('.github/workflows/verify.yml', 'utf8'));
        const setupNode = verify.getIn(['jobs', 'verify', 'steps', 2, 'uses']);
        expect(setupNode).toMatch(/^actions\/setup-node@[a-f0-9]{40}$/);
        const actual = parsed.toJS();
        const verifiedRevision = '${{ github.event.workflow_run.head_sha || github.sha }}';
        expect(actual, 'staging migration workflow exists').toMatchObject({
            name: 'Staging migrations',
            on: { workflow_run: { workflows: ['CI'], types: ['completed'], branches: ['master'] }, workflow_dispatch: null },
            permissions: { contents: 'read' },
            concurrency: { 'cancel-in-progress': false },
            jobs: {
                verify: {
                    uses: './.github/workflows/verify.yml',
                    with: { revision: '${{ github.sha }}' }
                },
                deploy: {
                    needs: 'verify',
                    steps: [
                        { uses: 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
                            with: { ref: verifiedRevision, 'persist-credentials': false } },
                        { uses: setupNode, with: { 'node-version-file': '.nvmrc' } },
                        { run: 'npx --yes supabase@3.5.0 --version' },
                        { run: expect.stringContaining('node scripts/deploy-staging-migrations.mjs'),
                            env: { STAGING_DB_URL: '${{ secrets.STAGING_DB_URL }}', STAGING_REVISION: verifiedRevision } },
                        { name: 'Retain the staging migration manifest' }
                    ]
                }
            }
        });
        expect(actual.jobs.verify.with).toEqual({ revision: '${{ github.sha }}' });
        expect(Object.keys(actual.on)).toEqual(['workflow_run', 'workflow_dispatch']);
        expect(JSON.stringify(actual).match(/secrets\.[A-Z_]+/g)).toEqual(['secrets.STAGING_DB_URL']);
        expect(actual.jobs.deploy.steps.slice(0, 3).every((step: {env?: unknown}) => step.env === undefined)).toBe(true);
        expect(actual.jobs.deploy['continue-on-error']).toBeUndefined();
    });

    it('previews then applies staging migrations and reports the checked-out manifest without child output', () => {
        const result = runDelivery();
        expect(result.error).toBeUndefined();
        const prefix = ['--offline', '--yes', 'supabase@3.5.0', 'db', 'push', `--remote=${target}?sslmode=require`];
        expect(result.calls).toEqual([
            [...prefix, '--dry-run', '--skip-vault', '--agent', 'no'],
            [...prefix, '--yes', '--skip-vault', '--agent', 'no']
        ]);
        expect(result.status).toBe(0);
        const record = result.stdout.trim().split('\n').map(line => {
            try { return JSON.parse(line); } catch { return null; }
        }).find(Boolean);
        expect(record).toEqual({ revision, migrations: migrations.map(({ name, sha256 }) => ({ name, sha256 })) });
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\//);
    });

    it.each([
        '', 'not-a-url', target.replace('postgresql:', 'https:'), target.replace(stageUser, 'postgres.yzjuwjcurtxiqhfdmfsk'),
        target.replace(host, `${host}.invalid`), target.replace(':5432', ':6543'), target.replace(/postgres$/, 'other'),
        target.replace(dummyPassword, ''), `${target}?sslmode=disable`, `${target}?sslmode=require&sslmode=require`,
        `${target}?host=invalid`, `${target}#ignored`
    ])('rejects an invalid staging target before invoking the CLI (%s)', url => {
        const result = runDelivery({ url });
        expect(result.calls).toEqual([]);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Invalid staging database URL');
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\//);
    });

    it('rejects missing deployment provenance before connecting', () => {
        const result = runDelivery({ sha: '' });
        expect(result.calls).toEqual([]);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Invalid staging revision');
    });

    it.each([
        { name: 'empty set', files: [] },
        { name: 'duplicate version', files: [migrations[0], { ...migrations[1], name: '20261204000000_duplicate.sql' }] }
    ])('rejects a migration manifest with $name before connecting', ({ files }) => {
        const result = runDelivery({ files });
        expect(result.calls).toEqual([]);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Invalid staging migration manifest');
    });

    it.each([{ fail: 'preview', exitCode: 18, calls: 1 }, { fail: 'push', exitCode: 19, calls: 2 }])(
        'stops on $fail failure, reports the exit status and suppresses raw CLI output',
        ({ fail, exitCode, calls }) => {
            const result = runDelivery({ fail, url: `${target}?sslmode=require` });
            expect(result.calls).toHaveLength(calls);
            expect(result.status).toBe(1);
            expect(result.stderr).toContain(`Staging migration ${fail} failed (exit ${exitCode}).`);
            expect(result.stdout).not.toContain(revision);
            expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\//);
        }
    );
});

describe('staging for a selected release', () => {
    const pending = 'Would push these migrations:\n' + migrations.map(item => ' • ' + item.name).join('\n');
    const prefix = ['--offline', '--yes', 'supabase@3.5.0', 'db', 'push', '--remote=' + target + '?sslmode=require'];
    const suffix = ['--skip-vault', '--agent', 'no', '--workdir', 'release'];

    it('uses the exact release files and records same-run evidence only after checking staging history', () => {
        const result = runDelivery({ release: true, preview: pending });
        expect(result.status, result.stderr).toBe(0);
        expect(result.calls).toEqual([[...prefix, '--dry-run', ...suffix], [...prefix, '--yes', ...suffix], [...prefix, '--dry-run', ...suffix]]);
        expect(JSON.parse(result.evidence.replace(/^evidence=/, ''))).toEqual({ revision, migrations: migrations.map(({ name, sha256 }) => ({ name, sha256 })) });
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\//);
    });

    it('records evidence without rewriting an already-current staging database', () => {
        const result = runDelivery({ release: true, preview: 'Remote database is up to date.' });
        expect(result.status, result.stderr).toBe(0);
        expect(result.calls).toEqual([[...prefix, '--dry-run', ...suffix]]);
        expect(result.evidence).toContain(revision);
    });

    it.each([
        { input: { fail: 'preview' }, calls: 1 },
        { input: { preview: pending.replace(migrations[0].name, '20261204000000_other.sql') }, calls: 1 },
        { input: { fail: 'push' }, calls: 2 },
        { input: { verification: pending }, calls: 3 }
    ])('never records staging evidence on a divergent history or failed application', ({ input, calls }) => {
        const result = runDelivery({ release: true, preview: pending, ...input });
        expect(result.status).toBe(1);
        expect(result.calls).toHaveLength(calls);
        expect(result.evidence).toBe('');
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\//);
    });
});

// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';

const repo = 'GoldenTRF/FCookBook';
const releaseRevision = 'a'.repeat(40);
const stagingRevision = 'b'.repeat(40);
const stagingRunId = '47891517208';
const target = 'postgresql://postgres.yzjuwjcurtxiqhfdmfsk:sample%3Apassword@aws-0-eu-west-1.pooler.supabase.com:5432/postgres';
const script = resolve('scripts/preview-production-migrations.mjs');
const migration = { name: '20261204000000_profiles.sql', sha256: 'b4e0497804e46e0a0b0b8c31975b062152d551bac49c3c2e80932567b4085dcd' };
const manifest = { revision: stagingRevision, migrations: [migration] };
const run = { id: Number(stagingRunId), workflow_id: 444152133, status: 'completed', conclusion: 'success',
    event: 'push', head_branch: 'master', head_sha: stagingRevision, head_repository: { full_name: repo }, repository: { full_name: repo } };

type RunOptions = {
    mode?: 'evidence' | 'preview';
    runId?: string;
    runData?: typeof run;
    artifact?: typeof manifest;
    evidence?: string;
    url?: string;
    failure?: boolean;
    cliOutput?: string;
};

function invoke({ mode = 'evidence', runId = stagingRunId, runData = run, artifact = manifest,
    evidence = JSON.stringify({ ...manifest, releaseRevision, stagingRunId }), url = target, failure = false,
    cliOutput = '' }: RunOptions = {}) {
    const directory = mkdtempSync(join(tmpdir(), 'prod-migrations-'));
    try {
        const release = join(directory, 'release', 'supabase', 'migrations');
        mkdirSync(release, { recursive: true });
        writeFileSync(join(release, migration.name), 'SELECT 1;\n');
        writeFileSync(join(directory, 'run.json'), JSON.stringify(runData));
        writeFileSync(join(directory, 'artifact.json'), JSON.stringify(artifact));
        writeFileSync(join(directory, 'cli-output'), cliOutput);
        writeFileSync(join(directory, 'gh'), [
            '#!/bin/bash',
            '[[ -z "${PRODUCTION_DB_URL+x}" ]] || exit 99',
            'printf "%s\\n" "$*" >> gh-trace',
            'if [[ "$1" == api ]]; then cat run.json; exit; fi',
            '[[ "$1 $2" == "run download" ]] || exit 99',
            'while [[ "$1" != --dir && "$#" != 0 ]]; do shift; done',
            '[[ "$#" != 0 ]] || exit 99',
            'cp artifact.json "$2/staging-migration-manifest.json"'
        ].join('\n'), { mode: 0o700 });
        writeFileSync(join(directory, 'npx'), [
            '#!/bin/bash',
            '[[ -z "${PRODUCTION_DB_URL+x}" && -z "${GH_TOKEN+x}" ]] || exit 99',
            'printf "%s\\n" "$@" > npx-trace',
            'printf "%s\\n" "$@" sample:password >&2',
            'printf "%s\\n" "$@" sample:password',
            'cat cli-output',
            failure ? 'exit 18' : 'exit 0'
        ].join('\n'), { mode: 0o700 });
        const result = spawnSync(process.execPath, [script, mode], {
            cwd: directory,
            env: { PATH: directory + ':' + process.env.PATH, GH_TOKEN: mode === 'evidence' ? 'fixture-token' : undefined,
                GITHUB_REPOSITORY: repo, STAGING_RUN_ID: runId, RELEASE_REVISION: releaseRevision,
                GITHUB_OUTPUT: join(directory, 'outputs'), PRODUCTION_DB_URL: mode === 'preview' ? url : undefined,
                STAGING_EVIDENCE: evidence },
            encoding: 'utf8', timeout: 5000
        });
        const read = (file: string) => existsSync(join(directory, file)) ? readFileSync(join(directory, file), 'utf8').trim() : '';
        return { ...result, github: read('gh-trace'), npx: read('npx-trace'), output: read('outputs') };
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}

describe('production migration preview', () => {
    it('requires a manual master run, verifies the exact release and scopes credentials to preview', () => {
        const path = '.github/workflows/production-migrations.yml';
        const document = parseDocument(existsSync(path) ? readFileSync(path, 'utf8') : '');
        expect(document.errors).toEqual([]);
        const workflow = document.toJS();
        expect(workflow, 'production migration workflow exists').toMatchObject({
            on: { workflow_dispatch: { inputs: { tag: { required: true }, staging_run_id: { required: true } } } },
            concurrency: { group: 'fcookbook-production', 'cancel-in-progress': false },
            jobs: {
                select: { if: "vars.PRODUCTION_MIGRATIONS_ENABLED == 'true' && github.ref == 'refs/heads/master'" },
                verify: { needs: 'select', uses: './.github/workflows/verify.yml', with: { revision: '${{ needs.select.outputs.revision }}' } },
                preview: { needs: ['select', 'verify'] }
            }
        });
        expect(Object.keys(workflow.on)).toEqual(['workflow_dispatch']);
        const steps: { id?: string; run?: string; with?: Record<string, unknown>; env?: Record<string, string> }[] = workflow.jobs.preview.steps;
        expect(steps).toContainEqual(expect.objectContaining({ with: { ref: '${{ github.sha }}', 'persist-credentials': false } }));
        expect(steps).toContainEqual(expect.objectContaining({ with: { ref: '${{ needs.select.outputs.revision }}', path: 'release', 'persist-credentials': false } }));
        const evidence = steps.findIndex(step => step.run === 'node scripts/preview-production-migrations.mjs evidence');
        const cache = steps.findIndex(step => step.run === 'npx --yes supabase@3.5.0 --version');
        const preview = steps.findIndex(step => step.run === 'node scripts/preview-production-migrations.mjs preview');
        expect(evidence).toBeGreaterThan(-1);
        expect(cache).toBeGreaterThan(evidence);
        expect(preview).toBeGreaterThan(cache);
        expect(steps.filter(step => step.env?.PRODUCTION_DB_URL)).toEqual([steps[preview]]);
        expect(steps[preview].env?.PRODUCTION_DB_URL).toBe('${{ secrets.PRODUCTION_DB_URL }}');
        expect(steps[preview].env?.GH_TOKEN).toBeUndefined();
    });

    it('records successful staging evidence even if its commit differs from the release', () => {
        const result = invoke();
        expect(result.status, result.stderr).toBe(0);
        expect(result.github).toContain('api repos/' + repo + '/actions/runs/' + stagingRunId);
        expect(result.github).toContain('run download ' + stagingRunId + ' --repo ' + repo + ' --name fcookbook-staging-migration-manifest');
        expect(result.npx).toBe('');
        expect(JSON.parse(result.output.replace(/^evidence=/, ''))).toEqual({ ...manifest, releaseRevision, stagingRunId });
    });

    it.each([
        { ...run, conclusion: 'failure' }, { ...run, workflow_id: 99 }, { ...run, head_branch: 'feature' },
        { ...run, event: 'pull_request' }, { ...run, head_repository: { full_name: 'fork/FCookBook' } },
        { ...run, repository: { full_name: 'fork/FCookBook' } }
    ])('rejects unsuitable staging run metadata before downloading evidence', runData => {
        const result = invoke({ runData });
        expect(result.status).toBe(1);
        expect(result.github).not.toContain('download');
        expect(result.output).toBe('');
        expect(result.npx).toBe('');
    });

    it.each([{ ...manifest, revision: 'c'.repeat(40) }, { ...manifest, migrations: [{ ...migration, sha256: 'd'.repeat(64) }] }])(
        'rejects mismatched staging evidence before opening a database connection', artifact => {
            const result = invoke({ artifact });
            expect(result.status).toBe(1);
            expect(result.github).toContain('download');
            expect(result.output).toBe('');
            expect(result.npx).toBe('');
        }
    );

    it('makes one TLS dry-run command for the selected production database and conceals the CLI output', () => {
        const result = invoke({ mode: 'preview' });
        expect(result.status, result.stderr).toBe(0);
        expect(result.github).toBe('');
        expect(result.npx.split('\n')).toEqual(['--offline', '--yes', 'supabase@3.5.0', 'db', 'push',
            '--remote=' + target + '?sslmode=require', '--dry-run', '--skip-vault', '--agent', 'no', '--workdir', 'release']);
        expect(result.stdout).toContain('Production migration dry-run succeeded.');
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\//);
    });

    it.each([{ evidence: '' }, { url: target.replace('yzjuwjcurtxiqhfdmfsk', 'ysncsphnwaizkeilvcvp') },
        { url: target + '?sslmode=disable' }])('rejects invalid preview inputs before invoking the CLI %j', input => {
        const result = invoke({ ...input, mode: 'preview' });
        expect(result.status).toBe(1);
        expect(result.npx).toBe('');
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\//);
    });

    it('fails the preview if the CLI fails, without leaking connection details', () => {
        const result = invoke({ mode: 'preview', failure: true });
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Production migration dry-run failed (exit 18).');
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\//);
    });

    it('distinguishes a missing repository secret without a CLI call', () => {
        const result = invoke({ mode: 'preview', url: '' });
        expect(result.status).toBe(1);
        expect(result.npx).toBe('');
        expect(result.stderr).toContain('Missing repository secret PRODUCTION_DB_URL.');
    });

    it.each([
        { cliOutput: 'Remote database is up to date.\n', expected: 'No production migrations are pending.' },
        { cliOutput: 'Would push migration ' + migration.name + '...\n', expected: 'Pending production migration: ' + migration.name },
        { cliOutput: 'Would push migration 20261204000000_unknown.sql...\n', expected: 'Pending production migrations could not be determined from CLI output.' }
    ])('reports the recognized production plan without echoing the CLI output', ({ cliOutput, expected }) => {
        const result = invoke({ mode: 'preview', cliOutput });
        expect(result.status).toBe(0);
        expect(result.stdout).toContain(expected);
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\/|20261204000000_unknown/);
    });
});

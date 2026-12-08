// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const repo = 'GoldenTRF/FCookBook';
const releaseRevision = 'a'.repeat(40);
const stagingRevision = 'b'.repeat(40);
const target = 'postgresql://postgres.yzjuwjcurtxiqhfdmfsk:sample%3Apassword@aws-0-eu-west-1.pooler.supabase.com:5432/postgres';
const script = resolve('scripts/deploy-production-migrations.mjs');
const migration = { name: '20261204000000_profiles.sql', sha256: 'b4e0497804e46e0a0b0b8c31975b062152d551bac49c3c2e80932567b4085dcd' };
const manifest = { revision: stagingRevision, migrations: [migration] };
type RunOptions = {
    evidence?: string;
    url?: string;
    failure?: boolean;
    cliOutput?: string;
    verifyOutput?: string;
    pushFailure?: boolean;
    stale?: boolean;
    automatic?: boolean;
    retainedArtifact?: boolean;
};

function invoke({ evidence, url = target, failure = false, cliOutput = '',
    verifyOutput = 'Remote database is up to date.\n', pushFailure = false, stale = false, automatic = true,
    retainedArtifact = false }: RunOptions) {
    const directory = mkdtempSync(join(tmpdir(), 'prod-migrations-'));
    try {
        const release = join(directory, 'release', 'supabase', 'migrations');
        mkdirSync(release, { recursive: true });
        writeFileSync(join(release, migration.name), 'SELECT 1;\n');
        writeFileSync(join(directory, 'cli-output'), cliOutput);
        writeFileSync(join(directory, 'verify-output'), verifyOutput);
        writeFileSync(join(directory, 'github-api.mjs'), `
import { appendFileSync } from 'node:fs';
const release = { tag_name: 'v0.2.3', draft: false, prerelease: false, published_at: '2026-12-08', assets: ${JSON.stringify(retainedArtifact ? [{ name: 'fcookbook-v0.2.3.artifact.json' }] : [])} };
globalThis.fetch = async value => {
    const { pathname, hostname } = new URL(value);
    if (hostname !== 'api.github.com') throw new Error('Unexpected GitHub host');
    appendFileSync('timeline', 'github:' + pathname + '\\n');
    if (pathname.endsWith('/releases/tags/v0.2.3')) return Response.json(release);
    if (pathname.endsWith('/git/ref/tags/v0.2.3')) return Response.json({ object: { type: 'commit', sha: '${releaseRevision}' } });
    if (pathname.endsWith('/releases')) return Response.json(${stale ? "[release, { ...release, tag_name: 'v0.2.4' }]" : '[release]'});
    throw new Error('Unexpected GitHub API path');
};
`);
        writeFileSync(join(directory, 'npx'), [
            '#!/bin/bash',
            '[[ -z "${PRODUCTION_DB_URL+x}" && -z "${GH_TOKEN+x}" ]] || exit 99',
            'printf "%s\\n" "$@" --- >> npx-trace',
            'printf "%s\\n" "$@" sample:password >&2',
            'printf "%s\\n" "$@" sample:password',
            'if [[ " $* " == *" --dry-run "* ]]; then',
            '  if [[ -f pushed ]]; then printf "verify\\n" >> timeline; printf "%s\\n" "$(<verify-output)"; else',
            '    printf "preview\\n" >> timeline; printf "%s\\n" "$(<cli-output)"; fi',
            "else",
            '  printf "push\\n" >> timeline; : > pushed',
            pushFailure ? '  exit 19' : '  true',
            'fi',
            failure ? 'exit 18' : 'exit 0'
        ].join('\n'), { mode: 0o700 });
        const result = spawnSync(process.execPath, ['--import', join(directory, 'github-api.mjs'), script], {
            cwd: directory,
            env: { PATH: directory + ':' + process.env.PATH, GH_TOKEN: 'fixture-token',
                GITHUB_REPOSITORY: repo, RELEASE_REVISION: releaseRevision, RELEASE_TAG: 'v0.2.3',
                AUTOMATIC_DEPLOY: automatic ? 'true' : 'false', PRODUCTION_DB_URL: url, STAGING_EVIDENCE: evidence },
            encoding: 'utf8', timeout: 5000
        });
        const read = (file: string) => existsSync(join(directory, file)) ? readFileSync(join(directory, file), 'utf8').trim() : '';
        const calls = read('npx-trace').split('\n---').filter(Boolean).map(call => call.trim().split('\n'));
        return { ...result, calls, timeline: read('timeline') };
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}

describe('production release migrations', () => {
    const evidence = JSON.stringify({ revision: releaseRevision, migrations: [migration] });
    const pending = 'Would push these migrations:\n • ' + migration.name + '\n';
    const prefix = ['--offline', '--yes', 'supabase@3.5.0', 'db', 'push', '--remote=' + target + '?sslmode=require'];
    const suffix = ['--skip-vault', '--agent', 'no', '--workdir', 'release'];

    it('previews, reselects the stable release, applies and verifies only the exact staged files', () => {
        const result = invoke({ evidence, cliOutput: pending });
        expect(result.status, result.stderr).toBe(0);
        expect(result.calls).toEqual([[...prefix, '--dry-run', ...suffix], [...prefix, '--yes', ...suffix], [...prefix, '--dry-run', ...suffix]]);
        expect(result.timeline.split('\n')).toEqual(['preview', 'github:/repos/GoldenTRF/FCookBook/releases/tags/v0.2.3',
            'github:/repos/GoldenTRF/FCookBook/git/ref/tags/v0.2.3', 'github:/repos/GoldenTRF/FCookBook/releases', 'push', 'verify']);
        expect(result.stdout).toContain('Verified 1 staged migration file(s) for release ' + releaseRevision + '.');
        expect(result.stdout).toContain('Pending production migration: ' + migration.name);
        expect(result.stdout).toContain('Production migration history is up to date.');
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\/|fixture-token/);
    });

    it('makes no database write when a retry finds production already current', () => {
        const result = invoke({ evidence, cliOutput: 'Remote database is up to date.\n' });
        expect(result.status, result.stderr).toBe(0);
        expect(result.calls).toEqual([[...prefix, '--dry-run', ...suffix]]);
        expect(result.stdout).toContain('No production migrations are pending.');
    });

    it('stops manual retries before a production write when there is no retained original frontend artifact', () => {
        const result = invoke({ evidence, cliOutput: pending, automatic: false });
        expect(result.status, result.stderr).toBe(1);
        expect(result.calls).not.toContainEqual([...prefix, '--yes', ...suffix]);
        expect(result.stderr).toContain('The original artifact is missing; rerun the original automatic release workflow.');
    });

    it('allows a manual retry with the retained original frontend artifact', () => {
        const result = invoke({ evidence, cliOutput: pending, automatic: false, retainedArtifact: true });
        expect(result.status, result.stderr).toBe(0);
        expect(result.calls).toContainEqual([...prefix, '--yes', ...suffix]);
    });

    it.each([
        { input: { evidence: '' }, error: 'Invalid staging migration evidence.' },
        { input: { url: '' }, error: 'Missing repository secret PRODUCTION_DB_URL.' },
        { input: { url: target + '?sslmode=disable' }, error: 'Invalid production database URL.' },
        { input: { evidence: JSON.stringify(manifest) }, error: 'Staging migration evidence does not match this release.' },
        { input: { evidence: JSON.stringify({ revision: releaseRevision, migrations: [{ ...migration, sha256: 'f'.repeat(64) }] }) }, error: 'Staging migration evidence does not match the released migration files.' },
        { input: { url: target.replace('yzjuwjcurtxiqhfdmfsk', 'ysncsphnwaizkeilvcvp') }, error: 'Invalid production database URL.' }
    ])('rejects strong provenance and target violations before the first CLI call', ({ input, error }) => {
        const result = invoke({ evidence, ...input });
        expect(result.status).toBe(1);
        expect(result.calls).toEqual([]);
        expect(result.stderr).toContain(error);
    });

    it.each([
        { input: { failure: true }, calls: 1, error: 'Production migration dry-run failed (exit 18).' },
        { input: { cliOutput: pending.replace(migration.name, '20261204000000_unknown.sql') }, calls: 1, error: 'Unrecognized production migration plan.' },
        { input: { cliOutput: 'Skipping migrations because it is disabled\nRemote database is up to date.\n' }, calls: 1, error: 'Unrecognized production migration plan.' },
        { input: { stale: true }, calls: 1, error: 'Unable to confirm that the selected release is still current.' },
        { input: { pushFailure: true }, calls: 2, error: 'Production migration push failed (exit 19).' },
        { input: { verifyOutput: pending }, calls: 3, error: 'Production still has pending migrations after the push.' }
    ])('stops after $calls CLI calls when $error', ({ input, calls, error }) => {
        const result = invoke({ evidence, cliOutput: pending, ...input });
        expect(result.status).toBe(1);
        expect(result.calls).toHaveLength(calls);
        expect(result.stderr).toContain(error);
        expect(result.stdout + result.stderr).not.toMatch(/sample(?:%3A|:)password|postgresql:\/\/|fixture-token|unknown\.sql/);
    });
});

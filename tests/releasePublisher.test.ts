// @vitest-environment node
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseDocument } from 'yaml';
import { afterEach, describe, expect, it } from 'vitest';

const revision = 'a'.repeat(40);
const repository = 'fixture-owner/fixture-cookbook';
const directories: string[] = [];

interface Publication { released: boolean; tag?: string; revision?: string }
interface PublishOptions { repository: string; revision: string; token: string; directory?: string; fetcher: typeof fetch }
interface Publisher {
    publishRelease(options: PublishOptions): Promise<Publication>;
    selectReleaseRevision(options: PublishOptions): Promise<{ revision: string }>;
}
type Body = Record<string, unknown>;
interface Call { method: string; path: string; body?: Body }

async function publisher(): Promise<Publisher> {
    return await import(resolve('scripts/release-publish.mjs')) as Publisher;
}
function fixture() {
    const directory = mkdtempSync(join(tmpdir(), 'release-publisher-'));
    directories.push(directory);
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: 'f-cookbook', version: '0.1.0' }));
    writeFileSync(join(directory, 'package-lock.json'), JSON.stringify({ version: '0.1.0', packages: { '': { version: '0.1.0' } } }));
    writeFileSync(join(directory, '.release-please-manifest.json'), JSON.stringify({ '.': '0.1.0' }));
    writeFileSync(join(directory, 'CHANGELOG.md'), '# Changelog\n\n## 0.1.0 (2026-12-04)\n\n### Features\n\n* Add authentication\n');
    return directory;
}
function api(handler: (call: Call) => unknown) {
    const calls: Call[] = [];
    const fetcher: typeof fetch = async (input, init) => {
        const url = new URL(String(input));
        expect(url.origin).toBe('https://api.github.com');
        expect(url.pathname.startsWith(`/repos/${repository}/`)).toBe(true);
        expect(new Headers(init?.headers).get('Authorization')).toBe('Bearer fixture-token');
        const call: Call = { method: init?.method ?? 'GET', path: url.pathname.slice(`/repos/${repository}`.length) + url.search };
        if (init?.body) call.body = JSON.parse(String(init.body)) as Body;
        calls.push(call);
        const result = handler(call);
        return new Response(JSON.stringify(result), { status: result === null ? 404 : 200, headers: { 'Content-Type': 'application/json' } });
    };
    return { fetcher, calls };
}
function candidate() {
    return { number: 7, merged: true, merged_at: '2026-12-04T10:00:00Z', state: 'closed', draft: false,
        title: 'chore(master): release 0.1.0', merge_commit_sha: revision,
        user: { login: 'github-actions[bot]', type: 'Bot' },
        base: { ref: 'master', repo: { full_name: repository } },
        head: { sha: 'b'.repeat(40), ref: 'release-please--branches--master--components--f-cookbook', repo: { full_name: repository } },
        labels: [{ name: 'autorelease: pending' }]
    };
}
function successfulRun() {
    return { id: 50, run_attempt: 1, status: 'completed', conclusion: 'success', event: 'pull_request', head_sha: 'b'.repeat(40),
        path: '.github/workflows/ci.yml', pull_requests: [{ number: 7 }], head_repository: { full_name: repository } };
}
function releaseApi(override?: (call: Call) => unknown) {
    let tag: unknown = null;
    let release: unknown = null;
    return api(call => {
        const custom = override?.(call);
        if (custom !== undefined) return custom;
        if (call.path === '/git/ref/heads/master') return { object: { type: 'commit', sha: revision } };
        if (call.path.startsWith('/issues?')) return [{ number: 7, pull_request: {} }];
        if (call.path === '/pulls/7') return candidate();
        if (call.path === `/compare/${revision}...master`) return { status: 'identical', base_commit: { sha: revision } };
        if (call.path.startsWith('/actions/workflows/ci.yml/runs?')) return { workflow_runs: [successfulRun()] };
        if (call.path === '/git/ref/tags/v0.1.0') return tag;
        if (call.path === '/releases/tags/v0.1.0') return release;
        if (call.method === 'POST' && call.path === '/git/refs') {
            tag = { object: { type: 'commit', sha: call.body?.sha } };
            return tag;
        }
        if (call.method === 'POST' && call.path === '/releases') {
            release = { id: 100, tag_name: 'v0.1.0', draft: false, prerelease: false, ...call.body };
            return release;
        }
        if (call.path.startsWith('/issues/7/labels')) return [];
        throw new Error(`Unexpected API call ${call.method} ${call.path}`);
    });
}
function workflowCommand(mode: string): string {
    const workflow = parseDocument(readFileSync('.github/workflows/release.yml', 'utf8')).toJS() as {
        jobs: Record<string, { steps: { id?: string; run?: string }[] }>
    };
    const command = workflow.jobs[mode].steps.find(step => step.id === (mode === 'select' ? 'candidate' : 'publish'))?.run;
    expect(command, 'actual configured release CLI command').toBeTypeOf('string');
    return command!;
}
afterEach(() => directories.splice(0).forEach(directory => rmSync(directory, { recursive: true, force: true })));

describe('exact-candidate release publisher', () => {
    it('does not publish or read version files when no merged pending release exists', async () => {
        const service = api(call => {
            if (call.path === '/git/ref/heads/master') return { object: { type: 'commit', sha: revision } };
            if (call.path.startsWith('/issues?')) return [];
            throw new Error(`Unexpected API call ${call.method} ${call.path}`);
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', fetcher: service.fetcher, directory: '/does-not-exist' })).resolves.toEqual({ released: false });
        expect(service.calls).toEqual([
            { method: 'GET', path: '/git/ref/heads/master' },
            { method: 'GET', path: '/issues?state=closed&labels=autorelease%3A%20pending&per_page=100&page=1' }
        ]);
    });

    it('publishes only the verified merge SHA and invokes no branch-based tag creation', async () => {
        const service = releaseApi();
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toMatchObject({ released: true, tag: 'v0.1.0', revision });
        const writes = service.calls.filter(call => call.method !== 'GET');
        expect(writes).toEqual([
            { method: 'POST', path: '/git/refs', body: { ref: 'refs/tags/v0.1.0', sha: revision } },
            { method: 'POST', path: '/releases', body: { tag_name: 'v0.1.0', target_commitish: revision, name: 'v0.1.0',
                body: '## 0.1.0 (2026-12-04)\n\n### Features\n\n* Add authentication', draft: false, prerelease: false, make_latest: 'true' } },
            { method: 'POST', path: '/issues/7/labels', body: { labels: ['autorelease: tagged'] } },
            { method: 'DELETE', path: '/issues/7/labels/autorelease%3A%20pending' }
        ]);
        expect(service.calls.filter(call => call.path === '/git/ref/heads/master')).toHaveLength(2);
        expect(service.calls.some(call => call.path === `/actions/workflows/ci.yml/runs?head_sha=${'b'.repeat(40)}&event=pull_request&per_page=100&page=1`)).toBe(true);
    });

    it('publishes with empty run PR links when the exact head commit is associated with the release PR', async () => {
        const service = releaseApi(call => {
            if (call.path.startsWith('/actions/workflows/ci.yml/runs?')) return { workflow_runs: [{ ...successfulRun(), pull_requests: [] }] };
            if (call.path === `/commits/${'b'.repeat(40)}/pulls?per_page=100&page=1`) return [candidate()];
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toEqual({ released: true, tag: 'v0.1.0', revision });
        expect(service.calls.find(call => call.path === '/git/refs')?.body).toEqual({ ref: 'refs/tags/v0.1.0', sha: revision });
    });

    it.each(['missing', 'wrong-number', 'wrong-head', 'wrong-head-repository', 'wrong-base-repository', 'wrong-base-branch', 'wrong-head-branch'])('denies empty run PR links with %s commit association', async invalid => {
        const pull = candidate();
        if (invalid === 'wrong-number') pull.number = 99;
        if (invalid === 'wrong-head') pull.head.sha = revision;
        if (invalid === 'wrong-head-repository') pull.head.repo.full_name = 'other/project';
        if (invalid === 'wrong-base-repository') pull.base.repo.full_name = 'other/project';
        if (invalid === 'wrong-base-branch') pull.base.ref = 'other';
        if (invalid === 'wrong-head-branch') pull.head.ref = 'other';
        const service = releaseApi(call => {
            if (call.path.startsWith('/actions/workflows/ci.yml/runs?')) return { workflow_runs: [{ ...successfulRun(), pull_requests: [] }] };
            if (call.path.startsWith('/commits/')) return invalid === 'missing' ? [] : [pull];
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).rejects.toThrow('Successful actual-head CI is required');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it.each(['failure', 'cancelled', 'in_progress'])('does not hide the latest empty-link %s run behind an older linked success', async state => {
        const service = releaseApi(call => call.path.startsWith('/actions/workflows/ci.yml/runs?') ? {
            workflow_runs: [{ ...successfulRun(), id: 51, pull_requests: [], status: state === 'in_progress' ? state : 'completed', conclusion: state }, successfulRun()]
        } : undefined);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).rejects.toThrow('Successful actual-head CI is required');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it('paginates commit associations before publishing an empty-link run', async () => {
        const service = releaseApi(call => {
            if (call.path.startsWith('/actions/workflows/ci.yml/runs?')) return { workflow_runs: [{ ...successfulRun(), pull_requests: [] }] };
            if (call.path === `/commits/${'b'.repeat(40)}/pulls?per_page=100&page=1`) return Array.from({ length: 100 }, (_, index) => ({ ...candidate(), number: 100 + index }));
            if (call.path === `/commits/${'b'.repeat(40)}/pulls?per_page=100&page=2`) return [candidate()];
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toEqual({ released: true, tag: 'v0.1.0', revision });
        expect(service.calls.some(call => call.path === `/commits/${'b'.repeat(40)}/pulls?per_page=100&page=2`)).toBe(true);
    });

    it('does not publish when the commit association API fails', async () => {
        const service = releaseApi(call => call.path.startsWith('/actions/workflows/ci.yml/runs?') ? { workflow_runs: [{ ...successfulRun(), pull_requests: [] }] } : undefined);
        const fetcher: typeof fetch = (input, init) => new URL(String(input)).pathname.includes('/commits/')
            ? Promise.resolve(new Response('{"message":"unavailable"}', { status: 500 })) : service.fetcher(input, init);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher })).rejects.toThrow('GitHub API request failed (500)');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it.each(['revision', 'author', 'branch', 'base', 'head-repository', 'draft', 'label', 'head-sha'])('denies a candidate with invalid %s before any mutation', async invalid => {
        const pull = candidate();
        if (invalid === 'revision') pull.merge_commit_sha = 'c'.repeat(40);
        if (invalid === 'author') pull.user.login = 'untrusted-user';
        if (invalid === 'branch') pull.head.ref = 'feature/arbitrary';
        if (invalid === 'base') pull.base.ref = 'other';
        if (invalid === 'head-repository') pull.head.repo.full_name = 'other/fixture';
        if (invalid === 'draft') pull.draft = true;
        if (invalid === 'label') pull.labels = [];
        if (invalid === 'head-sha') pull.head.sha = 'master';
        const service = releaseApi(call => call.path === '/pulls/7' ? pull : undefined);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).rejects.toThrow('approved merged Release Please PR');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it('denies ambiguous multiple merged pending Release PRs before publication', async () => {
        const service = releaseApi(call => {
            if (call.path.startsWith('/issues?')) return [{ number: 7, pull_request: {} }, { number: 8, pull_request: {} }];
            if (call.path === '/pulls/8') return { ...candidate(), number: 8 };
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).rejects.toThrow('Multiple merged pending release candidates');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it.each([
        { revision: 'master' }, { revision: `${revision}\n` }, { revision: 'g'.repeat(40) },
        { repository: '../fixture' }, { repository: `${repository}\n` }, { token: '' }
    ])('rejects malformed publication input %j without using the network', async invalid => {
        let calls = 0;
        const fetcher: typeof fetch = async () => { calls++; throw new Error('Network must not be called'); };
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', fetcher, ...invalid })).rejects.toThrow('Invalid release input');
        expect(calls).toBe(0);
    });

    it.each(['missing', 'failed', 'cancelled', 'pending', 'wrong-head', 'wrong-pr', 'wrong-workflow', 'wrong-repository', 'latest-failed'])('requires successful actual-head CI and denies %s evidence', async invalid => {
        const run = successfulRun();
        if (invalid === 'failed' || invalid === 'latest-failed') run.conclusion = 'failure';
        if (invalid === 'cancelled') run.conclusion = 'cancelled';
        if (invalid === 'pending') run.status = 'in_progress';
        if (invalid === 'wrong-head') run.head_sha = revision;
        if (invalid === 'wrong-pr') run.pull_requests = [{ number: 99 }];
        if (invalid === 'wrong-workflow') run.path = '.github/workflows/fake.yml';
        if (invalid === 'wrong-repository') run.head_repository.full_name = 'other/project';
        const runs = invalid === 'missing' ? [] : invalid === 'latest-failed' ? [run, { ...successfulRun(), id: 49 }] : [run];
        const service = releaseApi(call => call.path.startsWith('/actions/workflows/ci.yml/runs?') ? { workflow_runs: runs } : undefined);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).rejects.toThrow('Successful actual-head CI is required');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it.each(['lock-top', 'lock-root', 'manifest', 'malformed-version', 'title'])('rejects inconsistent release version %s before any mutation', async invalid => {
        const directory = fixture();
        if (invalid === 'lock-top') writeFileSync(join(directory, 'package-lock.json'), JSON.stringify({ version: '0.0.0', packages: { '': { version: '0.1.0' } } }));
        if (invalid === 'lock-root') writeFileSync(join(directory, 'package-lock.json'), JSON.stringify({ version: '0.1.0', packages: { '': { version: '0.0.0' } } }));
        if (invalid === 'manifest') writeFileSync(join(directory, '.release-please-manifest.json'), JSON.stringify({ '.': '0.0.0' }));
        if (invalid === 'malformed-version') writeFileSync(join(directory, 'package.json'), JSON.stringify({ version: '0.1.0\n' }));
        const service = releaseApi(call => call.path === '/pulls/7' && invalid === 'title' ? { ...candidate(), title: 'chore(master): release 0.2.0' } : undefined);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory, fetcher: service.fetcher })).rejects.toThrow('Release version files and PR title must agree');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it('publishes only the matching changelog section', async () => {
        const directory = fixture();
        writeFileSync(join(directory, 'CHANGELOG.md'), '# Changelog\n\n## [0.1.0](https://github.com/fixture/compare) (2026-12-04)\n\n### Features\n\n* Current release\n\n## 0.0.1 (2026-12-01)\n\n* Old release\n');
        const service = releaseApi();
        const { publishRelease } = await publisher();
        await publishRelease({ repository, revision, token: 'fixture-token', directory, fetcher: service.fetcher });
        expect(service.calls.find(call => call.path === '/releases')?.body?.body).toBe('## [0.1.0](https://github.com/fixture/compare) (2026-12-04)\n\n### Features\n\n* Current release');
    });

    it('rejects missing release notes before any mutation', async () => {
        const directory = fixture();
        writeFileSync(join(directory, 'CHANGELOG.md'), '# Changelog\n\n## 0.0.1 (2026-12-01)\n\n* Old release\n');
        const missing = releaseApi();
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory, fetcher: missing.fetcher })).rejects.toThrow('Release changelog section is missing or empty');
        expect(missing.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it('selects the pending merge SHA for verification when master has already advanced', async () => {
        const advanced = 'd'.repeat(40);
        const service = releaseApi(call => call.path === '/git/ref/heads/master' ? { object: { type: 'commit', sha: advanced } } : undefined);
        const { selectReleaseRevision } = await publisher();
        await expect(selectReleaseRevision({ repository, revision: advanced, token: 'fixture-token', fetcher: service.fetcher })).resolves.toEqual({ revision });
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it.each([401, 403, 429, 500])('fails closed on GitHub HTTP %i without exposing the response body', async status => {
        const fetcher: typeof fetch = async () => new Response(JSON.stringify({ message: 'private-fixture-token' }), { status });
        const { publishRelease } = await publisher();
        const result = publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher });
        await expect(result).rejects.toThrow(`GitHub API request failed (${status})`);
        await expect(result).rejects.not.toThrow('private-fixture-token');
    });

    it.each([
        { method: 'GET', path: `/commits/${'b'.repeat(40)}/pulls` },
        { method: 'GET', path: '/actions/workflows/ci.yml/runs' },
        { method: 'POST', path: '/git/refs' }
    ])('identifies a forbidden $method $path request without exposing credentials, query or bodies', async ({ method, path }) => {
        const service = releaseApi(call => call.path.startsWith('/actions/workflows/ci.yml/runs?')
            ? { workflow_runs: [{ ...successfulRun(), pull_requests: [] }] } : undefined);
        const fetcher: typeof fetch = async (input, init) => {
            const route = new URL(String(input)).pathname.slice(`/repos/${repository}`.length);
            if (route === path && (init?.method ?? 'GET') === method) {
                return new Response('{"message":"private-response-body"}', { status: 403 });
            }
            if (route.startsWith('/commits/')) return new Response(JSON.stringify([candidate()]));
            return service.fetcher(input, init);
        };
        const { publishRelease } = await publisher();
        const result = publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher });
        await expect(result).rejects.toEqual(new Error(`GitHub API request failed (403). ${method} ${path}`));
        await expect(result).rejects.not.toThrow(/fixture-token|private-response-body|head_sha|per_page|autorelease|sha"|\?/);
        expect(service.calls.some(call => call.method !== 'GET')).toBe(false);
    });

    it('accepts the real empty 204 response after removing a pending label', async () => {
        const service = releaseApi();
        const fetcher: typeof fetch = async (input, init) => {
            const response = await service.fetcher(input, init);
            return init?.method === 'DELETE' ? new Response(null, { status: 204 }) : response;
        };
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher })).resolves.toMatchObject({ released: true });
    });

    it('discovers a release candidate beyond the first page of pending issues', async () => {
        const service = releaseApi(call => call.path.startsWith('/issues?') && call.path.endsWith('page=1')
            ? Array.from({ length: 100 }, (_, index) => ({ number: 100 + index })) : undefined);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toMatchObject({ released: true });
        expect(service.calls.some(call => call.path.startsWith('/issues?') && call.path.endsWith('page=2'))).toBe(true);
    });

    it('checks CI runs beyond the first page instead of accepting missing first-page evidence', async () => {
        const service = releaseApi(call => call.path.startsWith('/actions/workflows/ci.yml/runs?') && call.path.endsWith('page=1')
            ? { workflow_runs: Array.from({ length: 100 }, (_, index) => ({ ...successfulRun(), id: 100 + index, pull_requests: [{ number: 99 }] })) } : undefined);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toMatchObject({ released: true });
        expect(service.calls.some(call => call.path.startsWith('/actions/workflows/ci.yml/runs?') && call.path.endsWith('page=2'))).toBe(true);
    });

    it.each(['behind', 'diverged', 'wrong-base'])('denies a candidate outside current master ancestry (%s)', async status => {
        const service = releaseApi(call => call.path.startsWith('/compare/')
            ? { status: status === 'wrong-base' ? 'ahead' : status, base_commit: { sha: status === 'wrong-base' ? 'c'.repeat(40) : revision } } : undefined);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).rejects.toThrow('Candidate must be an ancestor of current master');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it('revalidates and publishes an older verified candidate after master advances', async () => {
        const service = releaseApi(call => {
            if (call.path === '/git/ref/heads/master') return { object: { type: 'commit', sha: 'd'.repeat(40) } };
            if (call.path.startsWith('/compare/')) return { status: 'ahead', base_commit: { sha: revision } };
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toMatchObject({ released: true, revision });
        expect(service.calls.some(call => call.path === `/compare/${revision}...master`)).toBe(true);
        expect(service.calls.find(call => call.path === '/git/refs')?.body?.sha).toBe(revision);
    });

    it('resumes a matching existing tag without recreating it', async () => {
        const service = releaseApi(call => call.path === '/git/ref/tags/v0.1.0' ? { object: { type: 'commit', sha: revision } } : undefined);
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toMatchObject({ released: true });
        expect(service.calls.filter(call => call.method === 'POST' && call.path === '/git/refs')).toHaveLength(0);
        expect(service.calls.filter(call => call.method === 'POST' && call.path === '/releases')).toHaveLength(1);
    });

    it('recovers an already published matching release without duplicate publication', async () => {
        const service = releaseApi(call => {
            if (call.path === '/git/ref/tags/v0.1.0') return { object: { type: 'commit', sha: revision } };
            if (call.path === '/releases/tags/v0.1.0') return { id: 100, tag_name: 'v0.1.0', target_commitish: revision, draft: false, prerelease: false };
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toMatchObject({ released: true, tag: 'v0.1.0', revision });
        expect(service.calls.filter(call => call.method === 'POST' && ['/git/refs', '/releases'].includes(call.path))).toHaveLength(0);
    });

    it.each(['tag-sha', 'tag-type', 'release-draft', 'release-prerelease', 'release-tag', 'release-target'])('denies conflicting existing publication %s without overwrite', async invalid => {
        const service = releaseApi(call => {
            if (call.path === '/git/ref/tags/v0.1.0') return { object: { type: invalid === 'tag-type' ? 'tag' : 'commit', sha: invalid === 'tag-sha' ? 'c'.repeat(40) : revision } };
            if (call.path === '/releases/tags/v0.1.0') return { id: 100, tag_name: invalid === 'release-tag' ? 'v0.2.0' : 'v0.1.0',
                target_commitish: invalid === 'release-target' ? 'master' : revision, draft: invalid === 'release-draft', prerelease: invalid === 'release-prerelease' };
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).rejects.toThrow('Existing publication does not match verified release');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it.each(['/releases', '/issues/7/labels'])('recovers safely after an interrupted %s request', async failPath => {
        const service = releaseApi();
        let fail = true;
        const fetcher: typeof fetch = async (input, init) => {
            if (fail && init?.method === 'POST' && new URL(String(input)).pathname.endsWith(failPath)) {
                return new Response('{"message":"temporary failure"}', { status: 500 });
            }
            return service.fetcher(input, init);
        };
        const { publishRelease } = await publisher();
        const options = { repository, revision, token: 'fixture-token', directory: fixture(), fetcher };
        await expect(publishRelease(options)).rejects.toThrow('GitHub API request failed (500)');
        fail = false;
        await expect(publishRelease(options)).resolves.toMatchObject({ released: true, revision });
        expect(service.calls.filter(call => call.method === 'POST' && call.path === '/git/refs')).toHaveLength(1);
        expect(service.calls.filter(call => call.method === 'POST' && call.path === '/releases')).toHaveLength(1);
        expect(service.calls.some(call => call.method === 'PATCH' || call.method === 'PUT')).toBe(false);
    });

    it('refuses publication when a tag moves after exact-SHA creation', async () => {
        const service = releaseApi();
        let created = false;
        const fetcher: typeof fetch = async (input, init) => {
            const path = new URL(String(input)).pathname;
            if (created && path.endsWith('/git/ref/tags/v0.1.0')) {
                return new Response(JSON.stringify({ object: { type: 'commit', sha: 'c'.repeat(40) } }));
            }
            const response = await service.fetcher(input, init);
            if (init?.method === 'POST' && path.endsWith('/git/refs')) created = true;
            return response;
        };
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory: fixture(), fetcher })).rejects.toThrow('Release tag moved during publication');
        expect(service.calls.some(call => call.method === 'POST' && call.path === '/releases')).toBe(false);
    });

    it.each(['select', 'publish'])('executes the actual %s CLI with read-only no-candidate outputs and no token logging', mode => {
        const directory = fixture();
        writeFileSync(join(directory, 'package.json'), JSON.stringify({ name: 'f-cookbook', version: '0.0.0' }));
        const preload = join(directory, 'fetch-fixture.mjs');
        const output = join(directory, 'output');
        const trace = join(directory, 'trace');
        mkdirSync(join(directory, 'scripts'));
        writeFileSync(join(directory, 'scripts/release-publish.mjs'), readFileSync('scripts/release-publish.mjs'));
        if (mode === 'publish') {
            mkdirSync(join(directory, '.release-controller/scripts'), { recursive: true });
            writeFileSync(join(directory, '.release-controller/scripts/release-publish.mjs'), readFileSync('scripts/release-publish.mjs'));
        }
        writeFileSync(preload, `
            import { appendFileSync } from 'node:fs';
            globalThis.fetch = async (input, init) => {
                const path = new URL(String(input)).pathname;
                if ((init?.method ?? 'GET') !== 'GET') throw new Error('Read-only fixture');
                appendFileSync(${JSON.stringify(trace)}, path + '\\n');
                if (path.endsWith('/git/ref/heads/master')) return new Response(JSON.stringify({ object: { type: 'commit', sha: '${revision}' } }));
                if (path.endsWith('/issues')) return new Response('[]');
                throw new Error('Unexpected fixture endpoint');
            };
        `);
        const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', workflowCommand(mode)], {
            cwd: directory, encoding: 'utf8', env: { PATH: process.env.PATH,
                NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
                GITHUB_REPOSITORY: repository, RELEASE_REVISION: revision, GITHUB_TOKEN: 'fixture-token', GITHUB_OUTPUT: output }
        });
        expect(result.error).toBeUndefined();
        expect(result.status, result.stdout + result.stderr).toBe(0);
        expect(existsSync(output) ? readFileSync(output, 'utf8') : '').toBe(mode === 'select' ? `revision=${revision}\n` : 'release_created=false\n');
        expect(readFileSync(trace, 'utf8').trim().split('\n')).toHaveLength(2);
        expect(result.stdout + result.stderr).not.toContain('fixture-token');
    });

    it('emits the exact published tag and verified SHA from the actual workflow run block', () => {
        const directory = fixture();
        mkdirSync(join(directory, 'scripts'));
        writeFileSync(join(directory, 'scripts/release-publish.mjs'), "throw new Error('Obsolete candidate controller must not execute');\n");
        mkdirSync(join(directory, '.release-controller/scripts'), { recursive: true });
        writeFileSync(join(directory, '.release-controller/scripts/release-publish.mjs'), readFileSync('scripts/release-publish.mjs'));
        const preload = join(directory, 'publication-fixture.mjs');
        const output = join(directory, 'output');
        const tagRef = { object: { type: 'commit', sha: revision } };
        const replies = [
            ['GET', '/git/ref/heads/master', 200, tagRef],
            ['GET', '/issues', 200, [{ number: 7, pull_request: {} }]],
            ['GET', '/pulls/7', 200, candidate()],
            ['GET', '/actions/workflows/ci.yml/runs', 200, { workflow_runs: [successfulRun()] }],
            ['GET', '/git/ref/heads/master', 200, tagRef],
            ['GET', `/compare/${revision}...master`, 200, { status: 'identical', base_commit: { sha: revision } }],
            ['GET', '/git/ref/tags/v0.1.0', 404, null],
            ['GET', '/releases/tags/v0.1.0', 404, null],
            ['POST', '/git/refs', 201, tagRef],
            ['GET', '/git/ref/tags/v0.1.0', 200, tagRef],
            ['POST', '/releases', 201, { id: 100, tag_name: 'v0.1.0', target_commitish: revision, draft: false, prerelease: false }],
            ['POST', '/issues/7/labels', 200, []],
            ['DELETE', '/issues/7/labels/autorelease%3A%20pending', 204, null]
        ];
        writeFileSync(preload, `
            const replies = ${JSON.stringify(replies)};
            globalThis.fetch = async (input, init) => {
                const path = new URL(String(input)).pathname.replace('/repos/${repository}', '');
                const expected = replies.shift();
                if (!expected || expected[0] !== (init?.method ?? 'GET') || expected[1] !== path) throw new Error('Unexpected fixture call');
                return new Response(expected[2] === 204 ? null : JSON.stringify(expected[3]), { status: expected[2] });
            };
            process.on('exit', () => { if (replies.length) process.exitCode = 2; });
        `);
        const result = spawnSync('bash', ['--noprofile', '--norc', '-e', '-o', 'pipefail', '-c', workflowCommand('publish')], {
            cwd: directory, encoding: 'utf8', env: { PATH: process.env.PATH, NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
                GITHUB_REPOSITORY: repository, RELEASE_REVISION: revision, GITHUB_TOKEN: 'fixture-token', GITHUB_OUTPUT: output }
        });
        expect(result.error).toBeUndefined();
        expect(result.status, result.stdout + result.stderr).toBe(0);
        expect(readFileSync(output, 'utf8')).toBe(`release_created=true\ntag=v0.1.0\nrevision=${revision}\n`);
        expect(result.stdout + result.stderr).not.toContain('fixture-token');
    });

    it('recovers the exact published release after pending-label deletion succeeded but its response was lost', async () => {
        let cleared = false;
        const service = releaseApi(call => call.path.startsWith('/issues?') && cleared ? [] : undefined);
        const fetcher: typeof fetch = async (input, init) => {
            const response = await service.fetcher(input, init);
            if (init?.method === 'DELETE' && !cleared) { cleared = true; throw new Error('Response lost after successful deletion'); }
            return response;
        };
        const { publishRelease } = await publisher();
        const options = { repository, revision, token: 'fixture-token', directory: fixture(), fetcher };
        await expect(publishRelease(options)).rejects.toThrow('Response lost after successful deletion');
        expect(cleared).toBe(true);
        const before = service.calls.filter(call => call.method !== 'GET').length;
        await expect(publishRelease(options)).resolves.toMatchObject({ released: true, tag: 'v0.1.0', revision });
        expect(service.calls.filter(call => call.method !== 'GET')).toHaveLength(before);
        expect(service.calls.filter(call => call.method === 'POST' && call.path === '/releases')).toHaveLength(1);
    });

    it('does not redeploy an older release for an ordinary newer master commit with the same package version', async () => {
        const advanced = 'd'.repeat(40);
        const service = releaseApi(call => {
            if (call.path.startsWith('/issues?')) return [];
            if (call.path === '/git/ref/heads/master') return { object: { type: 'commit', sha: advanced } };
            if (call.path === '/releases/tags/v0.1.0') return { id: 100, tag_name: 'v0.1.0', target_commitish: revision, draft: false, prerelease: false };
            if (call.path === '/git/ref/tags/v0.1.0') return { object: { type: 'commit', sha: revision } };
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision: advanced, token: 'fixture-token', directory: fixture(), fetcher: service.fetcher })).resolves.toEqual({ released: false });
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it.each(['lock', 'manifest'])('requires aligned %s before recovering an already published release without pending labels', async invalid => {
        const directory = fixture();
        if (invalid === 'lock') writeFileSync(join(directory, 'package-lock.json'), JSON.stringify({ version: '0.0.0' }));
        else writeFileSync(join(directory, '.release-please-manifest.json'), JSON.stringify({ '.': '0.0.0' }));
        const service = releaseApi(call => {
            if (call.path.startsWith('/issues?')) return [];
            if (call.path === '/releases/tags/v0.1.0') return { id: 100, tag_name: 'v0.1.0', target_commitish: revision, draft: false, prerelease: false };
            if (call.path === '/git/ref/tags/v0.1.0') return { object: { type: 'commit', sha: revision } };
            return undefined;
        });
        const { publishRelease } = await publisher();
        await expect(publishRelease({ repository, revision, token: 'fixture-token', directory, fetcher: service.fetcher })).rejects.toThrow('Release version files and PR title must agree');
        expect(service.calls.every(call => call.method === 'GET')).toBe(true);
    });

    it.each([
        { args: ['--help'], output: true }, { args: ['selct'], output: true },
        { args: ['select', 'extra'], output: true }, { args: [], output: false }
    ])('rejects unsafe CLI invocation %j before any API call', scenario => {
        const directory = fixture();
        const preload = join(directory, 'no-network.mjs');
        const marker = join(directory, 'network-used');
        const output = join(directory, 'output');
        writeFileSync(preload, `import { writeFileSync } from 'node:fs'; globalThis.fetch = async () => { writeFileSync(${JSON.stringify(marker)}, 'used'); throw new Error('Network used'); };`);
        const result = spawnSync(process.execPath, [resolve('scripts/release-publish.mjs'), ...scenario.args], {
            cwd: directory, encoding: 'utf8', env: { PATH: process.env.PATH, NODE_OPTIONS: `--import=${pathToFileURL(preload).href}`,
                GITHUB_REPOSITORY: repository, RELEASE_REVISION: revision, GITHUB_TOKEN: 'fixture-token',
                ...(scenario.output ? { GITHUB_OUTPUT: output } : {}) }
        });
        expect(result.error).toBeUndefined();
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('Invalid release CLI invocation');
        expect(result.stdout + result.stderr).not.toContain('fixture-token');
        expect(existsSync(marker)).toBe(false);
        expect(existsSync(output)).toBe(false);
    });
});

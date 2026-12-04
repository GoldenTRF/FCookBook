// @vitest-environment node
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parseDocument } from 'yaml';

const moduleUrl = pathToFileURL(resolve('scripts/deploy-release.mjs')).href;
const revision = '0123456789abcdef0123456789abcdef01234567';
const release = { id: 7, tag_name: 'v0.1.0', draft: false, prerelease: false, published_at: '2026-12-04T10:00:00Z', assets: [], upload_url: 'https://uploads.github.com/repos/owner/repo/releases/7/assets{?name,label}' };
const roots: string[] = [];
afterEach(() => roots.splice(0).forEach(root => rmSync(root, { recursive: true, force: true })));
function apiFixture(overrides: Record<string, unknown> = {}) {
    const responses: Record<string, unknown> = {
        '/repos/owner/repo/releases/tags/v0.1.0': release,
        '/repos/owner/repo/git/ref/tags/v0.1.0': { object: { type: 'commit', sha: revision } },
        '/repos/owner/repo/releases?per_page=100&page=1': [release],
        ...overrides
    };
    const calls: { url: string; method: string }[] = [];
    const fetch = async (url: string, init: RequestInit = {}) => {
        const parsed = new URL(url);
        calls.push({ url, method: init.method ?? 'GET' });
        const value = responses[parsed.pathname + parsed.search];
        if (value === undefined) throw new Error(`Unexpected API request: ${url}`);
        return new Response(JSON.stringify(value), { status: 200, headers: { 'content-type': 'application/json' } });
    };
    return { fetch, calls };
}

describe('released deployment selection', () => {
    it('resolves an existing published stable tag to the exact release commit', async () => {
        const { selectRelease } = await import(moduleUrl);
        const api = apiFixture();
        const selected = await selectRelease({ repository: 'owner/repo', tag: 'v0.1.0', revision, token: 'fake-token' }, api);
        expect(selected).toMatchObject({ tag: 'v0.1.0', revision, release: { id: 7 } });
        expect(api.calls.every(call => call.method === 'GET')).toBe(true);
        expect(api.calls.map(call => call.url)).toContain('https://api.github.com/repos/owner/repo/git/ref/tags/v0.1.0');
    });

    it.each(['arbitrary ref', 'tag suffix', 'draft', 'prerelease', 'unpublished', 'immutable', 'wrong tag', 'revision mismatch', 'invalid revision', 'noncommit ref', 'API failure'])('rejects %s before a deployment candidate is returned', async invalid => {
        const { selectRelease } = await import(moduleUrl);
        const overrides: Record<string, unknown> = {};
        const value: Record<string, unknown> = { ...release };
        if (invalid === 'draft') value.draft = true;
        if (invalid === 'prerelease') value.prerelease = true;
        if (invalid === 'unpublished') value.published_at = '';
        if (invalid === 'immutable') value.immutable = true;
        if (invalid === 'wrong tag') value.tag_name = 'v0.2.0';
        overrides['/repos/owner/repo/releases/tags/v0.1.0'] = value;
        if (invalid === 'noncommit ref') overrides['/repos/owner/repo/git/ref/tags/v0.1.0'] = { object: { type: 'tree', sha: revision } };
        const api = apiFixture(overrides);
        if (invalid === 'API failure') api.fetch = async () => new Response('{"message":"private-error-detail"}', { status: 403 });
        await expect(selectRelease({ repository: 'owner/repo',
            tag: invalid === 'arbitrary ref' ? 'master' : invalid === 'tag suffix' ? 'v0.1.0\n' : 'v0.1.0',
            revision: invalid === 'revision mismatch' ? 'a'.repeat(40) : invalid === 'invalid revision' ? 'master' : revision,
            token: 'fake-token' }, api)).rejects.toThrow(/release|GitHub|tag|revision/i);
        if (invalid === 'arbitrary ref' || invalid === 'tag suffix' || invalid === 'invalid revision') expect(api.calls).toEqual([]);
    });

    it.each(['v0.1.1', 'v0.2.0', 'v0.10.0', 'v1.0.0'])('rejects an older candidate when newer stable %s is already published', async tag => {
        const { selectRelease } = await import(moduleUrl);
        const api = apiFixture({ '/repos/owner/repo/releases?per_page=100&page=1': [release, { ...release, id: 8, tag_name: tag }] });
        await expect(selectRelease({ repository: 'owner/repo', tag: 'v0.1.0', revision, token: 'fake-token' }, api)).rejects.toThrow(/newer stable release/i);
    });

    it('checks every page and ignores draft/prerelease candidates when assessing freshness', async () => {
        const { selectRelease } = await import(moduleUrl);
        const api = apiFixture({
            '/repos/owner/repo/releases?per_page=100&page=1': Array.from({ length: 100 }, () => ({ ...release, draft: true, tag_name: 'v99.0.0' })),
            '/repos/owner/repo/releases?per_page=100&page=2': [{ ...release, tag_name: 'v2.0.0', prerelease: true }, { ...release, tag_name: 'v0.0.9' }]
        });
        const selected = await selectRelease({ repository: 'owner/repo', tag: 'v0.1.0', token: 'fake-token' }, api);
        expect(selected.revision).toBe(revision);
        expect(api.calls.map(call => call.url)).toContain('https://api.github.com/repos/owner/repo/releases?per_page=100&page=2');
    });

    it('peels annotated tags to their commit and rejects tag-object cycles', async () => {
        const { selectRelease } = await import(moduleUrl);
        const tagObject = 'b'.repeat(40);
        const api = apiFixture({
            '/repos/owner/repo/git/ref/tags/v0.1.0': { object: { type: 'tag', sha: tagObject } },
            [`/repos/owner/repo/git/tags/${tagObject}`]: { object: { type: 'commit', sha: revision } }
        });
        expect((await selectRelease({ repository: 'owner/repo', tag: 'v0.1.0', revision, token: 'fake-token' }, api)).revision).toBe(revision);
        const cyclic = apiFixture({
            '/repos/owner/repo/git/ref/tags/v0.1.0': { object: { type: 'tag', sha: tagObject } },
            [`/repos/owner/repo/git/tags/${tagObject}`]: { object: { type: 'tag', sha: tagObject } }
        });
        await expect(selectRelease({ repository: 'owner/repo', tag: 'v0.1.0', revision, token: 'fake-token' }, cyclic)).rejects.toThrow(/tag.*commit/i);
    });
});

describe('deployed release smoke verification', () => {
    it('verifies exact fresh JSON metadata, original static assets and a nested SPA navigation', async () => {
        const { smokeCheck } = await import(moduleUrl);
        const provenance = { version: '0.1.0', commit: revision, builtAt: '2026-12-04T12:00:00.000Z' };
        const html = '<html><script src="/assets/app.js"></script></html>';
        const files = [{ path: 'index.html', base64: Buffer.from(html).toString('base64') }, { path: 'assets/app.js', base64: Buffer.from('recipe').toString('base64') }];
        const calls: { path: string; accept: string | null }[] = [];
        const fetch = async (url: string, init: RequestInit = {}) => {
            const path = new URL(url).pathname;
            calls.push({ path, accept: new Headers(init.headers).get('accept') });
            if (path === '/version.json') return new Response(JSON.stringify(provenance), { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
            if (path === '/assets/app.js') return new Response('recipe', { headers: { 'Content-Type': 'text/javascript' } });
            return new Response(html, { headers: { 'Content-Type': 'text/html' } });
        };
        const result = await smokeCheck({ productionUrl: 'https://cookbook.example', provenance, files }, { fetch });
        expect(result).toEqual(provenance);
        expect(calls).toContainEqual({ path: '/login', accept: 'text/html' });
        expect(calls.map(call => call.path)).toContain('/assets/app.js');
    });

    it.each(['HTML metadata', 'malformed JSON', 'metadata status', 'wrong commit', 'wrong version', 'wrong build time', 'stale cache', 'asset status', 'asset bytes', 'nested bytes', 'insecure URL'])('rejects %s even when another route returns HTTP 200', async invalid => {
        const { smokeCheck } = await import(moduleUrl);
        const provenance = { version: '0.1.0', commit: revision, builtAt: '2026-12-04T12:00:00.000Z' };
        const files = [{ path: 'index.html', base64: Buffer.from('<html>recipe</html>').toString('base64') }, { path: 'assets/app.js', base64: Buffer.from('recipe').toString('base64') }];
        const fetch = async (url: string) => {
            const path = new URL(url).pathname;
            if (path === '/version.json') {
                const metadata = { ...provenance };
                if (invalid === 'wrong commit') metadata.commit = 'a'.repeat(40);
                if (invalid === 'wrong version') metadata.version = '0.2.0';
                if (invalid === 'wrong build time') metadata.builtAt = '2026-12-03T12:00:00.000Z';
                return new Response(invalid === 'HTML metadata' ? '<html>recipe</html>' : invalid === 'malformed JSON' ? '{' : JSON.stringify(metadata), {
                    status: invalid === 'metadata status' ? 503 : 200,
                    headers: { 'Content-Type': invalid === 'HTML metadata' ? 'text/html' : 'application/json', 'Cache-Control': invalid === 'stale cache' ? 'public, max-age=3600' : 'no-store' }
                });
            }
            if (path === '/assets/app.js') return new Response(invalid === 'asset bytes' ? '<html>recipe</html>' : 'recipe', { status: invalid === 'asset status' ? 404 : 200 });
            return new Response(path === '/login' && invalid === 'nested bytes' ? '<html>old</html>' : '<html>recipe</html>', { headers: { 'Content-Type': 'text/html' } });
        };
        await expect(smokeCheck({ productionUrl: invalid === 'insecure URL' ? 'http://cookbook.example' : 'https://cookbook.example', provenance, files }, { fetch })).rejects.toThrow(/smoke|production URL/i);
    });
});

function deploymentFixture() {
    const root = mkdtempSync(join(tmpdir(), 'cookbook-deploy-'));
    roots.push(root);
    writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '0.1.0' }));
    writeFileSync(join(root, 'wrangler.json'), JSON.stringify({ name: 'fcookbook' }));
    const commands: { command: string; args: string[]; env: Record<string, string> }[] = [];
    const writes: { name: string; bytes: Buffer }[] = [];
    const assets: { id: number; name: string; digest: string }[] = [];
    const delays: number[] = [];
    let deployed = false;
    const options = { root, repository: 'owner/repo', tag: 'v0.1.0', revision, token: 'github-private-token', cloudflareToken: 'cloudflare-private-token', accountId: 'a'.repeat(32), productionUrl: 'https://cookbook.example', automatic: true,
        environment: { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example' } };
    const fetch = async (input: string, init: RequestInit = {}) => {
        const url = new URL(input);
        if (url.hostname === 'api.cloudflare.com') {
            expect(url.pathname).toBe(`/client/v4/accounts/${'a'.repeat(32)}/workers/scripts/fcookbook/deployments`);
            expect(new Headers(init.headers).get('authorization')).toBe('Bearer cloudflare-private-token');
            return new Response(JSON.stringify({ success: true, result: { deployments: [{ strategy: 'percentage', versions: [{ version_id: '12345678-1234-1234-1234-123456789abc', percentage: 100 }] }] } }));
        }
        if (url.hostname === 'uploads.github.com') {
            const name = url.searchParams.get('name')!;
            const bytes = Buffer.from(init.body as Uint8Array);
            writes.push({ name, bytes });
            const asset = { id: assets.length + 1, name, digest: `sha256:${createHash('sha256').update(bytes).digest('hex')}` };
            assets.push(asset);
            return new Response(JSON.stringify(asset), { status: 201 });
        }
        if (url.hostname === 'cookbook.example') {
            if (!deployed) return new Response('<html>legacy</html>', { headers: { 'Content-Type': 'text/html' } });
            const artifact = JSON.parse(writes.find(write => write.name.endsWith('.artifact.json'))!.bytes.toString());
            const path = url.pathname === '/login' ? 'index.html' : url.pathname.slice(1);
            const file = artifact.files.find((file: { path: string }) => file.path === path);
            return new Response(new Uint8Array(Buffer.from(file.base64, 'base64')), { headers: { 'Content-Type': path === 'version.json' ? 'application/json' : path.endsWith('.html') ? 'text/html' : 'text/javascript', 'Cache-Control': 'no-store' } });
        }
        if (url.pathname.includes('/releases/assets/')) {
            const asset = assets.find(asset => String(asset.id) === url.pathname.split('/').at(-1))!;
            return new Response(new Uint8Array(writes.find(write => write.name === asset.name)!.bytes));
        }
        return apiFixture({
            '/repos/owner/repo/releases/tags/v0.1.0': { ...release, assets },
            '/repos/owner/repo/releases?per_page=100&page=1': [{ ...release, assets }]
        }).fetch(input, init);
    };
    const run = (command: string, args: string[], settings: { env: Record<string, string> }) => {
        commands.push({ command, args, env: settings.env });
        if (command === 'npm' && args[0] === '--version') return '11.21.3\n';
        if (command === 'npm') {
            mkdirSync(join(root, 'dist/assets'), { recursive: true });
            writeFileSync(join(root, 'dist/index.html'), '<html><script src="/assets/app.js"></script></html>');
            writeFileSync(join(root, 'dist/assets/app.js'), 'recipe');
            return '';
        }
        expect(writes.some(write => write.name.endsWith('.artifact.json')), 'original artifact retained before Wrangler').toBe(true);
        deployed = true;
        return 'Current Version ID: 12345678-1234-1234-1234-123456789abc\n';
    };
    return { root, options, fetch, run, commands, writes, assets, delays, sleep: async (milliseconds: number) => { delays.push(milliseconds); }, clock: () => new Date('2026-12-04T12:00:00.000Z') };
}

describe('release deployment orchestration', () => {
    it.each(['metadata HTTP', 'metadata HTML', 'metadata JSON', 'metadata cache', 'metadata network', 'asset bytes', 'nested bytes'])('rechecks every strict smoke contract after transient %s propagation', async fault => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        let failed = false;
        const fetch = async (input: string, init: RequestInit = {}) => {
            const url = new URL(input);
            if (url.hostname === 'cookbook.example' && fixture.commands.some(call => call.command.endsWith('/wrangler')) && !failed) {
                if (fault.startsWith('metadata') && url.pathname === '/version.json') {
                    failed = true;
                    if (fault === 'metadata network') throw new TypeError('Temporary fetch failure');
                    if (fault === 'metadata HTTP') return new Response('unavailable', { status: 503 });
                    if (fault === 'metadata HTML') return new Response('<html>old</html>', { headers: { 'Content-Type': 'text/html' } });
                    if (fault === 'metadata JSON') return new Response('{', { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
                    const current = await fixture.fetch(input, init);
                    return new Response(await current.text(), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=3600' } });
                }
                if ((fault === 'asset bytes' && url.pathname === '/assets/app.js') || (fault === 'nested bytes' && url.pathname === '/login')) {
                    failed = true;
                    return new Response('old bytes', { headers: { 'Content-Type': 'text/html' } });
                }
            }
            return fixture.fetch(input, init);
        };
        await expect(deployRelease(fixture.options, { ...fixture, fetch })).resolves.toMatchObject({ state: 'deployed' });
        expect(failed).toBe(true);
        expect(fixture.delays).toEqual([5000]);
        expect(fixture.commands.filter(call => call.command.endsWith('/wrangler'))).toHaveLength(1);
        expect(fixture.writes.filter(write => write.name.endsWith('.deployment.json'))).toHaveLength(1);
    });

    it('accepts the twelfth strict check after eleven stale responses without another upload', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        let metadataReads = 0;
        const fetch = async (input: string, init: RequestInit = {}) => {
            if (new URL(input).hostname === 'cookbook.example' && new URL(input).pathname === '/version.json' &&
                fixture.commands.some(call => call.command.endsWith('/wrangler'))) {
                metadataReads++;
                if (metadataReads <= 11) return new Response('<html>old</html>', { headers: { 'Content-Type': 'text/html' } });
            }
            return fixture.fetch(input, init);
        };
        const sleep = async (milliseconds: number) => {
            expect(fixture.writes.some(write => write.name.endsWith('.deployment.json'))).toBe(false);
            await fixture.sleep(milliseconds);
        };
        await expect(deployRelease(fixture.options, { ...fixture, fetch, sleep })).resolves.toMatchObject({ state: 'deployed' });
        expect(metadataReads).toBe(12);
        expect(fixture.delays).toEqual(Array(11).fill(5000));
        expect(fixture.commands.filter(call => call.command.endsWith('/wrangler'))).toHaveLength(1);
    });

    it('refuses persistent incorrect asset bytes after all attempts and retains no success record', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        let assetReads = 0;
        const fetch = async (input: string, init: RequestInit = {}) => {
            if (new URL(input).hostname === 'cookbook.example' && new URL(input).pathname === '/assets/app.js') {
                assetReads++;
                return new Response('incorrect bytes');
            }
            return fixture.fetch(input, init);
        };
        await expect(deployRelease(fixture.options, { ...fixture, fetch })).rejects.toThrow('Release smoke failed: static asset status or bytes.');
        expect(assetReads).toBe(12);
        expect(fixture.delays).toEqual(Array(11).fill(5000));
        expect(fixture.commands.filter(call => call.command.endsWith('/wrangler'))).toHaveLength(1);
        expect(fixture.writes.map(write => write.name)).toEqual(['fcookbook-v0.1.0.artifact.json']);
    });

    it('bounds persistent propagation failure to twelve strict checks without a success record or duplicate upload', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        let metadataReads = 0;
        const fetch = async (input: string, init: RequestInit = {}) => {
            if (new URL(input).hostname === 'cookbook.example' && fixture.commands.some(call => call.command.endsWith('/wrangler'))) {
                metadataReads++;
                return new Response('<html>old deployment</html>', { headers: { 'Content-Type': 'text/html' } });
            }
            return fixture.fetch(input, init);
        };
        await expect(deployRelease(fixture.options, { ...fixture, fetch })).rejects.toThrow('Release smoke failed: metadata status, content type or cache headers.');
        expect(metadataReads).toBe(12);
        expect(fixture.delays).toEqual(Array(11).fill(5000));
        expect(fixture.commands.filter(call => call.command.endsWith('/wrangler'))).toHaveLength(1);
        expect(fixture.commands.filter(call => call.command === 'npm' && call.args[0] === 'run')).toHaveLength(1);
        expect(fixture.writes.map(write => write.name)).toEqual(['fcookbook-v0.1.0.artifact.json']);
    });

    it('waits for stale metadata to identify the retained artifact after one Wrangler upload', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        let metadataReads = 0;
        const fetch = async (input: string, init: RequestInit = {}) => {
            if (new URL(input).hostname === 'cookbook.example' && new URL(input).pathname === '/version.json' &&
                fixture.commands.some(call => call.command.endsWith('/wrangler'))) {
                metadataReads++;
                if (metadataReads === 1) return new Response(JSON.stringify({ version: '0.0.9', commit: 'a'.repeat(40), builtAt: '2026-12-03T12:00:00.000Z' }), {
                    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
                });
            }
            return fixture.fetch(input, init);
        };
        const result = await deployRelease(fixture.options, { ...fixture, fetch });
        expect(result).toMatchObject({ state: 'deployed', revision });
        expect(metadataReads).toBe(2);
        expect(fixture.delays).toEqual([5000]);
        expect(fixture.commands.filter(call => call.command.endsWith('/wrangler'))).toHaveLength(1);
        expect(fixture.commands.filter(call => call.command === 'npm' && call.args[0] === 'run')).toHaveLength(1);
        expect(fixture.writes.map(write => write.name)).toEqual(['fcookbook-v0.1.0.artifact.json', 'fcookbook-v0.1.0.deployment.json']);
    });

    it('waits for mixed serving responses during recovery without rebuilding or redeploying the original artifact', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const run = (command: string, args: string[], settings: { env: Record<string, string> }) => {
            const output = fixture.run(command, args, settings);
            return command.endsWith('/wrangler') ? 'Upload complete; response interrupted' : output;
        };
        await expect(deployRelease(fixture.options, { ...fixture, run })).rejects.toThrow(/uncertain/i);
        const original = fixture.writes[0].bytes;
        const commandCount = fixture.commands.length;
        let metadataReads = 0;
        const fetch = async (input: string, init: RequestInit = {}) => {
            if (new URL(input).hostname === 'cookbook.example' && new URL(input).pathname === '/version.json') {
                metadataReads++;
                if (metadataReads === 2) return new Response('<html>old response</html>', { headers: { 'Content-Type': 'text/html' } });
            }
            return fixture.fetch(input, init);
        };
        const result = await deployRelease({ ...fixture.options, automatic: false }, { ...fixture, fetch });
        expect(result).toMatchObject({ state: 'already-deployed', recovered: true });
        expect(metadataReads).toBe(3);
        expect(fixture.delays).toEqual([5000]);
        expect(fixture.commands).toHaveLength(commandCount);
        expect(fixture.writes[0].bytes.equals(original)).toBe(true);
        expect(fixture.writes.filter(write => write.name.endsWith('.artifact.json'))).toHaveLength(1);
        expect(fixture.writes.filter(write => write.name.endsWith('.deployment.json'))).toHaveLength(1);
    });

    it('builds once, retains checksummed bytes before Wrangler and records a separately verified deployment', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const result = await deployRelease(fixture.options, fixture);
        expect(result).toMatchObject({ state: 'deployed', tag: 'v0.1.0', revision, versionId: '12345678-1234-1234-1234-123456789abc' });
        expect(fixture.commands.filter(call => call.command === 'npm' && call.args[0] === 'run').map(call => call.args)).toEqual([['run', 'build']]);
        const wrangler = fixture.commands.find(call => call.command.endsWith('/wrangler'))!;
        expect(wrangler.args).toEqual(['deploy', '--config', 'wrangler.json', '--message', `v0.1.0@${revision}`]);
        expect(wrangler.env.CLOUDFLARE_API_TOKEN).toBe('cloudflare-private-token');
        expect(fixture.commands.filter(call => call.command === 'npm').every(call => !call.env.CLOUDFLARE_API_TOKEN && !call.env.GH_TOKEN && !call.env.GITHUB_TOKEN)).toBe(true);
        expect(fixture.writes.map(write => write.name)).toEqual(['fcookbook-v0.1.0.artifact.json', 'fcookbook-v0.1.0.deployment.json']);
        const record = JSON.parse(fixture.writes[1].bytes.toString());
        expect(record).toMatchObject({ tag: 'v0.1.0', commit: revision, artifactSha256: result.digest, cloudflareVersionId: result.versionId });
        expect(readFileSync(join(fixture.root, 'dist/assets/app.js'), 'utf8')).toBe('recipe');
    });

    it.each([true, false])('reuses original retained bytes after a failed upload without another build (automatic=%s)', async automatic => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const failedRun = { ...fixture, run: (command: string, args: string[], settings: { env: Record<string, string> }) => {
            if (command.endsWith('/wrangler')) throw new Error('Wrangler upload failed');
            return fixture.run(command, args, settings);
        } };
        await expect(deployRelease(fixture.options, failedRun)).rejects.toThrow('Wrangler upload failed');
        const original = fixture.writes[0].bytes;
        const result = await deployRelease({ ...fixture.options, automatic }, fixture);
        expect(result.state).toBe('deployed');
        expect(fixture.commands.filter(call => call.command === 'npm' && call.args[0] === 'run')).toHaveLength(1);
        expect(fixture.writes.filter(write => write.name.endsWith('.artifact.json'))).toHaveLength(1);
        expect(fixture.writes[0].bytes.equals(original)).toBe(true);
    });

    it('rejects manual retry with no retained artifact before any build or upload', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        await expect(deployRelease({ ...fixture.options, automatic: false }, fixture)).rejects.toThrow(/original artifact.*rerun.*automatic/i);
        expect(fixture.commands).toEqual([]);
        expect(fixture.writes).toEqual([]);
    });

    it('rejects an upload whose server checksum differs before invoking Wrangler', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const fetch = async (input: string, init: RequestInit = {}) => {
            const response = await fixture.fetch(input, init);
            if (new URL(input).hostname === 'uploads.github.com') return new Response(JSON.stringify({ id: 1, digest: `sha256:${'0'.repeat(64)}` }), { status: 201 });
            return response;
        };
        await expect(deployRelease(fixture.options, { ...fixture, fetch })).rejects.toThrow(/artifact.*checksum/i);
        expect(fixture.commands.some(call => call.command.endsWith('/wrangler'))).toBe(false);
    });

    it.each(['moved tag', 'newer release'])('rechecks %s immediately before Wrangler and refuses the changed candidate', async change => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const fetch = async (input: string, init: RequestInit = {}) => {
            const url = new URL(input);
            if (fixture.writes.length && change === 'moved tag' && url.pathname.includes('/git/ref/')) return new Response(JSON.stringify({ object: { type: 'commit', sha: 'a'.repeat(40) } }));
            if (fixture.writes.length && change === 'newer release' && url.pathname.endsWith('/releases')) return new Response(JSON.stringify([{ ...release, tag_name: 'v0.2.0' }]));
            return fixture.fetch(input, init);
        };
        await expect(deployRelease(fixture.options, { ...fixture, fetch })).rejects.toThrow(/expected full commit|newer stable/i);
        expect(fixture.commands.some(call => call.command.endsWith('/wrangler'))).toBe(false);
        expect(fixture.writes.some(write => write.name.endsWith('.deployment.json'))).toBe(false);
    });

    it.each(['build', 'retention', 'smoke'])('stops on %s failure and preserves publication without a success record', async failure => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const run = (command: string, args: string[], settings: { env: Record<string, string> }) => {
            if (failure === 'build' && command === 'npm' && args[0] === 'run') throw new Error('build failure');
            return fixture.run(command, args, settings);
        };
        const fetch = async (input: string, init: RequestInit = {}) => {
            if (failure === 'retention' && new URL(input).hostname === 'uploads.github.com') return new Response('unavailable', { status: 503 });
            if (failure === 'smoke' && new URL(input).hostname === 'cookbook.example') return new Response('<html>wrong</html>', { headers: { 'Content-Type': 'text/html' } });
            return fixture.fetch(input, init);
        };
        await expect(deployRelease(fixture.options, { ...fixture, run, fetch })).rejects.toThrow();
        if (failure !== 'smoke') expect(fixture.commands.some(call => call.command.endsWith('/wrangler'))).toBe(false);
        expect(fixture.writes.some(write => write.name.endsWith('.deployment.json'))).toBe(false);
        expect(fixture.writes.every(write => write.name.endsWith('.artifact.json'))).toBe(true);
    });

    it('inspects an uncertain prior upload and skips Wrangler when the original artifact is already serving', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        await deployRelease(fixture.options, fixture);
        const commandCount = fixture.commands.length;
        const writeCount = fixture.writes.length;
        const result = await deployRelease({ ...fixture.options, automatic: false }, fixture);
        expect(result).toMatchObject({ state: 'already-deployed', tag: 'v0.1.0', revision, versionId: '12345678-1234-1234-1234-123456789abc' });
        expect(fixture.commands).toHaveLength(commandCount);
        expect(fixture.writes).toHaveLength(writeCount);
    });

    it.each(['unreachable', 'malformed', 'newer version', 'same version wrong commit'])('refuses upload when current production is %s', async invalid => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const fetch = async (input: string, init: RequestInit = {}) => {
            if (new URL(input).hostname !== 'cookbook.example') return fixture.fetch(input, init);
            if (invalid === 'unreachable') return new Response('unavailable', { status: 503 });
            if (invalid === 'malformed') return new Response('{', { headers: { 'Content-Type': 'application/json' } });
            return new Response(JSON.stringify({ version: invalid === 'newer version' ? '0.2.0' : '0.1.0', commit: 'a'.repeat(40), builtAt: '2026-12-04T12:00:00.000Z' }), { headers: { 'Content-Type': 'application/json' } });
        };
        await expect(deployRelease(fixture.options, { ...fixture, fetch })).rejects.toThrow(/current production/i);
        expect(fixture.commands.some(call => call.command.endsWith('/wrangler'))).toBe(false);
    });

    it.each(['Uploaded fcookbook', 'Current Version ID: not-a-version-id'])('treats missing or malformed Cloudflare version ID as uncertain deployment (%s)', async output => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const run = (command: string, args: string[], settings: { env: Record<string, string> }) => {
            const result = fixture.run(command, args, settings);
            return command.endsWith('/wrangler') ? output : result;
        };
        await expect(deployRelease(fixture.options, { ...fixture, run })).rejects.toThrow(/Cloudflare version.*uncertain/i);
        expect(fixture.writes.some(write => write.name.endsWith('.deployment.json'))).toBe(false);
    });

    it('recovers the real active Cloudflare ID and missing success record without redeploying verified bytes', async () => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const run = (command: string, args: string[], settings: { env: Record<string, string> }) => {
            const result = fixture.run(command, args, settings);
            return command.endsWith('/wrangler') ? 'Uploaded but version ID missing' : result;
        };
        await expect(deployRelease(fixture.options, { ...fixture, run })).rejects.toThrow(/uncertain/i);
        const commandCount = fixture.commands.length;
        const result = await deployRelease({ ...fixture.options, automatic: false }, fixture);
        expect(result).toMatchObject({ state: 'already-deployed', tag: 'v0.1.0', revision, versionId: '12345678-1234-1234-1234-123456789abc', recovered: true });
        expect(fixture.commands).toHaveLength(commandCount);
        expect(fixture.writes.filter(write => write.name.endsWith('.deployment.json'))).toHaveLength(1);
    });

    it.each(['HTTP error', 'API failure', 'malformed response', 'mixed rollout', 'no deployment', 'invalid version ID', 'changing active version'])('keeps recovery uncertain on Cloudflare %s and performs no upload', async invalid => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        await deployRelease(fixture.options, fixture);
        const commandCount = fixture.commands.length;
        const writeCount = fixture.writes.length;
        let reads = 0;
        const fetch = async (input: string, init: RequestInit = {}) => {
            if (new URL(input).hostname !== 'api.cloudflare.com') return fixture.fetch(input, init);
            if (invalid === 'malformed response') return new Response('{');
            reads++;
            const versions = [{ version_id: invalid === 'invalid version ID' ? 'invalid' : invalid === 'changing active version' && reads > 1 ? 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' : '12345678-1234-1234-1234-123456789abc', percentage: invalid === 'mixed rollout' ? 50 : 100 }];
            if (invalid === 'mixed rollout') versions.push({ version_id: 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', percentage: 50 });
            return new Response(JSON.stringify({ success: invalid !== 'API failure', result: { deployments: invalid === 'no deployment' ? [] : [{ strategy: 'percentage', versions }] } }), { status: invalid === 'HTTP error' ? 403 : 200 });
        };
        await expect(deployRelease({ ...fixture.options, automatic: false }, { ...fixture, fetch })).rejects.toThrow(/uncertain/i);
        expect(fixture.commands).toHaveLength(commandCount);
        expect(fixture.writes).toHaveLength(writeCount);
    });

    it.each(['GitHub token', 'Cloudflare token', 'account ID', 'public URL', 'insecure public URL', 'credential URL', 'Worker name', 'Supabase URL', 'publishable key'])('rejects missing or unsafe %s before building or retaining assets', async invalid => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        const options = { ...fixture.options, environment: { ...fixture.options.environment } };
        if (invalid === 'GitHub token') options.token = '';
        if (invalid === 'Cloudflare token') options.cloudflareToken = '';
        if (invalid === 'account ID') options.accountId = '../other';
        if (invalid === 'public URL') options.productionUrl = '';
        if (invalid === 'insecure public URL') options.productionUrl = 'http://cookbook.example';
        if (invalid === 'credential URL') options.productionUrl = 'https://user:password@cookbook.example';
        if (invalid === 'Worker name') writeFileSync(join(fixture.root, 'wrangler.json'), JSON.stringify({ name: '../other' }));
        if (invalid === 'Supabase URL') options.environment.VITE_SUPABASE_URL = '';
        if (invalid === 'publishable key') options.environment.VITE_SUPABASE_PUBLISHABLE_KEY = 'sb_secret_private';
        await expect(deployRelease(options, fixture)).rejects.toThrow(/deployment configuration/i);
        expect(fixture.commands).toEqual([]);
        expect(fixture.writes).toEqual([]);
    });

    it.each(['checksum', 'commit', 'Cloudflare ID'])('rejects a conflicting existing deployment record %s during no-op recovery', async invalid => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        await deployRelease(fixture.options, fixture);
        const record = JSON.parse(fixture.writes[1].bytes.toString());
        if (invalid === 'commit') record.commit = 'a'.repeat(40);
        if (invalid === 'Cloudflare ID') record.cloudflareVersionId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
        fixture.writes[1].bytes = Buffer.from(JSON.stringify({ ...record, changed: true }));
        if (invalid !== 'checksum') fixture.assets[1].digest = `sha256:${createHash('sha256').update(fixture.writes[1].bytes).digest('hex')}`;
        const commandCount = fixture.commands.length;
        await expect(deployRelease({ ...fixture.options, automatic: false }, fixture)).rejects.toThrow(/deployment record/i);
        expect(fixture.commands).toHaveLength(commandCount);
    });

    it.each(['same candidate', 'older release'])('refuses legacy HTML metadata after a prior recorded deployment of %s', async recorded => {
        const { deployRelease } = await import(moduleUrl);
        const fixture = deploymentFixture();
        if (recorded === 'same candidate') await deployRelease(fixture.options, fixture);
        const priorCommandCount = fixture.commands.filter(call => call.command.endsWith('/wrangler')).length;
        const fetch = async (input: string, init: RequestInit = {}) => {
            const url = new URL(input);
            if (url.hostname === 'cookbook.example') return new Response('<html>legacy</html>', { headers: { 'Content-Type': 'text/html' } });
            if (recorded === 'older release' && url.pathname.endsWith('/releases')) return new Response(JSON.stringify([release, {
                ...release, id: 6, tag_name: 'v0.0.9', assets: [{ name: 'fcookbook-v0.0.9.deployment.json' }]
            }]));
            return fixture.fetch(input, init);
        };
        await expect(deployRelease(fixture.options, { ...fixture, fetch })).rejects.toThrow(/legacy.*recorded deployment/i);
        expect(fixture.commands.filter(call => call.command.endsWith('/wrangler'))).toHaveLength(priorCommandCount);
    });
});

describe('deployment CLI boundary', () => {
    it('executes the trusted workflow controller against unchanged retained candidate bytes instead of its obsolete script', async () => {
        const { createArtifact } = await import(pathToFileURL(resolve('scripts/build-release-artifact.mjs')).href);
        const fixture = deploymentFixture();
        fixture.run('npm', ['run', 'build'], { env: {} });
        const artifact = createArtifact({ root: fixture.root, tag: 'v0.1.0', revision, builtAt: '2026-12-04T12:00:00.000Z', environment: fixture.options.environment, nodeVersion: '24.23.0', npmVersion: '11.21.3' });
        mkdirSync(join(fixture.root, 'scripts'));
        writeFileSync(join(fixture.root, 'scripts/deploy-release.mjs'), "throw new Error('Obsolete candidate deployment controller must not execute');\n");
        mkdirSync(join(fixture.root, '.deploy-controller/scripts'), { recursive: true });
        for (const file of ['deploy-release.mjs', 'build-release-artifact.mjs']) {
            writeFileSync(join(fixture.root, '.deploy-controller/scripts', file), readFileSync(join('scripts', file)));
        }
        const output = join(fixture.root, 'output');
        const trace = join(fixture.root, 'trace');
        const preload = join(fixture.root, 'preload.mjs');
        const retained = { id: 1, name: 'fcookbook-v0.1.0.artifact.json', digest: `sha256:${artifact.digest}` };
        writeFileSync(preload, `
            import { appendFileSync } from 'node:fs';
            const artifact = Buffer.from(${JSON.stringify(artifact.bytes.toString('base64'))}, 'base64');
            const files = JSON.parse(artifact).files;
            const release = ${JSON.stringify({ ...release, assets: [retained] })};
            globalThis.fetch = async (input, init = {}) => {
                const url = new URL(input);
                appendFileSync(${JSON.stringify(trace)}, JSON.stringify({ method: init.method ?? 'GET', url: url.href }) + '\\n');
                if (url.hostname === 'api.cloudflare.com') return new Response(JSON.stringify({ success: true, result: { deployments: [{ strategy: 'percentage', versions: [{ version_id: '12345678-1234-1234-1234-123456789abc', percentage: 100 }] }] } }));
                if (url.hostname === 'cookbook.example') {
                    const path = url.pathname === '/login' ? 'index.html' : url.pathname.slice(1);
                    const file = files.find(file => file.path === path);
                    return new Response(Buffer.from(file.base64, 'base64'), { headers: { 'Content-Type': path === 'version.json' ? 'application/json' : path.endsWith('.html') ? 'text/html' : 'text/javascript', 'Cache-Control': 'no-store' } });
                }
                if (url.hostname === 'uploads.github.com') return new Response(JSON.stringify({ id: 2 }), { status: 201 });
                if (url.pathname.endsWith('/releases/assets/1')) return new Response(artifact);
                if (url.pathname.includes('/git/ref/')) return new Response(JSON.stringify({ object: { type: 'commit', sha: ${JSON.stringify(revision)} } }));
                if (url.pathname.endsWith('/releases')) return new Response(JSON.stringify([release]));
                if (url.pathname.endsWith('/releases/tags/v0.1.0')) return new Response(JSON.stringify(release));
                throw new Error('Unexpected fixture URL');
            };
        `);
        const workflow = parseDocument(readFileSync('.github/workflows/deploy.yml', 'utf8')).toJS() as { jobs: { deploy: { steps: { id?: string; run?: string }[] } } };
        const command = workflow.jobs.deploy.steps.find(step => step.id === 'deploy')!.run!;
        const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, ...command.split(' ').slice(1)], {
            cwd: fixture.root, encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_REPOSITORY: 'owner/repo', GH_TOKEN: 'private-github-token',
                CLOUDFLARE_API_TOKEN: 'private-cloudflare-token', CLOUDFLARE_ACCOUNT_ID: fixture.options.accountId, PRODUCTION_URL: fixture.options.productionUrl,
                ...fixture.options.environment, RELEASE_TAG: 'v0.1.0', RELEASE_REVISION: revision, AUTOMATIC_DEPLOY: 'false', GITHUB_OUTPUT: output }
        });
        expect(result.error).toBeUndefined();
        expect(result.status, result.stderr).toBe(0);
        expect(readFileSync(output, 'utf8')).toContain(`state=already-deployed\nartifact-sha256=${artifact.digest}\n`);
        const calls = readFileSync(trace, 'utf8').trim().split('\n').map(line => JSON.parse(line) as { method: string; url: string });
        expect(calls.filter(call => call.method === 'POST').map(call => new URL(call.url).searchParams.get('name'))).toEqual(['fcookbook-v0.1.0.deployment.json']);
        expect(readFileSync(join(fixture.root, 'dist/assets/app.js'), 'utf8')).toBe('recipe');
        expect(result.stdout + result.stderr).not.toMatch(/private-github-token|private-cloudflare-token/);
    });

    function cli(args: string[], env: Record<string, string> = {}) {
        const root = mkdtempSync(join(tmpdir(), 'cookbook-deploy-cli-'));
        roots.push(root);
        const output = join(root, 'output');
        const calls = join(root, 'api-calls');
        const preload = join(root, 'preload.mjs');
        writeFileSync(preload, `import { appendFileSync } from 'node:fs';
            const responses = ${JSON.stringify({
                '/repos/owner/repo/releases/tags/v0.1.0': release,
                '/repos/owner/repo/git/ref/tags/v0.1.0': { object: { type: 'commit', sha: revision } },
                '/repos/owner/repo/releases?per_page=100&page=1': [release]
            })};
            globalThis.fetch = async input => {
                appendFileSync(${JSON.stringify(calls)}, 'read\\n');
                const url = new URL(input);
                return new Response(JSON.stringify(responses[url.pathname + url.search]));
            };`);
        const result = spawnSync(process.execPath, ['--import', pathToFileURL(preload).href, resolve('scripts/deploy-release.mjs'), ...args], {
            cwd: root, encoding: 'utf8', env: { PATH: process.env.PATH, GITHUB_REPOSITORY: 'owner/repo', GH_TOKEN: 'private-token-not-to-log', RELEASE_TAG: 'v0.1.0', RELEASE_REVISION: revision, GITHUB_OUTPUT: output, ...env }
        });
        expect(result.error).toBeUndefined();
        return { result, output, calls };
    }

    it('executes the actual select CLI and writes validated tag and full SHA outputs', () => {
        const { result, output, calls } = cli(['select']);
        expect(result.status, result.stderr).toBe(0);
        expect(existsSync(output), 'CLI writes its actual validated outputs').toBe(true);
        expect(readFileSync(output, 'utf8')).toBe(`tag=v0.1.0\nrevision=${revision}\n`);
        expect(existsSync(calls)).toBe(true);
        expect(result.stdout + result.stderr).not.toContain('private-token-not-to-log');
    });

    it.each([[], ['typo'], ['--help'], ['select', 'extra']].map(args => ({ args })))('rejects unsupported arguments $args before network or mutation', ({ args }) => {
        const { result, calls, output } = cli(args);
        expect(result.status).toBe(1);
        expect(result.stderr).toMatch(/command/i);
        expect(existsSync(calls)).toBe(false);
        expect(existsSync(output)).toBe(false);
    });

    it('requires the Actions output destination before resolving a release', () => {
        const { result, calls } = cli(['select'], { GITHUB_OUTPUT: '' });
        expect(result.status).toBe(1);
        expect(result.stderr).toMatch(/GITHUB_OUTPUT/);
        expect(existsSync(calls)).toBe(false);
    });

    it('requires an explicit automatic/retry mode before the deploy command can do work', () => {
        const { result, calls } = cli(['deploy'], { AUTOMATIC_DEPLOY: 'maybe' });
        expect(result.status).toBe(1);
        expect(result.stderr).toMatch(/AUTOMATIC_DEPLOY/);
        expect(existsSync(calls)).toBe(false);
    });

    const invalidSelectionConfigs: Record<string, string>[] = [{ GH_TOKEN: '' }, { GITHUB_REPOSITORY: '../repo' }];
    it.each(invalidSelectionConfigs)('rejects missing or unsafe release selection configuration %j before API access', env => {
        const { result, calls } = cli(['select'], env);
        expect(result.status).toBe(1);
        expect(result.stderr).toMatch(/release selection configuration/i);
        expect(existsSync(calls)).toBe(false);
    });
});

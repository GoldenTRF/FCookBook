// @vitest-environment node
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const roots: string[] = [];
const revision = '0123456789abcdef0123456789abcdef01234567';
const environment = { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example' };
const builtAt = '2026-12-04T12:00:00.000Z';
const moduleUrl = pathToFileURL(resolve('scripts/build-release-artifact.mjs')).href;
function fixture() {
    const root = mkdtempSync(join(tmpdir(), 'cookbook-release-'));
    roots.push(root);
    mkdirSync(join(root, 'dist/assets'), { recursive: true });
    writeFileSync(join(root, 'package.json'), JSON.stringify({ version: '0.1.0' }));
    writeFileSync(join(root, 'dist/index.html'), '<html><script src="/assets/app.js"></script></html>');
    writeFileSync(join(root, 'dist/assets/app.js'), 'console.log("recipe");');
    return root;
}
afterEach(() => roots.splice(0).forEach(root => rmSync(root, { recursive: true, force: true })));

describe('release artifact metadata', () => {
    it('packages original assets with matching package version, exact commit and UTC build time', async () => {
        const { createArtifact } = await import(moduleUrl);
        const root = fixture();
        const result = createArtifact({ root, tag: 'v0.1.0', revision, builtAt, environment, nodeVersion: '24.23.0', npmVersion: '11.21.3' });
        expect(result).toMatchObject({ digest: expect.stringMatching(/^[a-f0-9]{64}$/) });
        const artifact = JSON.parse(result.bytes.toString('utf8'));
        expect(artifact.provenance).toMatchObject({ tag: 'v0.1.0', version: '0.1.0', commit: revision, builtAt, nodeVersion: '24.23.0', npmVersion: '11.21.3' });
        expect(artifact.provenance.environmentSha256).toMatch(/^[a-f0-9]{64}$/);
        expect(result.bytes.toString()).not.toContain(environment.VITE_SUPABASE_PUBLISHABLE_KEY);
        const files = Object.fromEntries(artifact.files.map((file: { path: string; base64: string }) => [file.path, Buffer.from(file.base64, 'base64').toString('utf8')]));
        expect(JSON.parse(files['version.json'])).toEqual({ version: '0.1.0', commit: revision, builtAt });
        expect(files._headers).toBe('/version.json\n  Content-Type: application/json; charset=utf-8\n  Cache-Control: no-store\n');
        expect(files['assets/app.js']).toBe('console.log("recipe");');
        expect(readFileSync(join(root, 'dist/version.json'), 'utf8')).toBe(files['version.json']);
        expect(createHash('sha256').update(result.bytes).digest('hex')).toBe(result.digest);
    });

    it.each([
        { tag: 'master' }, { tag: 'v0.1.0-beta.1' }, { tag: 'v0.01.0' }, { tag: 'v0.2.0' },
        { revision: 'master' }, { revision: `${revision}\n` }, { builtAt: 'not-a-date' },
        { builtAt: '2026-12-04' }, { environment: { ...environment, VITE_SUPABASE_URL: '' } },
        { environment: { ...environment, VITE_SUPABASE_URL: 'http://example.supabase.co' } },
        { environment: { ...environment, VITE_SUPABASE_URL: 'https://user:password@example.supabase.co' } },
        { environment: { ...environment, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_do_not_ship' } },
        { environment: { ...environment, VITE_SUPABASE_PUBLISHABLE_KEY: '' } }
    ])('rejects invalid or inconsistent release build input %j before writing metadata', async override => {
        const { createArtifact } = await import(moduleUrl);
        const root = fixture();
        expect(() => createArtifact({ root, tag: 'v0.1.0', revision, builtAt, environment,
            nodeVersion: '24.23.0', npmVersion: '11.21.3', ...override })).toThrow(/release build input/i);
        expect(readFileSync(join(root, 'dist/index.html'), 'utf8')).toContain('app.js');
        expect(existsSync(join(root, 'dist/version.json'))).toBe(false);
    });

    it('rejects symbolic links instead of packaging files outside the built assets', async () => {
        const { createArtifact } = await import(moduleUrl);
        const root = fixture();
        writeFileSync(join(root, 'private.txt'), 'private-value');
        symlinkSync(join(root, 'private.txt'), join(root, 'dist/leak.txt'));
        expect(() => createArtifact({ root, tag: 'v0.1.0', revision, builtAt, environment,
            nodeVersion: '24.23.0', npmVersion: '11.21.3' })).toThrow(/regular files/i);
    });

    it.each(['version.json', '_headers', 'dist'])('rejects a %s symbolic link before any write outside dist', async path => {
        const { createArtifact } = await import(moduleUrl);
        const root = fixture();
        const outside = join(root, 'outside');
        if (path === 'dist') {
            mkdirSync(outside);
            writeFileSync(join(outside, 'index.html'), 'original');
            rmSync(join(root, 'dist'), { recursive: true });
            symlinkSync(outside, join(root, 'dist'));
        } else {
            writeFileSync(outside, 'original');
            symlinkSync(outside, join(root, 'dist', path));
        }
        expect(() => createArtifact({ root, tag: 'v0.1.0', revision, builtAt, environment,
            nodeVersion: '24.23.0', npmVersion: '11.21.3' })).toThrow(/regular files|asset directory/i);
        expect(path === 'dist' ? existsSync(join(outside, 'version.json')) : readFileSync(outside, 'utf8')).toBe(path === 'dist' ? false : 'original');
    });
});

describe('retained release artifact', () => {
    it('restores the original asset bytes and metadata into a clean deployment directory', async () => {
        const { createArtifact, restoreArtifact } = await import(moduleUrl);
        const original = createArtifact({ root: fixture(), tag: 'v0.1.0', revision, builtAt, environment,
            nodeVersion: '24.23.0', npmVersion: '11.21.3' });
        const root = fixture();
        writeFileSync(join(root, 'dist/stale.js'), 'stale');
        const provenance = restoreArtifact({ root, bytes: original.bytes, digest: original.digest, tag: 'v0.1.0', revision, environment });
        expect(provenance).toEqual(original.provenance);
        expect(readFileSync(join(root, 'dist/assets/app.js'), 'utf8')).toBe('console.log("recipe");');
        expect(JSON.parse(readFileSync(join(root, 'dist/version.json'), 'utf8'))).toEqual({ version: '0.1.0', commit: revision, builtAt });
        expect(existsSync(join(root, 'dist/stale.js'))).toBe(false);
    });

    it.each(['checksum', 'tag', 'commit', 'environment', 'format', 'parent path', 'absolute path', 'backslash path', 'NUL path', 'file directory collision', 'duplicate path', 'base64', 'missing metadata', 'wrong metadata', 'cache headers'])('rejects %s corruption before replacing any deployment files', async corruption => {
        const { createArtifact, restoreArtifact } = await import(moduleUrl);
        const original = createArtifact({ root: fixture(), tag: 'v0.1.0', revision, builtAt, environment,
            nodeVersion: '24.23.0', npmVersion: '11.21.3' });
        const artifact = JSON.parse(original.bytes.toString());
        if (corruption === 'format') artifact.format = 9;
        if (corruption === 'parent path') artifact.files[0].path = '../outside.txt';
        if (corruption === 'absolute path') artifact.files[0].path = '/tmp/outside.txt';
        if (corruption === 'backslash path') artifact.files[0].path = 'assets\\outside.txt';
        if (corruption === 'NUL path') artifact.files.find((file: { path: string }) => file.path === 'assets/app.js').path = 'assets/invalid\0.txt';
        if (corruption === 'file directory collision') artifact.files.push({ path: 'assets', base64: '' });
        if (corruption === 'duplicate path') artifact.files.push(artifact.files[0]);
        if (corruption === 'base64') artifact.files[0].base64 = '!!!';
        if (corruption === 'missing metadata') artifact.files = artifact.files.filter((file: { path: string }) => file.path !== 'version.json');
        if (corruption === 'wrong metadata') artifact.files.find((file: { path: string }) => file.path === 'version.json').base64 = Buffer.from(JSON.stringify({ version: '0.1.0', commit: 'a'.repeat(40), builtAt })).toString('base64');
        if (corruption === 'cache headers') artifact.files.find((file: { path: string }) => file.path === '_headers').base64 = Buffer.from('/version.json\n  Cache-Control: public\n').toString('base64');
        const bytes = Buffer.from(JSON.stringify(artifact));
        const root = fixture();
        const digest = corruption === 'checksum' ? '0'.repeat(64) : createHash('sha256').update(bytes).digest('hex');
        expect(() => restoreArtifact({ root, bytes, digest,
            tag: corruption === 'tag' ? 'v0.2.0' : 'v0.1.0',
            revision: corruption === 'commit' ? 'a'.repeat(40) : revision,
            environment: corruption === 'environment' ? { ...environment, VITE_SUPABASE_URL: 'https://other.supabase.co' } : environment
        })).toThrow(/artifact/i);
        expect(readFileSync(join(root, 'dist/index.html'), 'utf8')).toContain('app.js');
        expect(existsSync(join(root, 'outside.txt'))).toBe(false);
    });
});

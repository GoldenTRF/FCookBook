import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const stableTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
export const fullRevision = /^[a-f0-9]{40}$/;
const metadataHeaders = '/version.json\n  Content-Type: application/json; charset=utf-8\n  Cache-Control: no-store\n';
const environmentFingerprint = environment => sha256(JSON.stringify({
    VITE_SUPABASE_URL: environment.VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: environment.VITE_SUPABASE_PUBLISHABLE_KEY
}));
export const validBuildEnvironment = environment => URL.canParse(environment?.VITE_SUPABASE_URL ?? '') &&
    new URL(environment.VITE_SUPABASE_URL).protocol === 'https:' &&
    !new URL(environment.VITE_SUPABASE_URL).username && !new URL(environment.VITE_SUPABASE_URL).password &&
    /^sb_publishable_[A-Za-z0-9_-]+$/.test(environment?.VITE_SUPABASE_PUBLISHABLE_KEY ?? '');

export function createArtifact({ root, tag, revision, builtAt, environment, nodeVersion, npmVersion }) {
    const { version } = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    if (!stableTag.test(tag ?? '') || tag !== `v${version}` || !fullRevision.test(revision ?? '') ||
        !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(builtAt ?? '') ||
        !Number.isFinite(Date.parse(builtAt)) || new Date(builtAt).toISOString() !== builtAt ||
        !validBuildEnvironment(environment)) {
        throw new Error('Invalid release build input.');
    }
    const directory = join(root, 'dist');
    if (!lstatSync(directory).isDirectory()) throw new Error('Invalid release asset directory.');
    const paths = new Set(['version.json', '_headers']);
    function collect(relative = '') {
        for (const entry of readdirSync(join(directory, relative), { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
            const path = relative ? `${relative}/${entry.name}` : entry.name;
            if (entry.isDirectory()) collect(path);
            else if (entry.isFile()) paths.add(path);
            else throw new Error('Release assets must contain only regular files and directories.');
        }
    }
    collect();
    writeFileSync(join(directory, 'version.json'), JSON.stringify({ version, commit: revision, builtAt }) + '\n');
    writeFileSync(join(directory, '_headers'), metadataHeaders);
    const files = [...paths].sort().map(path => ({ path, base64: readFileSync(join(directory, path)).toString('base64') }));
    const provenance = { tag, version, commit: revision, builtAt, nodeVersion, npmVersion,
        environmentSha256: environmentFingerprint(environment) };
    const bytes = Buffer.from(JSON.stringify({ format: 1, provenance, files }) + '\n');
    return { bytes, digest: sha256(bytes), provenance };
}

export function restoreArtifact({ root, bytes, digest, tag, revision, environment }) {
    const artifact = JSON.parse(bytes.toString('utf8'));
    const provenance = artifact.provenance;
    if (!/^[a-f0-9]{64}$/.test(digest ?? '') || sha256(bytes) !== digest || artifact.format !== 1 ||
        !stableTag.test(tag ?? '') || !fullRevision.test(revision ?? '') ||
        provenance?.tag !== tag || provenance?.version !== tag.slice(1) || provenance?.commit !== revision ||
        provenance?.environmentSha256 !== environmentFingerprint(environment) || !Array.isArray(artifact.files)) {
        throw new Error('Invalid retained release artifact provenance or checksum.');
    }
    const paths = new Set();
    const decoded = new Map();
    for (const file of artifact.files) {
        if (typeof file.path !== 'string' || !file.path || file.path.startsWith('/') || file.path.includes('\\') || file.path.includes('\0') ||
            file.path.split('/').some(part => !part || part === '.' || part === '..') || paths.has(file.path) ||
            typeof file.base64 !== 'string' || Buffer.from(file.base64, 'base64').toString('base64') !== file.base64) {
            throw new Error('Invalid retained release artifact asset path or content.');
        }
        paths.add(file.path);
        decoded.set(file.path, Buffer.from(file.base64, 'base64'));
    }
    for (const path of paths) {
        const parts = path.split('/');
        while (parts.length > 1) {
            parts.pop();
            if (paths.has(parts.join('/'))) throw new Error('Invalid retained release artifact file and directory collision.');
        }
    }
    const expectedMetadata = JSON.stringify({ version: provenance.version, commit: revision, builtAt: provenance.builtAt });
    if (!decoded.has('version.json') || !decoded.has('index.html') ||
        decoded.get('version.json').toString().trim() !== expectedMetadata ||
        decoded.get('_headers')?.toString() !== metadataHeaders) {
        throw new Error('Invalid retained release artifact metadata or cache headers.');
    }
    const directory = join(root, 'dist');
    rmSync(directory, { recursive: true, force: true });
    for (const [path, bytes] of decoded) {
        const destination = join(directory, path);
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, bytes);
    }
    return provenance;
}

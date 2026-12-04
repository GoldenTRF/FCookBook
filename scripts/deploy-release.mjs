import { spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { createArtifact, fullRevision, restoreArtifact, sha256, stableTag, validBuildEnvironment } from './build-release-artifact.mjs';
const versionUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

async function request(path, token, fetch, binary = false) {
    const response = await fetch(`https://api.github.com${path}`, {
        headers: { Accept: binary ? 'application/octet-stream' : 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28' }
    });
    if (!response.ok) throw new Error(`GitHub release API request failed (${response.status}).`);
    return binary ? Buffer.from(await response.arrayBuffer()) : response.json();
}

export async function selectRelease({ repository, tag, revision, token }, { fetch = globalThis.fetch } = {}) {
    if (!token || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository ?? '') ||
        repository.split('/').some(part => part === '.' || part === '..')) throw new Error('Invalid release selection configuration.');
    if (!stableTag.test(tag ?? '') || (revision && !fullRevision.test(revision))) throw new Error('Invalid release tag or revision.');
    const release = await request(`/repos/${repository}/releases/tags/${tag}`, token, fetch);
    if (release.immutable === true) throw new Error('Immutable releases require artifact attachment before publication; this deployment flow is disabled.');
    if (release.tag_name !== tag || release.draft !== false || release.prerelease !== false || !release.published_at) {
        throw new Error('Deployment requires an existing published stable release.');
    }
    let ref = await request(`/repos/${repository}/git/ref/tags/${tag}`, token, fetch);
    if (ref.object?.type === 'tag' && fullRevision.test(ref.object.sha ?? '')) {
        ref = await request(`/repos/${repository}/git/tags/${ref.object.sha}`, token, fetch);
    }
    if (ref.object?.type !== 'commit' || !fullRevision.test(ref.object?.sha ?? '') || (revision && ref.object.sha !== revision)) {
        throw new Error('Release tag must identify the expected full commit revision.');
    }
    const selectedVersion = tag.slice(1).split('.').map(BigInt);
    let hasRecordedDeployment = false;
    for (let page = 1; ; page++) {
        const releases = await request(`/repos/${repository}/releases?per_page=100&page=${page}`, token, fetch);
        for (const candidate of releases) {
            if (candidate.draft || candidate.prerelease || !candidate.published_at || !stableTag.test(candidate.tag_name ?? '')) continue;
            if (candidate.assets?.some(asset => asset.name === `fcookbook-${candidate.tag_name}.deployment.json`)) hasRecordedDeployment = true;
            const version = candidate.tag_name.slice(1).split('.').map(BigInt);
            for (let index = 0; index < 3; index++) {
                if (version[index] > selectedVersion[index]) throw new Error('A newer stable release already exists; refusing stale deployment.');
                if (version[index] < selectedVersion[index]) break;
            }
        }
        if (releases.length < 100) break;
    }
    return { tag, revision: ref.object.sha, release, hasRecordedDeployment };
}

export async function smokeCheck({ productionUrl, provenance, files }, { fetch = globalThis.fetch } = {}) {
    if (!URL.canParse(productionUrl) || new URL(productionUrl).protocol !== 'https:') throw new Error('Invalid production URL.');
    const response = await fetch(new URL('/version.json', productionUrl).href, { cache: 'no-store' });
    if (!response.ok || !/^application\/json(?:;|$)/i.test(response.headers.get('content-type') ?? '') ||
        !/\bno-store\b/i.test(response.headers.get('cache-control') ?? '')) throw new Error('Release smoke failed: metadata status, content type or cache headers.');
    let metadata;
    try { metadata = await response.json(); } catch { throw new Error('Release smoke failed: invalid metadata JSON.'); }
    if (metadata?.version !== provenance.version || metadata?.commit !== provenance.commit || metadata?.builtAt !== provenance.builtAt) {
        throw new Error('Release smoke failed: metadata does not identify the retained artifact.');
    }
    for (const file of files) {
        if (file.path === '_headers' || file.path === 'version.json') continue;
        const asset = await fetch(new URL(`/${file.path}`, productionUrl).href, { cache: 'no-store' });
        if (!asset.ok || sha256(Buffer.from(await asset.arrayBuffer())) !== sha256(Buffer.from(file.base64, 'base64'))) {
            throw new Error('Release smoke failed: static asset status or bytes.');
        }
    }
    const nested = await fetch(new URL('/login', productionUrl).href, { cache: 'no-store', headers: { Accept: 'text/html' } });
    if (!nested.ok || !/text\/html/i.test(nested.headers.get('content-type') ?? '') ||
        sha256(Buffer.from(await nested.arrayBuffer())) !== sha256(Buffer.from(files.find(file => file.path === 'index.html').base64, 'base64'))) {
        throw new Error('Release smoke failed: nested SPA navigation.');
    }
    return metadata;
}

async function waitForSmoke(options, fetch, sleep) {
    const maxAttempts = 12;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try { return await smokeCheck(options, { fetch }); }
        catch (error) {
            if (attempt === maxAttempts - 1) throw error;
            await sleep(5000);
        }
    }
}

function runProcess(command, args, options) {
    const result = spawnSync(command, args, { ...options, encoding: 'utf8' });
    if (result.error || result.status !== 0) throw new Error('Release deployment command failed; inspect the workflow stage.');
    return result.stdout;
}

async function uploadAsset(repository, releaseId, name, bytes, token, fetch) {
    const response = await fetch(`https://uploads.github.com/repos/${repository}/releases/${releaseId}/assets?name=${encodeURIComponent(name)}`, {
        method: 'POST', body: bytes, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-GitHub-Api-Version': '2022-11-28' }
    });
    if (!response.ok) throw new Error(`Release artifact retention failed (${response.status}).`);
    return response.json();
}

async function activeCloudflareVersion({ root, accountId, cloudflareToken }, fetch) {
    const { name } = JSON.parse(readFileSync(join(root, 'wrangler.json'), 'utf8'));
    const response = await fetch(`https://api.cloudflare.com/client/v4/accounts/${accountId}/workers/scripts/${name}/deployments`, {
        headers: { Authorization: `Bearer ${cloudflareToken}` }
    });
    let result;
    try { result = await response.json(); } catch { throw new Error('Cloudflare deployment state is uncertain: invalid API response.'); }
    const deployment = result.result?.deployments?.[0];
    const version = deployment?.versions?.[0];
    if (!response.ok || result.success !== true || deployment?.strategy !== 'percentage' ||
        deployment?.versions?.length !== 1 || version?.percentage !== 100 || !versionUuid.test(version?.version_id ?? '')) {
        throw new Error('Cloudflare deployment state is uncertain: API error or ambiguous active rollout.');
    }
    return version.version_id;
}

export async function deployRelease(options, { fetch = globalThis.fetch, run = runProcess, clock = () => new Date(), sleep = delay } = {}) {
    const config = JSON.parse(readFileSync(join(options.root, 'wrangler.json'), 'utf8'));
    const url = URL.canParse(options.productionUrl) ? new URL(options.productionUrl) : undefined;
    if (!options.token || !options.cloudflareToken || !/^[a-f0-9]{32}$/i.test(options.accountId ?? '') ||
        !/^[A-Za-z0-9_-]+$/.test(config.name ?? '') || !url || url.protocol !== 'https:' || url.username || url.password ||
        !validBuildEnvironment(options.environment)) throw new Error('Invalid deployment configuration; check required credentials and public build variables.');
    const selected = await selectRelease(options, { fetch });
    const { root, repository, tag, token, environment, productionUrl, cloudflareToken, accountId } = options;
    const revision = selected.revision;
    const childEnv = { ...process.env, ...environment };
    delete childEnv.CLOUDFLARE_API_TOKEN;
    delete childEnv.GH_TOKEN;
    delete childEnv.GITHUB_TOKEN;
    const name = `fcookbook-${tag}.artifact.json`;
    const retained = selected.release.assets.find(asset => asset.name === name);
    let artifact;
    if (retained) {
        artifact = { bytes: await request(`/repos/${repository}/releases/assets/${retained.id}`, token, fetch, true), digest: retained.digest?.replace(/^sha256:/, '') };
    } else {
        if (!options.automatic) throw new Error('The original artifact is missing; rerun the original automatic release workflow.');
        const npmVersion = run('npm', ['--version'], { cwd: root, env: childEnv }).trim();
        run('npm', ['run', 'build'], { cwd: root, env: childEnv });
        artifact = createArtifact({ root, tag, revision, environment, builtAt: clock().toISOString(), nodeVersion: process.versions.node, npmVersion });
        const uploaded = await uploadAsset(repository, selected.release.id, name, artifact.bytes, token, fetch);
        if (uploaded.digest !== `sha256:${artifact.digest}`) throw new Error('Retained artifact server checksum does not match the original build.');
    }
    const provenance = restoreArtifact({ root, bytes: artifact.bytes, digest: artifact.digest, tag, revision, environment });
    const files = JSON.parse(artifact.bytes.toString()).files;
    const recordName = `fcookbook-${tag}.deployment.json`;
    const recordDeployment = versionId => uploadAsset(repository, selected.release.id, recordName, Buffer.from(JSON.stringify({
        tag, commit: revision, artifactSha256: artifact.digest, cloudflareVersionId: versionId, deployedAt: clock().toISOString()
    })), token, fetch);
    const currentResponse = await fetch(new URL('/version.json', productionUrl).href, { cache: 'no-store' });
    if (!currentResponse.ok) throw new Error('Cannot inspect current production metadata; deployment remains unverified.');
    if (/^application\/json(?:;|$)/i.test(currentResponse.headers.get('content-type') ?? '')) {
        let current;
        try { current = await currentResponse.json(); } catch { throw new Error('Cannot parse current production metadata.'); }
        if (!stableTag.test(`v${current?.version}`)) throw new Error('Invalid current production version metadata.');
        const currentVersion = current.version.split('.').map(BigInt);
        const candidateVersion = provenance.version.split('.').map(BigInt);
        for (let index = 0; index < 3; index++) {
            if (currentVersion[index] > candidateVersion[index]) throw new Error('Current production is newer; refusing a downgrade.');
            if (currentVersion[index] < candidateVersion[index]) break;
        }
        if (current.version === provenance.version) {
            if (current.commit !== revision || current.builtAt !== provenance.builtAt) throw new Error('Current production has conflicting metadata for the same release.');
            const versionId = await activeCloudflareVersion(options, fetch);
            await waitForSmoke({ productionUrl, provenance, files }, fetch, sleep);
            if (await activeCloudflareVersion(options, fetch) !== versionId) throw new Error('Cloudflare deployment state is uncertain: active version changed during verification.');
            const recorded = selected.release.assets.find(asset => asset.name === recordName);
            if (recorded) {
                const bytes = await request(`/repos/${repository}/releases/assets/${recorded.id}`, token, fetch, true);
                if (recorded.digest !== `sha256:${sha256(bytes)}`) throw new Error('The deployment record checksum is invalid.');
                const record = JSON.parse(bytes.toString());
                if (record.tag !== tag || record.commit !== revision || record.artifactSha256 !== artifact.digest || record.cloudflareVersionId !== versionId) {
                    throw new Error('The deployment record conflicts with verified production.');
                }
            } else await recordDeployment(versionId);
            return { state: 'already-deployed', tag, revision, digest: artifact.digest, versionId, recovered: !recorded };
        }
    } else if (selected.hasRecordedDeployment) throw new Error('Legacy HTML metadata is forbidden after a recorded deployment. Inspect current production before retry.');
    await selectRelease({ ...options, revision }, { fetch });
    const output = run(join(root, 'node_modules/.bin/wrangler'), ['deploy', '--config', 'wrangler.json', '--message', `${tag}@${revision}`], {
        cwd: root, env: { ...childEnv, CLOUDFLARE_API_TOKEN: cloudflareToken, CLOUDFLARE_ACCOUNT_ID: accountId }
    });
    const versionId = output.match(/Current Version ID:\s*([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})(?![a-f0-9-])/i)?.[1];
    if (!versionId) throw new Error('Cloudflare version ID was not reported; deployment state is uncertain. Inspect production before retry.');
    await waitForSmoke({ productionUrl, provenance, files }, fetch, sleep);
    await recordDeployment(versionId);
    return { state: 'deployed', tag, revision, digest: artifact.digest, versionId };
}

async function main() {
    const args = process.argv.slice(2);
    if (args.length !== 1 || !['select', 'deploy'].includes(args[0])) throw new Error('Expected exactly one command: select or deploy.');
    if (!process.env.GITHUB_OUTPUT) throw new Error('GITHUB_OUTPUT is required before release deployment work.');
    appendFileSync(process.env.GITHUB_OUTPUT, '');
    const options = { root: process.cwd(), repository: process.env.GITHUB_REPOSITORY, tag: process.env.RELEASE_TAG,
        revision: process.env.RELEASE_REVISION, token: process.env.GH_TOKEN };
    if (args[0] === 'select') {
        const selected = await selectRelease(options);
        appendFileSync(process.env.GITHUB_OUTPUT, `tag=${selected.tag}\nrevision=${selected.revision}\n`);
    } else {
        if (!['true', 'false'].includes(process.env.AUTOMATIC_DEPLOY)) throw new Error('AUTOMATIC_DEPLOY must be true or false.');
        const result = await deployRelease({ ...options,
            automatic: process.env.AUTOMATIC_DEPLOY === 'true', cloudflareToken: process.env.CLOUDFLARE_API_TOKEN,
            accountId: process.env.CLOUDFLARE_ACCOUNT_ID, productionUrl: process.env.PRODUCTION_URL,
            environment: { VITE_SUPABASE_URL: process.env.VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY: process.env.VITE_SUPABASE_PUBLISHABLE_KEY }
        });
        appendFileSync(process.env.GITHUB_OUTPUT, `state=${result.state}\nartifact-sha256=${result.digest}\ncloudflare-version-id=${result.versionId}\n`);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
    main().catch(error => { console.error(error.message); process.exitCode = 1; });
}

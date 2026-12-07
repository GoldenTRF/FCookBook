import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, lstatSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const productionUser = 'postgres.yzjuwjcurtxiqhfdmfsk';
const poolerHost = 'aws-0-eu-west-1.pooler.supabase.com';
const repo = 'GoldenTRF/FCookBook';
const stagingWorkflowId = 444152133;
const artifactName = 'fcookbook-staging-migration-manifest';
const artifactFile = 'staging-migration-manifest.json';
const releasePath = 'release';
const fullRevision = /^[a-f0-9]{40}$/i;
const migrationName = /^\d{14}_[a-z0-9_-]+\.sql$/i;
const sha256 = /^[a-f0-9]{64}$/;
const maxEvidenceBytes = 64 * 1024;

class ProductionPreviewError extends Error {}

function productionUrl(value) {
    const invalid = () => new ProductionPreviewError('Invalid production database URL.');
    if (!value) throw new ProductionPreviewError('Missing repository secret PRODUCTION_DB_URL.');
    if (value !== value.trim() || !URL.canParse(value)) throw invalid();
    const url = new URL(value);
    if (url.protocol !== 'postgresql:' || url.username !== productionUser || url.hostname !== poolerHost ||
        url.port !== '5432' || url.pathname !== '/postgres' || value.includes('#') || !url.password ||
        (url.search && url.search !== '?sslmode=require')) throw invalid();
    let password;
    try {
        password = encodeURIComponent(decodeURIComponent(url.password));
    } catch {
        throw invalid();
    }
    return `postgresql://${productionUser}:${password}@${poolerHost}:5432/postgres?sslmode=require`;
}

function releaseManifest() {
    try {
        const platform = join(releasePath, 'supabase');
        const directory = join(platform, 'migrations');
        if (![releasePath, platform, directory].every(path => lstatSync(path).isDirectory())) throw new Error();
        const entries = readdirSync(directory, { withFileTypes: true }).filter(entry => entry.name.endsWith('.sql'));
        if (!entries.length || entries.some(entry => !entry.isFile() || !migrationName.test(entry.name))) throw new Error();
        const names = entries.map(entry => entry.name).sort();
        if (new Set(names.map(name => name.slice(0, 14))).size !== names.length) throw new Error();
        return names.map(name => ({ name, sha256: createHash('sha256').update(readFileSync(join(directory, name))).digest('hex') }));
    } catch {
        throw new ProductionPreviewError('Invalid released migration manifest.');
    }
}

function parseEvidence(input) {
    try {
        if (!input || Buffer.byteLength(input) > maxEvidenceBytes) throw new Error();
        return JSON.parse(input);
    } catch {
        throw new ProductionPreviewError('Invalid staging migration evidence.');
    }
}

function compareManifest(manifest, migrations) {
    if (!fullRevision.test(manifest?.revision ?? '') || !Array.isArray(manifest?.migrations) ||
        manifest.migrations.length !== migrations.length || manifest.migrations.some((item, index) =>
            typeof item?.name !== 'string' || !migrationName.test(item.name) || typeof item.sha256 !== 'string' || !sha256.test(item.sha256) ||
            item.name !== migrations[index].name || item.sha256 !== migrations[index].sha256)) {
        throw new ProductionPreviewError('Staging migration evidence does not match the released migration files.');
    }
}

function github(args) {
    const { PATH, HOME, TMPDIR, GH_TOKEN } = process.env;
    const result = spawnSync('gh', args, {
        env: { PATH, HOME, TMPDIR, GH_TOKEN, GH_PROMPT_DISABLED: '1' }, encoding: 'utf8',
        maxBuffer: 1024 * 1024, timeout: 60 * 1000
    });
    if (result.status !== 0) throw new ProductionPreviewError('Unable to retrieve the staging workflow run or manifest from GitHub.');
    return result.stdout;
}

function recordEvidence(releaseRevision, stagingRunId) {
    if (!process.env.GH_TOKEN || !process.env.GITHUB_OUTPUT) throw new ProductionPreviewError('Missing staging evidence configuration.');
    const run = parseEvidence(github(['api', `repos/${repo}/actions/runs/${stagingRunId}`]));
    if (String(run?.id) !== stagingRunId || run.workflow_id !== stagingWorkflowId || run.status !== 'completed' ||
        run.conclusion !== 'success' || !['push', 'workflow_dispatch'].includes(run.event) || run.head_branch !== 'master' ||
        !fullRevision.test(run.head_sha ?? '') || run.repository?.full_name !== repo || run.head_repository?.full_name !== repo) {
        throw new ProductionPreviewError('Expected a successful Staging migrations run from master in this repository.');
    }

    const directory = mkdtempSync(join(tmpdir(), 'fcookbook-staging-evidence-'));
    try {
        github(['run', 'download', stagingRunId, '--repo', repo, '--name', artifactName, '--dir', directory]);
        const path = join(directory, artifactFile);
        const stat = lstatSync(path);
        if (!stat.isFile() || stat.size > maxEvidenceBytes) throw new ProductionPreviewError('Invalid staging migration evidence file.');
        const manifest = parseEvidence(readFileSync(path, 'utf8'));
        if (manifest?.revision !== run.head_sha) throw new ProductionPreviewError('Staging migration evidence does not match its run revision.');
        const migrations = releaseManifest();
        compareManifest(manifest, migrations);
        const evidence = JSON.stringify({ revision: run.head_sha, migrations, releaseRevision, stagingRunId });
        if (Buffer.byteLength(evidence) > maxEvidenceBytes) throw new ProductionPreviewError('Staging migration evidence exceeds the supported size.');
        appendFileSync(process.env.GITHUB_OUTPUT, `evidence=${evidence}\n`);
        console.log(`Verified ${migrations.length} migration file(s) for release ${releaseRevision} from staging run ${stagingRunId}.`);
    } finally {
        rmSync(directory, { recursive: true, force: true });
    }
}

function reportPlan(result, migrations) {
    const lines = `${result.stdout}\n${result.stderr}`.split('\n').map(line => line.trim());
    const pendingLines = lines.filter(line => line.startsWith('Would push migration '));
    const candidates = pendingLines.map(line => /^Would push migration ([a-z0-9_-]+\.sql)\.\.\.$/i.exec(line)?.[1]);
    const releasedNames = migrations.map(migration => migration.name);
    const expectedOrder = releasedNames.filter(name => candidates.includes(name));
    const upToDate = lines.includes('Remote database is up to date.');
    if (!pendingLines.length && upToDate) {
        console.log('No production migrations are pending.');
    } else if (!upToDate && candidates.length && candidates.length === expectedOrder.length &&
        candidates.every((name, index) => name === expectedOrder[index])) {
        for (const name of expectedOrder) console.log(`Pending production migration: ${name}`);
    } else {
        console.log('Pending production migrations could not be determined from CLI output.');
    }
}

function preview(releaseRevision, stagingRunId) {
    const evidence = parseEvidence(process.env.STAGING_EVIDENCE);
    if (evidence?.releaseRevision !== releaseRevision || evidence.stagingRunId !== stagingRunId) {
        throw new ProductionPreviewError('Staging migration evidence does not match this production preview.');
    }
    const migrations = releaseManifest();
    compareManifest(evidence, migrations);
    const target = productionUrl(process.env.PRODUCTION_DB_URL);
    const { PATH, HOME, TMPDIR, NPM_CONFIG_CACHE, npm_config_cache } = process.env;
    // Never print CLI streams because either may contain connection credentials.
    const result = spawnSync('npx', ['--offline', '--yes', 'supabase@3.5.0', 'db', 'push', `--remote=${target}`,
        '--dry-run', '--skip-vault', '--agent', 'no', '--workdir', releasePath], {
        env: { PATH, HOME, TMPDIR, NPM_CONFIG_CACHE, npm_config_cache }, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
        maxBuffer: 1024 * 1024, timeout: 5 * 60 * 1000
    });
    if (result.status !== 0) {
        const reason = Number.isInteger(result.status) ? `exit ${result.status}` : 'no exit status';
        throw new ProductionPreviewError(`Production migration dry-run failed (${reason}).`);
    }
    console.log('Production migration dry-run succeeded.');
    reportPlan(result, migrations);
}

try {
    const { GITHUB_REPOSITORY, RELEASE_REVISION, STAGING_RUN_ID } = process.env;
    if (GITHUB_REPOSITORY !== repo || !fullRevision.test(RELEASE_REVISION ?? '') || !/^[1-9]\d{0,15}$/.test(STAGING_RUN_ID ?? '')) {
        throw new ProductionPreviewError('Invalid production preview provenance.');
    }
    const command = process.argv[2];
    if (process.argv.length !== 3 || !['evidence', 'preview'].includes(command)) {
        throw new ProductionPreviewError('Expected an evidence or preview command.');
    }
    if (command === 'evidence') recordEvidence(RELEASE_REVISION, STAGING_RUN_ID);
    else preview(RELEASE_REVISION, STAGING_RUN_ID);
} catch (error) {
    console.error(error instanceof ProductionPreviewError ? error.message : 'Production migration preview failed.');
    process.exitCode = 1;
}

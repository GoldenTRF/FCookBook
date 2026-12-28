import { spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { applyReleaseMigrations, fullRevision, maxEvidenceBytes, migrationManifest, releasePath, ReleaseMigrationError } from './supabase-release-migrations.mjs';

const stageUser = 'postgres.ysncsphnwaizkeilvcvp';
const poolerHost = 'aws-0-eu-west-1.pooler.supabase.com';
const cliVersion = '3.5.0';

class StagingDeliveryError extends Error {}

function stagingUrl(value) {
    const invalid = () => new StagingDeliveryError('Invalid staging database URL.');
    if (!value || value !== value.trim() || !URL.canParse(value)) throw invalid();
    const url = new URL(value);
    if (url.protocol !== 'postgresql:' || url.username !== stageUser || url.hostname !== poolerHost ||
        url.port !== '5432' || url.pathname !== '/postgres' || value.includes('#') || !url.password ||
        (url.search && url.search !== '?sslmode=require')) {
        throw invalid();
    }
    let password;
    try {
        password = decodeURIComponent(url.password);
    } catch {
        throw invalid();
    }
    const encodedPassword = encodeURIComponent(password);
    return `postgresql://${stageUser}:${encodedPassword}@${poolerHost}:5432/postgres?sslmode=require`;
}

function runMigration(stage, target, action) {
    const args = ['--offline', '--yes', `supabase@${cliVersion}`, 'db', 'push',
        `--remote=${target}`, action, '--skip-vault', '--agent', 'no'];
    const { PATH, HOME, TMPDIR, NPM_CONFIG_CACHE, npm_config_cache } = process.env;
    // Both CLI streams can contain connection details. Keep the phase and exit status only.
    const result = spawnSync('npx', args, {
        env: { PATH, HOME, TMPDIR, NPM_CONFIG_CACHE, npm_config_cache },
        stdio: 'ignore',
        timeout: 5 * 60 * 1000
    });
    if (result.status !== 0) {
        const termination = Number.isInteger(result.status) ? `exit ${result.status}` : 'no exit status';
        throw new StagingDeliveryError(`Staging migration ${stage} failed (${termination}).`);
    }
}

try {
    const target = stagingUrl(process.env.STAGING_DB_URL);
    const args = process.argv.slice(2);
    const isRelease = args.length === 1 && args[0] === 'release';
    if (args.length && !isRelease) throw new StagingDeliveryError('Expected no arguments or the release command.');
    const revision = isRelease ? process.env.RELEASE_REVISION : process.env.STAGING_REVISION;
    if (!fullRevision.test(revision ?? '')) throw new StagingDeliveryError('Invalid staging revision.');
    const migrations = migrationManifest(isRelease ? releasePath : '.', 'staging');
    const evidence = JSON.stringify({ revision, migrations });
    if (isRelease) {
        const { GITHUB_OUTPUT } = process.env;
        if (!GITHUB_OUTPUT || Buffer.byteLength(evidence) > maxEvidenceBytes) throw new StagingDeliveryError('Invalid staging evidence configuration.');
        appendFileSync(GITHUB_OUTPUT, '');
        await applyReleaseMigrations({ environment: 'Staging', target, migrations });
        appendFileSync(GITHUB_OUTPUT, `evidence=${evidence}\n`);
    } else {
        runMigration('preview', target, '--dry-run');
        runMigration('push', target, '--yes');
        console.log(evidence);
    }
} catch (error) {
    console.error(error instanceof StagingDeliveryError || error instanceof ReleaseMigrationError ? error.message : 'Staging migration delivery failed.');
    process.exitCode = 1;
}

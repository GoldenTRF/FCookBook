import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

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

function migrationManifest() {
    const directory = 'supabase/migrations';
    try {
        if (!lstatSync(directory).isDirectory()) throw new Error();
        const entries = readdirSync(directory, { withFileTypes: true }).filter(entry => entry.name.endsWith('.sql'));
        if (entries.length === 0 || entries.some(entry => !entry.isFile() || !/^\d{14}_[a-z0-9_-]+\.sql$/i.test(entry.name))) {
            throw new Error();
        }
        const names = entries.map(entry => entry.name).sort();
        if (new Set(names.map(name => name.slice(0, 14))).size !== names.length) throw new Error();
        return names.map(name => ({
            name,
            sha256: createHash('sha256').update(readFileSync(join(directory, name))).digest('hex')
        }));
    } catch {
        throw new StagingDeliveryError('Invalid staging migration manifest.');
    }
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
    const revision = process.env.GITHUB_SHA;
    if (!/^[a-f0-9]{40}$/i.test(revision ?? '')) throw new StagingDeliveryError('Invalid staging revision.');
    const migrations = migrationManifest();
    runMigration('preview', target, '--dry-run');
    runMigration('push', target, '--yes');
    console.log(JSON.stringify({ revision, migrations }));
} catch (error) {
    console.error(error instanceof StagingDeliveryError ? error.message : 'Staging migration delivery failed.');
    process.exitCode = 1;
}

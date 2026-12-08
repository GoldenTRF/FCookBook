import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const releasePath = 'release';
export const fullRevision = /^[a-f0-9]{40}$/i;
const migrationName = /^\d{14}_[a-z0-9_-]+\.sql$/i;
export const maxEvidenceBytes = 64 * 1024;
export class ReleaseMigrationError extends Error {}

export function migrationManifest(workdir, label) {
    try {
        const platform = join(workdir, 'supabase');
        const directory = join(platform, 'migrations');
        if (![workdir, platform, directory].every(path => lstatSync(path).isDirectory())) throw new Error();
        const entries = readdirSync(directory, { withFileTypes: true }).filter(entry => entry.name.endsWith('.sql'));
        if (!entries.length || entries.some(entry => !entry.isFile() || !migrationName.test(entry.name))) throw new Error();
        const names = entries.map(entry => entry.name).sort();
        if (new Set(names.map(name => name.slice(0, 14))).size !== names.length) throw new Error();
        return names.map(name => ({
            name,
            sha256: createHash('sha256').update(readFileSync(join(directory, name))).digest('hex')
        }));
    } catch {
        throw new ReleaseMigrationError(`Invalid ${label} migration manifest.`);
    }
}

function runMigration(environment, target, phase, action) {
    const { PATH, HOME, TMPDIR, NPM_CONFIG_CACHE, npm_config_cache } = process.env;
    const result = spawnSync('npx', ['--offline', '--yes', 'supabase@3.5.0', 'db', 'push', `--remote=${target}`,
        action, '--skip-vault', '--agent', 'no', '--workdir', releasePath], {
        env: { PATH, HOME, TMPDIR, NPM_CONFIG_CACHE, npm_config_cache }, stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8',
        maxBuffer: 1024 * 1024, timeout: 5 * 60 * 1000
    });
    // The CLI streams can contain credentials. Only use them to recognize the pinned CLI's fixed status output.
    const lines = `${result.stdout}\n${result.stderr}`.split('\n').map(line => line.trim());
    if (result.status !== 0) {
        const reason = Number.isInteger(result.status) ? `exit ${result.status}` : 'no exit status';
        const divergence = lines.some(line => line.includes('Remote migration versions not found in local migrations directory') ||
            line.includes('Found local migration files to be inserted before the last migration on remote database.'));
        const hint = divergence ? ' Remote migration history diverges from this release.' : '';
        throw new ReleaseMigrationError(`${environment} migration ${phase} failed (${reason}).${hint}`);
    }
    return lines;
}

function migrationPlan(lines, migrations, environment) {
    const header = 'Would push these migrations:';
    const index = lines.indexOf(header);
    const current = lines.includes('Remote database is up to date.');
    const unexpected = lines.some(line => ['Skipping migrations', 'Would seed', 'Would create custom roles']
        .some(prefix => line.startsWith(prefix)));
    if (!unexpected && current && index === -1) return [];
    if (!unexpected && !current && index >= 0 && index === lines.lastIndexOf(header)) {
        const pending = [];
        for (const line of lines.slice(index + 1)) {
            if (!line.startsWith('• ')) break;
            pending.push(line.slice(2));
        }
        const names = migrations.map(migration => migration.name);
        if (pending.length && pending.length <= names.length &&
            names.slice(-pending.length).every((name, offset) => name === pending[offset])) return pending;
    }
    throw new ReleaseMigrationError(`Unrecognized ${environment.toLowerCase()} migration plan.`);
}

export async function applyReleaseMigrations({ environment, target, migrations, beforePush }) {
    const pending = migrationPlan(runMigration(environment, target, 'dry-run', '--dry-run'), migrations, environment);
    if (beforePush) await beforePush();
    if (!pending.length) {
        console.log(`No ${environment.toLowerCase()} migrations are pending.`);
        return;
    }
    for (const name of pending) console.log(`Pending ${environment.toLowerCase()} migration: ${name}`);
    runMigration(environment, target, 'push', '--yes');
    if (migrationPlan(runMigration(environment, target, 'verification', '--dry-run'), migrations, environment).length) {
        throw new ReleaseMigrationError(`${environment} still has pending migrations after the push.`);
    }
    console.log(`${environment} migration history is up to date.`);
}

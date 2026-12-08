import { selectRelease } from './deploy-release.mjs';
import { applyReleaseMigrations, fullRevision, maxEvidenceBytes, migrationManifest, releasePath, ReleaseMigrationError } from './supabase-release-migrations.mjs';

const productionUser = 'postgres.yzjuwjcurtxiqhfdmfsk';
const poolerHost = 'aws-0-eu-west-1.pooler.supabase.com';
const repository = 'GoldenTRF/FCookBook';

function productionUrl(value) {
    const invalid = () => new ReleaseMigrationError('Invalid production database URL.');
    if (!value) throw new ReleaseMigrationError('Missing repository secret PRODUCTION_DB_URL.');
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

function verifyStagingEvidence(value, revision, migrations) {
    let evidence;
    try {
        if (!value || Buffer.byteLength(value) > maxEvidenceBytes) throw new Error();
        evidence = JSON.parse(value);
    } catch {
        throw new ReleaseMigrationError('Invalid staging migration evidence.');
    }
    if (evidence?.revision !== revision) {
        throw new ReleaseMigrationError('Staging migration evidence does not match this release.');
    }
    if (!Array.isArray(evidence.migrations) || evidence.migrations.length !== migrations.length ||
        evidence.migrations.some((item, index) => item?.name !== migrations[index].name || item?.sha256 !== migrations[index].sha256)) {
        throw new ReleaseMigrationError('Staging migration evidence does not match the released migration files.');
    }
}

try {
    const { GITHUB_REPOSITORY, RELEASE_REVISION, RELEASE_TAG, AUTOMATIC_DEPLOY, STAGING_EVIDENCE, PRODUCTION_DB_URL, GH_TOKEN } = process.env;
    if (GITHUB_REPOSITORY !== repository || !fullRevision.test(RELEASE_REVISION ?? '') || !['true', 'false'].includes(AUTOMATIC_DEPLOY)) {
        throw new ReleaseMigrationError('Invalid production release provenance.');
    }
    const migrations = migrationManifest(releasePath, 'released');
    verifyStagingEvidence(STAGING_EVIDENCE, RELEASE_REVISION, migrations);
    console.log(`Verified ${migrations.length} staged migration file(s) for release ${RELEASE_REVISION}.`);
    const target = productionUrl(PRODUCTION_DB_URL);
    await applyReleaseMigrations({
        environment: 'Production', target, migrations,
        beforePush: async () => {
            let selected;
            try {
                selected = await selectRelease({ repository, tag: RELEASE_TAG, revision: RELEASE_REVISION, token: GH_TOKEN });
            } catch {
                throw new ReleaseMigrationError('Unable to confirm that the selected release is still current.');
            }
            if (AUTOMATIC_DEPLOY === 'false' && !selected.release.assets?.some(asset => asset.name === `fcookbook-${RELEASE_TAG}.artifact.json`)) {
                throw new ReleaseMigrationError('The original artifact is missing; rerun the original automatic release workflow.');
            }
        }
    });
} catch (error) {
    console.error(error instanceof ReleaseMigrationError ? error.message : 'Production migration delivery failed.');
    process.exitCode = 1;
}

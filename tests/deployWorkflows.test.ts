// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';
import { runWorkflow, type ExpressionContext } from './workflowExpression';

interface Step { id?: string; uses?: string; run?: string; env?: Record<string, string>; with?: Record<string, unknown>; if?: string; 'continue-on-error'?: boolean }
interface Job { if?: string; needs?: string | string[]; uses?: string; with?: Record<string, string>; permissions?: Record<string, string>; steps?: Step[]; outputs?: Record<string, string>; concurrency?: Record<string, unknown>; 'continue-on-error'?: boolean }
interface Workflow { on?: Record<string, unknown>; permissions?: Record<string, string>; concurrency?: Record<string, unknown>; jobs?: Record<string, Job> }
const path = '.github/workflows/deploy.yml';
function workflow(): Workflow {
    const parsed = parseDocument(existsSync(path) ? readFileSync(path, 'utf8') : '');
    expect(parsed.errors).toEqual([]);
    return (parsed.toJS() ?? {}) as Workflow;
}
const checkout = 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1';
const setupNode = 'actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce';

describe('release deployment workflow', () => {
    it('uses a trusted event controller with the exact released source retained as the working directory', () => {
        const steps = workflow().jobs?.deploy?.steps ?? [];
        expect(steps.filter(step => step.uses === checkout)).toEqual([
            expect.objectContaining({ with: { ref: '${{ needs.select.outputs.revision }}', 'persist-credentials': false } }),
            expect.objectContaining({ with: { ref: '${{ github.sha }}', path: '.deploy-controller', 'persist-credentials': false } })
        ]);
        const deploy = steps.find(step => step.id === 'deploy');
        expect(deploy?.run).toBe('node .deploy-controller/scripts/deploy-release.mjs deploy');
        expect(deploy).not.toHaveProperty('working-directory');
    });

    it('is disabled by default and accepts only an explicit reusable release or manual retry with one production lock', () => {
        const actual = workflow();
        expect(actual.on).toEqual({
            workflow_call: { inputs: { tag: { required: true, type: 'string' }, revision: { required: true, type: 'string' } },
                secrets: { CLOUDFLARE_API_TOKEN: { required: true }, STAGING_DB_URL: { required: false }, PRODUCTION_DB_URL: { required: false } } },
            workflow_dispatch: { inputs: { tag: { description: 'Existing published stable release tag to retry', required: true, type: 'string' } } }
        });
        expect(actual.permissions).toEqual({ contents: 'read' });
        expect(actual.concurrency).toEqual({ group: 'fcookbook-production', 'cancel-in-progress': false });
        expect(actual.jobs?.select?.if).toBe("vars.RELEASE_AUTOMATION_ENABLED == 'true' && github.ref == 'refs/heads/master'");
        expect(Object.keys(actual.jobs ?? {})).toEqual(['select', 'verify', 'staging', 'production', 'deploy']);
    });

    it('resolves before exact-SHA verification and runs the locked controller only after that verification succeeds', () => {
        const jobs = workflow().jobs!;
        expect(jobs?.verify).toEqual({ needs: 'select', permissions: { contents: 'read' }, uses: './.github/workflows/verify.yml', with: { revision: '${{ needs.select.outputs.revision }}' } });
        expect(jobs?.deploy?.needs).toEqual(['select', 'verify', 'production']);
        expect(jobs?.deploy?.permissions).toEqual({ contents: 'write' });
        const select = jobs?.select?.steps ?? [];
        expect(select[0]).toMatchObject({ uses: checkout, with: { ref: '${{ github.sha }}', 'persist-credentials': false } });
        expect(select[1]).toMatchObject({ uses: setupNode, with: { 'node-version-file': '.nvmrc', 'package-manager-cache': false } });
        expect(select[2]).toMatchObject({ id: 'select', run: 'node scripts/deploy-release.mjs select', env: { RELEASE_TAG: '${{ inputs.tag }}', RELEASE_REVISION: '${{ inputs.revision }}', GH_TOKEN: '${{ secrets.GITHUB_TOKEN }}' } });
        const deploy = jobs?.deploy?.steps ?? [];
        expect(deploy[0]).toMatchObject({ uses: checkout, with: { ref: '${{ needs.select.outputs.revision }}', 'persist-credentials': false } });
        expect(deploy[1]).toMatchObject({ uses: checkout, with: { ref: '${{ github.sha }}', path: '.deploy-controller', 'persist-credentials': false } });
        expect(deploy[2]).toMatchObject({ uses: setupNode, with: { 'node-version-file': '.nvmrc', cache: 'npm', 'cache-dependency-path': 'package-lock.json' } });
        expect(deploy[3]).toMatchObject({ run: 'npm ci' });
        expect(deploy[3].env).toBeUndefined();
        expect(deploy[4]).toMatchObject({ id: 'deploy', run: 'node .deploy-controller/scripts/deploy-release.mjs deploy', env: {
            RELEASE_TAG: '${{ needs.select.outputs.tag }}', RELEASE_REVISION: '${{ needs.select.outputs.revision }}',
            AUTOMATIC_DEPLOY: "${{ inputs.revision != '' && 'true' || 'false' }}", GH_TOKEN: '${{ secrets.GITHUB_TOKEN }}',
            CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}', CLOUDFLARE_ACCOUNT_ID: '${{ vars.CLOUDFLARE_ACCOUNT_ID }}',
            PRODUCTION_URL: '${{ vars.PRODUCTION_URL }}', VITE_SUPABASE_URL: '${{ vars.VITE_SUPABASE_URL }}',
            VITE_SUPABASE_PUBLISHABLE_KEY: '${{ vars.VITE_SUPABASE_PUBLISHABLE_KEY }}'
        } });
        for (const step of [...select, ...deploy]) {
            expect(step.if).toBeUndefined();
            expect(step['continue-on-error']).toBeUndefined();
        }
    });

    it('requires verified exact-release staging evidence and production success before publishing frontend assets', () => {
        const jobs = workflow().jobs!;
        expect(jobs.staging).toMatchObject({
            needs: ['select', 'verify'],
            concurrency: { group: 'fcookbook-staging-migrations', 'cancel-in-progress': false },
            outputs: { evidence: '${{ steps.stage.outputs.evidence }}' }
        });
        expect(jobs.production).toMatchObject({ needs: ['select', 'staging'] });
        for (const job of [jobs.staging, jobs.production, jobs.deploy]) {
            expect(job.if).toBeUndefined();
            expect(job['continue-on-error']).toBeUndefined();
            for (const step of job.steps ?? []) {
                expect(step.if).toBeUndefined();
                expect(step['continue-on-error']).toBeUndefined();
            }
        }

        const flags = jobs.staging.steps?.[0];
        expect(flags?.env).toEqual({
            STAGING_MIGRATIONS_ENABLED: '${{ vars.STAGING_MIGRATIONS_ENABLED }}',
            PRODUCTION_MIGRATION_APPLY_ENABLED: '${{ vars.PRODUCTION_MIGRATION_APPLY_ENABLED }}'
        });
        for (const job of [jobs.staging, jobs.production]) {
            expect(job.steps?.filter(step => step.uses === checkout)).toEqual([
                expect.objectContaining({ with: { ref: '${{ github.sha }}', 'persist-credentials': false } }),
                expect.objectContaining({ with: { ref: '${{ needs.select.outputs.revision }}', path: 'release', 'persist-credentials': false,
                    'sparse-checkout': '/supabase/migrations/', 'sparse-checkout-cone-mode': false } })
            ]);
            expect(job.steps?.at(-2)).toMatchObject({ run: 'npx --yes supabase@3.5.0 --version' });
        }
        expect(jobs.staging.steps?.at(-1)).toMatchObject({
            id: 'stage',
            run: 'node scripts/deploy-staging-migrations.mjs release',
            env: { STAGING_DB_URL: '${{ secrets.STAGING_DB_URL }}', RELEASE_REVISION: '${{ needs.select.outputs.revision }}' }
        });
        expect(jobs.production.steps?.at(-1)).toMatchObject({
            run: 'node scripts/deploy-production-migrations.mjs',
            env: { PRODUCTION_DB_URL: '${{ secrets.PRODUCTION_DB_URL }}', STAGING_EVIDENCE: '${{ needs.staging.outputs.evidence }}',
                RELEASE_TAG: '${{ needs.select.outputs.tag }}', RELEASE_REVISION: '${{ needs.select.outputs.revision }}', GH_TOKEN: '${{ secrets.GITHUB_TOKEN }}' }
        });
        const steps = Object.values(jobs).flatMap(job => job.steps ?? []);
        expect(steps.filter(step => step.env?.STAGING_DB_URL)).toEqual([jobs.staging.steps?.at(-1)]);
        expect(steps.filter(step => step.env?.PRODUCTION_DB_URL)).toEqual([jobs.production.steps?.at(-1)]);
    });

    it('removes the standalone preview dispatch from the shared production queue', () => {
        expect(existsSync('.github/workflows/production-migrations.yml')).toBe(false);
    });

    it.each([
        { staging: 'true', production: '', reason: 'PRODUCTION_MIGRATION_APPLY_ENABLED' },
        { staging: 'false', production: 'true', reason: 'STAGING_MIGRATIONS_ENABLED' },
        { staging: 'true', production: 'true', reason: '' }
    ])('fails before release staging unless both migration flags are explicitly true', ({ staging, production, reason }) => {
        const guard = workflow().jobs?.staging?.steps?.[0]?.run;
        expect(guard).toBeTypeOf('string');
        const result = spawnSync('bash', ['-e', '-c', guard!], { encoding: 'utf8',
            env: { PATH: process.env.PATH, STAGING_MIGRATIONS_ENABLED: staging, PRODUCTION_MIGRATION_APPLY_ENABLED: production } });
        expect(result.status).toBe(reason ? 1 : 0);
        if (reason) expect(result.stderr).toContain(reason + '=true');
    });
});

// Issue #215 guard: release.yml calls this workflow after a publication that may have skipped its own verify, so
// nothing inside it may skip silently, and its verify.yml call must keep every verification stage on.
describe('release deployment run', () => {
    const revision = 'a'.repeat(40);
    const enabled: ExpressionContext = { vars: { RELEASE_AUTOMATION_ENABLED: 'true' },
        github: { event_name: 'workflow_run', ref: 'refs/heads/master', sha: 'b'.repeat(40), event: {} } };
    // Every job that did not succeed in an enabled release run, and every verify.yml stage turned off.
    function gaps(deploy: Workflow): string[] {
        const results = runWorkflow(deploy.jobs!, enabled, {}, { select: { tag: 'v1.2.3', revision } });
        const skipped = Object.entries(results).filter(([, result]) => result !== 'success').map(([job, result]) => `${job}: ${result}`);
        const stages = ['code', 'database'].filter(stage => {
            const value = deploy.jobs?.verify?.with?.[stage] as unknown;
            return value !== undefined && value !== true && value !== 'true';
        }).map(stage => `verify.${stage}: off`);
        return [...skipped, ...stages];
    }

    it('runs every job to success with full verification for an enabled release from master', () => {
        expect(Object.keys(workflow().jobs!)).toEqual(['select', 'verify', 'staging', 'production', 'deploy']);
        expect(gaps(workflow())).toEqual([]);
    });

    it('detects a job that would skip silently or a verification stage turned off', () => {
        const extraIf = workflow();
        extraIf.jobs!.production!.if = "github.event_name == 'workflow_dispatch'";
        expect(gaps(extraIf)).toEqual(['production: skipped', 'deploy: skipped']);
        const noCode = workflow();
        noCode.jobs!.verify!.with = { ...noCode.jobs!.verify!.with, code: 'false' };
        expect(gaps(noCode)).toEqual(['verify.code: off']);
        const noDatabase = workflow();
        noDatabase.jobs!.verify!.with = { ...noDatabase.jobs!.verify!.with, database: false as unknown as string };
        expect(gaps(noDatabase)).toEqual(['verify.database: off']);
        const disabled = workflow();
        disabled.jobs!.select!.if = 'false';
        expect(gaps(disabled)).toEqual(['select: skipped', 'verify: skipped', 'staging: skipped', 'production: skipped', 'deploy: skipped']);
    });
});

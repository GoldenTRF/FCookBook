// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';

interface Step { id?: string; uses?: string; run?: string; env?: Record<string, string>; with?: Record<string, unknown>; if?: string; 'continue-on-error'?: boolean }
interface Job { if?: string; needs?: string | string[]; uses?: string; with?: Record<string, string>; permissions?: Record<string, string>; steps?: Step[]; outputs?: Record<string, string> }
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
            workflow_call: { inputs: { tag: { required: true, type: 'string' }, revision: { required: true, type: 'string' } }, secrets: { CLOUDFLARE_API_TOKEN: { required: true } } },
            workflow_dispatch: { inputs: { tag: { description: 'Existing published stable release tag to retry', required: true, type: 'string' } } }
        });
        expect(actual.permissions).toEqual({ contents: 'read' });
        expect(actual.concurrency).toEqual({ group: 'fcookbook-production', 'cancel-in-progress': false });
        expect(actual.jobs?.select?.if).toBe("vars.RELEASE_AUTOMATION_ENABLED == 'true' && github.ref == 'refs/heads/master'");
        expect(Object.keys(actual.jobs ?? {})).toEqual(['select', 'verify', 'deploy']);
    });

    it('resolves before exact-SHA verification and runs the locked controller only after that verification succeeds', () => {
        const jobs = workflow().jobs!;
        expect(jobs?.verify).toEqual({ needs: 'select', permissions: { contents: 'read' }, uses: './.github/workflows/verify.yml', with: { revision: '${{ needs.select.outputs.revision }}' } });
        expect(jobs?.deploy?.needs).toEqual(['select', 'verify']);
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
});

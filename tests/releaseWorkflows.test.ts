// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';

interface Step {
    id?: string;
    uses?: string;
    run?: string;
    with?: Record<string, unknown>;
    env?: Record<string, string>;
}
interface Job {
    if?: string;
    needs?: string | string[];
    uses?: string;
    with?: Record<string, unknown>;
    permissions?: Record<string, string>;
    secrets?: Record<string, string>;
    steps?: Step[];
    outputs?: Record<string, string>;
}
interface Workflow {
    on?: Record<string, unknown>;
    permissions?: Record<string, string>;
    concurrency?: { group: string; 'cancel-in-progress': boolean };
    jobs?: Record<string, Job>;
}

function releaseWorkflow(): Workflow {
    const file = '.github/workflows/release.yml';
    const document = parseDocument(existsSync(file) ? readFileSync(file, 'utf8') : '');
    expect(document.errors, 'valid release workflow YAML with no duplicate keys').toEqual([]);
    return (document.toJS() ?? {}) as Workflow;
}

describe('release entry workflow', () => {
    it('loads the publisher from the trusted event revision while preserving verified candidate files in the working directory', () => {
        const steps = releaseWorkflow().jobs?.publish?.steps ?? [];
        expect(steps.filter(step => step.uses?.startsWith('actions/checkout@'))).toEqual([
            expect.objectContaining({ with: { ref: '${{ needs.select.outputs.revision }}', 'persist-credentials': false } }),
            expect.objectContaining({ with: { ref: '${{ github.sha }}', path: '.release-controller', 'persist-credentials': false } })
        ]);
        const command = steps.find(step => step.id === 'publish');
        expect(command?.run).toBe('node .release-controller/scripts/release-publish.mjs');
        expect(command).not.toHaveProperty('working-directory');
    });

    it('stays inactive until explicit cutover and verifies the selected exact SHA before any release action', () => {
        const release = releaseWorkflow();
        expect(release.on).toEqual({ push: { branches: ['master'] }, workflow_dispatch: null });
        expect(release.permissions).toEqual({ contents: 'read' });
        expect(release.concurrency).toEqual({ group: 'release-${{ github.repository }}', 'cancel-in-progress': false });
        expect(release.jobs?.select?.if).toBe("vars.RELEASE_AUTOMATION_ENABLED == 'true' && github.ref == 'refs/heads/master'");
        expect(release.jobs?.select?.permissions).toEqual({ contents: 'read', issues: 'read', 'pull-requests': 'read' });
        expect(release.jobs?.select?.outputs).toEqual({ revision: '${{ steps.candidate.outputs.revision }}' });
        expect(release.jobs?.verify).toEqual({
            name: 'Verify release candidate',
            needs: 'select',
            permissions: { contents: 'read' },
            uses: './.github/workflows/verify.yml',
            with: { revision: '${{ needs.select.outputs.revision }}' }
        });
        expect(release.jobs?.propose?.needs).toBe('publish');
    });

    it('uses Release Please solely for proposals with an immutable pin and scoped repository token', () => {
        const propose = releaseWorkflow().jobs?.propose;
        expect(propose?.permissions).toEqual({ contents: 'write', issues: 'write', 'pull-requests': 'write' });
        expect(propose?.steps).toEqual([{
            name: 'Propose release',
            uses: 'googleapis/release-please-action@5c625bfb5d1ff62eadeeb3772007f7f66fdcf071',
            with: {
                token: '${{ secrets.GITHUB_TOKEN }}',
                'target-branch': 'master',
                'config-file': 'release-please-config.json',
                'manifest-file': '.release-please-manifest.json',
                'skip-github-release': true
            }
        }]);
    });

    it('publishes only after selected-SHA verification and deploys directly independently of the next proposal', () => {
        const release = releaseWorkflow();
        const publish = release.jobs?.publish;
        expect(publish?.needs).toEqual(['select', 'verify']);
        expect(publish?.permissions, 'publication must be able to update labels on the merged Release PR').toEqual({ contents: 'write', issues: 'write', 'pull-requests': 'write', actions: 'read' });
        expect(publish?.outputs).toEqual({ release_created: '${{ steps.publish.outputs.release_created }}',
            tag: '${{ steps.publish.outputs.tag }}', revision: '${{ steps.publish.outputs.revision }}' });
        expect(publish?.steps?.[0]).toMatchObject({ uses: 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
            with: { ref: '${{ needs.select.outputs.revision }}', 'persist-credentials': false } });
        expect(publish?.steps?.find(step => step.id === 'publish')).toMatchObject({
            run: 'node .release-controller/scripts/release-publish.mjs', env: { GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}', RELEASE_REVISION: '${{ needs.select.outputs.revision }}' }
        });
        expect(release.jobs?.deploy).toMatchObject({
            needs: 'publish', if: "needs.publish.outputs.release_created == 'true'",
            uses: './.github/workflows/deploy.yml', permissions: { contents: 'write', actions: 'read' },
            with: { tag: '${{ needs.publish.outputs.tag }}', revision: '${{ needs.publish.outputs.revision }}' }
        });
        expect(release.jobs?.deploy?.secrets).toEqual({
            CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}',
            STAGING_DB_URL: '${{ secrets.STAGING_DB_URL }}',
            PRODUCTION_DB_URL: '${{ secrets.PRODUCTION_DB_URL }}'
        });
        const select = release.jobs?.select?.steps;
        expect(select?.[0]).toMatchObject({ uses: 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
            with: { ref: '${{ github.sha }}', 'persist-credentials': false } });
        expect(select?.find(step => step.id === 'candidate')).toMatchObject({
            run: 'node scripts/release-publish.mjs select', env: { GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}', RELEASE_REVISION: '${{ github.sha }}' }
        });
    });
});

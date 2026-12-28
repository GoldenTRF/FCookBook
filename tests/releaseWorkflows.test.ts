// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';
import { interpolate, runWorkflow, type ExpressionContext } from './workflowExpression';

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
    it('loads the publisher from the trusted workflow event SHA while preserving verified candidate files in the working directory', () => {
        const steps = releaseWorkflow().jobs?.publish?.steps ?? [];
        // ADR 0005: controller code comes from github.sha, the revision the workflow definition was loaded from
        // (the default-branch tip under workflow_run), never from the CI head_sha or the candidate.
        expect(steps.filter(step => step.uses?.startsWith('actions/checkout@'))).toEqual([
            expect.objectContaining({ with: { ref: '${{ needs.select.outputs.revision }}', 'persist-credentials': false } }),
            expect.objectContaining({ with: { ref: '${{ github.sha }}', path: '.release-controller', 'persist-credentials': false } })
        ]);
        const command = steps.find(step => step.id === 'publish');
        expect(command?.run).toBe('node .release-controller/scripts/release-publish.mjs');
        expect(command).not.toHaveProperty('working-directory');
    });

    it('runs after CI or on manual dispatch and verifies the selected exact SHA unless CI already verified it', () => {
        const release = releaseWorkflow();
        expect(release.on).toEqual({ workflow_run: { workflows: ['CI'], types: ['completed'], branches: ['master'] }, workflow_dispatch: null });
        expect(release.permissions).toEqual({ contents: 'read' });
        expect(release.concurrency?.['cancel-in-progress']).toBe(false);
        expect(release.jobs?.select?.permissions).toEqual({ contents: 'read', issues: 'read', 'pull-requests': 'read' });
        expect(release.jobs?.select?.outputs).toEqual({ revision: '${{ steps.candidate.outputs.revision }}' });
        expect(release.jobs?.verify).toMatchObject({
            name: 'Verify release candidate',
            needs: 'select',
            permissions: { contents: 'read' },
            uses: './.github/workflows/verify.yml',
            with: { revision: '${{ needs.select.outputs.revision }}' }
        });
        expect(release.jobs?.verify?.with).toEqual({ revision: '${{ needs.select.outputs.revision }}' });
        expect(release.jobs?.propose?.needs).toBe('publish');
        expect(release.jobs?.propose?.if).toBe("${{ !cancelled() && needs.publish.result == 'success' }}");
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
            needs: 'publish', if: "${{ !cancelled() && needs.publish.result == 'success' && needs.publish.outputs.release_created == 'true' }}",
            uses: './.github/workflows/deploy.yml', permissions: { contents: 'write', actions: 'read' },
            with: { tag: '${{ needs.publish.outputs.tag }}', revision: '${{ needs.publish.outputs.revision }}' }
        });
        expect(release.jobs?.deploy?.secrets).toEqual({
            CLOUDFLARE_API_TOKEN: '${{ secrets.CLOUDFLARE_API_TOKEN }}',
            STAGING_DB_URL: '${{ secrets.STAGING_DB_URL }}',
            PRODUCTION_DB_URL: '${{ secrets.PRODUCTION_DB_URL }}'
        });
        const select = release.jobs?.select?.steps;
        // The selector code runs from github.sha (same revision as this workflow, ADR 0005); the CI-verified
        // head_sha is only the input revision it selects against.
        expect(select?.[0]).toMatchObject({ uses: 'actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1',
            with: { ref: '${{ github.sha }}', 'persist-credentials': false } });
        expect(select?.find(step => step.id === 'candidate')).toMatchObject({
            run: 'node scripts/release-publish.mjs select', env: { GITHUB_TOKEN: '${{ secrets.GITHUB_TOKEN }}', RELEASE_REVISION: '${{ github.event.workflow_run.head_sha || github.sha }}' }
        });
    });
});

describe('release after CI', () => {
    const repository = 'owner/fcookbook';
    const verifiedSha = 'a'.repeat(40);
    const candidateSha = 'c'.repeat(40);
    const tipSha = 'b'.repeat(40);
    function workflowRun(overrides: Record<string, unknown> = {}): ExpressionContext {
        return {
            vars: { RELEASE_AUTOMATION_ENABLED: 'true' },
            github: {
                event_name: 'workflow_run', ref: 'refs/heads/master', sha: tipSha, repository, run_id: '91',
                event: { workflow_run: { conclusion: 'success', event: 'push', head_branch: 'master', head_sha: verifiedSha,
                    head_repository: { full_name: repository }, ...overrides } }
            }
        };
    }
    function dispatch(ref = 'refs/heads/master'): ExpressionContext {
        return { vars: { RELEASE_AUTOMATION_ENABLED: 'true' }, github: { event_name: 'workflow_dispatch', ref, sha: tipSha, repository, run_id: '92', event: {} } };
    }
    // Every job's result in one run; a job that runs gets results[job] (default success). Uses GitHub's transitive
    // needs semantics, so a skipped verify must not silently skip propose and deploy (hosted run 52384512161).
    function run(context: ExpressionContext, selected: string, results: Record<string, string> = {}, releaseCreated = false) {
        return runWorkflow(releaseWorkflow().jobs!, context, results, {
            select: { revision: selected },
            publish: releaseCreated ? { release_created: 'true', tag: 'v1.2.3', revision: selected } : {}
        });
    }

    // Simulates select -> verify -> publish with the selected revision and the verification result.
    function simulate(context: ExpressionContext, selected: string, verifyResult = 'success') {
        const results = run(context, selected, { verify: verifyResult });
        return { select: results.select !== 'skipped', verify: results.verify !== 'skipped', publish: results.publish !== 'skipped' };
    }

    it('reuses the CI result when the selected revision is the verified head, including when no candidate is pending', () => {
        expect(simulate(workflowRun(), verifiedSha)).toEqual({ select: true, verify: false, publish: true });
    });

    it('verifies a pending candidate whose merge SHA differs from the CI-verified head and publishes only after success', () => {
        expect(simulate(workflowRun(), candidateSha)).toEqual({ select: true, verify: true, publish: true });
        expect(simulate(workflowRun(), candidateSha, 'failure')).toEqual({ select: true, verify: true, publish: false });
        expect(simulate(workflowRun(), candidateSha, 'cancelled')).toEqual({ select: true, verify: true, publish: false });
        expect(simulate(workflowRun(), '', 'failure')).toEqual({ select: true, verify: true, publish: false });
    });

    it.each([
        { scenario: 'failed CI', overrides: { conclusion: 'failure' } },
        { scenario: 'cancelled CI', overrides: { conclusion: 'cancelled' } },
        { scenario: 'PR CI', overrides: { event: 'pull_request' } },
        { scenario: 'manual CI', overrides: { event: 'workflow_dispatch' } },
        { scenario: 'another branch', overrides: { head_branch: 'feature' } },
        { scenario: 'a fork branch named master', overrides: { head_repository: { full_name: 'attacker/fcookbook' } } }
    ])('does nothing after $scenario', ({ overrides }) => {
        expect(simulate(workflowRun(overrides), verifiedSha)).toEqual({ select: false, verify: false, publish: false });
    });

    it('stays inactive until release automation is enabled', () => {
        for (const context of [workflowRun(), dispatch()]) {
            (context.vars as Record<string, string>).RELEASE_AUTOMATION_ENABLED = 'false';
            expect(simulate(context, verifiedSha)).toEqual({ select: false, verify: false, publish: false });
        }
    });

    it('always verifies on manual master dispatch, which has no CI result to reuse', () => {
        expect(simulate(dispatch(), tipSha)).toEqual({ select: true, verify: true, publish: true });
        expect(simulate(dispatch(), tipSha, 'failure')).toEqual({ select: true, verify: true, publish: false });
        expect(simulate(dispatch('refs/heads/feature'), tipSha)).toEqual({ select: false, verify: false, publish: false });
    });

    it('proposes the next release and deploys a created release when publication reused the CI result', () => {
        expect(run(workflowRun(), verifiedSha, {}, true)).toEqual(
            { select: 'success', verify: 'skipped', publish: 'success', propose: 'success', deploy: 'success' });
        expect(run(workflowRun(), verifiedSha)).toEqual(
            { select: 'success', verify: 'skipped', publish: 'success', propose: 'success', deploy: 'skipped' });
    });

    it('proposes and deploys after a verified candidate or manual dispatch', () => {
        expect(run(workflowRun(), candidateSha, {}, true)).toEqual(
            { select: 'success', verify: 'success', publish: 'success', propose: 'success', deploy: 'success' });
        expect(run(dispatch(), tipSha)).toEqual(
            { select: 'success', verify: 'success', publish: 'success', propose: 'success', deploy: 'skipped' });
    });

    it('neither proposes nor deploys when verification or publication did not succeed', () => {
        for (const verify of ['failure', 'cancelled']) {
            expect(run(workflowRun(), candidateSha, { verify }, true)).toEqual(
                { select: 'success', verify, publish: 'skipped', propose: 'skipped', deploy: 'skipped' });
        }
        for (const publish of ['failure', 'cancelled']) {
            expect(run(workflowRun(), verifiedSha, { publish }, true)).toMatchObject({ publish, propose: 'skipped', deploy: 'skipped' });
            expect(run(dispatch(), tipSha, { publish }, true)).toMatchObject({ publish, propose: 'skipped', deploy: 'skipped' });
        }
        expect(run(workflowRun(), '', { select: 'failure' }, true)).toEqual(
            { select: 'failure', verify: 'skipped', publish: 'skipped', propose: 'skipped', deploy: 'skipped' });
        const cancelledRun = { ...workflowRun(), status: { cancelled: true } };
        expect(run(cancelledRun, verifiedSha, {}, true)).toMatchObject({ publish: 'skipped', propose: 'skipped', deploy: 'skipped' });
    });

    it('lets only eligible runs enter the release lock', () => {
        const group = releaseWorkflow().concurrency!.group;
        expect(interpolate(group, workflowRun())).toBe(`release-${repository}`);
        expect(interpolate(group, dispatch())).toBe(`release-${repository}`);
        expect(interpolate(group, workflowRun({ conclusion: 'failure' }))).toBe(`release-skip-${repository}-91`);
    });
});

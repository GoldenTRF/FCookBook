// @vitest-environment node
import { readFileSync } from 'node:fs';
import { parseDocument } from 'yaml';
import { describe, expect, it } from 'vitest';
import { evaluate, interpolate, jobRuns, runWorkflow, type ExpressionContext } from './workflowExpression';

// Issue #215: staging reuses the CI result of the exact master revision instead of re-verifying it.
interface Job { if?: string; needs?: string | string[] }
const staging = parseDocument(readFileSync('.github/workflows/staging-migrations.yml', 'utf8')).toJS() as {
    concurrency: { group: string }; jobs: Record<string, Job>;
};
const repository = 'owner/fcookbook';
const verifiedSha = 'a'.repeat(40);
const tipSha = 'b'.repeat(40);

// By default CI verified the current master tip (github.sha under workflow_run).
function workflowRun(overrides: Record<string, unknown> = {}, sha = verifiedSha): ExpressionContext {
    return {
        vars: { STAGING_MIGRATIONS_ENABLED: 'true' },
        github: {
            event_name: 'workflow_run', ref: 'refs/heads/master', sha, repository, run_id: '77',
            event: { workflow_run: { conclusion: 'success', event: 'push', head_branch: 'master', head_sha: verifiedSha,
                head_repository: { full_name: repository }, ...overrides } }
        }
    };
}
function dispatch(ref = 'refs/heads/master'): ExpressionContext {
    return { vars: { STAGING_MIGRATIONS_ENABLED: 'true' }, github: { event_name: 'workflow_dispatch', ref, sha: tipSha, repository, run_id: '78', event: {} } };
}
// Simulates the run: the verify job decides first, then deploy sees its result.
function simulate(context: ExpressionContext, verifyResult = 'success') {
    const results = runWorkflow(staging.jobs, context, { verify: verifyResult });
    return { verify: results.verify !== 'skipped', deploy: results.deploy !== 'skipped' };
}

describe('staging migrations after CI', () => {
    it('deploys a successful master CI push without re-verifying it', () => {
        expect(simulate(workflowRun())).toEqual({ verify: false, deploy: true });
    });

    it.each([
        { scenario: 'failed CI', overrides: { conclusion: 'failure' } },
        { scenario: 'cancelled CI', overrides: { conclusion: 'cancelled' } },
        { scenario: 'skipped CI', overrides: { conclusion: 'skipped' } },
        { scenario: 'PR CI', overrides: { event: 'pull_request' } },
        { scenario: 'manual CI', overrides: { event: 'workflow_dispatch' } },
        { scenario: 'another branch', overrides: { head_branch: 'feature' } },
        { scenario: 'a fork branch named master', overrides: { head_repository: { full_name: 'attacker/fcookbook' } } },
        { scenario: 'a missing head repository', overrides: { head_repository: null } }
    ])('does not deploy or verify after $scenario', ({ overrides }) => {
        expect(simulate(workflowRun(overrides))).toEqual({ verify: false, deploy: false });
    });

    it('skips an older green CI (late finish or re-run) once master has moved on, since the newer CI covers it', () => {
        expect(simulate(workflowRun({}, tipSha))).toEqual({ verify: false, deploy: false });
        expect(interpolate(staging.concurrency.group, workflowRun({}, tipSha))).toBe('fcookbook-staging-migrations-skip-77');
    });

    it('stays inactive until staging is enabled', () => {
        for (const context of [workflowRun(), dispatch()]) {
            (context.vars as Record<string, string>).STAGING_MIGRATIONS_ENABLED = 'false';
            expect(simulate(context)).toEqual({ verify: false, deploy: false });
        }
    });

    it('keeps a manual master run that verifies first and deploys only after success', () => {
        expect(simulate(dispatch())).toEqual({ verify: true, deploy: true });
        expect(simulate(dispatch(), 'failure')).toEqual({ verify: true, deploy: false });
        expect(simulate(dispatch(), 'cancelled')).toEqual({ verify: true, deploy: false });
        expect(simulate(dispatch('refs/heads/feature'))).toEqual({ verify: false, deploy: false });
    });

    it('lets only deployable runs enter the shared staging lock, so ineligible runs never replace a pending deploy', () => {
        expect(interpolate(staging.concurrency.group, workflowRun())).toBe('fcookbook-staging-migrations');
        expect(interpolate(staging.concurrency.group, dispatch())).toBe('fcookbook-staging-migrations');
        expect(interpolate(staging.concurrency.group, workflowRun({ conclusion: 'failure' }))).toBe('fcookbook-staging-migrations-skip-77');
        expect(interpolate(staging.concurrency.group, workflowRun({ head_repository: { full_name: 'attacker/fcookbook' } })))
            .toBe('fcookbook-staging-migrations-skip-77');
    });
});

describe('workflow expression evaluator', () => {
    it('follows GitHub operator semantics used by the gates', () => {
        const context = { a: { b: 'X' }, empty: '' };
        expect(evaluate("a.b == 'x'", context)).toBe(true);
        expect(evaluate("a.missing || 'fallback'", context)).toBe('fallback');
        expect(evaluate("a.b && 'value'", context)).toBe('value');
        expect(evaluate("!(empty) && a.b != 'y'", context)).toBe(true);
        expect(evaluate("${{ 'it''s' }}", context)).toBe("it's");
        expect(evaluate('!cancelled()', { status: { cancelled: true } })).toBe(false);
        expect(evaluate("format('x-{0}-{1}', a.b, 'y')", context)).toBe('x-X-y');
        expect(() => evaluate('a.b + 1', context)).toThrow();
    });

    // GitHub's implicit success() and failure() look at the whole transitive needs chain, not only direct needs.
    it('treats a skipped or failed ancestor as breaking the implicit success() of a downstream job', () => {
        const publish = { publish: { result: 'success', outputs: { release_created: 'true' } } };
        expect(jobRuns(undefined, publish, {}, ['success', 'success'])).toBe(true);
        expect(jobRuns(undefined, publish, {}, ['skipped', 'success'])).toBe(false);
        expect(jobRuns("needs.publish.outputs.release_created == 'true'", publish, {}, ['skipped', 'success'])).toBe(false);
        expect(jobRuns('success()', publish, {}, ['failure', 'success'])).toBe(false);
        expect(jobRuns('failure()', publish, {}, ['failure', 'success'])).toBe(true);
        expect(jobRuns('failure()', publish, {}, ['skipped', 'success'])).toBe(false);
        expect(jobRuns("!cancelled() && needs.publish.result == 'success'", publish, {}, ['skipped', 'success'])).toBe(true);
        expect(jobRuns("!cancelled() && needs.publish.result == 'success'", publish, { status: { cancelled: true } }, ['success', 'success'])).toBe(false);
    });

    it('runs a workflow in needs order and passes each job the results of its whole ancestor chain', () => {
        const jobs = { a: {}, b: { needs: 'a', if: 'false' }, c: { needs: ['a', 'b'], if: '!cancelled()' }, d: { needs: 'c' } };
        expect(runWorkflow(jobs, {})).toEqual({ a: 'success', b: 'skipped', c: 'success', d: 'skipped' });
        expect(runWorkflow(jobs, {}, { a: 'failure' })).toEqual({ a: 'failure', b: 'skipped', c: 'success', d: 'skipped' });
        expect(runWorkflow({ a: {}, b: { needs: 'a' } }, {})).toEqual({ a: 'success', b: 'success' });
        expect(() => runWorkflow({ b: { needs: 'a' }, a: {} }, {})).toThrow();
    });
});

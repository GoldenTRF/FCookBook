# ADR 0005: Exact-candidate publication and release deployment

Date: 2026-12-04. Status: Owner-approved design; hosted CI/proposals accepted, publication recovery and deployment acceptance pending. Refines [ADR 0004](0004-release-driven-delivery.md). Supersedes its proposed use of unrestricted Release Please publication outputs for deployment.

## Context

The owner selected intermediate v0.1.0 to exercise the delivery process, automatic deployment after publication and manual retry after a deployment failure. Production currently deploys on pushes to master through Cloudflare Workers Builds, according to the owner. The local application and CI are not yet committed or accepted on hosted Actions.

Release Please's action can prepare release PRs and publish merged pending release PRs, but its publication interface does not accept an expected candidate SHA. A check of master followed by unrestricted publication leaves a race: the upstream action can discover a different or additional merged candidate after that check. Checking the tag afterward cannot undo incorrect publication.

## Decision

Use the pinned official Release Please action only for proposing version/changelog PRs. Use a bounded publisher for GitHub tags/releases that selects an authorized Release Please candidate, requires successful verification of its exact revision and writes that full SHA explicitly. Reject ambiguous candidates, inconsistent version files, unsuccessful current-head CI and conflicting tags. Publication recovery must preserve an existing matching tag/release rather than overwrite history.

The owner approved this split explicitly. GitHub's repository-scoped GITHUB_TOKEN is the initial credential; the owner approves bot PR CI runs and reviews/merges the release PR. No unattended App installation or broad PAT is introduced.

Hosted recovery refinement: workflow-run `pull_requests` can be empty even when exact-head PR CI succeeded. In that case require the commit-associated-PR endpoint to confirm the candidate number, full head SHA, source/target repositories and branches. Explicit mismatched associations remain invalid; the newest eligible failed/pending run cannot be bypassed by an older success. Publication controller code comes from the trusted workflow event SHA in a separate checkout, while version/changelog inputs remain in the verified candidate checkout. This permits fixing publication without changing the already accepted release candidate. Existing read permissions suffice; no credential scope is added.

The same controller/source separation applies to deployment: the event SHA supplies the reviewed deploy controller and artifact helper in `.deploy-controller`, while the exact released commit remains the working directory for locked dependencies, build inputs and retained artifact restoration. Post-upload and matching-current recovery verification repeat at most 12 full strict smoke checks with 5-second failure intervals, without repeating build, artifact upload or Wrangler. This handles observed temporarily stale serving responses without accepting incorrect metadata/assets or silently creating a different release artifact. A corrected controller can therefore recover an existing release without moving its tag. Hosted acceptance of bounded verification is tracked separately from the already accepted `v0.1.0` manual retry.

Invoke the reusable deployment workflow directly after publication. Do not depend on a GITHUB_TOKEN-created release event starting another workflow. The deployment resolves the existing published stable tag, verifies the exact SHA and retains a checksummed original asset artifact and provenance before invoking locked Wrangler. Manual retry uses those same bytes. Shared production serialization and stale-candidate rejection protect automatic and manual paths from late downgrades.

Leave automation disabled by default until owner-authorized cutover. The current serving Worker remains in place while the conflicting Builds trigger is disabled and hosted CI is accepted. Account settings, credentials, Git writes and the actual release/deployment are separate approved operations.

## Consequences

The custom surface is limited to candidate validation/publication, artifact/provenance and deployment orchestration; Release Please remains responsible for Conventional Commit version/changelog proposals. These boundaries require executable API/process fixture tests and separately authorized hosted acceptance. Local tests cannot prove GitHub scheduling/token behavior or Cloudflare credentials/live serving.

Before 1.0.0, the approved policy is fix/perf → patch and feature/breaking → minor. Choosing usable v1.0.0 remains a separate product decision. The initial manifest must not invent a previous release.

The first iteration implements retry of the current release. Intentional rollback, native Worker version recovery and UI display of build metadata remain separate work. The frontend job itself does not mutate the database or existing accounts. [ADR 0010](0010-supabase-environments-and-migrations.md) describes the separately gated database jobs that precede frontend deployment. Retrying a failed deployment keeps the existing published tag.

Postpublication artifact/deployment-record attachment requires mutable GitHub releases. Inspect the account setting before activation. If immutable releases are enabled, adapt to draft → attach → publish as a separately reviewed extension; do not disable immutability automatically or request administrative permissions for the default workflow token.

## References

- [Release Please action inputs](https://github.com/googleapis/release-please-action/tree/5c625bfb5d1ff62eadeeb3772007f7f66fdcf071)
- [GitHub token-created workflow events](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)
- [Cloudflare Builds settings source of truth](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)
- [Account setup and cutover](../history/github-cloudflare-setup.md)

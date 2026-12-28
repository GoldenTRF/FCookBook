# ADR 0004: Release-driven delivery

Date 2026-12-03. Status: Accepted direction; specific implementation proposals are in [release process](../release-process.md).

## Context

Integrated master development must be distinguishable from production. Branch-driven publication otherwise deploys unreleased work. Single-maintainer traceability does not require permanent development/release branches.

## Decision

GitHub Flow/master, short-lived PRs, Conventional Commits, SemVer/v-tags, Release Please PRs/changelog/GitHub Releases, Actions verification and exact-release Wrangler deployment. Issues/Milestones for tracking. Version DB changes before substantial recipe development. Owner authorizes commits/pushes/releases/remote changes/deployment.

The initial handover proposed an intermediate v0.1.0 foundation release. The owner subsequently explicitly selected usable v1.0.0 as the product goal, bounded to authentication, administration and adding dishes without photos; [requirements](../requirements.md#v100-release-boundary) owns the current scope. Intermediate version/publication choices must support that goal and are not independently authorized by this ADR.

## Consequences

Publication/deployment are separate states. Token events, validation gates, artifact provenance/retry/rollback and DB compatibility need tested orchestration. Inspect and transition Cloudflare with approval; this ADR disables nothing. Squash-only, exact token choice/protection/topology remain recommendations. Rebuilding a tag may not reproduce original bytes.

The owner confirmed GitHub Free for the private repository. PR CI is useful evidence but cannot enforce protected-branch merge restrictions on this plan. Owner-controlled green-before-squash and explicit future publication/deployment verification gates are required; no upgrade or paid environment feature is implied.

On 2026-12-04 the owner chose intermediate v0.1.0 to exercise delivery, automatic deployment after publication and manual deployment retry. The owner approved pre-1.0 fix/perf → patch and feature/breaking → minor, with a separate decision for usable v1.0.0. A bounded publisher writes the exact verified candidate SHA while Release Please prepares version/changelog PRs: the upstream action has no expected-candidate publication input, so preflight followed by unrestricted publication leaves a race. These are approved local implementation choices; hosted activation, publication and deployment remain separate owner-authorized steps.

Amendment (2026-12-28, issue #215, owner-requested to fit the GitHub Actions free tier): a master revision is verified once, by the CI workflow on the push; on pushes every verification job runs. Staging migrations and release publication start on `workflow_run` of CI and act only for a CI run that concluded `success` for a `push` to `master` from this repository, using that run's exact `head_sha`. Release publication reuses that result only when the selected candidate revision equals it; any other candidate revision, and every manual dispatch, is verified by the reusable verification first. PR CI may skip verification jobs for a documented docs-only allowlist and the database job for non-database paths; a skip is a job-level condition, so the job reports as skipped under its stable check name. The database suite list lives in the repository (`tests/recipes-db/run-all.mjs`), so each checked-out revision runs its own list. On 2026-12-28 the owner made the repository public after the private-repository Actions quota ran out; the paragraph above about GitHub Free for a private repository describes the state before that.

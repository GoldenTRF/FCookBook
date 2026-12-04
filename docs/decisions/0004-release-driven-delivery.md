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

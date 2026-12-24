# ADR 0010: Isolated environments and migration promotion

Date: 2026-12-06. Status: Proposed concrete design; owner requested implementation preparation. No remote activation or paid resource is approved by this ADR. ADR number 0009 is reserved for deferred issue #19 work preserved in stash.

## Context

Application migrations exist, but the existing remote Auth/profile prerequisites and manual SQL application are not a complete replayable migration chain. Application CI does not run the separate PostgreSQL packages. Production is released by exact revision; `master` is integrated development. A single shared database makes feature experiments affect real data and makes staging verification ambiguous.

## Proposed decision

Use local Supabase for disposable development and separate hosted staging/production projects. Keep GitHub Flow and release-based production; do not add a permanent develop branch. One ordered set of reviewed SQL files in Git is the schema source of truth. Stage verification records the candidate revision and migration manifest; promotion uses the same files and preserves production data.

First inventory and back up the existing project, reverse only the explicitly requested deferred issue #19 migration through a tested operational recovery, and build/verify the missing baseline. Register existing applied versions only after proven equivalence and separate authorization of the concrete history operation. Do not use synthetic test Auth fixtures as production baseline SQL.

Then add secret-free database checks to PR CI and stage-specific delivery. On 2026-12-08 the owner requested release-integrated production migration delivery after the standalone manual preview repeatedly failed before job startup. Use the existing deployment workflow and one production serialization scope for DB and frontend, retaining exact-release and stale-candidate checks. Stage the release SQL and validate its migration list and file hashes before the production step. Preserve compatible old-client contracts; incompatible changes require staged expansion/removal. Retry checks the database migration journal and applies pending versions without automatically reverting successful schema changes. Production SQL application requires separate owner activation. See the [production release runbook](../operations/supabase-production-promotion.md).

MCP is an inspection/operational aid, not the delivery source of truth or a replacement for migration tests. Begin with project-scoped read-only access. CLI configuration/version, staging resources/cost and credential controls require concrete review. Keep production administrative credentials out of frontend and PR jobs; do not assume protected GitHub Environments on Free/private.

## Consequences

The owner must run substantial tests/install/build/backup/hosted work and report results before dependent implementation. Staging adds operational cost and synthetic account maintenance. Schema, Auth configuration and Edge Function deployment need distinct inventories. Frontend and DB rollback are separate operations. Unknown remote state blocks baseline/history writes; a passing synthetic PostgreSQL fixture does not prove managed Supabase Auth behavior.

The database migration job precedes the frontend upload and blocks it on failure. The frontend job does not receive the production SQL credential. The hosted acceptance and opt-in remain separate from review of the workflow code.

See [task, acceptance criteria and work packages](../history/supabase-environments-task.md) and [bounded issue #19 recovery](../operations/update-notification-recovery.md).

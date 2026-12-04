# Approved requirements

Owner-approved product direction from the 2026-12-03 handover. Status belongs in [roadmap](roadmap.md); architecture and risks have separate documents.

## v1.0.0 release boundary

The owner explicitly narrowed the usable v1.0.0 target on 2026-12-03 to:

- Login and registration, preserving manual approval, account statuses and existing authentication contracts.
- An administration panel for managing user access. The exact minimal screen/task acceptance criteria must be defined before implementation; advanced admin search/filtering is not automatically part of v1.0.0.
- Adding dishes without photographs. The fields, validation, persistence and minimal way to verify a saved dish must be designed before schema/UI implementation. This does not approve full recipe CRUD or a discovery interface for v1.0.0.

Photos/Storage, recipe editing/deletion, search, filtering, categories/tags, discovery, random meal selection and other additions move to later minor releases. Do not assign exact minor versions or dates without owner approval.

Release readiness still includes appropriate authorization, migrations, validation, tests, reliable deployment and owner acceptance of these flows. Existing themes/responsive shells remain the foundation. Long-term shared recipe permissions below remain approved product direction, not a requirement to implement every CRUD operation before v1.0.0. Selecting this target does not authorize publication or deployment.

## Product and permissions

- Private collaborative cookbook for an approved community; username/password self-registration, no real email/phone/confirmation, manual admin approval.
- Reject registration, block approved users and restore access. Roles admin/member; statuses pending/approved/rejected/blocked. Privileged fields cannot come from untrusted metadata.
- Username normalization/rules and eight-character registration minimum remain established contracts; preserve existing auth behavior and administrator protection unless change is approved.
- **All approved users share recipe CRUD**, including other authors' recipes. No artificial application user limit; service quotas apply.
- Plan user pagination/search/filter/review; recipe CRUD/images/categories/metadata; search/filter/sort/discovery/random selection.
- Recipe fields, units, normalization, relationships, indexes, image lifecycle and RLS need design approval. Suggested fields are not an approved schema.
- Storage and justified Realtime are planned. TanStack Query may be evaluated for concrete caching/invalidation needs; immediate installation is not approved.
- Email recovery is unavailable; administrator-assisted reset is future separate design.

## Experience

- Russian UI; English identifiers/documentation/tasks/commits.
- Warm/Cozy: warm neutrals, olive/terracotta accents, calm composition, spacing, restrained rounding/borders, semantic tokens. Accessible variants may differ from reference hex values.
- Persistent light/dark/system theme, OS synchronization in system mode.
- Issue #9: display the loaded application's build version below login/logout actions, left aligned in muted text. Read the version from the build's `package.json`, rather than live server metadata, so an already open application cannot claim a newer deployment's version.
- Mobile/desktop equal priority; persistent desktop sidebar, accessible mobile drawer, keyboard/focus/labels, clear loading/errors.
- WCAG 2.2 AA where practical, with no unverified compliance claim.
- Safe internal return navigation, direct URL reload and browser history. Explicit placeholders until features are approved; no fabricated content.

## Engineering/operations

- Simple, secure, maintainable, inexpensive. Supabase and static Cloudflare hosting; no separate server without demonstrated need.
- Strict TypeScript, mandatory TDD per [AGENTS.md](../AGENTS.md). Backend Auth/RLS/grants/RPC enforce authorization.
- Browser publishable key is expected; no secret/service-role keys in frontend/artifacts. Actual env files remain ignored.
- Version-controlled migrations before substantial recipe DB work; inspect actual remote schema/history first. No unapproved account/history/schema mutations.
- Approved release direction: GitHub Flow/master, Conventional Commits, SemVer, Release Please/changelog/tags/releases, Actions, Issues/Milestones, exact-release deploy, metadata, retry/rollback and Supabase migrations. Current implementation/verification status is tracked in the roadmap; local CI does not imply hosted release/deployment readiness.
- The owner confirmed GitHub Free for the private repository on 2026-12-03. Do not depend on paid private-repository branch protection or protected environments. CI provides checks; the owner follows green-CI-before-squash as a procedure. Future release publication must have its own explicit validation gate. Do not change subscriptions or billing settings.
- Node 24 LTS agreed target; global OS changes need approval.
- The owner selected intermediate v0.1.0 on 2026-12-04 to exercise delivery, with automatic deployment after publication and manual deployment retry. Before 1.0.0, fix/perf increments patch and feature/breaking increments minor; transition to usable 1.0.0 remains explicit. The owner-approved usable v1.0.0 scope is defined above. The previous tentative v0.2.0 administration assignment is superseded; no additional feature-version numbers or dates are assigned. Actual publication/deployment still requires owner authorization.
- Owner approves significant architectural/security/infrastructure/cost/breaking decisions and commit/push/release/deploy operations.

# Roadmap

Updated 2026-12-09 for `master` a7fd42d, package version 0.3.0. The owner controls acceptance. Targets here are intentions, not promises of released scope or dates. Traceability chain: Issue → branch → PR → commit → release → deployment.

## Goal

The owner-selected usable target is **v1.0.0**: login, registration, an administration panel and adding dishes without photos. See the [release boundary](requirements.md#v100-release-boundary). Releases before v1.0.0 follow the approved pre-1.0 policy: fix and perf bump the patch version, feat and breaking changes bump the minor version ([release process](release-process.md)). The move to 1.0.0 is a separate decision about product readiness.

## Status

Each row uses one of these status labels:

- **Released**: in a published tag.
- **On master**: merged, not yet released.
- **Accepted**: the owner confirmed it on a live environment.
- **Pending**: an outstanding check.

| Area | Status | Outstanding |
| --- | --- | --- |
| Delivery foundation: CI, Release Please, exact-SHA publication, deployment with retry | Released; tags v0.1.0–v0.3.0 published. The owner accepted the v0.1.0 deployment after a manual retry ([setup record](github-cloudflare-setup.md)). | Intentional rollback procedure. Deployment records for later releases are not kept in the repository. |
| Supabase environments and migration delivery ([ADR 0010](decisions/0010-supabase-environments-and-migrations.md)) | Baseline and staging verified. Production history reconciled with the first four migrations. Release deployment is designed to apply production SQL behind the owner-enabled `PRODUCTION_MIGRATION_APPLY_ENABLED` flag ([promotion](operations/supabase-production-promotion.md)). | Hosted activation and the first recorded production SQL application |
| Authentication core and UI foundation | Released. The owner accepted the core live flows: login, wrong password, reload, logout, registration → pending. | Remaining role, status and security cases ([acceptance record](verification/auth-ui-manual-acceptance.md), TD-10). Synthetic-email invariant (TD-04). |
| Application version label (issue #9) | Released | Visual acceptance by the owner ([evidence](verification/app-version-ui-2026-12-04.md)) |
| User administration (issue #10) | Released | The owner reported deploying `admin-delete-user` and that deletion works in the application. Outstanding: isolated authorization, cascade and re-registration checks with disposable accounts ([record](verification/admin-users-preparation-2026-12-04.md)). |
| Recipes: list, create, edit, delete, categories, links (issue #11) | Released | Visual and live acceptance ([requirements](recipe-feature-requirements.md), [tests](verification/recipes-tests-2026-12-04.md)) |
| Recipe-owned ingredients (issue #41, [ADR 0011](decisions/0011-recipe-owned-ingredients.md)) | On master; replaces the issue #21 shared catalog | Local browser acceptance ([runbook](operations/supabase-local-replay.md#recipe-owned-ingredients)). A rollout decision for browsers still running the old build while the cleanup migration ships. Separate amount and unit controls in the editor are future UI work. |
| Compact recipe cards (issue #43) | On master | Visual acceptance. The English "Placeholder" overlay stays as the fallback for recipes without a photo (ADR 0015), by owner decision. |
| My Recipes (issue #48) | In progress on `feat/48-my-recipes-page` | Owner test, lint and build runs; independent review; visual acceptance |
| My Recipes groups filter (issue #91) | On master; test, lint and build pass; independent review accepted | Browser and visual acceptance; live local-stack check of the membership embed |
| Recipe group management ([ADR 0014 amendment](decisions/0014-personal-recipe-groups.md#amendment-2026-12-10-group-management)) | Implemented on `feat/custom-recipe-groups`: RPCs, «Мои группы» dialog; migration applied to the local stack; test, lint and build pass; independent review accepted | Browser acceptance (360px, themes, keyboard, touch) |
| Category filter on My Recipes and All Recipes (issue #93) | In progress on `feat/93-category-filter` | Tests, lint and build; independent review; browser and visual acceptance |
| News page and release gate (issue #61, [ADR 0013](decisions/0013-user-facing-news-and-release-gate.md)) | In progress on `feat/news-page-changelog` | Independent review; visual acceptance; first gated release 0.4.0 needs its News PR |
| Random Recipe | Navigation item present and disabled, with a placeholder route. | Feature scope not yet approved |
| Update Notifier (issue #19, [ADR 0009](decisions/0009-update-notifier.md)) | Implemented on `feat/update-notifier`; independent review applied; owner saw the dot and the update prompt in a local browser (2026-12-09) | Full visual acceptance (themes, mobile, keyboard); production migration with the release |
| Recipe photos ([ADR 0015](decisions/0015-recipe-photos-storage.md)) | Implemented on `feat/recipe-photos`: storage, RLS and RPC, minimal upload UI, thumbnails on cards | Independent review; browser acceptance with real uploads and deletion on the local stack. A designed photo UI comes later |
| Published/private recipes (issue #75, [ADR 0016](decisions/0016-published-and-private-recipes.md)) | Implemented on `feat/recipe-publish`: `is_published` with RLS/storage enforcement, publish RPC, menu item, «Создать и опубликовать», trash button in the create dialog | Browser acceptance (320px saving row, dark theme, hover/pressed); application to staging/production |
| Discovery: search, tags, sorting | Later minor releases | — |
| Hardening: security, dependencies, performance, accessibility, monitoring, backups | Assessed throughout the project | See [technical debt](technical-debt.md). Real blockers move earlier. |
| Stable v1.0.0 | Not started | Acceptance in a real environment, security checks and operational release checks |

## Next steps

1. Owner acceptance of issue #41 locally, and a decision on how to roll out the cleanup migration given the window for clients still running the old build.
2. The next release: record the staging and production migration results and the deployed frontend version.
3. Close the remaining live acceptance items for issues #9, #10 and #11, and decide on TD-04 before v1.0.0.

Commits, pushes, publication, deployment and remote changes each need explicit owner authorization.

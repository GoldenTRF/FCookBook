# Roadmap

Updated 2026-12-24 for `master` c55aa89, released version 0.4.1, 0.5.0 in progress. The owner controls acceptance. Targets here are intentions, not promises of released scope or dates. Traceability chain: Issue → branch → PR → commit → release → deployment.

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
| Delivery foundation: CI, Release Please, exact-SHA publication, deployment with retry | Released; tags v0.1.0–v0.4.1 published. The owner accepted the v0.1.0 deployment after a manual retry ([setup record](history/github-cloudflare-setup.md)). | Intentional rollback procedure. Deployment records for later releases are not kept in the repository. |
| Supabase environments and migration delivery ([ADR 0010](decisions/0010-supabase-environments-and-migrations.md)) | Baseline and staging verified. Production history reconciled with the first four migrations. Release deployment is designed to apply production SQL behind the owner-enabled `PRODUCTION_MIGRATION_APPLY_ENABLED` flag ([promotion](operations/supabase-production-promotion.md)). | Hosted activation and the first recorded production SQL application |
| Authentication core and UI foundation | Released. The owner accepted the core live flows: login, wrong password, reload, logout, registration → pending. | Remaining role, status and security cases ([acceptance record](verification/auth-ui-manual-acceptance.md), TD-10). Synthetic-email invariant (TD-04). |
| Application version label (issue #9) | Released | Visual acceptance by the owner ([evidence](verification/app-version-ui-2026-12-04.md)) |
| User administration (issue #10) | Released | The owner reported deploying `admin-delete-user` and that deletion works in the application. Outstanding: isolated authorization, cascade and re-registration checks with disposable accounts ([record](verification/admin-users-preparation-2026-12-04.md)). |
| Recipes: list, create, edit, delete, categories, links (issue #11) | Released | Visual and live acceptance ([requirements](recipe-feature-requirements.md), [tests](verification/recipes-tests-2026-12-04.md)) |
| Recipe-owned ingredients (issue #41, [ADR 0011](decisions/0011-recipe-owned-ingredients.md)) | Released in v0.4.0; replaces the issue #21 shared catalog | Recorded browser acceptance ([runbook](operations/supabase-local-replay.md#recipe-owned-ingredients)) |
| 0.4.0 features: compact cards (#43), My Recipes (#48), groups filter (#91), recipe group management ([ADR 0014](decisions/0014-personal-recipe-groups.md)), category filter (#93), News page and release gate (#61, [ADR 0013](decisions/0013-user-facing-news-and-release-gate.md)), Update Notifier (#19, [ADR 0009](decisions/0009-update-notifier.md)), recipe photos ([ADR 0015](decisions/0015-recipe-photos-storage.md)), published/private recipes (#75, [ADR 0016](decisions/0016-published-and-private-recipes.md)) | Released in v0.4.0 (2026-12-10); fixes in v0.4.1 (2026-12-11) | Recorded visual and browser acceptance per feature; production migration results of the release |
| Redesign 0.5.0 (Figma page `0.5.0 — Реализация`, [ADR 0018](decisions/0018-figma-design-workflow.md)) | On master: tokens and field borders (#128, [ADR 0020](decisions/0020-redesign-color-tokens-and-field-borders.md)), fonts (#129, [ADR 0021](decisions/0021-self-hosted-inter-and-lora.md)), desktop sidebar (#132), phone and tablet navigation with `/account` (#133), recipe schema objects (#130), recipe card (#138), app shell margins (#139), top-bar title scroll (#145), card defaults (#146), recipe page (#147) | Remaining steps of the implementation page (dialogs and notices, recipe lists, groups page (#150: design accepted, spec [groups-page](ui-specs/groups-page.md) + v2; needs a stored group colour), create-recipe wizard (epic #185: specs [create-recipe-wizard](ui-specs/create-recipe-wizard.md), [create-recipe-ingredients](ui-specs/create-recipe-ingredients.md), [create-recipe-steps](ui-specs/create-recipe-steps.md) (#186) and the save contract `save_recipe_v2` (#187) in stage 1; wizard rules without UI (#188: Quick Entry parser, step split, stage validation, local draft, mapping to the save contract) in stage 2; «Вставить списком» dropped (owner 2026-12-29, #192 not planned); wizard shell and stage «Основное» as unrouted components in `src/components/recipes/wizard/` (#189: Stage Tabs, bottom bar, «Далее» and full-save checks with the error summary; dish types and groups read once per opening, #95 closes with #195) in stage 3; stages «Состав» without groups (#190: ingredient rows, Quick Entry, unit chips), «Шаги» (#193: step editor, paste split) and «Готово» with the local draft and leave dialogs (#194, sidebar navigation also leaves through the dialog) in stage 4; ingredient groups and the ⋯ menu (#191: group headers, reorder, delete with confirmation, Quick Entry per group, phone sheet and desktop menu with «Переместить в группу») in stage 5; the switch in stage 6 (#195: «Добавить рецепт» opens the wizard as a full-screen view without a URL, the wizard saves through `save_recipe_v2` and opens the new recipe's page, the old form only edits until #197; stored legacy units are migrated to the wizard vocabulary, гр→г, шт→шт., с/л→ст. л., ч/л→ч. л., щип→щепотка); edit mode #196/#197 to follow; #195 and #197 ship in one release), login, account status, News); «Избранное» — private recipe likes (#158, [ADR 0023](decisions/0023-recipe-favourites.md), spec [favourites-page](ui-specs/favourites-page.md)): implemented on `feat/favourites-158`, in review; owner visual acceptance; recipe groups dialog, other users' published recipes in groups, limits 100 groups / 50 recipes and unavailable recipes in groups (#155, #164, #165, design #172, ADR 0014 amendment 2026-12-28, specs [recipe-groups-dialog](ui-specs/recipe-groups-dialog.md), [group-ghost-card](ui-specs/group-ghost-card.md)): in progress on `feat/recipe-groups-dialog`; News entry and release |
| Random Recipe | Navigation item present and disabled, with a placeholder route. | Feature scope not yet approved |
| Update Notifier (issue #19, [ADR 0009](decisions/0009-update-notifier.md)) | Implemented on `feat/update-notifier`; independent review applied; owner saw the dot and the update prompt in a local browser (2026-12-09) | Full visual acceptance (themes, mobile, keyboard); production migration with the release |
| Recipe photos ([ADR 0015](decisions/0015-recipe-photos-storage.md)) | Implemented on `feat/recipe-photos`: storage, RLS and RPC, minimal upload UI, thumbnails on cards | Independent review; browser acceptance with real uploads and deletion on the local stack. A designed photo UI comes later |
| Published/private recipes (issue #75, [ADR 0016](decisions/0016-published-and-private-recipes.md)) | Implemented on `feat/recipe-publish`: `is_published` with RLS/storage enforcement, publish RPC, menu item, «Создать и опубликовать», trash button in the create dialog | Browser acceptance (320px saving row, dark theme, hover/pressed); application to staging/production |
| Discovery: search, tags, sorting | Later minor releases | — |
| Hardening: security, dependencies, performance, accessibility, monitoring, backups | Assessed throughout the project | See [technical debt](technical-debt.md). Real blockers move earlier. |
| Stable v1.0.0 | Not started | Acceptance in a real environment, security checks and operational release checks |

## Next steps

1. Finish the 0.5.0 redesign in the order of the Figma implementation page, then the 0.5.0 News entry and release.
2. With each release, record the staging and production migration results and the deployed frontend version.
3. Close the remaining live acceptance items for issues #9, #10 and #11, and decide on TD-04 before v1.0.0.

Commits, pushes, publication, deployment and remote changes each need explicit owner authorization.

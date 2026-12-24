# Architecture decisions

Accepted means an owner-approved choice, not that all planned parts are implemented. Supersede significant changed decisions with a new ADR and update current architecture/requirements.

| ADR | Decision | Status |
| --- | --- | --- |
| [0001](0001-supabase-and-authorization.md) | Supabase and backend authorization | Accepted; remote specifics owner-reported |
| [0002](0002-username-authentication.md) | Synthetic username identifiers and approval | Accepted; invariant hardening unresolved |
| [0003](0003-shared-recipes-and-ui-foundation.md) | Shared recipes and frontend foundation | Accepted; edit/delete permissions superseded by ADR 0007 |
| [0004](0004-release-driven-delivery.md) | GitHub Flow and release-driven delivery | Accepted; hosted CI and release publication operating |
| [0005](0005-exact-candidate-publication.md) | Release Please proposals, exact-SHA publication and release artifact retry | Accepted; operating since v0.1.0, intentional rollback not implemented |
| [0006](0006-user-administration-and-deletion.md) | Status administration and server-side Auth account deletion | Accepted; released in v0.2.0, live deletion acceptance pending |
| [0007](0007-recipes-and-author-permissions.md) | Shared recipe reads, author/admin edits and atomic persistence | Accepted; released in v0.2.0, visual/live acceptance pending |
| [0008](0008-ingredient-persistence-and-administration.md) | Save-time ingredient persistence and shared catalog administration | Superseded by ADR 0011 |
| [0009](0009-update-notifier.md) | Update Notifier: account-wide News acknowledgement, in-session update prompt, All recipes as home | Accepted 2026-12-09; released in v0.4.0; browser acceptance pending |
| [0010](0010-supabase-environments-and-migrations.md) | Isolated Supabase environments, complete baseline and exact-release migration promotion | Proposed design, implemented; baseline and staging verified, production history reconciled, production SQL activation pending. |
| [0011](0011-recipe-owned-ingredients.md) | Recipe-owned ingredients and separate quantity and unit | Owner-requested; released in v0.4.0 |
| [0012](0012-token-efficient-agent-workflow.md) | Risk-tiered agent workflow, on-demand context and compact handoffs | Accepted 2026-12-09; amended 2026-12-10, 2026-12-11, 2026-12-24 (issue #161: run-size budget, architect skill, spec register); agent documentation and configuration |
| [0013](0013-user-facing-news-and-release-gate.md) | User-facing News content and release gate on a missing entry | Accepted 2026-12-09; released in v0.4.0; browser acceptance pending |
| [0014](0014-personal-recipe-groups.md) | Personal recipe groups: owner-scoped groups, reference memberships, seeded defaults, single edit-permission helper; amended for default groups (#79), the My Recipes filter (#91) and user group management | Accepted 2026-12-09; released in v0.4.0; browser acceptance pending |
| [0015](0015-recipe-photos-storage.md) | Recipe photos: private Supabase Storage bucket, one browser-compressed photo per recipe (thumbnail and full paths), signed URLs, storage RLS through `can_edit_recipe`, minimal upload UI | Accepted 2026-12-10; released in v0.4.0; browser acceptance pending |
| [0016](0016-published-and-private-recipes.md) | Published and private recipes: `is_published` enforced by RLS, `get_recipe` and storage through `can_read_recipe`; publish/withdraw by creator or administrator; "Все рецепты" lists published only (issue #75) | Accepted 2026-12-10; released in v0.4.0; browser acceptance pending |
| [0017](0017-quiet-focus-policy.md) | Quiet focus policy: focus ring only for keyboard use, no visible focus on open or reload, no ring in menus and option lists (issue #86) | Accepted 2026-12-11; released in v0.4.1, browser-accepted by the owner |
| [0018](0018-figma-design-workflow.md) | Figma design workflow: `figma-designer` agent with an explicit tool allowlist, project skill `figma-design`, four vendored figma-console skills, independent grader, page per release plus an implementation page for accepted mockups and a proposals page for variants awaiting a choice, token alignment as the first v0.5.0 task (two collections, plan allows one mode) | Accepted 2026-12-11; tokens aligned in Figma 2026-12-11; implementation page 2026-12-22; proposals page `Предложения` 2026-12-24; Bridge-only tools 2026-12-24 (#152); screenshot and run-size rules, owner design rules in `figma-design` 2026-12-24 (#161) |
| [0020](0020-redesign-color-tokens-and-field-borders.md) | 0.5.0 color tokens from the Figma palette, field borders on `--input` with hover/focus/error states, dark `--input` #857B6D, selected option on `--primary`; supersedes the color parts of create-dish-v2-v2 UI-031..036 and issue #85 (issue #128) | Accepted 2026-12-22; owner visual acceptance 2026-12-23 |
| [0021](0021-self-hosted-inter-and-lora.md) | Self-hosted Inter (text, with italics) and Lora (headings) from the Fontsource variable packages, system stacks as fallbacks, no CDN; supersedes the font decisions of the frozen specs (issue #129) | Accepted 2026-12-23; implemented on branch, unreleased |

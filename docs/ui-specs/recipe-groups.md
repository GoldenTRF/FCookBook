# UI spec: Recipe groups in the recipe form and detail (supersedes parts of create-dish-v2.md and dish-detail-v2.md)

Status: FROZEN
Version: 1
Date: 2026-12-09
Task: GitHub issue #49 "Add groups for recipes"; architecture in `docs/decisions/0014-personal-recipe-groups.md` (ADR 0014)
Supersedes: only the parts named in each requirement below, in `docs/ui-specs/create-dish-v2.md` (FROZEN) and `docs/ui-specs/dish-detail-v2.md` (FROZEN). `create-dish-v2-v2.md` and `create-dish-v2-v3.md` are not superseded; their category trigger states (UI-034) are reused here. Every other part of those specs stays in force.
Source: Figma Desktop Bridge (read-only). File: "FCookBook — Design System & App" (key vsRD7ONzVqXGLaNuNzbHJX). Page: "App Screens V2" (42:194). Component set "V2 / Dish / Groups" 159:11638 (State=Default 159:11550, Selected 159:11555, Hover 159:11560, Focus 159:11565, Open 159:11575) in section "Create Dish V2 — Components" (77:2441). Form placement: section "Create Dish V2 — Modal component" (78:2642), component set "V2 / Create Dish / Modal" 78:2646: Wide Empty 78:2647, Typing 78:2713, Filled 78:2779, Error 78:2845, Saving 78:2911; Compact Empty 78:2977, Typing 78:3043, Filled 78:3109, Error 78:3175, Saving 78:3241, Scrolled 79:10222. Section "Edit Dish V2 — Редактирование блюда" (159:11359). Detail: section "Dish Detail V2" (136:9692), "V2 / Dish Detail / Modal" 136:9784 (Wide 136:9702, Compact 136:9743), groups section states Selected 159:11840 and Empty 159:11847. Values were read as exact hex and geometry from plugin SVG exports (`exportAsync`) and PNG screenshots; the token-based REST tools were not available (no access token); variable bindings were not read. Version/last modified: unknown.

## Scope

Covers: the "Положить в группу" groups selector in the recipe create/edit form (trigger, menu, loading/error/empty menu states, saving state, prefill and save behaviour), the new visible heading "Выберите категорию *" above the category selector, the new form order, and the "Группы" section in the recipe detail (pills and empty text), on mobile (below 640px) and desktop (640px and wider).

Does not cover and leaves unchanged: every other difference between these mockups and the current UI (icon-only action buttons, globe/publication icon, trash icon, back-arrow edit actions, card differences, category trigger text color in the mockups, missing subtitle in edit, etc.); group creation, renaming, deletion or reordering; adding someone else's recipe to a group (ADR 0014 extension 1); shared groups; the recipe list and cards; the data/service contract itself (UI-064).

## Requirements

### UI-051 Groups shown only for a new recipe or the viewer's own recipe
- Frame: Create Dish V2 Modal 78:2646 (all variants), Edit Dish V2 159:11359, Dish Detail V2 136:9692; owner decision, ADR 0014 "Presentation"
- Applies to: both
- Requirement: The "Положить в группу" block in the form and the "Группы" section in the detail are rendered only when creating a recipe or when the signed-in user is the recipe's creator; for any other recipe neither is rendered, including for an administrator editing or viewing another user's recipe.
- Details: The creator check uses the existing creator identity of the recipe (the same data the UI already uses for "creator or administrator" decisions); browser checks only control presentation (authorization is enforced in the database, ADR 0014). When the block is not rendered, the form does not read the group list and the save does not change any group memberships (UI-058). The "Выберите категорию *" heading (UI-053) is shown in every case.
- Components: EXTEND src/components/recipes/RecipeForm.tsx, src/pages/recipes/RecipeEditorPage.tsx, src/components/recipes/RecipeDetail.tsx
- Acceptance: On `/recipes/new` the groups block is present; editing or viewing a recipe created by the signed-in user shows the block/section; an approved administrator editing or viewing another user's recipe sees no "Положить в группу" text, no groups trigger and no "Группы" heading.

### UI-052 Form order and spacing with groups
- Frame: Form viewport of 78:2647, 78:2779 (Wide), 78:3109 (Compact), 159:11359 (Edit)
- Applies to: both
- Requirement: The form shows, top to bottom: "Название блюда *", "Краткое описание", the "Положить в группу" block, the "Выберите категорию *" block, the "Ингредиенты *" block, link fields, "Добавить ссылку", with 16px between blocks.
- Supersedes: create-dish-v2 UI-006 order list and the sentence "There is no separate "Категории" heading above the category selector (the trigger reads "Категория", UI-011)". The rest of UI-006 (8px label-to-input gap, no link preview, no chips) stays.
- Details: Measured in 78:2779: description textarea ends at 364.5, groups heading at 380, groups trigger 408.5–446.5, category heading at ~462, category trigger 490.5–528.5, ingredients label at ~544 (16px between blocks, 8px heading-to-trigger). When UI-051 hides the groups block, the category block follows the description directly with the same 16px gap.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: In create mode at 390px and 1280px the four blocks appear in the order description → "Положить в группу" → "Выберите категорию *" → "Ингредиенты *" with 16px gaps; editing another user's recipe as administrator shows description → "Выберите категорию *" → "Ингредиенты *".

### UI-053 Category heading "Выберите категорию *" and error placement
- Frame: "Выберите категорию" in 78:2647, 78:2779, 78:3109, 159:11359; Error 78:2845 (Wide), 78:3175 (Compact)
- Applies to: both
- Requirement: Directly above the category trigger the visible heading "Выберите категорию *" is shown in the field-label style, with the visible required asterisk; the category validation message appears between this heading and the trigger.
- Supersedes: create-dish-v2 UI-011 error placement "shown above the trigger" (now: below the heading, above the trigger), UI-022 placement sentence "category message above the trigger" (same refinement).
- Details: Style as other field labels (create-dish-v2 UI-007 label, `FieldLabel`): 14/20 medium `--foreground` (#302B25), 8px above the trigger. The asterisk follows the text after a space as in "Название блюда *" and "Ингредиенты *", and is hidden from assistive technology like theirs (owner decision Q2; the design frames show no asterisk). The heading labels the category trigger group (UI-065). Error copy unchanged: "Выберите хотя бы одну категорию.", 12/16 `--destructive`, 8px gaps (heading → message → trigger), linked to the trigger via `aria-describedby`. The trigger itself is unchanged (UI-011, UI-012, create-dish-v2-v2 UI-034), including its accessible name "Категория, выбрано: N" and its required description "Обязательное поле".
- Components: REUSE src/components/recipes/recipe-field.tsx (`FieldLabel` style, `FieldError`); EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: The form shows the text "Выберите категорию" followed by "*" above the "Категория" trigger; submitting without categories shows "Выберите хотя бы одну категорию." below that heading and above the trigger; the asterisk is `aria-hidden`.

### UI-054 Groups heading "Положить в группу"
- Frame: "V2 / Dish / Groups" 159:11638 (all states); 78:2779, 78:3109, 159:11359
- Applies to: both
- Requirement: The groups block starts with the visible heading "Положить в группу" in the field-label style, without a required marker, 8px above the groups trigger.
- Details: 14/20 medium `--foreground` (#302B25); component description: "The section heading uses the Ingredients heading style". No asterisk, no counter, no helper text. The heading labels the groups trigger group (UI-065).
- Components: REUSE src/components/recipes/recipe-field.tsx (`FieldLabel` style)
- Acceptance: "Положить в группу" is shown above the groups trigger with no "*"; computed font size 14px, weight 500, color `--foreground`.

### UI-055 Groups trigger
- Frame: "V2 / Dish / Groups" 159:11638 (Default 159:11550, Selected 159:11555, Hover 159:11560, Focus 159:11565, Open 159:11575)
- Applies to: both
- Requirement: Groups are chosen with a full-width trigger that reads "Группы" on the left and the number of selected groups on the right, styled exactly like the existing category trigger in every state.
- Details: Size and states identical to the category trigger (create-dish-v2 UI-011, create-dish-v2-v2 UI-034): at least 44px high (design 38), radius 5, padding 11/16, fill `--card`, text "Группы" and count 12/16 medium `--muted-foreground`; rest and selected border `--field-border`; hover border `--field-border-hover` with fill `--background`; keyboard focus a 1px `--ring` border with no outline, halo or box-shadow, text `--foreground`; open border `--field-border-active`; disabled by opacity. Count "0" when nothing is selected. Owner-approved deviation (Q1): the Figma component draws the text in #302B25, hover without a fill change and focus as #AEA18E; these are not implemented (see token table). Accessible name "Группы, выبрано: N"; exposes expanded/collapsed state; no required state and no error state.
- Components: EXTEND src/components/recipes/RecipePickers.tsx (reuse the category trigger classes; `CategorySelect` pattern)
- Acceptance: With two groups selected the trigger shows "Группы" and "2"; computed styles of the groups trigger equal those of the category trigger at rest, on hover, on keyboard focus and when open; its accessible name is "Группы, выбрано: 2"; it has no `aria-required` and no "Обязательное поле" description.

### UI-056 Groups menu
- Frame: "V2 / Dish / Groups" State=Open 159:11575
- Applies to: both
- Requirement: Opening the groups trigger shows a menu directly below it, the same width as the trigger, listing the user's groups ordered by position with a round marker; selecting an option toggles that group and keeps the menu open.
- Details: Behaviour and option look identical to the category menu (create-dish-v2 UI-012 and the current `CategoryOptions`): menu padding 4/2, radius 5, fill `--popover`, border, shadow (design y4 blur 8 #302B25 at 13%); options at least 44px high (design 36), padding 8/13, gap 8, 14px circle + label 14/20 regular; unselected circle and label `--muted-foreground`; hover/focus fill `--background`, label `--foreground`; selected circle filled `--primary` with a `--primary-foreground` dot (design #61BC49 / white); selected label color as in the category menu. Multiselect list named "Группы" (`role="listbox"`, multiselectable, options expose selected state). Keyboard: arrow keys move between options, Space/Enter toggle, Escape and outside click close and return focus to the trigger; on keyboard opening the first option takes focus. Option names are data; design sample with the default groups: "На неделю", "Любимые", "Для гостей", "Попробовать" (ADR 0014 default order). Long names wrap within the option.
- Components: EXTEND src/components/recipes/RecipePickers.tsx (`CategoryOptions` pattern)
- Acceptance: With the default groups, the menu lists "На неделю", "Любимые", "Для гостей", "Попробовать" in that order; selecting "На неделю" then "Любимые" leaves the menu open, both marked, the count at 2; selecting "Любимые" again unmarks it and the count is 1; Escape closes the menu and focus is on the trigger.

### UI-057 Groups menu loading, error and empty states
- Frame: not designed (architect defaults); pattern of create-dish-v2 UI-012
- Applies to: both
- Requirement: While the group list loads the menu shows "Загрузка групп…"; on a read error it shows the existing `ReadError` with "Повторить"; when the user has no groups it shows "Групп пока нет".
- Details: "Загрузка групп…" is a status message (`role="status"`), same style as "Загрузка категорий…". Error: "Не удалось загрузить данные. Попробуйте ещё раз." (alert) with the outlined "Повторить" button that reloads the list, inside the menu, as in the category menu. Empty: "Групп пока нет", 14/20 `--muted-foreground`, same padding as the loading text, not an option. In all three states the trigger keeps showing the count of selected groups and the form can still be saved.
- Components: REUSE src/components/recipes/recipe-ui.tsx (`ReadError`); EXTEND src/components/recipes/RecipePickers.tsx
- Acceptance: With the group list pending the open menu shows "Загрузка групп…"; with the read rejecting it shows "Не удалось загрузить данные. Попробуйте ещё раз." and "Повторить", and pressing it reloads; with an empty list it shows "Групп пока нет"; saving still works in each case.

### UI-058 Prefill and save of groups
- Frame: Empty 78:2647 / 78:2977 (count 0), Filled 78:2779 / 78:3109 and Edit 159:11359 (count 2)
- Applies to: both
- Requirement: A new recipe starts with no groups selected; editing the viewer's own recipe starts with the recipe's current groups selected; on save the selected set of groups is saved together with the recipe, and when the groups block is not shown (UI-051) the save leaves all group memberships unchanged.
- Details: Edit prefill comes from the recipe's `groups` (ADR 0014: the caller's groups that contain the recipe). The trigger count in edit equals the number of those groups. On save from a shown block the full selected set is sent (an empty set removes the recipe from all of the user's groups); from a hidden block no group list is sent (ADR 0014: `NULL` means unchanged). "Отмена" and Escape discard group changes like all other fields. After a successful save the detail (create-dish-v2 UI-025) shows the saved groups (UI-061 to UI-063). Save errors follow create-dish-v2 UI-023.
- Components: EXTEND src/components/recipes/RecipeForm.tsx, src/pages/recipes/RecipeEditorPage.tsx; data part in UI-064
- Acceptance: Creating a recipe with "Любимые" selected and opening its detail shows the pill "Любимые"; editing it shows the trigger count 1 with "Любимые" marked; unselecting it and saving shows "Группы не выбраны" in the detail; an administrator saving another user's recipe sends no group list.

### UI-059 Groups are optional
- Frame: Error 78:2845 / 78:3175 (no groups message; trigger shows 0)
- Applies to: both
- Requirement: Saving with no group selected is allowed; the groups block never shows a validation message, error border or required marker, and is never the target of focus-on-first-error.
- Details: Submit validation (create-dish-v2 UI-022) ignores groups. No limit on the number of selected groups beyond the list itself.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: Submitting the empty form shows the title, category and ingredient messages but nothing under "Положить в группу"; a recipe with all required fields and zero groups saves.

### UI-060 Saving state
- Frame: Saving 78:2911 (Wide), 78:3241 (Compact)
- Applies to: both
- Requirement: While the form is saving, the groups trigger is disabled with the same disabled look as the category trigger and its menu cannot be opened.
- Supersedes: nothing (adds the groups trigger to the list of create-dish-v2 UI-024).
- Details: Disabled by opacity as the other controls in UI-024; an open menu closes when saving starts.
- Components: EXTEND src/components/recipes/RecipeForm.tsx
- Acceptance: During a pending save the groups trigger is `disabled` and clicking it opens nothing.

### UI-061 Detail "Группы" section position
- Frame: Dish Detail V2 136:9692 (Wide and Compact frames with groups), 136:9702
- Applies to: both
- Requirement: In the recipe detail, when shown (UI-051), the "Группы" section sits between "Описание" and "Категории"; the section order is Описание, Группы, Категории, Ингредиенты, Ссылки, with 20px between sections.
- Supersedes: dish-detail-v2 UI-006 order list "Описание, Категории, Ингредиенты, Ссылки" (spacing and padding unchanged); dish-detail-v2 UI-017 list of section `aria-label`s gains "Группы".
- Details: Measured on 136:9702: groups pills 233–261, categories heading starts 20px below. When the section is hidden, the order is the previous one. The section has `aria-label="Группы"` and a heading element at the same level as the other section headings.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx (`RecipeContent`)
- Acceptance: Viewing one's own recipe shows headings in the order "Описание", "Группы", "Категории", "Ингредиенты", "Ссылки" at 390px and 1280px; someone else's recipe shows no "Группы".

### UI-062 Detail groups pills
- Frame: Groups section State=Selected 159:11840; 136:9702 / 136:9743
- Applies to: both
- Requirement: The section shows the heading "Группы" and the recipe's groups (the viewer's groups that contain it, ordered by position) as pills identical to the category pills.
- Details: Heading 14/20 medium `--foreground`, 8px above the pills. Pills: height 28, radius 14 (pill), fill #F8F5EF (`--background`), text 13 medium #6D6559 (`--muted-foreground`), padding 6/12, wrapping row with 8px gap; long names wrap. Exposed as a list. Sample "На неделю", "Любимые" is data.
- Components: REUSE src/components/recipes/recipe-ui.tsx (`CategoryPills` style; generalise the prop type or extract a shared pill list if needed)
- Acceptance: A recipe in "На неделю" and "Любимые" shows two pills in that order, visually identical to the category pills below them; the pills are `li` elements of a list.

### UI-063 Detail groups empty text
- Frame: Groups section State=Empty 159:11847; empty-groups detail frames in 136:9692
- Applies to: both
- Requirement: When the viewer's own recipe is in none of their groups, the "Группы" section shows the heading and the text "Группы не выбраны" instead of pills.
- Details: Text 12/16 medium `--muted-foreground` (#6D6559), 8px below the heading. No link or action to add groups.
- Components: EXTEND src/components/recipes/RecipeDetail.tsx
- Acceptance: Viewing one's own recipe with no groups shows "Группы" followed by "Группы не выбраны" and no list.

### UI-064 Data contract prerequisite
- Frame: none (ADR 0014)
- Applies to: both
- Requirement: The service layer exposes the caller's group list (id, name, ordered by position), the recipe's `groups` in the recipe read model, and an optional group-id list in the recipe save where "not provided" means unchanged, so that UI-055 to UI-063 can be built.
- Details: Per ADR 0014: groups read under RLS; `get_recipe` returns `groups`; `save_recipe` gains an optional group list (null = unchanged; array = replace the caller's memberships atomically). Types in `src/types`, service functions in `src/services`. A service-developer step comes first; this is a dependency, not UI work.
- Components: Out of scope for react-developer (src/types, src/services, supabase/)
- Acceptance: A recipe saved with group ids, re-read from the service, returns those groups in position order.

### UI-065 Accessibility
- Frame: whole scope
- Applies to: both
- Requirement: The headings "Положить в группу" and "Выберите категорию *" label their trigger groups; the groups trigger is named "Группы, выбрано: N", the category trigger keeps "Категория, выбрано: N"; the groups menu list is named "Группы"; tab order follows the visual order.
- Supersedes: create-dish-v2 UI-029 tab order list (adds the groups trigger between the description and the category trigger).
- Details: Owner-confirmed (Q3). Each heading is associated with its block so assistive technology announces it with the trigger (e.g. a labelled group), without changing the trigger names above. The groups trigger has no required state; the category trigger keeps its required description. Targets at least 44px. Focus styles per UI-055 / create-dish-v2-v2 UI-034. Detail: the "Группы" section heading is in the same heading level as the other sections, pills are a list.
- Components: EXTEND src/components/recipes/RecipeForm.tsx, RecipePickers.tsx, RecipeDetail.tsx
- Acceptance: A screen reader announces "Положить в группу" with the groups trigger and "Выберите категорию" with the category trigger; Tab from the description goes to the groups trigger, then the category trigger; the groups trigger name is "Группы, выбрано: 0" in a new form.

### UI-066 Dark theme and tokens
- Frame: none for groups (light only)
- Applies to: both
- Requirement: All new markup uses semantic tokens so the groups selector, the category heading and the detail section work in dark theme without hex values.
- Details: Dark values follow `.dark` in src/index.css and the field tokens of create-dish-v2-v2 UI-031.
- Components: REUSE tokens
- Acceptance: No hex or palette color classes in the new markup; the groups block and section are readable in dark theme.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #302B25 (headings "Положить в группу", "Выберите категорию", "Группы") | --foreground | MAPPED |
| #302B25 (groups trigger text and count, all states) | --muted-foreground at rest, --foreground on keyboard focus, as the category trigger | MAPPED (owner-approved deviation, Q1) |
| #FFFCF7 (trigger fill, menu fill) | --card / --popover | MAPPED |
| #FFFCF7 (trigger hover fill, no change) | --background on hover, as the category trigger | MAPPED (owner-approved deviation, Q1) |
| #E9E1D5 (trigger border Default/Selected, menu border) | --field-border / --border | MAPPED |
| #CCBFAC (trigger hover border) | --field-border-hover | MAPPED |
| #AEA18E (trigger Focus border) | 1px --ring border on keyboard focus, as the category trigger | MAPPED (owner-approved deviation, Q1) |
| #AEA18E (trigger Open border) | --field-border-active | MAPPED |
| #61BC49 + white (selected option marker) | --primary + --primary-foreground (as categories, OP-9) | MAPPED |
| #6D6559 (option labels, unselected marker, pill text, empty text) | --muted-foreground | MAPPED |
| #F8F5EF (detail pill fill) | --background | MAPPED |
| #302B25 at 13%, y4 blur 8 (menu shadow) | existing menu shadow of the category menu | UNMAPPED (as before) |
| Radius 5 (trigger, menu), 14 (pill) | `rounded-[5px]`, `rounded-full` | UNMAPPED / MAPPED (as before) |
| Text 14/20 medium, 12/16 medium, 13 medium, 14/20 regular | `text-sm/5 font-medium`, `text-xs font-medium`, `text-[13px]/4 font-medium`, `text-sm/5` | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Who sees groups | Groups are personal; the form block and the detail section appear only for a new recipe or the viewer's own recipe; never for someone else's recipe, including administrators (UI-051, ADR 0014). | 2026-12-09 |
| Group management and required state | Not in this task; default groups "На неделю", "Любимые", "Для гостей", "Попробовать" exist for every user, ordered by position; groups optional, no marker, no validation (UI-054, UI-059). | 2026-12-09 |
| Selector behaviour and detail pills | Mirror the category multiselect (count in trigger, menu stays open, same loading/error); pills reuse the category pill style (UI-055, UI-056, UI-057, UI-062). | 2026-12-09 |
| Undesigned menu states | Architect defaults: "Групп пока нет", "Загрузка групп…", `ReadError` with retry (UI-057). | 2026-12-09 |
| Q1 Groups trigger look | Exactly like the current category trigger (muted text, hover border plus background fill, 1px ring border on keyboard focus); Figma color differences recorded as owner-approved deviation (UI-055). | 2026-12-09 |
| Q2 Category heading marker | "Выберите категорию *" with the visible required marker, like the other required labels; design frames show none (UI-053). | 2026-12-09 |
| Q3 Accessibility naming | Headings label their trigger groups; "Группы, выбрано: N" and "Категория, выбрано: N"; menu listbox named "Группы"; groups trigger has no required state (UI-055, UI-056, UI-065). | 2026-12-09 |
| Platforms | Mobile and desktop equal (all requirements "both"). | 2026-12-09 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `recipe-groups-v2.md` that states what it supersedes.

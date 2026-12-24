# Repository cleanup task

Status: **Owner-approved scope (2026-12-09); implemented on `chore/repository-cleanup`; owner-run `npm test`, `npm run lint` and `npm run build` passed on 2026-12-09.** Prepared by the architect from the 2026-12-09 audit. Implementation belongs to a developer agent on a dedicated branch `chore/repository-cleanup` created from current `master`. It must not be done on `feat/43-dish-compact-card-ui`.

## Goal

Remove leftover files and stale documentation. Product behavior, the database, CI and release automation stay the same.

## Scope

### C1. Unused Vite template assets

Delete the following files if each one has no references outside itself. Check source, `index.html`, `public/`, tests, configs, docs and workflows.

- `src/App.css`
- `src/assets/hero.png`
- `src/assets/react.svg`
- `src/assets/vite.svg`
- `public/icons.svg`

Keep the following files, which are in use: `public/favicon.svg` and `public/theme-init.js` (`src/assets/recipe-placeholder.jpg` was removed in #138). If any listed file turns out to be referenced, keep it and report the reference.

### C2. Tracked Supabase CLI temp state

- Add `supabase/.temp/` to `.gitignore`.
- Untrack `supabase/.temp/cli-latest` with `git rm --cached`. Keep the local file on disk.

Do not read, change or stage any other owner-generated Supabase CLI files.

### C3. Retired ingredient catalog test

Delete `tests/adminIngredients.test.tsx`. The owner decided it is no longer needed because the global ingredient catalog was removed in issue #41 and ADR 0011. Do not move its assertions elsewhere.

Before deleting, confirm two things:
- Nothing else imports the file.
- No other test depends on the `/admin/ingredients` route.

### C4. Rewrite documentation to the current state

Rewrite these files so that each one describes the repository as it is now:

- `docs/architecture.md`
- `docs/roadmap.md`
- `docs/technical-debt.md`
- `README.md` (only its status paragraph and links)

Remove stale status text:
- Dated "update" preambles
- Superseded statements, for example the shared ingredient catalog, "six tables", "remote application pending" and old test counts
- Historical narrative

Point to the existing evidence instead of copying it. Evidence lives in `docs/verification/`, `docs/operations/` and the ADRs.

Rules:

- **Use source as the authority.** Derive every statement from the source tree, the migrations up to `20261208110000_remove_ingredient_catalog.sql`, the workflows and the ADRs. Do not repeat an older doc claim unless you have checked it.
- **Keep status categories distinct.** Keep approved, proposed, implemented, verified, owner-reported and pending apart. Never upgrade a status without evidence: anything pending in the current docs stays pending unless a verification record proves otherwise. Examples: hosted release publication, production migration promotion, live acceptance, TD-02 and TD-04.
- **Do not edit evidence files.** Do not change `docs/verification/*`, `docs/operations/*` or accepted ADR decision text. Only adjust the ADR index if a status there is wrong.
- **Mark superseded requirements.** In `docs/recipe-feature-requirements.md` and `docs/ingredient-management-requirements.md`, keep the requirement content. Fix only the status headers that point to superseded designs, so that they reference issue #41 and ADR 0011.
- **Keep technical debt items.** Keep every TD-xx ID and its priority. Close an item only with cited evidence.
- **Keep the documented project conventions.** Use English and concise sentences, and keep all links valid.
- **Keep the RecipeCard placeholder.** Leave the English "Placeholder" overlay in `RecipeCard` as is; the owner wants it kept for now. If the docs mention it, describe it as an intentional temporary state until photos exist.

## Out of scope

- Any change to runtime behavior, styles, UI text, dependencies, migrations, Supabase functions, workflows or scripts.
- The RecipeCard "Placeholder" text, by owner decision.
- Deleting local or remote branches, or touching `stash@{0}`. Branch cleanup is an owner action.
- Commits, pushes, PRs or any remote mutation without explicit owner authorization.

## Acceptance criteria

1. `git grep -nE 'App\.css|hero\.png|react\.svg|vite\.svg|icons\.svg|adminIngredients'` returns no results outside this task file and the historical evidence in `docs/verification/` and `docs/operations/`, which keep their original test commands.
2. `git ls-files supabase/.temp` is empty and `.gitignore` contains `supabase/.temp/`.
3. `tests/adminIngredients.test.tsx` no longer exists, and no other file references it.
4. The rewritten documents contain no claims that the source contradicts. Each pending item lists its owner or next step.
5. Every relative Markdown link in the changed documents resolves to an existing file or anchor.
6. `git diff --stat` shows only the files listed in C1–C4, plus this task file's status update.

## TDD and verification

- **No new behavioral tests.** This work removes unused assets, untracks a temp file, deletes an owner-retired test and rewrites documentation. None of these changes behavior.
- **Lightweight checks run by the agent:** `git diff --check`, the grep from criterion 1, and a link check of the changed Markdown files.
- **Final checks run by the owner from the repository root, per [AGENTS.md](../../AGENTS.md):**
  - `npm test`: all tests pass. The test count is lower by exactly the cases from `adminIngredients.test.tsx`.
  - `npm run lint`: no errors.
  - `npm run build`: succeeds. The existing bundle-size warning (TD-03) is allowed.

## Report

The developer's report must include:
- The files deleted and changed
- How the unreferenced status of each asset was checked
- The documentation claims removed or corrected, with the source evidence for each
- The commands run and their results
- The checks that remain for the owner

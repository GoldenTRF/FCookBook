---
name: release-news
description: Draft the user-facing "Новости" entry for an upcoming FCookBook release from the commits since the last tag, get owner approval, and add it to src/content/news.ts in a separate PR so the release gate passes. Use when the owner asks to prepare news/release notes for a version, or when Release PR CI fails with "No News entry for version".
---

# Release News entry

Authority: [ADR 0013](../../../docs/decisions/0013-user-facing-news-and-release-gate.md) and [release process](../../../docs/release-process.md#user-facing-news-gate). The architect runs this skill directly (tier S: content only).

## When

Only when the owner says the release contents are final. Normally started from step 6 of the [release](../release/SKILL.md) skill, after the release checks passed. Never add an entry in advance or from a feature PR: the gate checks presence, not completeness. If unsure whether more PRs are planned for the release, ask.

## Steps

1. **Find the version and the changes.**
   - `git fetch origin --tags`
   - Target version: `git show origin/release-please--branches--master--components--f-cookbook:.release-please-manifest.json`. If that branch is missing, ask the owner for the version.
   - Last release: `git describe --tags --abbrev=0 origin/master`.
   - Changes: `git log <last-tag>..origin/master --format='%s%n%b%n---'`, plus the pending section of `CHANGELOG.md` on the Release PR branch. Open a PR diff or spec only when a title is not enough to understand what the user sees.
2. **Select.** Keep only what a member or administrator notices in the app: new abilities, changed behavior, visible redesigns, fixed user-visible bugs. Drop docs, ci, chore, test, build, refactor and invisible fixes.
3. **Write the draft in Russian, for non-technical family members.**
   - Exactly these groups, in this order, each only when it has items (owner decision 2026-12-31, from 0.5.0): "Новые функции" (abilities the previous release did not have), "Улучшения" (something that existed and was redesigned or improved), "Исправления" (only broad bugs that directly affected users of a released version; a defect found and fixed before any release is not listed).
   - Each item is one sentence about a benefit, preferably second-person imperative ("Указывайте количество…", "Находите…"), ending with a period.
   - No PR or issue numbers, commit types, English terms, library or technology names, database words, or internal file names. Say "оформление текста" instead of "markdown", "сохраняется" instead of "persistence".
   - Never mention known bugs, limitations or technical decisions (data migrations, storage, internal rules).
   - Leave out administrator-only changes entirely.
   - If nothing is user-visible, use the shared technical card: group "Улучшения", item "Приложение стало стабильнее и надёжнее." (reuse the existing constant in `src/content/news.ts`).
4. **Owner approval.** Show the draft in chat in Russian and wait for approval or edits. Do not edit files before that.
5. **Apply.**
   - Branch from up-to-date master: `docs/news-X.Y.Z`.
   - Insert the entry as the first element of `newsReleases` in `src/content/news.ts`. Keep the existing style, and do not change other entries.
   - Run `npx vitest run tests/news.test.ts --reporter=agent` and `git diff --check`, and report the exit codes.
   - Commit, push and open a PR only with explicit owner authorization ("коммить и ПР" means commit, push and `gh pr create`). PR title: `docs(news): add X.Y.Z notes`. Do not repeat the PR description in chat.
6. **After merge.** Release Please refreshes the Release PR. Its CI (started by the owner) should now pass the gate.

---
name: project-tdd
description: FCookBook mandatory TDD protocol for developer agents (Prepare, Red, Green, Refactor) with the owner's execution limits. Use before changing any behavior, fixing a bug or touching scripts/configuration.
---

# FCookBook TDD protocol

This is a working summary of the "Mandatory TDD" and "Verification" sections of `AGENTS.md`. If they differ, `AGENTS.md` wins.

## Cycle

1. **Prepare.** Read the task, `docs/requirements.md`, the relevant ADRs and the code you will touch. Write the acceptance criteria and a scenario list: normal, alternative, boundary, failure, compatibility, interaction. Find the existing tests for the area and run only those focused tests to record the baseline.
2. **Red.** Pick the smallest scenario. Write a test with observable assertions. Run it against unchanged behavior. The failure must be the missing behavior or the bug itself. A typo, import error, wrong path or missing dependency is not Red. For a missing API you may add inert declarations only, then observe the behavioral failure. Record: test name, command, failure cause.
3. **Green.** Implement the smallest change that passes. Run the focused test, then the other tests of the affected area. Never weaken, skip or delete a test to get Green. If the requirement was wrong, fix the test and get a new valid Red.
4. **Refactor.** Look for duplication, unclear names, mixed responsibilities and tangled tests. Change only under passing tests, in small steps. Write the assessment even when nothing changes. New behavior starts a new Red.

## Test conventions in this repository

- Tests live in `tests/`, are written in TypeScript with Vitest, Testing Library and `@testing-library/user-event`, and run in jsdom.
- Reuse `tests/renderWithAuth.tsx`, `tests/authFixtures.ts`, `tests/recipeFixtures.ts` before writing new helpers.
- Mock only the dependency boundary (`../src/lib/supabase`, `fetch`, timers). Do not mock the unit under test. Do not copy the implementation algorithm into the expected value.
- Query the UI like a user: by role, label and visible Russian text. Do not query by CSS class or internal state.
- Database behavior is tested in `tests/recipes-db/` and `tests/supabase-baseline/` against an isolated PostgreSQL container, with separate commands (see the `supabase-migrations` skill). Never point them at a hosted project.

## Execution limits (owner rule, 2026-12-04)

- Allowed: focused runs such as `npx vitest run tests/<file>.test.tsx -t '<name>'`, and `git diff --check`.
- Forbidden for agents: `npm test`, unfiltered `vitest run`, `npm run lint`, `npm run build`, `npm ci` or any install, `npx wrangler deploy`, anything that touches a remote Supabase project, and anything long-running or resource-heavy, including in the background.
- If a required Red/Green run is itself heavy, stop, give the owner the exact command, working directory, purpose and expected result, and wait. Do not assume the outcome.
- Never commit, push, publish, deploy or run remote migrations.

## Report format (to the architect)

Behavior changed; files changed; scenarios and which tests cover them; Red evidence (test, command, cause); Green evidence (commands, result); refactor assessment; commands left for the owner (full test, lint, build); risks and anything not run.

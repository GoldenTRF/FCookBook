---
name: project-tdd
description: FCookBook mandatory TDD protocol for developer agents (Prepare, Red, Green, Refactor) with the owner's execution limits. Use before changing any behavior, fixing a bug or touching scripts/configuration.
---

# FCookBook TDD protocol

This is a working summary of the "Mandatory TDD" and "Verification" sections of `AGENTS.md`. If they differ, `AGENTS.md` wins.

## Cycle

1. **Prepare.** Read the brief, the documents it names and the code you will touch; open other documents only for a concrete question. Write the acceptance criteria and a scenario list: normal, alternative, boundary, failure, compatibility, interaction. Find the existing tests for the area and run only those focused tests to record the baseline.
2. **Red.** Pick the smallest scenario, or a batch of related scenarios of one component or function (for example the UI IDs of one component). Write the tests with observable assertions; a batch is written together and run once, and every new test must fail for its own expected reason before the batch goes to Green. Never batch scenarios of different components. Run the tests against unchanged behavior. The failure must be the missing behavior or the bug itself. A typo, import error, wrong path or missing dependency is not Red. For a missing API you may add inert declarations only, then observe the behavioral failure. Record: test name, command, failure cause.
3. **Green.** Implement the smallest change that passes. Run the focused test, then the other tests of the affected area. Never weaken, skip or delete a test to get Green. If the requirement was wrong, fix the test and get a new valid Red. After two unsuccessful Green attempts for the same scenario, or the same failure recurring, stop and escalate to the architect.
4. **Refactor.** Look for duplication, unclear names, mixed responsibilities and tangled tests. Change only under passing tests, in small steps. Write the assessment even when nothing changes. New behavior starts a new Red.

## Test conventions in this repository

- Tests live in `tests/`, are written in TypeScript with Vitest, Testing Library and `@testing-library/user-event`, and run in jsdom.
- Reuse `tests/renderWithAuth.tsx`, `tests/authFixtures.ts`, `tests/recipeFixtures.ts` before writing new helpers.
- Mock only the dependency boundary (`../src/lib/supabase`, `fetch`, timers). Do not mock the unit under test. Do not copy the implementation algorithm into the expected value.
- Query the UI like a user: by role, label and visible Russian text. Do not query by CSS class or internal state.
- Database behavior is tested in `tests/recipes-db/` and `tests/supabase-baseline/` against an isolated PostgreSQL container, with separate commands (see the `supabase-migrations` skill). Never point them at a hosted project.

## Execution rules (owner, 2026-12-09; `AGENTS.md` agent execution rule)

- Red/Green: focused runs such as `npx vitest run tests/<file>.test.tsx -t '<name>' --reporter=agent`, and `git diff --check`.
- Full suite, lint, build, type checks and isolated PostgreSQL container suites are allowed when the task needs them, reading only a summary: `mkdir -p logs; <command> > logs/<name>.log 2>&1; echo "exit $?"`, then `tail -n 40 logs/<name>.log` or `grep` for failures; open only the failing parts. Run the full gate (`npm test`, `npm run lint`, `npm run build`) once, after the last behavioral change, when you are the only developer on the task; on multi-agent tasks the architect runs it.
- Not covered: dependency installs or changes, `npx wrangler deploy`, anything that touches a remote Supabase project or hosted workflow. These need owner authorization.
- Never commit, push, publish, deploy or run remote migrations.

## Report format (to the architect)

Do not restate the brief or earlier reports. Keep it to about 15 lines; one line per item:

```
Status: DONE | BLOCKED | NEEDS DECISION
Changed: <files>
Decisions: <only choices not fixed by the brief>
Red: <test> | <command> | <failure cause>   (one line per scenario)
Green: <command> -> <pass count, exit code>
Refactor: <assessment, one line>
Gate: <npm test / lint / build exit codes and one-line summaries, or who runs it>
Blockers / risks: <or "none">
Next: <what the architect should do>
```

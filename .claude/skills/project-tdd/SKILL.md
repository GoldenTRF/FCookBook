---
name: project-tdd
description: FCookBook mandatory TDD protocol for developer agents (Prepare, Red, Green, Refactor) with the owner's execution limits. Use before changing any behavior, fixing a bug or touching scripts/configuration.
---

# FCookBook TDD protocol

This is a working summary of the "Mandatory TDD" and "Verification" sections of `AGENTS.md`. If they differ, `AGENTS.md` wins.

## Cycle

1. **Prepare.** Read the brief, the documents it names and the code you will touch; open other documents only for a concrete question. Write the acceptance criteria and a scenario list: normal, alternative, boundary, failure, compatibility, interaction. Find the existing tests for the area and run only those focused tests to record the baseline.
   - **Targeted reads.** Start from the brief's code map. Do not read a file over about 150 lines whole: `grep -n` for the symbols, then `sed -n '<from>,<to>p'` for the ranges you need. Read each file or range once; keep what you need in your notes instead of re-reading. Search tests by test name (`grep -n "it(\|describe("`) before opening their bodies.
   - **Preflight checkpoint.** Before the first Red, if a decision is open (behaviour, data lifecycle, permission, a conflict with the code or documents), stop now with `Status: NEEDS DECISION`, the question and a proposed default. Do not build the rest first: a small context is cheap to resume, a finished large one is not.
2. **Red.** Pick the smallest scenario, or a batch of related scenarios of one component or function (for example the UI IDs of one component). Write the tests with observable assertions; a batch is written together and run once, and every new test must fail for its own expected reason before the batch goes to Green. Never batch scenarios of different components. Run the tests against unchanged behavior. The failure must be the missing behavior or the bug itself. A typo, import error, wrong path or missing dependency is not Red. For a missing API you may add inert declarations only, then observe the behavioral failure. Record: test name, command, failure cause.
3. **Green.** Implement the smallest change that passes. Run the focused test only. Never weaken, skip or delete a test to get Green. If the requirement was wrong, fix the test and get a new valid Red. After two unsuccessful Green attempts for the same scenario, or the same failure recurring, stop and escalate to the architect.
4. **Refactor.** Look for duplication, unclear names, mixed responsibilities and tangled tests. Change only under passing tests, in small steps. Write the assessment even when nothing changes. Then run the other tests of the affected area once for the batch; a multi-file run takes 10-50 s against about 5 s for one file, so do not repeat it after every Green. New behavior starts a new Red.

## Test conventions in this repository

- Tests live in `tests/`, are written in TypeScript with Vitest, Testing Library and `@testing-library/user-event`, and run in jsdom.
- Reuse `tests/renderWithAuth.tsx`, `tests/authFixtures.ts`, `tests/recipeFixtures.ts` before writing new helpers.
- Mock only the dependency boundary (`../src/lib/supabase`, `fetch`, timers). Do not mock the unit under test. Do not copy the implementation algorithm into the expected value.
- Query the UI like a user: by role, label and visible Russian text. Do not query by CSS class or internal state.
- Database behavior is tested in `tests/recipes-db/` and `tests/supabase-baseline/` against an isolated PostgreSQL container, with separate commands (see the `supabase-migrations` skill). Never point them at a hosted project.

## Execution rules

The agent execution rule in `AGENTS.md` (Constraints) is authoritative. In short:

- Red/Green: focused runs such as `npx vitest run tests/<file>.test.tsx -t '<name>' --reporter=agent`, and `git diff --check`.
- Full suite, lint, build, type checks and isolated PostgreSQL suites: `mkdir -p logs; <command> > logs/<name>.log 2>&1; echo "exit $?"`, then read only `tail -n 40` or `grep` for failures. Run the full gate once, after the last behavioral change, when you are the only developer on the task; on multi-agent tasks the architect runs it. If `npm test` fails, also run `npx tsc -p tsconfig.test.json --noEmit` (the type check is skipped when Vitest fails) and report both exit codes.
- Long commands may run in the background; wait for their completion notification instead of `sleep N; cat` polling loops.
- Installs, dependency changes, deploys, remote services and hosted workflows need owner authorization. Never commit, push or publish.

## Run size

Every turn re-reads the whole context, so cost grows with roughly the square of the turns. A run is planned for at most about 40 tool calls (ADR 0012 item 22). When you reach about 40 calls and work remains, finish the current Red/Green batch, keep the tests green, and stop with `Status: PARTIAL`: list what is done (UI IDs, scenarios) and what remains, with files. A fresh instance continues from your report. Do not push through to finish.

## Report format (to the architect)

Do not restate the brief or earlier reports. Keep it to about 15 lines; one line per item:

```
Status: DONE | PARTIAL | BLOCKED | NEEDS DECISION
Remaining: <for PARTIAL: UI IDs or scenarios left, files>
Changed: <files>
Decisions: <only choices not fixed by the brief>
Red: <test> | <command> | <failure cause>   (one line per scenario)
Green: <command> -> <pass count, exit code>
Refactor: <assessment, one line>
Gate: <npm test / lint / build exit codes and one-line summaries, or who runs it>
Blockers / risks: <or "none">
Next: <what the architect should do>
```

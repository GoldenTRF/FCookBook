# Agent workflow review — issue #161

Date 2026-12-24. Prepared by the architect on `master` c55aa89.

## Outcome

On 2026-12-24 the owner approved every finding, and decided that implementing them is the result of issue #161. Where each one was implemented, on branch `chore/workflow-review-161`:

| Finding | Implemented in |
| --- | --- |
| F1 | <ul><li>The architect's run-size budget: `architect-workflow` skill, step 1</li><li>Developer role files: "a brief covers one phase"</li><li>`figma-design`, Working efficiently</li><li>ADR 0012 item 16</li></ul> |
| F2 | `figma-design` screenshot rule; ADR 0018 amendment 2026-12-24 (#161) |
| F3 | `vitest.config.ts` `testTimeout: 20_000`; `tests/vitestConfig.test.ts`; ADR 0012 item 21 |
| F4 | `AGENTS.md` Mandatory TDD steps 3–4; `project-tdd` Cycle; ADR 0012 item 17 |
| F5 | `figma-ui-spec` spec template |
| F6 | `docs/ui-specs/README.md`; `AGENTS.md` UI specifications; ADR 0012 item 20 |
| F7 | `figma-design` (Owner design rules, Authorization and safety, File structure) |
| F8 | `react-ui-engineering` Styling; `RecipeIngredientFields` uses `40rem`, with a test at a 20 px root font |
| F9 | `architect-workflow` step 0; ADR 0012 item 18 |
| F10 | `figma-design` fonts; `figma-ui-spec` example; `docs/decisions/README.md` statuses; `roadmap.md`; `technical-debt.md`; `release-news`; `service-developer`; `recipe-feature-requirements.md`. The vendored skill stays unmodified. |
| F11 | `project-tdd` execution rules point to `AGENTS.md`; `AGENTS.md` Verification no longer repeats them; `figma-ui-spec` points to the role file for the excluded tools; `public/` added to the roster |
| F12 | New `architect-workflow` skill; `AGENTS.md` Agent roster (19.6 → about 17 KB); ADR 0012 item 19 |
| F13 | Five documents moved to `docs/history/`, links updated |

The rest of this document is the review as presented to the owner.

## Method and evidence

- **Transcripts.** 262 subagent transcripts of 2026-12-09 … 2026-12-24 (`~/.claude/projects/<project>/subagents/*.jsonl`). From each, a script took the agent type, turns, tool calls by tool, Bash command kind and token usage. Wall-clock minutes are not used: they include waits for permissions and background work.
- **Proxy for cost.** Cache-read tokens. Each turn re-reads the whole context, so cache reads grow with turns × context size. Output tokens are given where they matter.
- **Logs.** 532 files in `logs/` (13 MB); 30 of them contain `Test timed out in 5000ms`.
- **Documents.** The files listed under "Coverage" at the end.

### Where the tokens go (2026-12-09 … 2026-12-24)

| Agent | Runs | Cache reads | Share | Median turns | Median peak context |
| --- | ---: | ---: | ---: | ---: | ---: |
| `figma-designer` | 100 | 1,131 M | 62 % | 78 | 125 k |
| `react-developer` | 49 | 307 M | 17 % | 45 | 75 k |
| `ui-spec-analyst` | 21 | 149 M | 8 % | 57 | 89 k |
| `service-developer` | 24 | 103 M | 6 % | 61 | 84 k |
| grader (`general-purpose`) | 18 | 80 M | 4 % | 54 | 110 k |
| `code-reviewer` | 47 | 52 M | 3 % | 21 | 53 k |

The 12 most expensive runs:

| Run | Turns | Peak context | Cache reads | Share of the period |
| --- | ---: | ---: | ---: | ---: |
| `ui-spec-analyst`, recipe page 0.5.0 (before #152) | 448 | 356 k | 84 M | 4.6 % |
| `figma-designer`, phase 4 | 352 | 366 k | 73 M | 4.0 % |
| `figma-designer`, phase 5 | 370 | 361 k | 67 M | 3.7 % |
| `figma-designer`, phase 2 | 295 | 313 k | 58 M | 3.2 % |
| `figma-designer`, phase 3 | 286 | 342 k | 55 M | 3.0 % |
| `figma-designer`, phase 8 | 290 | 310 k | 53 M | 2.9 % |
| `figma-designer`, recipe card | 257 | 343 k | 52 M | 2.9 % |
| `react-developer`, recipe page #147 | 193 | 361 k | 43 M | 2.4 % |
| `figma-designer`, phase 7 | 217 | 298 k | 39 M | 2.1 % |
| `figma-designer`, phase 6 | 223 | 294 k | 37 M | 2.0 % |
| `react-developer`, #133 | 174 | 258 k | 31 M | 1.7 % |
| `react-developer`, recipe detail (2026-12-10) | 178 | 236 k | 28 M | 1.5 % |

Together they are 34 % of all subagent tokens.

**Conclusion.** Cost is driven by a few long runs, not by the documents that are loaded at start-up:

- Cache reads grow roughly with the square of the run length: the turn count times the context that keeps growing.
- `AGENTS.md` plus the preloaded skills of a developer is about 9 k tokens. In a 174-turn run that is 1.5 M of 31 M cache reads, about 5 %.
- Shortening long runs and keeping heavy payloads out of the context therefore matters more than trimming documents.

## Findings, ordered by impact

### F1. Long single-agent runs accumulate 250–370 k context

**Where.** These sections set no limit on the length of one run:

- `AGENTS.md` → Agent roster → Workflow step 1;
- the `figma-design` skill → Working efficiently;
- the `react-developer` role file.

**Problem.** One brief covers a whole phase: 3 specs with 96 UI IDs in #133, 77 UI IDs in #147, and design phases of several screens. The agent then works through 170–370 turns in one context.

ADR 0012 item 9 (a fresh agent for fixes) solves this for rework only, not for the main run. `ui-spec-analyst` already has a budget (about 60 Figma calls, then stop and return a plan; #152). The other agents have none.

**Effect.** These runs make up 34 % of all tokens. Splitting a 350-turn run into three sequential runs of about 120 turns each changes the cost as follows:

- each run's peak context drops from about 350 k to about 130 k;
- total cache reads drop by about 55–65 %, after paying about 30 k for each extra cold start;
- time drops as well, because every turn re-reads less.

**Proposal.** Add a run-size budget to the architect's brief rules, with a hand-off note when the budget is reached:

- `react-developer` and `service-developer`: one spec, or about 40 UI IDs, per run. Larger tasks become sequential phases (for example navigation bar → sheet → page), each phase a fresh instance. It gets a compact brief plus the previous phase's report.
- `figma-designer`: one section, or about 80 Figma write calls, per run. Then it stops with a state note (done / remaining, with node ids), and a fresh instance continues.

This is sequential work, so it does not contradict "one UI developer on tiers S and M", which is about parallel agents. That sentence should still be clarified.

**Tokens.** Down (largest single saving).

### F2. Screenshots fill the `figma-designer` context

**Where.** `figma-design` skill → Working efficiently ("Screenshots of one node"; no scale and no count limit).

**Problem.** The 100 runs made 2,946 screenshot calls, about 30 per run. Screenshots are 90 % of all tool-result payload (131 MB; 44 KB on average). Each image stays in the context for every later turn.

`ui-spec-analyst` uses `scale: 0.5` and at most one screenshot per state (the `figma-ui-spec` skill), which gives 26 KB on average.

**Effect.** This is the largest part of the context growth in F1. With the analyst's rule, image payload drops by about 40 % per call, and by more if fewer calls are made.

**Proposal.** In `figma-design`:

- Use `scale: 0.5` by default. Use `scale: 1` only to read small text.
- Run the deterministic checks first (`figma_audit_adherence`, `figma_lint_design`).
- Take one screenshot per frame per verification round, and only after those checks pass.
- Take no screenshot after a change that only rebinds tokens.

**Tokens.** Down.

### F3. Full-suite timeouts are fixed one test at a time and keep coming back

**Where.** `vitest.config.ts` (no `testTimeout`); `tests/ciWorkflows.test.ts`, `tests/prTitle.test.ts`.

**Problem.** Tests that spawn processes take about 1.4 s in isolation and more than 5 s under full-suite load.

On 2026-12-23 one test got a 30 s timeout. The next gates still failed on other spawning tests:

- `ciWorkflows > executes actual npm run steps …`;
- `prTitle > checks Node ESM scripts for undefined identifiers …`.

Logs: `gate-test-147b`, `gate-test-147c`, `test-145`. 30 logs contain the error. Under load it also hit UI files such as `recipeEditor` and `myRecipesPage`.

Every red gate costs an agent investigation, an isolated rerun and a note in the report.

**Effect.** Reliability. Each false red is roughly 3–6 extra turns plus about 60 s of runtime.

**Proposal.**

- Set one `testTimeout` (for example 20 s) in `vitest.config.ts` instead of per-test values.
- Optionally move the process-spawning files into a separate Vitest project with low concurrency.

This is configuration with a test (tier M). The architect owns `vitest.config.ts`, and `service-developer` owns the workflow tests.

**Tokens.** Down.

### F4. "Affected" test sets are rerun after every Green

**Where.** These sections tell the developer to run the focused test and then the affected tests after every Green:

- `AGENTS.md` → Mandatory TDD step 3 ("run focused and affected tests");
- `project-tdd` → Cycle 3 ("then the other tests of the affected area").

**Problem.** The 49 `react-developer` runs made:

- 381 multi-file Vitest runs;
- 190 single-file runs;
- 38 full-suite runs.

That is about 8 broad runs per developer run. A multi-file run takes 10–50 s (logs: `affected*.log`), against about 5 s for one file. For example, the #133 run made 14 broad runs and the #147 run made 23.

**Effect.** Time: about 3–5 min per developer run. Each run is also a turn that re-reads the context.

**Proposal.**

- During Red/Green, run only the focused file.
- Run the affected set once per batch, at the end of Refactor, and once more before the gate.
- Then the gate.

**Tokens.** Down.

### F5. Large frozen specs are read in full and stay in context

**Where.** The `figma-ui-spec` skill → spec template; the files in `docs/ui-specs/`.

**Problem.** The template repeats six labelled fields for every requirement (Frame, Applies to, Requirement, Details, Components, Acceptance). Many of them carry the same value across a whole section.

| Spec | Size | Requirements |
| --- | ---: | ---: |
| `recipe-page-0-5-0.md` | 81 KB, about 20 k tokens | 77 |
| `mobile-top-bar-sheet.md` | 35 KB | 50 |
| `sidebar-desktop.md` | 33 KB | 54 |

A developer, and then the reviewer, reads the spec once and carries it through the whole run. In the #147 run that is about 20 k tokens × 193 turns, about 4 M cache reads, roughly 9 % of that run.

**Effect.** A leaner template (≈30–40 % smaller) saves about 1–1.5 M per large run. It also makes specs faster to write.

**Proposal.** Change the template for new specs only; frozen files are not touched:

- Put Frame and Applies to once per section heading. Repeat them in a requirement only when they differ.
- Put `Components:` into one REUSE / EXTEND / NEW table instead of a line per requirement.
- Merge Details and Acceptance when the acceptance only restates the requirement.

**Tokens.** Down.

### F6. No register of superseded frozen requirements

**Where.** `docs/requirements.md` (ad hoc paragraphs: "supersedes dish-detail-v2 UI-001 …", CU-01…05); the `-v2…-v6` chains in `docs/ui-specs/`.

**Problem.** To find the current behaviour of the recipe editor, you have to read:

- `create-dish-v2.md`;
- its versions `-v2` … `-v6`, together about 130 KB;
- the supersession paragraphs in `requirements.md`;
- ADR 0020 and ADR 0021, which also supersede parts of frozen specs.

There is no single place that says which IDs are still in force. The #133 specs supersede `sidebar-desktop` UI-054 and part of `recipe-page` UI-003, which is again recorded only in `requirements.md`.

**Effect.** Reliability: a developer or reviewer can implement or enforce a superseded ID. Tokens: the reader loads the whole chain to answer a question about one ID.

**Proposal.** Add `docs/ui-specs/README.md`, an index. It is not a spec, so freezing does not apply to it. It has one row per spec:

- status: active / partly superseded / superseded;
- the superseded IDs, each pointing to what replaces it (a newer spec, an ADR, a `requirements.md` decision).

The architect maintains it as part of cross-document consistency. Briefs then name only the active specs and IDs.

**Tokens.** Down: fewer full-chain reads.

### F7. Durable design rules live only in the architect's memory

**Where.** Architect memory notes:

- borders only on controls;
- no similar shades;
- no chips for growing lists;
- Figma cleanup of own node ids only;
- section placement;
- the 0.5.0 palette.

None of these is in the `figma-design` skill.

**Problem.** Subagents do not see the architect's memory. Every Figma brief has to repeat these rules, and a rule left out of one brief is broken. Today this is controlled only by the architect's attention.

**Effect.** Reliability (rework rounds after grading). Tokens: shorter briefs.

**Proposal.** Move the rules that are owner decisions into `figma-design`, which `figma-designer` preloads. Do the same for implementation rules, for example the px/rem rule in F8 goes into `react-ui-engineering`. The memory keeps only a pointer.

**Tokens.** Neutral: a few hundred tokens move from briefs into a preloaded skill.

### F8. Missing project rule: JS media queries must use Tailwind's rem breakpoints

**Where.** `react-ui-engineering` → Styling.

**Problem.** In the #133 review the only critical finding was a px query (`min-width: 1024px`) next to Tailwind's `lg` = `64rem`. With a non-default browser font size the navigation disappeared.

The same pattern is still in `src/components/recipes/RecipeIngredientFields.tsx:13` (`(min-width: 640px)`).

**Effect.** It prevents a review round, which in #133 was one fix run plus one re-review.

**Proposal.**

- Add one line: "JS media queries (`matchMedia`, `useViewport`) use the Tailwind breakpoints in rem (`48rem`, `64rem`), never px."
- Fix `RecipeIngredientFields` as a separate tier M task.

**Tokens.** Neutral (+1 line).

### F9. The second `ui-spec-analyst` run re-reads Figma from scratch

**Where.**

- `AGENTS.md` → Workflow step 0;
- the `ui-spec-analyst` role file → Procedure 3–4.

**Problem.** When the analyst finds open questions, it stops by design. In #133, step 0 missed points that are visible only in Figma captions: the ✕ name and spacing gaps. After the owner answered, a fresh analyst run re-read all frames.

**Effect.** One full Figma read (about 60 calls), roughly 30–50 % of the analyst cost of such a task.

**Proposal.**

- After the owner's answers, resume the same analyst instance (`SendMessage`) when its context is below about 120 k. Then it only writes the file.
- Step 0 can also include one shallow caption read by the architect, `figma_get_component_for_development_deep` with `depth: 2` on the section, before the owner batch. The architect resolves the questions in it in that batch.

Resuming is the exception to "do not resume" (ADR 0012 item 9). That rule targets developers with large contexts.

**Tokens.** Down.

### F10. Stale statements in documents that agents load or trust

| File | Statement | Current state |
| --- | --- | --- |
| `.claude/skills/figma-design/SKILL.md` → Tokens, type, icons | "sans `system-ui` stack … serif (`Iowan Old Style` / Georgia)" | Inter and Lora since ADR 0021 (`src/index.css:129-130`). `figma-designer` preloads this skill, so it can pick the wrong fonts. |
| `.claude/skills/figma-ui-spec/SKILL.md` → template | Mapping example `#66734F → --primary` | The 0.5.0 palette changed `--primary` (ADR 0020); the example may be taken as a value. |
| `docs/decisions/README.md` | ADR 0009, 0013–0017: "implemented on branch, unreleased" | Released in v0.4.0 / v0.4.1 (`CHANGELOG.md`). |
| `docs/roadmap.md`, `docs/technical-debt.md` | "Updated 2026-12-09 … package version 0.3.0" | v0.4.1 is released; 0.5.0 is in progress. |
| `.claude/skills/release-news/SKILL.md` → Apply | "Give the PR description in chat" | The owner's standing rule since 2026-12-23 is no PR body in chat. "Коммить и ПР" means commit, push and `gh pr create`. |
| `.claude/agents/service-developer.md` → Hard limits | "The owner does all remote and migration operations" | Migrations reach staging and production through the release pipeline. The agent may tell the owner to apply them by hand. |
| `docs/recipe-feature-requirements.md` | Refers to `src/pages/recipes/RecipeEditorPage.tsx` | The file no longer exists. |
| Vendored `generate-with-design-system` | Mentions `figma_get_design_system_kit` | REST-only and not granted (ADR 0018, #152); the role files win. |

**Effect.** Reliability: wrong fonts, old statuses, an extra message to the owner.

**Proposal.** Update the project files: the first, second, fifth and sixth rows need owner approval as skill or role changes. Leave the vendored skill unmodified, as its provenance requires.

**Tokens.** Neutral.

### F11. Rules repeated in several always-loaded files

**Where and what.**

- **Agent execution rule.** It appears in:
  - `AGENTS.md` → Constraints;
  - `AGENTS.md` → Verification and completion (two bullets);
  - `project-tdd` → Execution rules;
  - each developer role file → Hard limits;
  - ADR 0012 item 7.
- **The TDD cycle.** `AGENTS.md` → Mandatory TDD (3.1 KB) and `project-tdd` → Cycle cover the same ground, and both are preloaded by developers.
- **The Figma REST-tool list.** It appears in both Figma role files, `figma-ui-spec` and ADR 0018.
- **The Figma page structure.** It appears in the `AGENTS.md` Figma paragraph (1.25 KB), `figma-design` and the ADR 0018 amendments.

**Problem.** Every copy is loaded every turn, and the copies drift. Two drifts were found:

- the `figma-design` screenshot rule differs from `figma-ui-spec` (F2);
- `react-developer` claims `public/` while the `AGENTS.md` roster does not list it.

**Effect.** About 1–1.5 k tokens per developer cold start. That is under 1 % of a long run, so the main gain is consistency, not cost.

**Proposal.**

- Keep each rule in one place. The full text stays in `AGENTS.md` (authoritative), and skills and roles keep a one-line pointer plus only the role-specific part.
- `project-tdd` keeps the report template and the repository test conventions.
- Add `public/` to the roster table or remove it from the role.

**Tokens.** Down, slightly.

### F12. Architect-only procedure is loaded into every subagent

**Where.** `AGENTS.md` → Agent roster: workflow steps 0–2, 4–6, the Figma paragraph, the external-skill provenance and the release-news paragraph. Together they are about 6 KB of the 19.6 KB file.

**Problem.** Developers, the reviewer and the Figma agents load the architect's briefing procedure on every turn but never act on it.

**Effect.** About 1.5 k tokens per subagent turn: about 0.25 M in a 170-turn run (≈1 %), and about 3 % for short review runs.

**Proposal.** Move the architect procedure into an architect project skill, for example `architect-workflow`, that the main session reads at the start of a code-changing task. `AGENTS.md` keeps:

- the roster table;
- the tiers;
- step 3, the developer's duties;
- the invariants.

**Tokens.** Down for subagents. About +1.5 k once per task for the architect.

### F13. Completed plans and task documents sit next to current documents

**Where.** These files are complete or historical:

- `docs/cleanup-task.md`;
- `docs/supabase-environments-task.md`;
- `docs/release-infrastructure-plan.md`;
- `docs/github-cloudflare-setup.md`;
- `docs/ingredient-management-requirements.md`.

**Problem.** They sit in `docs/` next to the current documents. A search or glob by an agent hits them, and they mention files that no longer exist (`src/App.css`, `tests/adminIngredients.test.tsx`).

**Effect.** Small: occasional wrong reads.

**Proposal.** Move them to `docs/history/`, keeping links working through the index in `README.md`. Or add a one-line "Historical" status at the top of each.

**Tokens.** Neutral or slightly down.

## Not adopted

- **A smaller model for developers or graders.** The owner declined this (ADR 0012 item 8).
- **Splitting `ui-spec-analyst` runs.** Decided against in the ADR 0018 amendment of 2026-12-24. Re-measure on the next large spec.
- **Dropping the independent grader for small Figma changes.** It would save about 4 %, but the grader is the only independent check of a design before the owner sees it.
- **Cleaning or rotating `logs/` (13 MB, 532 files).** It has no effect on tokens or speed.

## Changes that need owner approval (all approved 2026-12-24)

| # | Change | Kind | Tokens |
| --- | --- | --- | --- |
| F1 | Run-size budget and phase hand-off for developers and `figma-designer`; clarify "one UI developer" as parallel only | `AGENTS.md`, ADR 0012 amendment, role files | Down, large |
| F2 | Screenshot rules in `figma-design` | Skill | Down |
| F4 | "Affected set once per batch" in TDD step 3 | `AGENTS.md`, `project-tdd` | Down |
| F5 | Leaner spec template | `figma-ui-spec` skill | Down |
| F7 | Move design rules from memory into `figma-design` | Skill | Neutral |
| F8 | px/rem rule | `react-ui-engineering` skill | Neutral |
| F9 | Resume the analyst after owner answers; optional caption pre-read in step 0 | `AGENTS.md` step 0, ADR 0012 note | Down |
| F10 | Stale statements in `figma-design`, `figma-ui-spec`, `release-news`, `service-developer` | Skills, role file | Neutral |
| F11 | One home per rule; `public/` ownership | `AGENTS.md`, skills, role files | Down, slight |
| F12 | Architect procedure into an architect skill | `AGENTS.md`, new skill, ADR | Down |

These need no architecture decision and can be follow-up tasks after the owner's choice:

- **F3:** global `testTimeout`. Tier M configuration change.
- **F6:** `docs/ui-specs/README.md` register. Documentation.
- **F8:** the `RecipeIngredientFields` px fix. Tier M.
- **F10:** the ADR index, `roadmap.md`, `technical-debt.md` and `recipe-feature-requirements.md` rows. Documentation.
- **F13:** historical documents. Documentation.

Suggested order: F1 and F2 first (about 70 % of tokens are in long Figma and developer runs), then F3 and F4 (reliability and speed of every task), then F10 (wrong fonts in the designer skill).

## Coverage

**Read in full:**

- `AGENTS.md`;
- the five role files in `.claude/agents/`;
- the eight project skills: `project-tdd`, `react-ui-engineering`, `service-layer`, `supabase-migrations`, `code-review-protocol`, `release-news`, `figma-ui-spec`, `figma-design`;
- ADR 0012, ADR 0018, `docs/decisions/README.md`.

**Checked mechanically (all 215 repository `.md` files outside `node_modules` and `logs/`):**

- relative links and backticked repository paths, to find files that do not exist;
- file size;
- the heading and status lines of every file in `docs/`.

**Checked for status and date only:**

- `docs/requirements.md` (headings and supersession paragraphs);
- `docs/roadmap.md`, `docs/technical-debt.md`;
- the task and plan documents in `docs/`;
- the size and requirement count of every file in `docs/ui-specs/`.

**Skipped, with the reason:**

- **The vendored rule files** of `vercel-react-best-practices` (61) and `supabase-postgres-best-practices` (34). External, unmodified, and read on demand only. Checked only that no role preloads them.
- **The vendored Figma skills.** Read only for their tool references.
- **`docs/verification/*` and `docs/operations/*`.** Dated evidence and runbooks that agents do not load by default. Link check only.
- **`CHANGELOG.md`.** Generated by Release Please.
- **`docs/architecture.md`.** Agents are told to open only the sections they need. No load issue was found, and a content review is outside this issue.

**Not measured:**

- the architect's main-session usage;
- `/cost` per task;
- wall-clock time per agent (it includes waits).

The ADR 0012 success criterion (a tier M `react-developer` run ≤ 10 min) still needs a measured comparable task.

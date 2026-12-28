---
name: architect-workflow
description: The architect's procedure for every FCookBook task that changes code or design - design and spec preparation, data-flow check, compact brief, run-size budget and phases, contract-first mixed tasks, review, fixes and owner report. Read before the first brief of a task.
---

# Architect workflow

Working rules of the primary agent (Architect/Technical Lead). `AGENTS.md` and the ADRs stay authoritative ([ADR 0012](../../../docs/decisions/0012-token-efficient-agent-workflow.md), [ADR 0018](../../../docs/decisions/0018-figma-design-workflow.md)). Steps 4-5 apply when a review runs under the tier.

## 0. Design and UI spec (UI tasks with a Figma design)

- **No design yet:** run the design workflow first. Brief → `figma-designer` builds and self-verifies → independent grader (fresh `general-purpose` agent, `grade-generation` skill, read-only by brief, a new instance per round, at most 3 rounds) → the owner accepts the design in Figma → the section moves to `<release> — Реализация` → design issue hand-off (below) → `ui-spec-analyst`. Fixes go to a fresh `figma-designer` with the grader's blocking findings only. File pages and placement rules are in the `figma-design` skill; owner design rules live there too, so a brief does not repeat them.
- **Proposals** (ADR 0018, amendment 2026-12-28, issue #217): competing variants on `Предложения` are one `Desktop / Light / Default` frame each, no grader. After the owner picks one, a fresh `figma-designer` adds the states, phone and dark frames the delta rule requires to the chosen variant only, and the grader runs on that result before acceptance.
- **Do not re-verify Figma yourself.** The designer's report (checks, frames) and the grader are the evidence. Take at most one `figma_capture_screenshot` of one frame at `scale: 0.5` when you must see something; never screenshot a whole section, and use `figma_execute` only to move an accepted section or read a caption.
- **Session split** (issue #217): once the design is accepted and moved, and the owner has answered the behaviour questions, save a handoff memory (decisions, node ids, issue numbers, next step) and ask the owner to start a new session for the spec and implementation. A session that carried the design work starts implementation with twice the context it needs.
- **Design issue hand-off** (ADR 0018, amendment 2026-12-25): once the accepted section is on `<release> — Реализация`, close the design issue as completed with a comment naming the section and the implementation issue. Open the implementation issue if none exists (no `figma` label, the design issue linked in its body) and mark it *blocked by* the design issue: `gh api -X POST repos/{owner}/{repo}/issues/<impl>/dependencies/blocked_by -F issue_id=<design issue id>` (the numeric `id` from `gh api repos/{owner}/{repo}/issues/<design>`, not its number).
- **Repeated pages** (ADR 0018, amendment 2026-12-28): when the new page repeats an accepted one, the designer brief names the accepted section and the frames reused unchanged and asks only for the differences (`figma-design`, Repeated pages); the analyst brief names the inherited spec and its IDs in force.
- **Before the analyst:** work out the expected behaviour (navigation, scrolling, focus, mobile and desktop layout, notices, loading/error/empty states). Read the section once shallowly (`figma_get_component_for_development_deep`, `depth: 2`) to catch caption notes, names and gaps that differ from the issue. Then resolve every open question with the owner in one batch, so the analyst runs once.
- **Analyst brief:** list every frame in scope as `name — node id`, taken from the `figma-designer` report (`Frames:` line) or looked up; a section id alone is not enough. Name the exact IDs in force it supersedes (`<spec> UI-0xx`), from [docs/ui-specs/README.md](../../../docs/ui-specs/README.md), so the analyst greps them instead of reading whole specs. One analyst run writes one spec; a second spec is a second run.
- **Analyst questions after all:** when the analyst stops with open questions, get the owner's answers and resume the same analyst instance (`SendMessage`) while its context is below about 120 k, so it only writes the file instead of re-reading Figma. Start a fresh instance only above that.
- **After the spec is frozen:** add it to `docs/ui-specs/README.md`. If it replaces IDs of an older spec, mark them there.

## 1. Brief

- Check the data flow of the affected components first: duplicate reads or requests, stale state, races (a dialog re-reading data its page already holds, a save completing after its dialog closed). For data changes also the lifecycle: what happens to new rows when the data they point to is hidden, unpublished or deleted, what counts toward a limit, and concurrent writes at a limit. Settle them with the owner up front; a decision found by a developer mid-run costs a second run that re-reads everything.
- Contents: tier and a one-line reason, goal, acceptance criteria or active UI IDs, scenarios, write scope of each agent, the documents (paths and sections) that define the task, focused test commands, and a **code map**: the files to change or reuse with the line ranges of the relevant functions (`path:120-180 listGroupRecipes`), taken from your own `grep -n`. Reference files instead of copying them; never pass conversation history.
- **Run-size budget** (ADR 0012 items 16, 22). A long run is the main cost: every turn re-reads a context that keeps growing, so cost grows with roughly the square of the turns (79 turns at 22–260 k cost 14 M tokens; two runs of 40 would cost about 6 M). Plan phases so that each run needs at most about 40 tool calls: one developer run covers one component or about 20 UI IDs, or one service contract; one `figma-designer` run covers one section or about 40 Figma write calls; one `ui-spec-analyst` run writes one spec. Agents that reach about 40 calls stop with `Status: PARTIAL`. Larger work becomes sequential phases, for example top bar → sheet → page. Each phase goes to a fresh instance of the same agent, with a compact brief plus the previous phase's report. Phases are sequential, so tiers S and M still use one UI developer at a time.
- Parallel agents never share a file; use isolated worktrees when scopes overlap. On tier L only, the UI part may go to two `react-developer` instances when it has at least two independent components with disjoint files, test files and fixtures. Shared points (router, AppShell, shared fixtures) are changed by one of them or by the architect afterwards.

## 2. Mixed UI and data tasks

Contract-first and parallel: `service-developer` delivers an inert contract (types and service signatures whose stubs throw `not implemented`, short report); the architect passes it to `react-developer`, who builds the UI against mocks of it while the service is implemented under TDD. A contract change after hand-off goes through the architect, who stops and updates the UI developer. The gate and the review run after both finish.

## 3. During development

Developers follow `project-tdd` and report in its short template. They escalate after two unsuccessful Green attempts or a recurring identical failure. Background runs cannot ask mid-run, so they stop at the preflight checkpoint (`project-tdd`, Prepare) with `NEEDS DECISION` when a decision is open: get the owner's answer and resume the same instance (`SendMessage`) while its context is below about 80 k. Above that, and after `PARTIAL`, start a fresh instance with the report as the brief. Wait for the completion notification; do not poll output files.

## 4. Review

After the developers finish, start `code-reviewer` on the complete change with the brief, the defining documents, `git diff --stat` and a list of risk hotspots (migration functions, authorization checks, races, the UI IDs most likely to deviate). Review is diff-scoped: changed files, direct neighbours, named documents, relevant ADRs; about 30 tool calls. A re-review after fixes gets only the fix diff and the findings. It reports only critical problems and valuable recommendations.

## 5. Fixes and report

- Critical findings and accepted follow-ups go to a fresh instance of the owning developer, with a compact brief (finding, affected files, required Red test). Then review again.
- The architect decides which recommendations to take, records the reasoning, checks the actual diff, tests and gate results, and reports to the owner in Russian.
- The reviewer is never the author; developers never review their own work.

## Gate

The architect runs the gate (`npm test`, `npm run lint`, `npm run build`, under the agent execution rule) on multi-agent tasks and on tier S tasks done directly. Developers run it on single-developer tasks. `npm test` is `vitest run && tsc -p tsconfig.test.json`: if Vitest exits non-zero, run `npx tsc -p tsconfig.test.json --noEmit` separately and report both exit codes.

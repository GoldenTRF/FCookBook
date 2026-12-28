---
name: architect-workflow
description: The architect's procedure for every FCookBook task that changes code or design - design and spec preparation, data-flow check, compact brief, run-size budget and phases, contract-first mixed tasks, review, fixes and owner report. Read before the first brief of a task.
---

# Architect workflow

Working rules of the primary agent (Architect/Technical Lead). `AGENTS.md` and the ADRs stay authoritative ([ADR 0012](../../../docs/decisions/0012-token-efficient-agent-workflow.md), [ADR 0018](../../../docs/decisions/0018-figma-design-workflow.md)). Steps 4-5 apply when a review runs under the tier.

## 0. Design and UI spec (UI tasks with a Figma design)

- **No design yet:** run the design workflow first. Brief → `figma-designer` builds and self-verifies → independent grader (fresh `general-purpose` agent, `grade-generation` skill, read-only by brief, a new instance per round, at most 3 rounds) → the owner accepts the design in Figma → the section moves to `<release> — Реализация` → design issue hand-off (below) → `ui-spec-analyst`. Fixes go to a fresh `figma-designer` with the grader's blocking findings only. File pages and placement rules are in the `figma-design` skill; owner design rules live there too, so a brief does not repeat them.
- **Design issue hand-off** (ADR 0018, amendment 2026-12-25): once the accepted section is on `<release> — Реализация`, close the design issue as completed with a comment naming the section and the implementation issue. Open the implementation issue if none exists (no `figma` label, the design issue linked in its body) and mark it *blocked by* the design issue: `gh api -X POST repos/{owner}/{repo}/issues/<impl>/dependencies/blocked_by -F issue_id=<design issue id>` (the numeric `id` from `gh api repos/{owner}/{repo}/issues/<design>`, not its number).
- **Repeated pages** (ADR 0018, amendment 2026-12-28): when the new page repeats an accepted one, the designer brief names the accepted section and the frames reused unchanged and asks only for the differences (`figma-design`, Repeated pages); the analyst brief names the inherited spec and its IDs in force.
- **Before the analyst:** work out the expected behaviour (navigation, scrolling, focus, mobile and desktop layout, notices, loading/error/empty states). Read the section once shallowly (`figma_get_component_for_development_deep`, `depth: 2`) to catch caption notes, names and gaps that differ from the issue. Then resolve every open question with the owner in one batch, so the analyst runs once.
- **Analyst brief:** list every frame in scope as `name — node id`, taken from the `figma-designer` report (`Frames:` line) or looked up; a section id alone is not enough. Name the active specs it supersedes, from [docs/ui-specs/README.md](../../../docs/ui-specs/README.md).
- **Analyst questions after all:** when the analyst stops with open questions, get the owner's answers and resume the same analyst instance (`SendMessage`) while its context is below about 120 k, so it only writes the file instead of re-reading Figma. Start a fresh instance only above that.
- **After the spec is frozen:** add it to `docs/ui-specs/README.md`. If it replaces IDs of an older spec, mark them there.

## 1. Brief

- Check the data flow of the affected components first: duplicate reads or requests, stale state, races (a dialog re-reading data its page already holds, a save completing after its dialog closed). Settle them with the owner up front.
- Contents: tier and a one-line reason, goal, acceptance criteria or active UI IDs, scenarios, write scope of each agent, the documents (paths and sections) that define the task, focused test commands. Reference files instead of copying them; never pass conversation history.
- **Run-size budget.** A long run is the main cost: every turn re-reads a context that keeps growing. One developer run covers one spec or about 40 UI IDs, or one service contract. One `figma-designer` run covers one section or about 80 Figma write calls. Larger work becomes sequential phases, for example top bar → sheet → page. Each phase goes to a fresh instance of the same agent, with a compact brief plus the previous phase's report. Phases are sequential, so tiers S and M still use one UI developer at a time.
- Parallel agents never share a file; use isolated worktrees when scopes overlap. On tier L only, the UI part may go to two `react-developer` instances when it has at least two independent components with disjoint files, test files and fixtures. Shared points (router, AppShell, shared fixtures) are changed by one of them or by the architect afterwards.

## 2. Mixed UI and data tasks

Contract-first and parallel: `service-developer` delivers an inert contract (types and service signatures whose stubs throw `not implemented`, short report); the architect passes it to `react-developer`, who builds the UI against mocks of it while the service is implemented under TDD. A contract change after hand-off goes through the architect, who stops and updates the UI developer. The gate and the review run after both finish.

## 3. During development

Developers follow `project-tdd` and report in its short template. They escalate after two unsuccessful Green attempts or a recurring identical failure. The architect answers questions and does not resume a developer whose context has grown large.

## 4. Review

After the developers finish, start `code-reviewer` on the complete change with the brief and the defining documents. Review is diff-scoped: changed files, direct neighbours, named documents, relevant ADRs. It reports only critical problems and valuable recommendations.

## 5. Fixes and report

- Critical findings and accepted follow-ups go to a fresh instance of the owning developer, with a compact brief (finding, affected files, required Red test). Then review again.
- The architect decides which recommendations to take, records the reasoning, checks the actual diff, tests and gate results, and reports to the owner in Russian.
- The reviewer is never the author; developers never review their own work.

## Gate

The architect runs the gate (`npm test`, `npm run lint`, `npm run build`, under the agent execution rule) on multi-agent tasks and on tier S tasks done directly. Developers run it on single-developer tasks. `npm test` is `vitest run && tsc -p tsconfig.test.json`: if Vitest exits non-zero, run `npx tsc -p tsconfig.test.json --noEmit` separately and report both exit codes.

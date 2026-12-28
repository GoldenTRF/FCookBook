# ADR 0012 — Token-efficient agent workflow

Date 2026-12-09. Owner-approved. Documentation and agent configuration only.

## Context

The workflow in `AGENTS.md` sent every code change through a developer agent and then the `code-reviewer` agent. Each subagent starts cold. It re-read `AGENTS.md`, preloaded every listed skill (external ones included), restated the task, explored the repository again and returned a long report. The reviewer measured the change against the whole documentation set. Small tasks therefore cost as much context as large ones, while the safety value of the extra steps is concentrated in risky changes.

## Decision

1. **Risk tiers.** The architect assigns each code-changing task a tier and states it with a one-line reason in the brief; the owner may change it. When in doubt, the higher tier applies.
   - **S** — copy, styling, layout or documentation within one area, no change to data access, authorization presentation, routing guards, services, SQL, scripts, configuration or dependencies. One executor: the architect directly, following the owning role file, or one developer. No `code-reviewer`; the architect checks the diff.
   - **M** — a single-layer feature or fix without authorization, schema or release impact. One developer. `code-reviewer` runs when the change touches `src/services`, `src/contexts`, `src/routes`, a form that writes data, a shared component in `src/components/ui`, or when the architect judges it risky.
   - **L** — authorization, RLS, grants, RPC, migrations, Edge Functions, secrets, release or CI, new dependencies, architectural decisions, or mixed UI and data contracts. The full workflow with `code-reviewer` is mandatory.
   TDD, frozen UI specs and the agent execution rule apply to every tier unchanged.
2. **Context on demand.** Agents do not re-read `AGENTS.md` when it is already in their context. The brief references files and sections instead of copying them; agents open other documents only for a concrete question. External skills are not preloaded; role files name when to read them.
3. **Compact handoffs.** The brief contains: tier, goal, acceptance criteria or UI IDs, write scope, documents to read, focused test commands. Developers do not restate the brief; their first message carries only questions, conflicts or missing scenarios. Reports follow the short template in `project-tdd`.
4. **Diff-scoped review.** The reviewer reads the diff, the changed files and their direct neighbours, the documents named in the brief and the ADRs it identifies as relevant through the ADR index. Documentation remains the standard.
5. **Concise tool output.** Focused Vitest runs use `--reporter=agent`. Verbose output goes to the git-ignored `logs/` directory and is inspected only when needed. Exit codes are reported.
6. **Bounded retries.** After two unsuccessful Green attempts for the same scenario, or the same failure recurring, the developer stops and escalates to the architect, who decides or escalates to the owner.
7. **Agent execution rule.** On 2026-12-09 the owner lifted the 2026-12-04 restriction: agents may run the full test suite, lint, build, type checks and isolated database suites when the task needs them, reading only a summary of the output (log to `logs/`, exit code, tail or failures). The full gate runs once per task after the last behavioral change. Installs, dependency changes, deployment and remote operations still need owner authorization.
8. **Models unchanged.** All agents keep the current model; the owner declined switching developers to a smaller model.

## Amendment 2026-12-10 (owner-approved)

Issue #70, a small UI task, used about 31% of the owner's 5-hour limit. Most of it came from one developer agent resumed three times, its context reaching about 237k tokens over about 100 tool calls, and from rework rounds that a data-flow check would have prevented. Added rules, reflected in the `AGENTS.md` workflow:

9. **Fresh agent for fixes.** Review fixes and follow-up changes go to a fresh instance of the owning developer agent with a compact brief, not to a resumed developer with a large context.
10. **Data flow checked before the brief.** The architect checks the affected components for duplicate reads, stale state and races, and settles them with the owner before delegating.
11. **Owner questions in one batch.** For Figma UI tasks the architect resolves all behavioural open questions with the owner before starting `ui-spec-analyst`, so the analyst runs once.

## Amendment 2026-12-11 (owner-approved, issue #125)

Transcripts of 2026-12-10 showed `react-developer` taking 12-19 minutes per tier M/L task (about 40-70 tool calls). About 60% of the time was model generation (up to about 155k output tokens on one tier M task) and about 40% broad test runs; a single focused Vitest file runs in about 5 s. On mixed tier L tasks the UI developer waited for the whole service implementation. Added rules:

12. **Medium reasoning effort.** `react-developer` and `service-developer` run with `effort: medium` in their frontmatter. The model is unchanged (item 8).
13. **Batched Red.** Tests for several related scenarios of one component or function may be written together and shown failing, each for its own expected reason, in one run before Green. Scenarios of different components are not batched; Red is still recorded per test.
14. **Parallel contract.** On mixed tasks `service-developer` first hands over an inert contract (types and signatures with `not implemented` stubs); `react-developer` builds the UI against mocks of it while the service is implemented. Contract changes go through the architect.
15. **Two UI developers on tier L only.** Allowed when the UI part has at least two independent components with disjoint files, tests and fixtures; shared points are changed by one agent or the architect afterwards. Tiers S and M keep one UI developer, because shared files and the cold start of each agent cancel the gain.

Success criterion: a tier M `react-developer` run takes 10 minutes or less, measured from the agent transcript on the next comparable task.

## Amendment 2026-12-24 (owner-approved, issue #161)

A review of 262 subagent transcripts (2026-12-09 … 2026-12-24, [report](../verification/agent-workflow-review-2026-12-24.md)) showed that cost is driven by a few long runs: 12 runs of 170–450 turns with peak contexts of 240–370 k made up 34 % of all subagent cache reads, and `figma-designer` alone 62 %. Start-up documents are about 5 % of a long run. The owner approved every finding. Added rules:

16. **Run-size budget.** One developer run covers one spec or about 40 UI IDs, or one service contract; one `figma-designer` run covers one section or about 80 Figma write calls. Larger work becomes sequential phases, each a fresh instance with a compact brief and the previous phase's report. "One UI developer" on tiers S and M means one at a time.
17. **Affected tests once per batch.** During Red/Green only the focused file runs; the affected set runs once per batch at the end of Refactor and once before the gate (a multi-file run takes 10–50 s, a single file about 5 s; developers averaged about 8 broad runs per run).
18. **Analyst resumed after owner answers.** When `ui-spec-analyst` stops with open questions, the same instance is resumed with the answers while its context is below about 120 k, instead of a fresh run re-reading Figma. Before the owner batch the architect reads the section once shallowly to catch caption notes. This is an exception to item 9, which targets developers.
19. **Architect procedure in a skill.** Workflow steps 0–2 and 4–5 moved from `AGENTS.md` to the architect project skill [`architect-workflow`](../../.claude/skills/architect-workflow/SKILL.md), which the main session reads before the first brief. Subagents no longer load it on every turn; `AGENTS.md` keeps the roster, tiers, developer and reviewer duties and the invariants. Rules repeated in several always-loaded files (execution rule, TDD cycle) keep their full text in `AGENTS.md` and a short pointer elsewhere.
20. **UI spec register.** [`docs/ui-specs/README.md`](../ui-specs/README.md) lists which specs and IDs are in force and what superseded the rest; the architect maintains it and briefs name only IDs in force. The spec template in `figma-ui-spec` states shared values once per group to keep specs smaller.
21. **Suite-wide test timeout.** `vitest.config.ts` sets `testTimeout: 20_000`: process-spawning tests exceeded the 5 s default under full-suite load, and per-test raises only moved the failure to the next test.

## Amendment 2026-12-28 (owner-approved, issue #217)

Transcripts of the bundle #155/#164/#165 (2026-12-28, about 62 M processed tokens for one feature) and of the #151 design (2026-12-25, about 66 M) showed that the item 16 budget still allowed runs of 79–92 turns with contexts of 214–260 k ([report](../verification/agent-workflow-review-2026-12-28.md)). Cost grows with roughly the square of the turns. The owner approved every finding. Added and changed rules:

22. **Budget in tool calls.** Each subagent run is planned for at most about 40 tool calls. Item 16 changes accordingly: one developer run covers one component or about 20 UI IDs, or one service contract; one `figma-designer` run about 40 Figma write calls; one `ui-spec-analyst` run one spec. An agent that reaches about 40 calls finishes its current batch and stops with `Status: PARTIAL`; a fresh instance continues from the report.
23. **Code map and targeted reads.** The brief lists the files to change or reuse with line ranges. Agents read files over about 150 lines by ranges, read each range once, and list tests by name before opening them. The reviewer gets `git diff --stat` and risk hotspots, reads the diff file by file, and plans for about 30 calls.
24. **Preflight checkpoint.** Background runs cannot ask mid-run, so the first-message rule of item 9 becomes a checkpoint: a run with an open decision stops before the first Red with `NEEDS DECISION`, and the architect resumes the same instance while its context is below about 80 k. The architect's data-flow check includes the lifecycle of referenced data (hide, unpublish, delete), what counts toward limits, and concurrent writes at a limit.
25. **Session split and no architect re-verification.** After a design is accepted, the architect writes a handoff memory and the owner starts a new session for the spec and implementation. The architect does not re-check Figma work beyond one frame screenshot at `scale: 0.5`. Background runs are awaited by notification, not by polling loops.

Success criterion: no subagent run above about 50 turns or 150 k context on the next comparable feature, measured from the transcripts.

## Consequences

- Tier S tasks skip the separate reviewer. The architect remains accountable for checking the diff and the tests; mis-tiering is the main risk, mitigated by the "higher tier when in doubt" rule and owner override.
- Reviewers see less documentation by default, so briefs must name the defining documents accurately.
- Effect is to be measured with `/cost` on comparable tasks before and after adoption.

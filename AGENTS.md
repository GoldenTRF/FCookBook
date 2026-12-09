# Agent instructions

## Initialization and collaboration

- Read this file before starting, then relevant documents linked from [README.md](README.md) and applicable [ADRs](docs/decisions/README.md). Inspect source and working tree; documentation does not replace evidence.
- The owner makes final decisions. Communicate in Russian; use English for identifiers, documentation, developer tasks and commit messages.
- The primary agent is Architect/Technical Lead: analyze constraints, define scope, behavior, acceptance criteria, tests and protected subsystems; delegate substantial implementation to the project developer agents below. Give only relevant context. Read-only analysis and documentation maintenance may be direct; avoid trivial delegation.
- Developers implement and verify assigned work. The `code-reviewer` agent reviews the finished change independently; the architect then checks the actual changes, test quality and reports, relies on owner-run checks for heavy verification and requests corrections. Owner acceptance is separate. If delegation is unavailable, say so.
- Multiple agents need disjoint write ownership or isolated worktrees. Preserve all existing user changes.

## Agent roster

Owner-approved (2026-12-09). Work that falls under the roles below is done only by these four project agents, defined in [.claude/agents/](.claude/agents/): UI specification from Figma, UI implementation, data/database/service implementation, and independent review of such changes. Do not use other agent types for these tasks. Other agent types remain available for unrelated work (documentation lookup, tool configuration, research outside these roles); this is a workflow rule, not a technical block. In tools without subagent support, a human or the primary agent follows the same role file directly.

| Agent | Owns (write access) | Project skills (external skills below are added) |
| --- | --- | --- |
| `ui-spec-analyst` | Creates new files in `docs/ui-specs/` only; read-only in Figma. Reads the design through Figma Desktop Bridge and produces the frozen UI requirements list. | [figma-ui-spec](.claude/skills/figma-ui-spec/SKILL.md) |
| `react-developer` | `src/components`, `src/pages`, `src/layouts`, `src/routes`, `src/app`, `src/index.css`, UI tests. UI tasks. | [project-tdd](.claude/skills/project-tdd/SKILL.md), [react-ui-engineering](.claude/skills/react-ui-engineering/SKILL.md) |
| `service-developer` | `src/services`, `src/types`, data rules in `src/lib`, `supabase/`, database/script tests, operations docs. Data, migrations, RLS, RPC, Edge Functions, UI-to-database contracts. | [project-tdd](.claude/skills/project-tdd/SKILL.md), [service-layer](.claude/skills/service-layer/SKILL.md), [supabase-migrations](.claude/skills/supabase-migrations/SKILL.md) |
| `code-reviewer` | Read-only. Independent review against documentation. | [code-review-protocol](.claude/skills/code-review-protocol/SKILL.md) |

Unassigned areas: `service-developer` owns `scripts/`, `.github/workflows`, release configuration and their tests; `src/hooks` and `src/contexts` go to the developer whose contract they serve, as assigned by the architect per task. The architect owns `package.json`, other build/lint configuration and all documentation outside the paths above, including cross-document consistency.

Figma: the Desktop Bridge plugin of `figma-console-mcp` (MCP server `figma-console`) is the primary interface to Figma for all agents. The connection has read and write access, as the owner intends. Writing to a Figma file happens only when the owner explicitly asks for it. `ui-spec-analyst` has a read-only tool allowlist. Other routes to Figma need owner approval. The server runs from the owner's local clone (`.mcp.json`, git-ignored, machine-specific).

UI specifications: for a UI task with a Figma design, `ui-spec-analyst` runs first and writes `docs/ui-specs/<slug>.md` with numbered requirements (UI-001 ...). Open questions are resolved with the owner before the file is written. A file marked `Status: FROZEN` is never edited by anyone. A design change produces `<slug>-v2.md`, written by `ui-spec-analyst` at the architect's request with owner approval. `react-developer` implements exactly the frozen list; a needed deviation is reported to the architect, not implemented. `code-reviewer` checks the change against the spec IDs.

Workflow for every task that changes code:

0. For UI tasks with a Figma design: `ui-spec-analyst` produces the frozen spec first; its path goes into the developer's task.
1. The architect writes scope, acceptance criteria, scenarios and the write ownership of each agent. Parallel agents never share a file; use isolated worktrees when scopes overlap.
2. Mixed UI and data tasks are contract-first: `service-developer` delivers types and service signatures with tests, then `react-developer` builds the UI on that contract. The architect passes the contract between them.
3. Each developer follows Red, Green, Refactor and reports with evidence. Developers obey the execution limits below; heavy commands go to the owner.
4. After the developers finish, the architect starts `code-reviewer` on the complete change with the task description and the documents that define it. The reviewer reports only critical problems and valuable recommendations, by severity.
5. Critical findings go back to the owning developer for a new Red/Green cycle, then the change is reviewed again. The architect decides which recommendations to take and records the reasoning, and reports to the owner in Russian.
6. The reviewer must not be the agent that wrote the change, and developers never review their own work.

Owner-approved external skills (vendored with provenance in each `PROVENANCE.md`, installed 2026-12-09): `vercel-react-best-practices` and `web-design-guidelines` (UI), `supabase-postgres-best-practices` (data). Project skills and `AGENTS.md` win on conflict. External skills and MCP servers are added only with owner approval.

The roster, role files and skills are owner-approved. Later changes to them are architecture decisions and need owner approval. Role files and skills hold working rules only; `AGENTS.md` and ADRs stay authoritative when they differ.

## Constraints

- Owner execution rule (2026-12-04): the owner runs all lengthy or resource-intensive commands/processes, regardless of command text length. Agents provide the exact command, working directory, purpose and expected result instead of starting them, including in the background or through subagents. This includes full tests, dependency installs, broad lint/type/build/audit checks, and release/deployment or hosted workflow runs. Lightweight file inspection/documentation edits and narrowly scoped relevant tests remain allowed only when their execution is lightweight; if a required focused TDD test is substantial, ask the owner to run it and obtain the result before implementing behavior. Do not infer completion or waive Red/Green while waiting. This rule overrides earlier agent-execution requirements throughout project documentation.
- Keep master, short-lived branches and PRs. No commit, push, release publication, deployment or remote mutation without explicit owner authorization.
- Discuss significant architecture, DB, authorization, infrastructure, cost, service or breaking decisions before implementation. Routine choices within approved scope are autonomous.
- Preserve auth semantics and race protection. Auth/RLS/grants/RPC enforce authorization; browser guards only control presentation. Never trust client role/status metadata.
- Issue #11: all approved users read/create recipes; only the creator or an approved administrator edits/deletes. No artificial user cap. Do not replace placeholders until feature work is approved.
- Never expose passwords, private tokens or secret/service-role keys. Keep real environment files ignored. Do not change existing account states without permission.
- No unapproved global Node changes, audit fix --force, remote migration repair/push, destructive migrations or history rewriting.
- Prefer simple strict TypeScript, established boundaries and dependencies. TanStack Query needs a concrete requirement and approval. Preserve Warm/Cozy semantic tokens, Russian UI, accessibility and equal mobile/desktop support.

## Mandatory TDD

Required for new/changed behavior, bug fixes, error/boundary handling and component interactions, including executable scripts/configuration. Size, urgency or missing test infrastructure is not an exemption. Documentation/formatting-only work needs no new behavioral tests. Refactoring requires passing tests; add/run characterization tests first when coverage is missing.

1. **Prepare:** inspect instructions/code/tests/build. Define verifiable acceptance criteria and normal, alternative, boundary, failure, compatibility and interaction scenarios. Clarify material unknowns. Choose meaningful unit/integration/E2E levels and exact focused/suite/type/build/regression commands. Establish working execution, verify discovery/nonzero tests, run and record the affected baseline before behavior changes.
2. **Red:** select the smallest scenario, write meaningful observable assertions, execute against unchanged behavior, verify the expected missing-behavior/bug failure and record name/command/cause. Environment/path/dependency/typo failures do not establish Red. Missing API compilation permits only inert declarations/scaffolding; observe executable behavioral Red before implementation. If a new test passes, verify it and avoid unnecessary behavior.
3. **Green:** only after verified Red, implement the smallest sufficient behavior, run focused and affected tests, and fix regressions. Never first-run a test only after writing its behavior. No speculation, test shortcuts, weakened/deleted/skipped tests or unrelated changes. Corrected requirements/tests require a new valid Red.
4. **Refactor:** assess duplication, clarity, responsibilities, coupling and test readability after Green. Simplify only where justified, in test-protected steps; record the assessment even when no edit is needed. New behavior needs another Red. Do not advance with unresolved regressions.
5. **Quality:** explicit contract results, isolated mutable state, reproducible order/time/randomness/network/files; mock dependency boundaries, not behavior under test. Test real component interactions where required. Do not mirror implementation algorithms for expectations. Cover failures/boundaries; counts/coverage/manual checks are not proof or TDD substitutes.
6. **Blockers:** investigate unavailable tests, continue independent preparation, stop dependent implementation. Disclose baseline failures and whether focused results are trustworthy. If implementation preceded tests, acknowledge it, preserve user changes, separate implementation to establish genuine Red against prior state, then resume. No self-granted exceptions.

No working test mechanism → no behavioral implementation. No verified Red → no new behavior. No verified Green → no next stage. No refactoring assessment → incomplete cycle.

## Verification and completion

- Owner rule (2026-12-04): the owner alone runs the full test suite. Agents may execute only a bounded set of tests directly relevant to the current change or feature. Do not run `npm test`, unfiltered `vitest run`, or another full-suite equivalent. Give the owner the exact full-regression command and leave its result pending until the owner reports it. Earlier full-run requirements do not authorize agents to run the suite. Focused Red/Green execution remains mandatory.
- Focused: `npx vitest run tests/<file>.test.tsx -t '<name>'` (or .test.ts). Vitest needs no separate test build.
- Final owner commands, run from the repository root: `npm test` (includes strict `tsc -p tsconfig.test.json`), `npm run lint`, `npm run build` (includes `tsc -b`). Agents provide commands and collect owner-reported results without executing substantial processes. Lightweight `git diff --check` remains allowed. Apply the owner execution rule to every other required check.
- Infrastructure: verify failures, permissions, reproducibility, deployment safety and rollback. UI: responsive/keyboard/themes/loading/error/empty states/navigation and relevant visual checks.
- Map criteria to tests in the normal execution path; inspect diff including new files, dependencies and security boundaries. Run relevant checks after the last behavioral change.
- Update relevant docs/ADRs/roadmap/debt before completion. Distinguish approved, proposed, implemented and verified. The architect owns cross-document consistency.
- During implementation report scenario/TDD stage/result briefly. Final report includes behavior, developer involvement, tests and observed Red, exact commands/results, independent review, risks, manual acceptance and blocked/unexecuted checks. Never fabricate results or equate mocked integration with live backend verification.
- Required unexecuted checks or introduced regressions prevent a fully verified claim. Work within the owner-approved task scope; approval of a plan does not authorize commits, pushes, publication, deployments or remote mutations.

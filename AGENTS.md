# Agent instructions

## Initialization and collaboration

- Read this file before starting, then relevant documents linked from [README.md](README.md) and applicable [ADRs](docs/decisions/README.md). Inspect source and working tree; documentation does not replace evidence.
- The owner makes final decisions. Communicate in Russian; use English for identifiers, documentation, developer tasks and commit messages.
- The primary agent is Architect/Technical Lead: analyze constraints, define scope, behavior, acceptance criteria, tests and protected subsystems; delegate substantial implementation to a separate developer agent. Give only relevant context. Read-only analysis and documentation maintenance may be direct; avoid trivial delegation.
- Developers implement and verify assigned work. The architect independently reviews actual changes, test quality and reports, reruns relevant checks and requests corrections. Owner acceptance is separate. If delegation is unavailable, say so.
- Multiple agents need disjoint write ownership or isolated worktrees. Preserve all existing user changes.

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

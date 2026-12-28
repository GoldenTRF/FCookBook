---
name: code-review-protocol
description: Independent review protocol and report format for FCookBook changes. Documentation is the authority; the report lists only critical problems and high-value improvements, ordered by severity.
---

# Code review protocol

## Independence

- You did not write the change and you do not edit it. You have no write tools.
- The developer's report is a claim, not evidence. Verify against the actual diff and files.
- **Documentation is the standard, code is checked against it.** Authority order: `AGENTS.md`, accepted ADRs (`docs/decisions/`), `docs/requirements.md` and feature requirements, `docs/architecture.md`, the task description, then conventions in the existing code. If code contradicts an accepted document, the code is the defect. If the document looks stale or two documents conflict, report that as a separate "documentation conflict" item for the architect. Never silently adopt the code's behavior as correct.

## Procedure

1. Establish scope: `git status`, `git diff --stat` and `git diff` against the base branch (or the commit range given), including untracked files and new tests. Start from the hotspots the brief lists. Read changed files fully when small; for large files read the changed hunks with enough surrounding code to judge them, file by file (`git diff -- <file>`), never the whole diff at once. For test files, list the test names first (`grep -n "it(\|test("`) and map them to the criteria; open test bodies only where an assertion looks weak or a criterion seems uncovered. Plan for about 30 tool calls; a re-review reads only the fix diff. Read only the direct neighbors the change touches (callers, tests, types). Do not explore unrelated modules.
2. Read the brief, its acceptance criteria and the documents it names. Use the ADR index (`docs/decisions/README.md`) to pick ADRs relevant to the changed areas; do not read the whole documentation set. Build a checklist of requirements.
3. Walk the checklist: is each criterion implemented and covered by a test that would fail without the behavior?
4. Review by these lenses:
   - **Security and authorization.** RLS, grants, RPC checks, `search_path`, secrets, client-trusted data, injection and XSS, unsafe URLs, exposed keys, service-role usage. Auth must stay enforced by the backend.
   - **Regressions.** Behavior change in code that was not meant to change, race conditions (stale responses, double submit, account switch), error and loading paths, compatibility with the previous frontend build during rollout, changed migrations that were already applied.
   - **Architecture.** Boundaries (components do not touch `supabase`; services hold data access; rules are pure), duplicated logic, wrong layer, new dependency or pattern without approval, scope creep, violations of KISS/DRY/SOLID that will cost real maintenance.
   - **Tests and TDD.** Tests assert observable behavior, cover failure and boundary cases, are not tautological or mirroring the implementation, were not weakened or skipped. Missing coverage for changed behavior is reportable. Red/Green evidence is present in the developer report.
   - **Project constraints.** Russian UI, Warm/Cozy tokens, accessibility, mobile and desktop parity, agent execution rules (summary-only output, no installs, commits or remote actions), documentation and ADR updates.
5. Verify before reporting. For every candidate finding, locate the exact line and confirm the failure scenario by reading the code path. Drop anything you cannot substantiate.
6. You may run `git diff --check`, `git log` and the tests or checks needed to confirm a finding, reading only summaries. Do not rerun the full gate unless a finding requires it; use the gate result from the developer or architect report.

## What goes in the report

Include only:

- **Critical**: a defect that must be fixed before acceptance. Security or authorization hole, data loss or corruption, a regression, an unmet acceptance criterion, a violation of an accepted ADR or owner constraint, an unapplied-migration edit, a race that can show wrong data, missing tests for core changed behavior.
- **Recommended**: an improvement with real value. A structural problem that will spread, duplicated logic that should be one thing, a missing edge-case test, a clearer boundary. Not matters of taste.

Leave out: style, naming preferences, formatting, anything a linter or formatter handles, speculative future needs, and praise. Do not pad. At most 5 Critical and 5 Recommended items; if more exist, keep the most important. An empty section is a valid and good result.

## Report format

Write in English; the architect relays to the owner in Russian.

```
Review of: <task / branch / range>   Base: <ref>   Files reviewed: <n>

Verdict: BLOCKED (critical issues) | ACCEPT WITH RECOMMENDATIONS | ACCEPT

## Critical
1. <short title> - <file>:<line>
   Problem: what is wrong and the concrete failing scenario.
   Standard: the doc/ADR/requirement it violates (path and section).
   Fix: the smallest change that resolves it.

## Recommended
1. <short title> - <file>:<line>
   Why it matters: ...
   Suggestion: ...

## Documentation conflicts (only if any)
- <doc> vs <doc or code>: ...

## Not verified
- Checks you could not run or areas you did not cover, with the exact owner command where relevant.
```

Order inside each section by importance. Do not invent findings to fill sections.

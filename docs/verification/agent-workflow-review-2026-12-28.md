# Agent workflow review — issue #217

Date 2026-12-28. Prepared by the architect on `master` 1a81337. Second review after [issue #161](agent-workflow-review-2026-12-24.md).

## Outcome

The owner approved every finding on 2026-12-28. Implemented on branch `docs/agent-run-budget-217`:

| Finding | Implemented in |
| --- | --- |
| P1 budget in tool calls | `architect-workflow` step 1; `project-tdd` Run size and report template; developer role files; `figma-design` Working efficiently; `figma-ui-spec` Tool map; `AGENTS.md` workflow line; ADR 0012 item 22; ADR 0018 amendment 2026-12-28 (#217) |
| P2 code map and targeted reads | `architect-workflow` step 1 (brief contents); `project-tdd` Prepare; developer role files; ADR 0012 item 23 |
| P3 preflight checkpoint, lifecycle in the data-flow check | `project-tdd` Prepare; `architect-workflow` steps 1 and 3; developer role files; `AGENTS.md`; ADR 0012 item 24 |
| P4 session split, no architect re-verification | `architect-workflow` step 0; ADR 0012 item 25 |
| P5 one-frame proposals, grader on the chosen variant | `figma-design` On `Предложения`; `figma-designer` role; `architect-workflow` step 0; ADR 0018 amendment |
| P6 reviewer scope | `code-review-protocol` Procedure; `architect-workflow` step 4; ADR 0012 item 23 |
| P7 analyst supersedes by grep, one spec per run | `figma-ui-spec`; `architect-workflow` step 0 |
| P8 no polling | `project-tdd` Execution rules; `architect-workflow` step 3 |

## Data

Processed tokens are cache reads plus cache writes from the session transcripts; output tokens are a small share (about 0.5 M in the bundle).

**Bundle #155/#164/#165** (one session, 14 subagent runs, about 62 M). The change: 43 changed and 7 new files, +1148/−347 lines plus a migration and database suite, 2 specs (58 UI IDs), 3 Figma sections.

| Stage | M tokens | Turns / peak context | Cause |
| --- | --- | --- | --- |
| `react-developer` phase A (43 UI IDs) | 14.0 | 79 / 260 k | budget of ~40 IDs exceeded; 25 whole-file `cat` reads (~250 k chars) before the first test |
| Architect session | 12.6 | 89 / 245 k | design and implementation in one session (implementation started at 113 k); own Figma checks: 10 `figma_execute`, 6 section screenshots |
| DB phase 1 + 1b | 9.6 | 49 / 180 k + 41 / 121 k | lifecycle decision found at the end of phase 1; the fresh 1b run re-read the migration and suite (~55 k chars) |
| Design #172 (3 variants, grader, finalize) | 7.4 | 49 / 131 k for proposals | variants built and graded in several states; two deleted |
| Review, fixes, re-review | 7.1 | 39 / 179 k for the review | full diffs and whole test files read in chunks |
| `ui-spec-analyst`, two specs in one run | 5.5 | 41 / 214 k | five older specs read whole (~120 k chars) to find superseded IDs |
| UI phase B, service layer, ghost design | 6.1 | ≤ 35 / ≤ 128 k | within budget |

**Design #151** (2026-12-25, about 66 M): seven `figma-designer` runs of 34–92 turns, five of them above 160 k context; within the 80-write budget of #161.

Cost of a run grows with roughly the square of its turns: the context grows by 2–3 k tokens per turn and is re-read every turn. Phase A (79 turns, 22 → 260 k) cost 14 M; two runs of 40 turns would cost about 6 M.

Estimated saving of P1–P8 on a task of this size: about 19 M of 62 M (30 %).

# ADR 0018 — Figma design workflow and the figma-designer agent

Date 2026-12-11. Owner-approved. Agent configuration and documentation only.

## Context

Up to v0.4.x the owner drew designs in Figma and `ui-spec-analyst` read them read-only into frozen specs. For v0.5.0 the owner wants the architect's team to create designs in Figma as well. The Figma Desktop Bridge connection (`figma-console` MCP server) already allows writes. A survey of the file `FCookBook — Design System & App` (key `vsRD7ONzVqXGLaNuNzbHJX`) on 2026-12-11 found:

- colors in two collections, `Colors` (Light) and `Colors — Dark`, instead of one collection with Light and Dark modes;
- variable names and values that drift from `src/index.css` (`-approved` suffixes, missing `--warning`, `--option-selected`, `--field-border-*`, different `--sidebar` and `--input`);
- screens of several releases and their components mixed on `App Screens V2`, with `V2` / `V3` name prefixes.

## Decision

1. **New agent `figma-designer`** ([role file](../../.claude/agents/figma-designer.md)). It writes only to the Figma file, within the architect's brief, on tasks the owner explicitly authorized. It has an explicit tool allowlist: read, build, layout, binding, component-authoring, variable and verification tools of `figma-console`; no repository writes, no shell, no Code Connect, slides, comments, HTML import or library publication.
2. **Project skill `figma-design`** ([skill](../../.claude/skills/figma-design/SKILL.md)): file and page structure, naming, frame sizes, token binding, states a design must show, verification loop, report format.
3. **Vendored external skills** from `southleft/figma-console-mcp`, commit `d06223f`, MIT, unmodified, with `PROVENANCE.md`: `generate-with-design-system`, `grade-generation`, `accessibility-review`, `design-tokens-sync`. Project rules win on conflict.
4. **Design workflow** for a feature without a finished design: architect resolves behaviour with the owner and writes the brief → `figma-designer` builds and self-verifies (adherence audit, WCAG lint, screenshots, at most 3 rounds) → the architect starts an independent grader per `grade-generation`: a fresh `general-purpose` agent, briefed with the request and the root node only, read-only by instruction, a new instance per round, at most 3 rounds → the owner reviews and accepts the design in Figma → `ui-spec-analyst` writes the frozen spec → implementation as before. Fixes go to a fresh `figma-designer` instance with the grader's blocking findings only.
5. **File organization.** One page per release (`0.5.0` first), plus an implementation page per release (see the amendment of 2026-12-22); one Section per feature; reusable components on `Design System`; `Application Screens` and `App Screens V2` stay as history, read-only to agents. Frames are named `<Screen> / <Device> / <Theme> / <State>` at 1792x910, 768x1024 and 390x844.
6. **Token alignment first** (implemented with two collections, see the amendment below). The first v0.5.0 design task aligns the Figma variables with `src/index.css`: one color collection with Light and Dark modes and code names, without losing bindings in existing screens. It is a separate owner-authorized task with a dry run and usage counts before any rename or delete.

## Consequences

- The roster grows to five project agents; `AGENTS.md` is updated.
- Figma writes remain owner-authorized per task; the agent configuration does not grant standing permission.
- The grader is not a roster agent; it has the full tool set and is kept read-only by its brief. A dedicated read-only grader agent is an option if this proves insufficient.
- Until the token task is done, dark-theme frames are not drawn by agents, and specs map colors to tokens by name with the drift noted.

## Amendment 2026-12-11 (owner-approved): token alignment result

Decision 6 could not be implemented as written: the file's Figma plan allows one mode per collection (`addMode` fails with "Limited to 1 modes only"). The owner chose to keep two collections and align both with the code instead. Done on 2026-12-11 by `figma-designer`, restore point "Before color token alignment 2026-12-11" in the Figma version history:

- `Colors` (Light, 28 variables) and `Colors — Dark` (12 variables) use `src/index.css` names and values; the architect verified all 37 code-named variables against the file (0 mismatches).
- Owner rule: only colors in use remain; 14 unbound variables were deleted. Missing code tokens are created from `src/index.css` when a design first needs them.
- `-approved` variables were renamed or merged into code tokens; owner-accepted visual changes on history screens (primary, destructive, input, sidebar, focus and placeholder colors now show the code values).
- `design-only/disabled-foreground` keeps history screens' disabled color (the code uses opacity, OP-9); `design-only/brand-gradient-start`/`-end` keep the logo gradient.
- Dark frames and both `Sidebar / Dark` components are fully bound to `Colors — Dark`.
- Dark designs are made by copying the light frame and rebinding by name to `Colors — Dark` (rule in the `figma-design` skill). Moving to modes needs a plan upgrade and a new owner decision.
- Resolved 2026-12-12: the dark Login input fill was solid `--input` (a border color in code) with low text contrast. The six input fills in `Login / Desktop|Tablet|Mobile / Dark` now use `--input` at 30% opacity, matching the code (`dark:bg-input/30`); `figma_lint_design` `wcag-contrast` reports 0 findings in all three frames.

## Amendment 2026-12-22 (owner-approved): implementation page per release

The release page mixed accepted mockups with variants, decision history, the palette and notes, which made it hard to find what to implement. The owner decided to keep accepted mockups on a separate page:

- `<release> — Реализация` (for example `0.5.0 — Реализация`), placed right after the release page, holds only owner-accepted mockups. Sections are stacked top to bottom in implementation order and numbered `NN · <Русское название> (<Feature>)`; a table-of-contents frame at the top lists them. Step 0, the token update, has no section there; its source is the palette on the release page and the Figma variables.
- `<release>` keeps reference material only: palette, architect notes, variant explorations, decision history and component state boards. Reusable components stay on `Design System`.
- A section moves to the implementation page when the owner accepts it; rejected variants stay on the release page. Sections are moved, not copied, so there is one source per mockup. The architect sets or changes the order; the owner may reorder.
- `ui-spec-analyst` takes the screens to specify from the implementation page and may read the release page for the decisions and captions behind them.

State on 2026-12-22: 11 sections on `0.5.0 — Реализация` — 01 Sidebar, 02 Top Bar and mobile navigation, 03 shared dialogs, menus and notices, 04 All/My recipes, 05 Recipe page, 06 Groups dialog, 07 Create recipe wizard, 08 Account, 09 Login and registration V1, 10 Account status, 11 News.

## Amendment 2026-12-24 (owner-approved): proposals page

Variant explorations get their own page so that the release page holds only chosen designs:

- `Предложения`, placed after `<release> — Реализация`, holds only proposal mockups: competing UI/UX variants for a page or element while the owner chooses. It may be completely empty; that is intended.
- Each logical element or page under discussion has its own Section with all its variants, so proposals for different elements never mix.
- When the owner picks a variant, the chosen variant moves to the release design page (`<release>`) and its reusable components are created on `Design System`; every proposal for that element, the section included, is deleted.
- This replaces the release page as the place for new variant explorations and supersedes, for new explorations, two points of the 2026-12-22 amendment: "variant explorations" as release-page material and "rejected variants stay on the release page". Existing explorations on `0.5.0` stay where they are.
- Working rules live in the `figma-design` skill (File structure).

## Amendment 2026-12-24 (owner-approved): Bridge-only tools and analyst budget (issue #152)

`ui-spec-analyst` runs on large sections took up to 15 minutes and 250 Figma calls, mostly model time spent on a growing context. REST tools failed in every run because no `FIGMA_ACCESS_TOKEN` is configured, and the Bridge frame-tree tool was not granted.

- Both Figma agents use only tools that work through the Desktop Bridge. REST-only tools are removed from their allowlists: `figma_get_file_data`, `figma_get_component_for_development`, `figma_get_styles`, `figma_get_design_system_kit`, `figma_get_component_image`, `figma_get_comments`, and for the analyst also `figma_get_library_component_by_key`. Node trees are read with `figma_get_component_for_development_deep`; screenshots use `figma_capture_screenshot` only (`figma_take_screenshot` is removed as a duplicate).
- `figma-ui-spec` sets a tool map, the extraction order and a budget of about 60 Figma calls; when the budget is not enough, the analyst stops and returns a plan to the architect.
- The architect's brief to the analyst lists every frame as `name — node id` (`AGENTS.md` workflow step 0 at the time; since issue #161, step 0 of the `architect-workflow` skill).
- Splitting large sections into several analyst runs is not adopted; the next large spec is measured, and the question is revisited if a run still exceeds about 10 minutes.
- Configuring a REST token stays out of scope. The vendored `generate-with-design-system` skill still mentions `figma_get_design_system_kit`; the role files win on conflict.

## Amendment 2026-12-24 (owner-approved): screenshots, run size and owner design rules (issue #161)

`figma-designer` made 62 % of all subagent cache reads of 2026-12-09 … 2026-12-24; its phase runs reached 220–370 turns and peak contexts of 290–370 k, and screenshots were 90 % of its tool-result payload (about 30 per run, 44 KB on average) ([report](../verification/agent-workflow-review-2026-12-24.md)).

- Screenshots in `figma-design`: one node at `scale: 0.5` (`scale: 1` only to read small text), after the adherence and WCAG checks pass, one per frame per verification round, none after a token-only rebind.
- One run covers one section or about 80 Figma write calls; a partial run ends with a state note (`Remaining:` in the report) and a fresh instance continues (ADR 0012 item 16).
- Standing owner design rules move from the architect's notes into `figma-design`, so briefs no longer repeat them: strokes only on controls, no near-duplicate shades, no chips for growing lists, delete only nodes the agent created, place a new section next to its named neighbour and bring it into view.
- The fonts in `figma-design` follow ADR 0021 (Inter, Lora).

## Amendment 2026-12-25 (owner-approved): design issue closes on hand-off to implementation

A design issue stayed open after its design was accepted, so it was unclear whether design work was still pending (first case: #150, implemented by #173).

- A design issue (`figma` label) is closed as completed once the owner has accepted the design and its section has moved to `<release> — Реализация`. The closing comment names the section and the implementation issue.
- At the same time an implementation issue is opened, unless one already exists. It has no `figma` label, links the design issue in its body and is marked in GitHub as *blocked by* the design issue (issue dependencies), so the link stays visible after the design issue is closed.
- The architect does both; the step is in the `architect-workflow` skill (step 0).

## Amendment 2026-12-28 (owner-approved): draw only the differences, list page template (issue #207)

The «Избранное» design (#157) produced 28 frames, light and dark × desktop, tablet and phone × every data state, although the page repeats «Мои рецепты» except for the sidebar entry, the copy, the removal toast and the ♥ board. The rule «every screen in Desktop and Mobile, Light and Dark, with all data states» had no exception for repeated pages, so designer, grader and analyst runs paid for copies.

- **Delta rule.** When a new page or state repeats an accepted design, the brief names the accepted section and the frames reused unchanged, and `figma-designer` draws only the differences: changed or new components (a new component as one board of its states), new states and new elements, each once on the devices where it is decided. Dark is drawn only for what the `Colors — Dark` tokens do not already cover. Differing copy is a table in the section caption.
- **Full set only for new structure.** All devices, themes and data states are drawn only for a new page layout, a new navigation or shell pattern, or a new breakpoint behaviour.
- **Delta specs.** `ui-spec-analyst` lists the accepted spec's IDs in force that apply unchanged under a new `Inherits:` header line and writes requirements only for the differences; it reads only the frames of the differences.
- **List page template.** `Design System`, section `Recipe Lists — 0.5.0`, holds the `Recipe List Page` component set (468:394888, accepted by the owner 2026-12-28): variants `Device` (Desktop, Tablet, Mobile) × `Theme` (Light, Dark); booleans `Search`, `Filters`, `Sort`; a native slot `Content` filled with existing components (recipe card grid, `Skeleton`, `State Block`) instead of one variant per data state. Title and count are set on the exposed nested `Page Header` (Title, Description), the active navigation entry on the exposed nested `Sidebar`, `Top Bar` and `Bottom Bar`; Figma does not let a parent property drive a nested layer. The view switch sits in the `Page Header` `Actions` slot. New list pages start from an instance of it.
- **Accepted sections stay.** Sections 04, 06 and 14 on `0.5.0 — Реализация` are not rebuilt from the template: frozen specs point to their node ids.
- Working rules: `figma-design` (What a design must show, Repeated pages), `figma-ui-spec` (Extraction order, spec header), `architect-workflow` (step 0).

## Amendment 2026-12-28 (owner-approved): proposal fidelity, smaller runs (issue #217)

For #172 three variants were built in several states and graded, then two were deleted; the #151 designer runs reached 80–92 turns within the 80-write budget ([report](../verification/agent-workflow-review-2026-12-28.md)).

- **Proposal fidelity.** A variant on `Предложения` is one `Desktop / Light / Default` frame, without the adherence/WCAG loop and without the grader. After the owner picks one, a fresh `figma-designer` run adds the frames the delta rule requires to the chosen variant, with the full verification loop, and the grader runs on that result before acceptance.
- **Run size.** One `figma-designer` run covers one section or about 40 Figma write calls (was 80), building a whole frame per `figma_execute` (ADR 0012 item 22).
- **One spec per analyst run.** The architect names the exact superseded IDs; the analyst greps them instead of reading whole older specs.
- Working rules: `figma-design` (On `Предложения`, Working efficiently), `figma-ui-spec` (Tool map and budget), `architect-workflow` (step 0).

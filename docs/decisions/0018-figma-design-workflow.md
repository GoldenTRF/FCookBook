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
5. **File organization.** One page per release (`0.5.0` first); one Section per feature; reusable components on `Design System`; `Application Screens` and `App Screens V2` stay as history, read-only to agents. Frames are named `<Screen> / <Device> / <Theme> / <State>` at 1792x910, 768x1024 and 390x844.
6. **Token alignment first.** The first v0.5.0 design task aligns the Figma variables with `src/index.css`: one color collection with Light and Dark modes and code names, without losing bindings in existing screens. It is a separate owner-authorized task with a dry run and usage counts before any rename or delete.

## Consequences

- The roster grows to five project agents; `AGENTS.md` is updated.
- Figma writes remain owner-authorized per task; the agent configuration does not grant standing permission.
- The grader is not a roster agent; it has the full tool set and is kept read-only by its brief. A dedicated read-only grader agent is an option if this proves insufficient.
- Until the token task is done, dark-theme frames are not drawn by agents, and specs map colors to tokens by name with the drift noted.

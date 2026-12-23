# ADR 0020 — 0.5.0 color tokens and field borders

Date 2026-12-22. Owner-approved. Issue #128. This is step 0 of the 0.5.0 implementation order.

## Context

The owner accepted the 0.5.0 palette (green A2, dark theme D1 «Тёплый уголь») in Figma, in the `Colors` and `Colors — Dark` variables. The code tokens in `src/index.css` still held the 0.4.x values. The 0.5.0 Figma form components draw field borders with `--input` and its states. The code used separate `--field-border*` tokens: the rest border was about 1.2:1 against the field, below WCAG 1.4.11. That was accepted earlier as a deviation (`create-dish-v2-v2` UI-036). The code also used `--option-selected` (issue #85) for the selected list option, which Figma marks deprecated.

## Decision

1. **Palette.** Every color token in `:root` and `.dark` takes the value of the same-named Figma variable. Eight tokens are new: `--sidebar-hover`, `--accent-pressed`, `--icon`, `--overlay`, `--destructive-soft`, `--destructive-hover`, `--warning-soft` and `--warning-strong`. Each is exposed in `@theme inline`. `--accent` is now a neutral hover fill; nothing in `src` used it as a terracotta accent.
2. **Field borders.** Fields and select triggers use:

   | State | Border |
   | --- | --- |
   | Rest | `--input` |
   | Hover | `--muted-foreground` |
   | Focus, open list | `--ring` |
   | Error | `--destructive` |
   | Disabled | opacity |

   The shared `Input` follows the same scheme. `--field-border`, `--field-border-hover` and `--field-border-active` are removed.
3. **Dark `--input` is #857B6D**, not the Figma value #A89D8C. The Figma value equals dark `--muted-foreground`, so hover would not show. #857B6D gives 3.4–4.1:1 against the dark surfaces and differs visibly from the hover border. The Figma variable follows in the Figma follow-up.
4. **Selected list option** uses `--primary`, and `--primary-hover` while highlighted. On the light hover fill `--primary` reaches only 4.30:1, while `--primary-hover` reaches 5.65:1. `--option-selected` is removed.
5. **Text on destructive buttons** uses `--primary-foreground`. White text on dark `--destructive` was 2.43:1.
6. **Not changed.** Radii already match Figma: `--radius` 14, `--radius-md` 12, `--radius-control` 5. Spacing follows the Tailwind 4 px scale. Fonts (Inter, Lora) are a separate decision, issue #129.

## Supersedes

- The color parts of the frozen specs. The specs are not edited: a frozen spec is never changed, and new specs refer to this ADR.
  - `docs/ui-specs/create-dish-v2-v2.md`: UI-031 to UI-035 (token names and values) and the UI-036 contrast deviation, which this change resolves.
  - The `--field-border*` mappings in `docs/ui-specs/recipe-groups.md` and `docs/ui-specs/my-recipes-groups-filter.md`.
- The issue #85 decision to use `--option-selected` for the selected option.

States, focus behavior (ADR 0017), the absence of a focus halo on recipe fields and the error-over-hover order are unchanged.

## Consequences

- Every existing screen changes color in both themes; the owner checks them visually before acceptance.
- Figma follow-up, approved by the owner, after the code is merged:
  - set dark `--input` to #857B6D;
  - rebind the Login and Account Status mockups from `--field-border` to `--input`;
  - delete the deprecated variables `--option-selected`, `--field-border`, `--field-border-hover` and `--field-border-active`, after counting their usages.

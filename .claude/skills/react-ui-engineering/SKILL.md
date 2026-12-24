---
name: react-ui-engineering
description: React 19 + TypeScript + Tailwind + shadcn/ui conventions for FCookBook UI work. Component reuse, composition, state, forms, accessibility, Warm/Cozy tokens, Russian UI. Use for any change in src/components, src/pages, src/layouts or styling.
---

# React UI engineering for FCookBook

## Stack facts (verify in `package.json` if in doubt)

React 19, strict TypeScript 6 (`strict`, `verbatimModuleSyntax`, `erasableSyntaxOnly`), Vite, React Router 8, Tailwind CSS 4 with semantic tokens in `src/index.css`, shadcn/ui (`radix-nova`) on Radix, Lucide icons, React Hook Form with Zod. No TanStack Query and no global store; adding either needs owner approval.

## 1. Reuse before writing

Search in this order and stop at the first match:

1. `src/components/ui/` for shadcn primitives (`button`, `card`, `input`, `label`, `alert`, `sheet`, `dropdown-menu`, `separator`).
2. `src/components/common/` for shared pieces (`AuthCard`, `AuthField`, `PasswordInput`, `AppShell`, `LoadingScreen`).
3. The feature folder (`src/components/recipes/`, `src/components/admin/`).
4. A new shadcn component: `npx shadcn@latest add <name>` is an install-type action, so ask the architect to get it run by the owner. Do not hand-write a Radix wrapper that shadcn already provides.

Rule of three: the first use stays local. When a second place needs the same markup, extract it into the nearest shared folder. Extract on the third copy at the latest. Do not build a generic component for one caller.

## 2. Component design (KISS, DRY, SOLID applied to React)

- **Single responsibility.** A component renders one thing. Data access lives in `src/services`, pure rules in `src/lib`, state orchestration in a hook or the page. A component that fetches, validates and renders is split.
- **Open/closed.** Extend through props, `children` and `className` (merged with `cn` from `@/lib/utils`), and `cva` variants. Do not copy a component to change one style. Do not add a boolean prop for every case. Three or more flags mean it needs variants or composition.
- **Liskov.** A wrapper around a native element or primitive keeps its contract: forward `ref` (React 19 passes it as a prop), spread the remaining props, keep native semantics.
- **Interface segregation.** Props are narrow. Pass `recipe.title`, not the whole auth context. Do not pass props only to forward them three levels down; use composition.
- **Dependency inversion.** Components depend on typed service functions and context hooks (`useAuth`, `useTheme`), never on `supabase` directly. Tests then mock one boundary.
- **Closed for outsiders.** Export only what other modules need. Keep helpers private to the file. Keep one public entry per feature folder when it grows.
- **KISS.** The plain solution first. No abstraction without a second use. No memoization (`useMemo`, `useCallback`, `memo`) without a measured problem.
- Functional components, named exports, props typed with an inline interface or `type`. No `any`, no non-null assertions to silence the compiler, no `enum` (use string unions), no default exports except where the router needs them.
- Components must not be defined inside other components.

## 3. State and effects

- Derive values during render. Do not mirror props or other state into `useState`.
- To reset state when an identity changes (account, recipe id), use `key` on the component. Do not use an effect that calls `setState`.
- `useEffect` is only for synchronizing with something outside React (subscriptions, timers, DOM APIs). Always clean up. Do not use it for data transformation or event handling.
- Event handlers hold user-triggered logic. Keep async handlers safe against double submit (disable while pending).
- Async reads must ignore stale responses (see how `src/pages/recipes` and `AuthProvider` handle account-keyed state and revisions). Follow that existing pattern. Do not invent a second one.
- Every async view has loading, error with retry, and empty states. Errors shown to users are short Russian messages without raw backend text (see `src/lib/auth-errors.ts`).
- Obey `eslint-plugin-react-hooks` v7 rules: no ref access or impure calls during render, no setState in effects, complete dependency arrays. Do not add `eslint-disable` without a written reason approved by the architect.

## 4. Forms

React Hook Form with `zodResolver`. The Zod schema lives in `src/lib` (see `auth-schemas.ts`, `recipe-rules.ts`) and is shared with service-level validation where possible. Show field errors next to fields with `aria-invalid` and `aria-describedby`. Preserve typed values after a failed submit. Validation in the browser is convenience only; the database enforces rules.

## 5. Styling and Warm/Cozy tokens

- Use semantic tokens only: `bg-background`, `bg-card`, `text-foreground`, `text-muted-foreground`, `border-border`, `bg-primary`, `text-destructive`, `bg-accent`, and so on. Never hard-code hex or RGB, and do not use raw palette colors for new UI.
- New tokens go in `src/index.css` for light and `.dark` together, and need a contrast check. `tests/designTokens.test.ts` guards this.
- Breakpoints in JavaScript (`matchMedia`, `useViewport`) use Tailwind's rem values, never px: `sm` `40rem`, `md` `48rem`, `lg` `64rem`. A px query disagrees with the CSS when the browser font size is not 16 px (issues #133, #161).
- Mobile first with Tailwind breakpoints. Every screen works equally on mobile and desktop: touch targets at least 44px where practical, no hover-only actions (see the `[@media(hover:hover)]` pattern in `recipe-ui.tsx`), no horizontal page scroll.
- Long user text must wrap (`wrap-anywhere`, `min-w-0`, `break-words`).
- Icons from `lucide-react`, decorative ones with `aria-hidden="true"`.

## 6. Accessibility (WCAG 2.2 AA target)

Semantic elements first (`button`, `a`, `ul`, `h1..h3` in order), then ARIA. Everything works by keyboard with a visible focus ring. When a call site replaces the shared `Button` ring with an outline, add `focus-visible:outline-solid`: the base `outline-none` sets `--tw-outline-style: none`, so `focus-visible:outline-2` alone draws nothing in Tailwind v4 (precedent `recipe-editor-layout.tsx`); the test asserts that class. Icon-only buttons have `aria-label`. Dialogs and menus use Radix, which supplies focus management. Do not rebuild them. Status changes use `role="alert"` or `role="status"`. Disabled navigation items are skipped in tab order, as the existing shell does. Never rely on color alone.

## 7. Language and content

All user-visible text is Russian. Identifiers, comments, tests' technical names and commit messages are English. Do not add English placeholder text to the UI.

## 8. Security presentation rules

Route guards only control presentation. Never decide authorization from client-side role or status alone and never trust metadata the client can edit. Render user content as text; if a link is rendered, validate it (see `isSafeRecipeUrl`). No `dangerouslySetInnerHTML`.

## 9. Self-check before reporting

- Was an existing component or token reusable and did I reuse it?
- Any duplicated JSX, constants or class strings I can name once?
- Does each component have one reason to change?
- Loading, error, empty, keyboard, mobile and dark theme all handled?
- Any hard-coded color, English UI string, `any`, or effect that should be a derived value?
- Are tests querying by role and text, not by implementation detail?

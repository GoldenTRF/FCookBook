# UI spec: Toasts (one notification template)

Status: FROZEN
Version: 1
Date: 2026-12-28
Task: design issue #178 (accepted by the owner 2026-12-28), implementation issue #210
Source: Figma Desktop Bridge. File: FCookBook — Design System & App (key vsRD7ONzVqXGLaNuNzbHJX). Page `0.5.0 — Реализация`, section `18 · Уведомления, тосты (Toasts)` 470:405830. Component set `Toast` 371:25576 (page `Design System`; variants Theme=Light|Dark × Tone=Success|Error|Info: 371:25516, 371:25526, 371:25536, 371:25546, 371:25556, 371:25566; properties Message, Show Close). Frames: Notice / Desktop / Light / Default 470:405831; Desktop / Light / Stack 470:405842; Desktop / Light / Long text 470:406106; Desktop / Light / Focus 470:405959; Mobile / Light / Default 470:405873; Mobile / Light / Long text 470:405884; Desktop / Dark / Default 470:405895; Desktop / Dark / Stack 470:405906; Mobile / Dark / Default 470:405937; Mobile / Dark / Long text 470:405948; Notices — Поведение 470:405970; Notices — Перечень 470:406001. Reference only, not a requirement: Toast / Current app 436:240643. Version/last modified: unknown.
Supersedes:
- sidebar-desktop.md: UI-048 (all). UI-049 only «it disappears after 3 s or when clicked» and «it is gone after 3 s (fake timers)» in its Acceptance (UI-014, UI-017). Resolved row «Error toast design»: only «Same surface, position, animation as `SuccessToast`» and «3 s or click». In force: `circle-alert` in `--destructive`, `role="alert"`, the `authErrorMessage` text.
- recipe-reactions.md: UI-033 only «top centre, `role="alert"`, `circle-alert` icon in `--destructive`, 3 s lifetime, dismissed by a tap, no close button and no action button» (now UI-001 … UI-022) and «with no button inside it» in its Acceptance; the Components row «Error toast» («`ErrorToast`, unchanged»). In force: the revert, the text «Не удалось сохранить реакцию», the alert announcement.
- favourites-page.md: UI-038 only «unchanged (placement, timing, no ✕)»; Resolved row «Toast look» (fulfilled by this spec). Texts and triggers stay.
- favourites-page-v2.md: UI-005 only «(placement, 3 s lifetime, exit, dismiss on click, no ✕, `role="status"` region)», «A newer success replaces the success toast being shown and restarts its timer, as SuccessToast already does for a new notice (no queue, no stacking); two quick successes therefore leave only the latest text visible», «The error toast stays the separate existing ErrorToast», and its Acceptance (UI-010); Resolved row «Two quick successes» and the «toast look» part of the row «Failure, pending taps, toast look, no stale toast». In force: «A save that settles after the user has left the page that started it shows no toast».
- groups-page.md and groups-page-v2.md: UI-064 only «unchanged (top centre, no ✕, 3 s)» and «The ✕ and top-right placement drawn in the frames are not implemented»; groups-page.md Resolved row «Toast look». Texts and tones stay.
- recipe-page.md: UI-010 only «Same SuccessToast look and behaviour as today» (the place, over the recipe page, stays).
- recipe-page-0-5-0.md: UI-052 only «(phone/tablet: under the top bar)» (UI-007) and its Details sentence «Uses the existing SuccessToast surface, motion and lifetime (the 0.5.0 Toast close button and 5 s lifetime are not part of this spec)»; the Scope clause «the 0.5.0 `Toast` restyle (close button, 5 s lifetime) of the shared notice component».
- recipe-page-0-5-0-v2.md: UI-084 only «through the same toast as «Ссылка скопирована» (UI-052)»: the copy failure is an Error toast (UI-026). Text and trigger stay.
- recipe-context-menu-v2.md: UI-024 Details only «3 s» in «(top centre, `role="status"`, 3 s, dismiss on click; …)» (UI-014).
- recipe-card-0-5-0.md: UI-032 only «(look unchanged in this task)»; the Scope exclusion «the 0.5.0 `Toast` restyle of the success notice»; Resolved row «Toast after success» only «0.5.0 Toast restyle out of scope».
- create-dish-v2-v4.md: UI-061 refined, not replaced: «Рецепт сохранён, но фото не загружено» uses the Info tone (UI-026); «Успешно создано» stays Success.

## Scope
Covers the single toast template of the whole app on phone, tablet and desktop, light and dark: the card (three tones), its close button, width and position, the stack of several toasts, lifetime, dismissal (×, tap, swipe), motion, live-region announcements and focus, and the tone of every toast the app shows today (Перечень frame). All existing success and error toasts move to this template; no other toast look remains.

Not covered: message texts and the triggers that show a toast (they stay with their owning specs, unchanged); the inline publish/hide error on the recipe page (recipe-context-menu-v2 UI-025, recipe-page-0-5-0); the update prompt «Вышла новая версия, обновите сайт» (`src/components/common/UpdatePrompt.tsx`, a modal, unchanged); action buttons inside toasts (there are none); the Figma `Show Close` = false variant (not used: every toast has ×).

## Components
| Component | Decision | Path / what is missing |
| --- | --- | --- |
| Close button × | REUSE | src/components/common/BarIconButton.tsx, `variant="ghost"`, icon `X` |
| Toast card (Success / Error / Info) | EXTEND | src/components/recipes/SuccessToast.tsx, src/components/common/toast-surface.ts: Info tone, ×, left-aligned row layout, new lifetimes, swipe, pause; replaces the separate SuccessToast / ErrorToast looks |
| Toast stack (up to 3, newest on top) | NEW | |

## Requirements

### Toast card — Frames: Toast 371:25576, Notice / Desktop / Light / Default 470:405831, Mobile / Light / Default 470:405873, Desktop / Light / Long text 470:406106, Mobile / Light / Long text 470:405884, dark frames 470:405895, 470:405937, 470:405948; applies to: both

#### UI-001 One template, three tones
Every toast in the app is this template in one of three tones, distinguished only by its status icon (20 × 20, `aria-hidden`): Success — Lucide `circle-check` in `--primary`; Error — Lucide `circle-alert` in `--destructive`; Info — Lucide `info` in `--icon`. Card, text and × look the same in all tones.
Acceptance: a Success, an Error and an Info toast each render the stated icon with the stated colour token; their cards have identical classes apart from the icon.

#### UI-002 Card surface
Card fill `--popover`, corner radius `--radius-control` (5 px), shadow `--shadow-menu` (light `0 20px 64px rgb(47 42 34 / 0.18)`, dark `0 20px 64px rgb(0 0 0 / 0.5)`), no border. In dark theme every colour of the card, icon, text and × comes from the same tokens' `.dark` values; no hex values.
Acceptance: the card background resolves to `--popover`, box-shadow to `--shadow-menu`, border width 0; in dark theme the background is #2F2B26.

#### UI-003 Card layout
One horizontal row, top-aligned: icon column, message, ×. Padding 16 left, 8 top, 8 right, 8 bottom; 12 between the three parts. The icon column has 12 top padding; the message block has 12 top and 12 bottom padding. A one-line toast is 60 px high; each extra line of text adds 20 px. The icon and the × stay aligned with the first line (their centres at 30 px from the card top) whatever the number of lines.
Acceptance: a one-line toast measures 60 px high; a three-line toast 100 px; the icon's top is 20 px and the × button's top 8 px below the card's top in both.

#### UI-004 Message text
Inter (`--font-sans`) Regular 14/20, colour `--popover-foreground`, left-aligned (no longer centred, also on phones). Long text wraps onto as many lines as needed; it is never truncated, clipped or ellipsised.
Acceptance: the message has font-size 14 px, line-height 20 px, weight 400, `text-align: left`, no `text-overflow: ellipsis` / line clamp; a 150-character message is fully visible.

#### UI-005 Close button ×
Every toast, on every width (desktop included), ends with a close button: the ghost bar icon button (44 × 44 hit area, 36 × 36 visible face inset 4 px, face radius 5) with Lucide `x` 20 px in `--sidebar-foreground`. States as mobile-top-bar-sheet UI-014: hover face `--sidebar-hover`, pressed face `--accent-pressed`, keyboard focus only (`:focus-visible`) a 2 px `--ring` ring along the 44 × 44 area with radius 7. Accessible name «Закрыть уведомление».
Frame / applies to: Desktop / Light / Focus 470:405959 and all toast frames; both
Acceptance: each toast contains `getByRole('button', { name: 'Закрыть уведомление' })` measuring 44 × 44, at 1440 px and at 375 px; Tab focus shows the ring, a mouse click does not.

#### UI-006 No other controls
A toast contains no action button and no link; the × is its only interactive element and its only Tab stop.
Acceptance: each toast has exactly one `button` and no `a`; tabbing through a toast stops once, on ×.

### Width and position — Frames: Notice / Desktop / Light / Default 470:405831, Mobile / Light / Default 470:405873, Long text 470:406106 / 470:405884, Notices — Поведение 470:405970; applies to: as stated

#### UI-007 Position
Toasts sit at the top centre of the window, the first one 16 px below the window's top edge, horizontally centred, above all page content and app bars (on phones and tablets over the top bar, not under it), on every route.
Frame / applies to: both
Acceptance: at 1440 px and at 375 px the top toast's top is 16 px from the viewport top and its horizontal centre equals the viewport's centre; it is not covered by the top bar.

#### UI-008 Width at lg and wider
At viewport width ≥ 1024 px (`lg`) the toast width hugs its content (icon + message + ×), up to a maximum of 420 px (message at most 308 px wide); a longer message wraps inside 420 px.
Frame / applies to: Notice / Desktop / Light / Default 470:405831, Desktop / Light / Long text 470:406106; desktop
Acceptance: at 1440 px «Ссылка скопирована» gives a card narrower than 420 px; a long message gives a card exactly 420 px wide with wrapped text.

#### UI-009 Width below lg
Below 1024 px the toast width is min(viewport width − 32 px, 420 px), centred (at least 16 px from each side); the message fills the space between icon and ×.
Frame / applies to: Mobile / Light / Default 470:405873, Mobile / Light / Long text 470:405884; mobile (phone and tablet)
Acceptance: at 375 px every toast is 343 px wide with left edge at 16 px, whatever the message length; at 834 px every toast is 420 px wide and centred.

### Stack — Frames: Desktop / Light / Stack 470:405842, Desktop / Dark / Stack 470:405906, Notices — Поведение 470:405970; applies to: both

#### UI-010 Newest on top
All toasts, of every tone, share one stack (Success and Error never overlap each other). A new toast takes the top slot (16 px from the top) and pushes the shown ones down; toasts are 8 px apart.
Acceptance: show a Success then an Error → the Error is on top, the Success directly below it with an 8 px gap, both visible and not overlapping.

#### UI-011 At most three
At most 3 toasts are visible at once. When a 4th appears, the oldest visible toast is removed and the 4th takes the top slot.
Acceptance: show four toasts A, B, C, D in order → visible top to bottom D, C, B; A is gone.

#### UI-012 Closing a toast closes the gap
When a toast that has others below it closes (any reason), the toasts below move up so the 8 px gaps remain, in 200 ms ease-out; with `prefers-reduced-motion: reduce` they move instantly.
Acceptance: with three toasts, close the middle one → the lower one ends 8 px below the top one.

### Lifetime and dismissal — Frame: Notices — Поведение 470:405970; applies to: as stated

#### UI-013 Independent toasts
Each toast has its own timer and closes on its own; closing one never closes or restarts another.
Frame / applies to: both
Acceptance: show A, then B 1 s later (both Success) → A closes 4 s after it appeared, B 4 s after it appeared.

#### UI-014 Lifetime
Success and Info toasts close 4 s after they appear; Error toasts 6 s after they appear (then the exit motion of UI-020 runs).
Frame / applies to: both
Acceptance: with fake timers a Success and an Info toast are present at 3.9 s and closing at 4 s; an Error toast is present at 5.9 s and closing at 6 s.

#### UI-015 Pause on hover and focus
A toast's timer pauses while the pointer is over the toast or keyboard focus is inside it; when both end, the countdown continues with the remaining time (it does not restart).
Frame / applies to: both
Acceptance: Success toast, hover at 1 s, leave at 10 s → still present at 12.9 s, closing at 13 s; same with focus on its × instead of hover.

#### UI-016 Close with ×
Activating × (click, tap, Enter, Space) closes that toast only, at once.
Frame / applies to: both
Acceptance: with two toasts, clicking × of the top one removes it and leaves the other.

#### UI-017 Close by tapping the toast
A click or tap anywhere on the toast's body closes it.
Frame / applies to: both
Acceptance: clicking the message text closes the toast.

#### UI-018 Swipe up to close
On touch, dragging a toast upward makes it follow the finger vertically; releasing after an upward movement of 32 px or more closes it (exit upward); releasing after less returns it to its place. A drag does not also count as a tap (UI-017).
Frame / applies to: Mobile / Light / Default 470:405873; mobile (touch)
Acceptance: touch drag up 40 px and release → toast closes; drag up 20 px and release → toast back at its position and still present.

### Motion — Frame: Notices — Поведение 470:405970; applies to: both

#### UI-019 Enter
A new toast slides down from above the window's top edge into its slot while fading in, 300 ms ease-out; the toasts already shown move down to their new slots in 200 ms.
Acceptance: the entering toast has a 300 ms ease-out enter animation from above the top edge with opacity 0 → 1.

#### UI-020 Exit
A closing toast (timer, ×, tap, swipe or displaced 4th-toast rule) slides up while fading out, 200 ms ease-in, and is then removed.
Acceptance: after ×, the toast has a 200 ms ease-in exit animation upward with opacity → 0 and is gone from the DOM afterwards.

#### UI-021 Reduced motion
With `prefers-reduced-motion: reduce` a toast only fades in and out (no sliding, no swipe-return glide), and stack shifts (UI-012, UI-019) are instant.
Acceptance: under reduced motion the enter and exit have no translate; shown toasts jump to their new slots.

### Accessibility — Frames: Notices — Поведение 470:405970, Desktop / Light / Focus 470:405959; applies to: both

#### UI-022 Announcements
Success and Info toasts are announced through a polite live region with `role="status"`; Error toasts are announced as `role="alert"`. The announced text is the message.
Acceptance: a Success and an Info toast are found by `getByRole('status')` with their text; an Error toast by `getByRole('alert')`.

#### UI-023 Showing never moves focus
Showing a toast never moves focus.
Acceptance: with focus on a page button, a toast appears → `document.activeElement` is still that button.

#### UI-024 Focus after closing by keyboard
When a toast whose × has keyboard focus is closed with Enter or Space, focus moves to the × of the next remaining toast in the stack (the one that was directly below it, or, if it was the lowest, the one directly above it). If no toast remains, focus is not moved deliberately (browser default).
Acceptance: three toasts, focus × of the top one, press Enter → focus is on the × of the toast that was second; with a single toast, Enter on its × → no toast remains and no error.

### Tones of the app's toasts — Frame: Notices — Перечень 470:406001; applies to: both

#### UI-025 Texts and triggers unchanged
Every toast keeps its current text and appears on the same triggers as today (owning specs). This spec changes only look, behaviour and the tones of UI-026.
Acceptance: existing toast text assertions keep passing unchanged.

#### UI-026 Tone per toast
- Success: «Рецепт добавлен в «Избранное»», «Рецепт убран из «Избранного»», «Рецепт опубликован», «Рецепт скрыт», «Успешно сохранено», «Успешно удалено», «Группа «…» создана», «Группа «…» удалена», «Ссылка скопирована», and the created-recipe notice after the create flow (its text is defined by the create flow, create-dish-v2-v4 UI-061 «Успешно создано»; not by this spec).
- Error: «Не удалось сохранить реакцию», «Не удалось обновить «Избранное»», «Не удалось создать группу. Попробуйте ещё раз.», «Не удалось удалить группу. Попробуйте ещё раз.», «Не удалось изменить цвет. Попробуйте ещё раз.», «Не удалось переименовать группу. Попробуйте ещё раз.», the sign-out failure (`authErrorMessage` text), and «Не удалось скопировать ссылку» (today a Success toast; now Error).
- Info: «Рецепт сохранён, но фото не загружено» (today a Success toast; now Info).
Acceptance: a failed link copy shows «Не удалось скопировать ссылку» in `role="alert"` with `circle-alert`; a create whose photo upload fails shows «Рецепт сохранён, но фото не загружено» in `role="status"` with the `info` icon in `--icon`.

#### UI-027 Not toasts
The publish/hide failure on the recipe page stays the inline page message, and the update prompt stays its own modal component; neither uses this template nor changes.
Acceptance: a failed publish shows the inline `role="alert"` message and no toast; `UpdatePrompt` markup is unchanged.

## Design-to-token mapping
| Figma value | Token / class | Status |
| --- | --- | --- |
| Card fill #FFFCF7 / dark #2F2B26 | --popover | MAPPED |
| Message #2F2A22 / dark #F2ECE2 | --popover-foreground | MAPPED |
| Success icon #21852B / dark #7BC076 | --primary | MAPPED |
| Error icon #C03C1F / dark #F4896B | --destructive | MAPPED |
| Info icon #857B6D / dark #A89D8C | --icon | MAPPED |
| × icon #4F483E / dark #F2ECE2 | --sidebar-foreground | MAPPED |
| × hover face #ECE4D5 / dark #3A352E | --sidebar-hover | MAPPED |
| × pressed face #E4DACA / dark #443E36 | --accent-pressed | MAPPED |
| × focus ring #21852B / dark #7BC076 | --ring | MAPPED |
| Shadow 0 20 64 rgb(47 42 34 / .18) / dark rgb(0 0 0 / .5) | --shadow-menu | MAPPED |
| Radius 5 (radius/5) | --radius-control | MAPPED |
| Font Inter 14/20 | --font-sans, text-sm | MAPPED |
| Spacing 4 / 8 / 12 / 16 (space/*) | Tailwind 1 / 2 / 3 / 4 | MAPPED |

No UNMAPPED colours.

## Resolved questions
| Question | Owner decision | Date |
| --- | --- | --- |
| Close button | × on every toast, 44 × 44 also on desktop, Tab-reachable; tap on the body also closes | 2026-12-28 |
| Lifetime | Success / Info 4 s, Error 6 s; pause on hover or focus inside | 2026-12-28 |
| Action buttons | None; UpdatePrompt is outside the template and unchanged | 2026-12-28 |
| Position and stacking | Top centre, 16 px from top; newest on top pushes older down, gap 8; at most 3, a 4th removes the oldest | 2026-12-28 |
| Width breakpoint | `lg` (1024 px): ≥ lg hugs content up to 420; below lg min(viewport − 32, 420), centred | 2026-12-28 |
| Focus after keyboard close | To × of the next toast; none left → focus not moved deliberately | 2026-12-28 |
| Gap when a middle / lower toast closes | Toasts below move up, 200 ms ease-out; reduced motion instant | 2026-12-28 |
| Swipe threshold (mobile) | Toast follows the finger; release after ≥ 32 px up closes, less returns it | 2026-12-28 |
| «Не удалось скопировать ссылку» tone | Error | 2026-12-28 |
| «Рецепт сохранён, но фото не загружено» tone | Info | 2026-12-28 |
| Design | Accepted as drawn (#178) | 2026-12-28 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `toasts-v2.md` that states what it supersedes.

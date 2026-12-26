# UI spec: Account status page

Status: FROZEN
Version: 1
Date: 2026-12-26
Task: GitHub issue #181 (tier M, UI-only restyle, no auth behaviour change)
Source: Figma Desktop Bridge. File: «FCookBook — Design System & App», page «0.5.0 — Реализация», section «10 · Статус аккаунта (Account Status)» (303:117146). Caption 304:119772 (V1 accepted 15.12.2026). Interactive-state notes 303:118001, 304:118890. Frames: Account Status / Desktop / Light / Pending 303:117148; … / Rejected 303:117190; … / Blocked 303:117234; … / Loading 303:117277; … / Error 303:117321; … / Refresh Failed 303:117364; Tablet / Light / Pending 303:117407; Mobile / Light / Pending 303:117449; … / Rejected 303:117491; … / Blocked 303:117568; … / Loading 303:117644; … / Error 303:117721; … / Refresh Failed 303:117797; Mobile 320 / Light / Pending — Longest Text 303:117874; Shared / Light / Interactive States 303:117999; Desktop / Dark / Pending 303:118129; … / Rejected 303:118182; … / Blocked 303:118237; … / Loading 303:118291; … / Error 303:118346; … / Refresh Failed 303:118400; Tablet / Dark / Pending 303:118454; Mobile / Dark / Pending 303:118507; … / Rejected 303:118560; … / Blocked 303:118615; … / Loading 303:118669; … / Error 303:118724; … / Refresh Failed 303:118778; Mobile 320 / Dark / Pending — Longest Text 303:118833; Shared / Dark / Interactive States 304:118888. Version/last modified: unknown.
Supersedes: nothing

## Scope

Covers `/account-status` (`src/pages/auth/AccountStatusPage.tsx`): the states pending, rejected, blocked, loading (profile being checked), error (profile not loaded) and refresh failed, at phone (from 320 px), tablet and desktop, in light and dark themes, with keyboard and screen-reader presentation.

**Shared shell.** The page uses the auth shell from `docs/ui-specs/login-register.md`, login-register UI-001 to UI-007, unchanged. This spec does not restate it. Breakpoints are those of login-register: "phone" is under 640 px, "tablet and desktop" is 640 px and wider.

**Not covered.** Behaviour stays as in the code (owner decision 2026-12-26, #181): status selection, texts, the `refreshProfile` flow, redirects of approved users, `SignOutButton` behaviour and the error texts from `src/lib/auth-errors.ts`. `LoadingScreen`, shown to an approved user while the profile reloads, is unchanged and out of scope (owner decision 2026-12-26, #181). Requirements marked **Derived** have no frame. They follow the nearest frame and use the code's texts (owner decision 2026-12-26, #181); Figma follows in #182.

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| AuthLayout | REUSE | src/layouts/AuthLayout.tsx, as login-register specifies |
| AuthCard | EXTEND | src/components/common/AuthCard.tsx: on top of login-register's changes, an optional section above the heading group for the status tile (UI-002) |
| Button | REUSE | src/components/ui/button.tsx, `default` variant for «Обновить статус»; the page sets height, radius and padding (UI-008) |
| SignOutButton | EXTEND | src/components/common/SignOutButton.tsx (used only on this page): outline look with `--input` border, `--card` fill, `--muted` hover, `--secondary` pressed, 40/44 px height (UI-011) |
| Alert | REUSE | src/components/ui/alert.tsx with the tonal error variant that login-register UI-018/UI-019 adds |
| AppVersion | REUSE | src/components/common/AppVersion.tsx |
| LoadingScreen | REUSE | src/components/common/LoadingScreen.tsx, unchanged (out of scope) |

## Requirements

### Shell and block layout — Frames: 303:117148, 303:117407, 303:117449, 303:117874; applies to: both

#### UI-001 Shared auth shell
The page uses login-register UI-001 to UI-007 exactly: page frame, header, theme switcher, main area, auth block, heading group and footer. The theme switcher has no pressed or menu-open fill beyond login-register UI-003 (owner decision 2026-12-26, #181; the frames' #EBE0CE pressed fill is not used).
Acceptance: at 390, 834 and 1440 px the header, block width (358 / 448 / 448 px), block padding and footer equal those of the login page.

#### UI-002 Block section order
Inside the auth block, sections stack top to bottom with 24 px between them: status tile, heading group (title `h1` and description, login-register UI-006), status line (UI-005, loading only), refresh error alert (UI-006, only after a failed refresh), actions group (UI-007). Absent sections leave no gap. The tile is the first section, above the heading.
Acceptance: Desktop Pending block is 448 × 380 px; Desktop Loading 448 × 447 px; Desktop Refresh Failed 448 × 468 px.

### Status tile and texts — Frames: all state frames; applies to: both

#### UI-003 Status tile look
The tile is 56 × 56 px, radius 16 px, left-aligned, with a 28 px icon centred in it. It is decorative: hidden from assistive technology and not focusable. It has no border.

#### UI-004 Tile per state
The state is chosen as in the code today. Tile fill / icon colour and icon per state (owner decision 2026-12-26, #181):

| State | Icon (lucide) | Tile fill | Icon colour |
| --- | --- | --- | --- |
| pending | Clock3 | `--sidebar-active-item` | `--primary` |
| rejected | UserX | `--warning-soft` | `--warning-strong` |
| blocked | LockKeyhole | `--secondary` | `--secondary-foreground` |
| loading (no status yet, profile loading) | ShieldAlert | `--muted` | `--muted-foreground` |
| error (no status, not loading) | ShieldAlert | `--destructive-soft` | `--destructive` |

The rejected state uses the warning (ochre) tone, not the destructive one.
Frame: 303:117148, 303:117190, 303:117234, 303:117277, 303:117321.

#### UI-005 Status texts and status line
Titles and descriptions are the code's texts unchanged:
- pending: «Заявка на рассмотрении» / «Администратор рассмотрит вашу заявку. После одобрения вам откроется семейная книга рецептов.»
- rejected: «Заявка отклонена» / «Администратор не одобрил вашу заявку на регистрацию. Если решение изменится, обновите статус.»
- blocked: «Аккаунт заблокирован» / «Доступ к приложению сейчас ограничен. Уточните причину у администратора.»
- loading: «Проверяем профиль»; error: «Не удалось загрузить профиль»; both with «Доступ к рецептам закрыт, пока мы не подтвердим статус аккаунта. Повторите попытку или выйдите из аккаунта.»

While the profile is loading, a status line «Загружаем данные аккаунта…» is shown as plain text (no background), Inter Regular 14/20 px, `--muted-foreground`, full width, with `role="status"`.
Frame: 303:117277 (status line).

#### UI-006 Refresh error alert
After a failed refresh, the error alert of login-register UI-018/UI-019 is shown: full width, radius 8 px, padding 12 px top/bottom and 16 px left/right, no border, no icon, fill `--destructive-soft`, text Inter Regular 14/20 px `--destructive`, wrapping, `role="alert"`. Its text is `authErrorMessage` unchanged (sample: «Нет соединения с сервером. Проверьте интернет и повторите попытку.»). It sits between the heading group (or status line) and the actions group.
Frame: 303:117364, 303:117797, 303:117874.

### Actions — Frames: 303:117148, 303:117449, 303:117999, 304:118888; applies to: both

#### UI-007 Actions group
The actions group is full block-content width: the refresh button, then 12 px, then the sign-out group. The sign-out group is the «Выйти» button, then 8 px, then AppVersion, then (Derived, UI-014) the sign-out error 8 px below.

#### UI-008 Button size and shared states
Both buttons are full width, 44 px tall on phone and 40 px on tablet and desktop, radius 5 px (`--radius-control`), 16 px horizontal padding, content centred: a 16 px icon, 8 px gap, label Inter Medium 14/20 px. Icons are hidden from assistive technology. Keyboard focus (focus-visible only) shows a 3 px ring in `--ring` at 50 % outside the button; no ring on page load or pointer click. Disabled: 50 % opacity, no hover change, not activatable. Hover exists only for pointer devices.

#### UI-009 Refresh button
Fill `--primary`; icon RefreshCw and label in `--primary-foreground`. Hover fill `--primary-hover`. There is no separate pressed colour; the existing 1 px press shift stays (owner decision 2026-12-26, #181). Label: «Обновить статус» when a status is known, «Повторить попытку» in the loading and error states, as in the code.
Frame: 303:118006, 303:118015, 303:118033.

#### UI-010 Refresh button busy states
While the profile is loading, the button is disabled (UI-008) and its icon spins (frame 303:117277, label «Повторить попытку»). **Derived:** while a refresh is running, the button is disabled, the icon spins and the label is «Обновляем…». With reduced motion preferred, the icon does not spin.

#### UI-011 Sign-out button
Border 1 px `--input`, fill `--card`, LogOut icon and label «Выйти» in `--foreground`. Hover fill `--muted`; pressed fill `--secondary`; the border does not change (owner decision 2026-12-26, #181). Focus and disabled per UI-008.
Frame: 303:118044, 303:118052, 303:118060, 303:118068.

#### UI-012 Signing out
**Derived.** While signing out, the «Выйти» button is disabled (UI-008) and reads «Выходим…». The refresh button is unaffected, as in the code.

#### UI-013 App version
AppVersion sits 8 px below «Выйти», left-aligned, Inter Regular 12/16 px, `--muted-foreground`, reading `v<package version>` (sample «v0.5.0»).

#### UI-014 Sign-out error
**Derived.** A sign-out error stays plain text as today (no tonal alert): Inter Regular 14/20 px, `--destructive`, 8 px below AppVersion, full width, wrapping, `role="alert"`, text unchanged from `useSignOut`.

#### UI-015 Loading and refresh error together
**Derived.** If the status line and the refresh error alert are shown at once, the status line comes first and the alert follows 24 px below it (UI-002).

### Dark theme — Frames: 303:118129 to 304:118888 (dark frames listed in Source); applies to: both

#### UI-016 Dark theme colours
The dark theme uses the same tokens, resolving to their `.dark` values. Tiles: pending `--sidebar-active-item` #2D432E / `--primary` #7BC076; rejected `--warning-soft` #463820 / `--warning-strong` #E8BE6E; blocked `--secondary` #36322C / `--secondary-foreground` #F2ECE2; loading `--muted` #2F2B26 / `--muted-foreground` #A89D8C; error `--destructive-soft` #44241F / `--destructive` #F4896B. Refresh button `--primary` #7BC076, hover `--primary-hover` #8ACB85, text and icon `--primary-foreground` #1E1C19. «Выйти»: fill `--card` #27241F, border `--input` #857B6D, text and icon `--foreground` #F2ECE2, hover `--muted` #2F2B26, pressed `--secondary` #36322C. Focus ring `--ring` #7BC076 at 50 %. Alert and status line as in the light theme with dark token values. Layout and sizes are identical to the light theme.

### Accessibility and responsiveness — all frames; applies to: both

#### UI-017 Keyboard order
Tab order: logo link, theme switcher, refresh button, «Выйти». The tile, heading, description, status line, alerts, AppVersion and footer are not focusable. Disabled buttons are skipped as native disabled buttons are.

#### UI-018 Announcements and semantics
The title is the page's only `h1`. The loading status line has `role="status"`; the refresh error alert and the sign-out error have `role="alert"`. The tile and the button icons are hidden from assistive technology. Button accessible names are their visible labels.

#### UI-019 Contrast
In both themes, text reaches at least 4.5:1 against its surface (login-register UI-031 values apply to the shared colours), and the tile icon against its tile, the «Выйти» border against the block and the focus ring reach at least 3:1. Design references: rejected icon on tile 4.9:1 (light) / 6.5:1 (dark); error 4.6:1 / 5.7:1; refresh label on `--primary` dark 7.8:1.

#### UI-020 Touch targets
On phone both buttons are 44 px tall and the theme switcher is 44 × 44 px. On tablet and desktop the buttons are 40 px, as designed.

#### UI-021 Narrow screens (320 px)
At 320 px there is no horizontal scrolling. The block is 288 px wide with 240 px content width. The title wraps onto two lines, the description and the refresh error alert wrap without truncation (the sample error takes three lines), and the buttons keep their labels on one line.
Frame: 303:117874, 303:118833.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| Shell colours (page, block, title, description, tagline, logo, theme icon) | as login-register mapping | MAPPED (login-register) |
| Pending tile #E6F4DF / #2D432E, icon #21852B / #7BC076 | --sidebar-active-item, --primary | MAPPED (owner decision 2026-12-26, #181) |
| Rejected tile #F6E9CF / #463820, icon #8A5A0E / #E8BE6E | --warning-soft, --warning-strong | MAPPED (exact) |
| Blocked tile #ECE4D6 / #36322C, icon #4F483E / #D9CFBF | --secondary, --secondary-foreground | MAPPED (owner decision 2026-12-26, #181) |
| Loading tile #EEE8DC / #2E2A25, icon #71695D / #A89D8C | --muted, --muted-foreground | MAPPED (owner decision 2026-12-26, #181) |
| Error tile and refresh alert #FBEAE4 / #44241F, icon and text #C03C1F / #F4896B | --destructive-soft, --destructive | MAPPED (exact) |
| Refresh button #21852B / #7BC076, text #FFFCF7 / #1E1C19 | --primary, --primary-foreground | MAPPED |
| Refresh hover #1A7029 / #8ACB85 | --primary-hover | MAPPED |
| Refresh pressed #155C21 / #9AD495 | not used; existing press shift | Dropped (owner decision 2026-12-26, #181) |
| «Выйти» fill #FFFCF6 / #27241F | --card | MAPPED |
| «Выйти» border #887A68 / #7A6F60 | --input | MAPPED (owner decision 2026-12-26, #181) |
| «Выйти» text and icon #2F2A22 / #F2ECE2, #E3DBCF | --foreground | MAPPED |
| «Выйти» hover #F1E7D5 / #2E2A25 | --muted | MAPPED (owner decision 2026-12-26, #181) |
| «Выйти» pressed #EBE0CE / #36322C (bound) | --secondary | MAPPED (bound) |
| Theme switcher pressed / menu open #EBE0CE / #36322C | not used; login-register UI-003 | Dropped (owner decision 2026-12-26, #181) |
| Focus ring 3 px #21852B / #7BC076 at 50 % | --ring at 50 % | MAPPED |
| Status line, AppVersion #71695D / #A89D8C | --muted-foreground | MAPPED |
| Radius 16 (tile) | 16 px (rounded-2xl) | Raw value |
| Radius 8 (alert) | 8 px | Raw value, as login-register |
| Radius 5 (buttons) | --radius-control | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Status tile colours (all unbound) | Tokens per UI-004 | 2026-12-26 |
| «Выйти» colours | Border --input, fill --card, text/icon --foreground, hover --muted | 2026-12-26 |
| Separate pressed colour for «Обновить статус» | None; hover --primary-hover and the existing press shift | 2026-12-26 |
| Theme switcher pressed / menu-open fill differs from login-register UI-003 | Keep login-register UI-003 exactly | 2026-12-26 |
| States without frames (refreshing, signing out, sign-out error, loading + error, reduced motion) | Derived with code texts; Figma follows in #182 | 2026-12-26 |
| LoadingScreen | Unchanged, out of scope | 2026-12-26 |
| Behaviour and copy | Unchanged from the code; Figma copy matches the code | 2026-12-26 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `account-status-v2.md` that states what it supersedes.

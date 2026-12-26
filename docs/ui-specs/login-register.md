# UI spec: Login and registration pages

Status: FROZEN
Version: 1
Date: 2026-12-26
Task: GitHub issue #181 (tier M, UI-only restyle, no auth behaviour change)
Source: Figma Desktop Bridge. File: «FCookBook — Design System & App», page «0.5.0 — Реализация», section «09 · Вход и регистрация, V1 (Login)» (386:153162). Captions 304:119026, 304:119284, 386:153643, 386:153644. Frames: Login V1 / Desktop / Light / Default 304:119029; Login V1 / Tablet / Light / Default 386:153163; Login V1 / Mobile / Light / Default 304:119092; Login V1 / Desktop / Light / Filled 304:119286; … / Validation Error 304:119350; … / Server Error 304:119416; … / Submitting 304:119482; … / Registration Complete 304:119546; Register V1 / Desktop / Light / Default 304:119612; Login V1 / Desktop / Dark / Default 386:153208; Login V1 / Tablet / Dark / Default 386:153302; Login V1 / Mobile / Dark / Default 386:153255; Login V1 / Desktop / Dark / Filled 386:153349; … / Validation Error 386:153396; … / Server Error 386:153445; … / Submitting 386:153494; … / Registration Complete 386:153541; Register V1 / Desktop / Dark / Default 386:153590. Version/last modified: unknown.
Supersedes: nothing

## Scope

Covers `/login` (`src/pages/auth/LoginPage.tsx`) and `/register` (`src/pages/auth/RegisterPage.tsx`): the shared auth shell, both forms, all their states, phone (from 320 px), tablet and desktop, light and dark themes, keyboard and screen-reader presentation.

**Shared shell.** UI-001 to UI-007 describe the shell built from `AuthLayout` and `AuthCard`. These components are shared, so the shell also applies to `AccountStatusPage` (its own spec follows and refers to these IDs) and to `NotFoundPage`. `NotFoundPage` is not specified here. It gets the new shell (background, header, centred tonal block, heading typography, footer) with no further change; its icon and button stay as they are.

**Breakpoints.** "Phone" means viewport width under 640 px (Tailwind `sm`, the breakpoint the shell already uses). "Tablet and desktop" means 640 px and wider. The phone frame is 390 px, the tablet frame 834 px and the desktop frame 1440 px.

**Not covered.** Validation rules (`src/lib/auth-schemas.ts`), error texts (`src/lib/auth-errors.ts`), redirects, `location.state` handling, link targets, submit race protection and the theme menu's behaviour all stay as they are in the code (owner decision 2026-12-26, #181). Requirements marked **Derived** have no frame of their own. They are built from the login frames and today's copy in the code (owner decision 2026-12-26, #181). Figma gets these frames later, in #182.

## Components

| Component | Decision | Path / what is missing |
| --- | --- | --- |
| AuthLayout | REUSE | src/layouts/AuthLayout.tsx (header, main and footer paddings and max widths already match UI-002, UI-004, UI-007) |
| AuthCard | EXTEND | src/components/common/AuthCard.tsx: tonal `--sidebar` block with no border or shadow, radius 12, title 30 px SemiBold at every breakpoint (UI-005, UI-006) |
| AuthField | REUSE | src/components/common/AuthField.tsx |
| Label | REUSE | src/components/ui/label.tsx |
| Input | EXTEND | src/components/ui/input.tsx: the auth field look needs radius 5, `--card` fill, 12 px inset, 40/44 px height (UI-011) |
| PasswordInput | EXTEND | src/components/common/PasswordInput.tsx: toggle size follows the field height, radius 5, `--icon` colour (UI-013) |
| Button | REUSE | src/components/ui/button.tsx, `default` variant; the page sets height, radius and text size (UI-015), as it already sets the height today |
| Alert | EXTEND | src/components/ui/alert.tsx: tonal alerts with no border are missing: an error alert (`--destructive-soft`) and a success alert (`--sidebar-active-item`) (UI-018 to UI-020) |
| AppVersion | REUSE | src/components/common/AppVersion.tsx |
| AppLogo | REUSE | src/components/common/AppLogo.tsx, `full` size |
| ThemeSwitcher | EXTEND | src/components/common/ThemeSwitcher.tsx: trigger radius 5 (UI-003) |

## Requirements

### Shared auth shell (AuthLayout, AuthCard) — Frames: 304:119029, 386:153163, 304:119092, 386:153208, 386:153302, 386:153255; applies to: both

#### UI-001 Page frame [shared shell]
The page background is `--background`. The page fills at least the viewport height and stacks header, main and footer top to bottom. When the content is shorter than the viewport, the footer sits at the bottom of the viewport.

#### UI-002 Header [shared shell]
The header shows AppLogo (`full`: 40 px mark, «FCookBook», subtitle «Семейные рецепты») on the left and ThemeSwitcher on the right, vertically centred and pushed to opposite ends. It has no background and no border. Padding is 20 px on every side on phone, and 32 px left/right with 28 px top/bottom on tablet and desktop. Header content is at most 1280 px wide and centred.
Acceptance: the logo's left edge is at x = 20 at 390 px, x = 32 at 834 px and x = 112 at 1440 px. The header is 84 px tall on phone and 100 px on tablet and desktop.

#### UI-003 Theme switcher trigger [shared shell]
The trigger is a 44 × 44 px icon button with radius 5 px (`--radius-control`) and no fill at rest. The 16 px icon shows the current theme (Sun for light, Moon for dark, Monitor for system) in `--foreground` in both themes. Hover uses the existing ghost hover fill. Focus shows the visible focus indicator. The accessible name «Выбрать тему», the menu and its options are unchanged.

#### UI-004 Main area [shared shell]
The auth block is centred horizontally and vertically in the space between header and footer. Main padding is 16 px left/right and 24 px top/bottom on phone, and 24 px and 40 px on tablet and desktop. The block takes the full available width up to 448 px.
Acceptance: the block is 288 px wide at 320 px, 358 px at 390 px, and 448 px at 834 px and 1440 px.

#### UI-005 Auth block [shared shell]
The block has fill `--sidebar`, radius 12 px (`--radius-md`), no border and no shadow. Padding is 32 px top and bottom. Left and right padding is 24 px on phone and 32 px on tablet and desktop. Its sections (heading group, page content, switch row) stack vertically with 24 px between them.

#### UI-006 Heading group [shared shell]
The heading group is the page's only `h1`, followed by a description, with 12 px between them. Title: Lora (`--font-serif`) SemiBold 600, 30 px with 37.5 px line height, letter spacing −0.75 px (−0.025em), `--foreground`, the same size at every breakpoint. Description: Inter Regular 14 px with 22.75 px line height, `--muted-foreground`. Both wrap and never truncate.

#### UI-007 Footer [shared shell]
The footer shows the tagline «Любимые рецепты. Близкие люди.» centred, Inter Regular 14/20 px, `--muted-foreground`, with 24 px top/bottom and 20 px left/right padding.

### Form fields (both pages) — Frames: 304:119029, 304:119092, 304:119286, 304:119350, 304:119612; applies to: both

#### UI-008 Field structure
Each field is a label, then the control 8 px below it, then the inline error, if any, 8 px below the control. Label: Inter Medium 14 px, line height 14 px, `--foreground`. The label keeps full opacity when the control is disabled.

#### UI-009 Form stack
Inside the form, items stack with 20 px between them: alerts and status (UI-018 to UI-021), fields, then the submit group. The form keeps its accessible name («Форма входа» / «Форма регистрации») and `aria-busy` while busy, as today.

#### UI-010 Field values
Value text is Inter Regular 16/24 px, `--foreground`. Fields have no placeholder. Passwords are masked until the toggle reveals them. Sample values in the frames («anna_petrova», «••••••••••») are sample data.

#### UI-011 Text field look
Fields are full width with a 1 px border, radius 5 px (`--radius-control`), fill `--card` and a 12 px left inset. The username field also has a 12 px right inset. Height is 44 px on phone and 40 px on tablet and desktop.
Frame: 304:119092 (44 px), 304:119029 and 386:153163 (40 px).

#### UI-012 Field border states
Field border colours follow ADR 0020 (owner decision 2026-12-26, #181; the mockup's #EBE0CE is not used): rest `--input`, hover `--muted-foreground`, focus `--ring`, invalid (`aria-invalid="true"`) `--destructive`. The invalid colour wins over hover. Disabled: the whole control, including its border, value and toggle, is at 50 % opacity and does not react to hover. The shared Input's focus ring stays as it is.
Frame: 304:119029 (rest), 304:119350 (invalid), 304:119482 (disabled).

#### UI-013 Password visibility toggle
Each password field has a toggle inside it, flush with the field's right edge. The toggle is a square the same size as the field height (44 px on phone, 40 px on tablet and desktop), radius 5 px, with no fill at rest and the ghost hover fill. Its 16 px icon is Eye while the password is hidden and EyeOff while it is shown, in `--icon`. Value text ends at the toggle's left edge and never runs under it. The toggle is disabled together with its field. Accessible names and `aria-pressed` are unchanged: «Показать пароль» / «Скрыть пароль», and for the confirmation field «Показать подтверждение пароля» / «Скрыть подтверждение пароля». The toggle shows a visible focus indicator.
Frame: 304:119331 (filled), 304:119144 (phone, 44 px), 304:119674 (confirmation).

#### UI-014 Inline field error
A field error is Inter Regular 14/22.75 px, `--destructive`, full field width, and wraps onto several lines. It has `role="alert"` and the id `<control-id>-error`. The control references that id in `aria-describedby` and has `aria-invalid="true"`. Error texts are the current schema texts.
Frame: 304:119350.

### Submit group and switch row — Frames: 304:119029, 304:119092, 304:119612; applies to: both

#### UI-015 Submit button
The submit button is full width, 44 px tall on phone and 40 px on tablet and desktop, with radius 5 px and fill `--primary`. Its label is centred, Inter Medium 14/20 px, `--primary-foreground`. Hover fill is `--primary-hover`. Focus shows the shared Button focus indicator. Disabled: 50 % opacity, no hover change, not activatable.

#### UI-016 App version (login only)
On the login page, AppVersion sits 8 px below the submit button, left-aligned, Inter Regular 12/16 px, `--muted-foreground`, reading `v<package version>`. The registration page has no version line.
Frame: 304:119029, 304:119612 (absent).

#### UI-017 Switch row
The switch row sits below the form, 24 px away, and is centred. Text is Inter 14/20 px: the lead-in is Regular `--muted-foreground`, the link is Medium `--primary-hover` in both themes (owner decision 2026-12-26, #181). The link is not underlined at rest and is underlined on hover with a 4 px offset, as in today's code. It shows the global focus outline (2 px `--ring`, 3 px offset). It stays active while the form is submitting. Login: «Нет аккаунта? » + link «Зарегистрироваться» (to `/register`). Register: «Уже есть аккаунт? » + link «Войти» (to `/login`). Targets and passed state are unchanged.

### Alerts and status (both pages) — Frames: 304:119461, 304:119591, 386:153464, 386:153560; applies to: both

#### UI-018 Form alert look
Alerts are full width, radius 8 px, with 12 px top/bottom and 16 px left/right padding. They have no border and no icon. Text is Inter Regular 14/20 px and wraps. An alert is the first item of the form, 20 px above the next item.

#### UI-019 Server error alert
A server error shows an alert with fill `--destructive-soft` and text `--destructive`. The text comes from `authErrorMessage` unchanged (sample: «Неверное имя пользователя или пароль.»). The alert has `role="alert"`. Login: frame 304:119416. Register: **Derived**, same look and position.

#### UI-020 Registration complete alert (login only)
When the login page opens after registration (current condition unchanged), it shows an alert with fill `--sidebar-active-item` and text `--foreground` in both themes (owner decision 2026-12-26, #181). Copy: «Аккаунт создан. Войдите, чтобы проверить статус заявки.» The alert has `role="alert"`.
Frame: 304:119546, 386:153560.

#### UI-021 Session check status
**Derived.** While the session is being checked, the form shows «Проверяем сессию…» as plain text (no background), Inter Regular 14/20 px, `--muted-foreground`, with `role="status"`. Its place is the one it has in the code today. On login it comes after the registration complete alert and before the server error alert. On register it is the first item of the form. Meanwhile all fields, toggles and the submit button are disabled (UI-012, UI-015).

### Login page — Frames: 304:119029, 386:153163, 304:119092 and the login state frames; applies to: both

#### UI-022 Login content
Title «Вход». Description «Ваша семейная книга рецептов — всегда под рукой.» Fields «Имя пользователя» and «Пароль» (with toggle). Button «Войти». Then AppVersion and the switch row. The form order is [registration complete alert] [status] [server error alert] username, password, submit group.

#### UI-023 Login validation error state
Submitting the empty login form shows both fields with the invalid border (UI-012) and their errors beneath (UI-014). Username: «Имя должно содержать от 3 до 24 латинских букв, цифр или знаков подчёркивания.» (two lines at 448 px). Password: «Введите пароль.». The block grows downwards and stays centred.
Frame: 304:119350, 386:153396.

#### UI-024 Login submitting state
While signing in, both fields, the password toggle and the button are disabled at 50 % opacity, and the button reads «Входим…». The heading, labels, AppVersion and switch row stay at full opacity.
Frame: 304:119482, 386:153494.

### Registration page — Frame: 304:119612, 386:153590; applies to: both (phone and tablet **Derived**)

#### UI-025 Registration content
Title «Создание аккаунта». Description «После регистрации ваша заявка будет отправлена администратору. Вы сможете пользоваться приложением после её одобрения.» Fields «Имя пользователя», «Пароль» (with toggle) and «Повторите пароль» (with toggle). Button «Создать аккаунт». No AppVersion. Then the switch row. The form order is [status] [server error alert] username, password, confirmation, button. At 320 px the title wraps onto two lines.

#### UI-026 Registration on phone and tablet
**Derived.** On phone and tablet the registration page uses the same shell and per-breakpoint values as the login page: UI-002 to UI-005 for the shell, UI-011 and UI-013 for field and toggle sizes, UI-015 for the button height.

#### UI-027 Registration validation error state
**Derived.** Field errors use the UI-012 border and the UI-014 text, under the field they belong to. The texts are the ones `registrationSchema` produces today. Examples: the username message as in UI-023, «Пароль должен содержать не менее N символов.» (`PASSWORD_MESSAGE`), and for the confirmation field «Повторите пароль.» or «Пароли не совпадают.»

#### UI-028 Registration submitting state
**Derived.** While the account is being created, all three fields, both toggles and the button are disabled at 50 % opacity, and the button reads «Создаём аккаунт…». Everything else stays at full opacity.

### Dark theme — Frames: 386:153208, 386:153302, 386:153255, 386:153349, 386:153396, 386:153445, 386:153494, 386:153541, 386:153590; applies to: both

#### UI-029 Dark theme colours
The dark theme uses the same semantic tokens as the light theme, resolving to their `.dark` values: background `--background` #1E1C19, block `--sidebar` #24211D, field `--card` #27241F, field border `--input` #857B6D, button `--primary` #7BC076 with `--primary-foreground` #1E1C19, link `--primary-hover` #8ACB85, text `--foreground` #F2ECE2, secondary text `--muted-foreground` #A89D8C, toggle icon `--icon` #A89D8C, errors `--destructive` #F4896B, error alert `--destructive-soft` #44241F, success alert `--sidebar-active-item` #2D432E, logo mark `--primary`. The theme switcher shows Moon in `--foreground` (UI-003). Layout and sizes are identical to the light theme.

### Accessibility and responsiveness — all frames; applies to: both

#### UI-030 Keyboard order
Tab order: logo link, theme switcher, username, password, password toggle, [confirmation, confirmation toggle], submit button, switch link. Alerts, status, AppVersion, headings and footer are not focusable. Every focusable element shows a visible focus indicator in both themes.

#### UI-031 Contrast
In both themes, text reaches at least 4.5:1 against its surface, and field borders and the toggle icon reach at least 3:1. Light reference values: link `--primary-hover` on `--sidebar` 5.4:1; `--muted-foreground` on `--sidebar` 5.4:1; `--destructive` on `--sidebar` 4.6:1 and on `--destructive-soft` 4.6:1; `--input` border on `--sidebar` 3.4:1 and on `--card` 4.0:1; `--icon` on `--card` 4.0:1.

#### UI-032 Touch targets
On phone, fields, password toggles and the submit button are 44 px tall (toggles 44 × 44). The theme switcher is 44 × 44 at every breakpoint. On tablet and desktop, fields, toggles and the button are 40 px, as designed.

#### UI-033 Narrow screens (320 px)
At 320 px there is no horizontal scrolling. The block is 288 px wide with 240 px of content width. The title, description, field errors, alert texts and switch row wrap without truncation or overlap. The header shows logo and theme switcher without overlap.

#### UI-034 Other screens unchanged
Screens outside this spec that use the shared Input, Button or Alert keep their current look. Only the auth shell (UI-001 to UI-007) intentionally changes `AccountStatusPage` and `NotFoundPage`.

## Design-to-token mapping

| Figma value | Token / class | Status |
| --- | --- | --- |
| #F9F4EB page (light, unbound) | --background | MAPPED (owner decision 2) |
| #1E1C19 page (dark) | --background | MAPPED (bound) |
| #F4EEE3 block (light, unbound) | --sidebar | MAPPED (owner decision 2) |
| #24211D block (dark) | --sidebar | MAPPED (bound) |
| #FFFCF6 field (light, unbound) | --card (#FFFCF7) | MAPPED (owner decision 2) |
| #27241F field (dark) | --card | MAPPED (bound) |
| Field border #857B6D (bound --input; caption's #EBE0CE / --field-border) | --input, states per ADR 0020 | MAPPED (owner decision 1) |
| #2F2A22 title, labels, values (light, unbound) | --foreground | MAPPED (dark twin bound to --foreground) |
| #71695D description, lead-in, tagline, AppVersion (light, unbound) | --muted-foreground | MAPPED (dark twin bound to --muted-foreground; owner decision 2, no new tokens) |
| #71695D eye icon (light, unbound) | --icon | MAPPED (dark twin bound to --icon; owner decision 2) |
| #21852B button and logo mark (light, unbound) | --primary | MAPPED (dark twin bound) |
| #FFFCF7 button text (light, unbound) | --primary-foreground | MAPPED (dark twin bound) |
| #1A7029 link (light) / #8ACB85 (dark, bound) | --primary-hover | MAPPED (owner decision 2) |
| #C03C1F error text (light, unbound); error border (bound) | --destructive | MAPPED |
| #FBEAE4 error alert (light) / #44241F (dark, bound) | --destructive-soft, text --destructive | MAPPED (owner decision 2) |
| #E6F4DF success alert (light) / #2D432E (dark, bound) | --sidebar-active-item, text --foreground | MAPPED (owner decision 2) |
| Sun icon #2F2A22 (light, unbound) / Moon #E3DBCF (dark, unbound) | --foreground | MAPPED (light value equals --foreground; owner decision 2, no new tokens) |
| Radius 12 (bound radius/12) | --radius-md | MAPPED |
| Radius 5 (fields, buttons, toggle, theme switcher) | --radius-control | MAPPED |
| Radius 8 (alerts) | 8 px | Raw value, no radius token |
| Radius 16 (logo mark) | rounded-xl (AppLogo as is) | MAPPED |

## Resolved questions

| Question | Owner decision | Date |
| --- | --- | --- |
| Field border colour: mockup #EBE0CE / --field-border or ADR 0020? | --input and its ADR 0020 states | 2026-12-26 |
| Proposed light colours | Map to existing tokens, no new tokens (mapping above) | 2026-12-26 |
| Frames missing from the design (registration on tablet and phone, registration states, session status) | Derive them from the login frames with today's copy from the code; Figma follows in #182 | 2026-12-26 |
| Behaviour (validation, error texts, redirects, state, links) | Unchanged; the spec covers presentation and accessibility only | 2026-12-26 |
| Theme switcher accessible name: frame layer note «Тема: светлая / тёмная» vs the code's «Выбрать тему» | Keep «Выбрать тему» under the decision that behaviour does not change. The note has no label for the third option «Системная». | 2026-12-26 |
| Empty password on registration: «Введите пароль.» or the schema text? | The schema's text (`PASSWORD_MESSAGE`) under the decision that behaviour does not change; «Введите пароль.» is the login text | 2026-12-26 |

## Frozen notice
This list does not change after Status: FROZEN. A design change creates `login-register-v2.md` that states what it supersedes.

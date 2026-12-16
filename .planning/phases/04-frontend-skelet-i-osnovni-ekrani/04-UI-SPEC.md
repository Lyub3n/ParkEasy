---
phase: "04"
slug: frontend-skelet-i-osnovni-ekrani
status: approved
reviewed_at: "2026-12-17"
shadcn_initialized: false
preset: none
created: "2026-12-17"
---

# Phase 04 — UI Design Contract

> Visual and interaction contract for Phase 4: login, registration, app shell, availability screen (RES-01, RES-02). Sources: 04-CONTEXT.md (D-01..D-20, locked), sketch-findings-ParkEasy (001-A, 002-C, indigo/teal theme; locked), `.planning/sketches/themes/default.css`. UI language: Bulgarian (`bg` locale, week starts Monday).

---

## Design System

| Property | Value |
|----------|-------|
| Tool | none (Angular Material; shadcn not applicable — Angular project, no `components.json`) |
| Preset | not applicable |
| Component library | Angular Material + CDK 22 (Material 3 `mat.theme()`) |
| Icon library | Material Icons (`mat-icon`, ligature font); ⚡ = `bolt`, ♿ = `accessible`, free = `check_circle`, taken = `block`, mine = `person`, offered = `schedule` |
| Font | Roboto (system-ui fallback) |

Theme change (D-14): replace `mat.$blue-palette` / `mat.$cyan-palette` in `src/styles.scss` with `mat.$indigo-palette` (primary) and `mat.$teal-palette` (tertiary). Expose the sketch tokens from `default.css` as CSS custom properties on `:root` (`--color-*`, `--radius-*`, `--shadow-*`); do not hardcode hex in component styles.

---

## Component Inventory

Enumerated by `node -p "Object.keys(require('@angular/material/package.json').exports).length"` (run in `src/parkeasy-web`) — 86 export entries — @angular/material@22.3.4 — 2026-12-17.

Mismatch: none applicable — no shadcn/filesystem UI directory exists (`src/app` holds 6 scaffold files, no components yet). Version is the installed one (matches lockfile).

Non-exhaustive list of known-good components for this phase; the executor may use any other Material export.

| Component | Import path | Notes |
|-----------|-------------|-------|
| MatToolbar | `@angular/material/toolbar` | App shell, 56px, primary color |
| MatCard | `@angular/material/card` | Login/register card, filter card, zone section card |
| MatFormField + MatInput | `@angular/material/form-field`, `/input` | Auth fields; errors via `mat-error` |
| MatButton | `@angular/material/button` | `matButton="filled"` primary actions, `text` for links |
| MatChips | `@angular/material/chips` | EV / Достъпно filter chips (`mat-chip-listbox`, multi-select) and tile state/feature chips |
| MatSelect | `@angular/material/select` | Zone filter |
| MatDatepicker | `@angular/material/datepicker` | Date filter, readonly input (no typed parsing; NativeDateAdapter.parse would read 05.01.2027 as May 1), opens by click and keyboard (Enter/Space/ArrowDown); min = today (Europe/Sofia), max = today+14; date adapter is a `NativeDateAdapter` subclass whose `getFirstDayOfWeek()` returns 1 (not browser-dependent) |
| MatProgressBar | `@angular/material/progress-bar` | Zone occupancy bar (determinate) and request-pending bar (indeterminate) |
| MatProgressSpinner | `@angular/material/progress-spinner` | Button-inline/initial loading |
| MatSnackBar | `@angular/material/snack-bar` | Transient errors (429, network) |
| MatIcon | `@angular/material/icon` | All state icons |
| MatMenu | `@angular/material/menu` | User menu in toolbar (Изход) |

---

## Spacing Scale

Declared values (multiples of 4):

| Token | Value | Usage |
|-------|-------|-------|
| xs | 4px | Icon gaps, chip inner gap |
| sm | 8px | Compact spacing, chip row gap |
| md | 16px | Default spacing, card padding, form field gap |
| lg | 24px | Section padding, gap between zone sections |
| xl | 32px | Page top/bottom padding, layout gaps |
| 2xl | 48px | Empty/error state vertical padding |
| 3xl | 64px | Page-level spacing (auth card top offset on desktop) |

Exceptions:
- Tile grid gap 12px (sketch 002-C: `gap:12px`; multiple of 4).
- Toolbar height 56px; content max-width 1100px; auth card width 380px (max-width 100%); tile min width 190px (`repeat(auto-fill, minmax(190px, 1fr))`).
- Interactive targets (buttons, chips, datepicker toggle) minimum 44×44px on touch widths (< 600px).

---

## Typography

Exactly 4 sizes and 2 weights (Roboto).

| Role | Size | Weight | Line Height |
|------|------|--------|-------------|
| Body | 16px (1rem) | 400 | 1.5 |
| Label (chips, helper/error text, tile meta) | 14px (0.875rem) | 400 | 1.5 |
| Heading (zone name, card title, page title) | 20px (1.25rem) | 600 | 1.2 |
| Display (auth card logo "🅿 ParkEasy", empty-state title) | 28px | 600 | 1.2 |

Uppercase Material buttons use the Label size at weight 600. Tile number uses Heading size at 600. No other sizes/weights.

---

## Color

Source: sketch `default.css` (locked).

| Role | Value | Usage |
|------|-------|-------|
| Dominant (60%) | `#f5f6fa` bg / `#ffffff` surface | Page background; text `#1d2433`, muted `#667085` |
| Secondary (30%) | `#ffffff` cards with `1px #e0e3ec` border, `#e8eaf6` primary-soft; toolbar `#3f51b5` | Cards, toolbar, filter card, zone sections |
| Accent (10%) | `#009688` teal | Reserved list below |
| Destructive / error | `#d32f2f` | Form errors, error-state icon/border, `refresh`-failure messages only |

Semantic (non-accent): success `#2e7d32` (Свободно chip), warning/offer `#f59e0b` on soft `#fff4d6` (Предложено chip).
Primary `#3f51b5` (hover `#303f9f`): toolbar, filled buttons, links, focus ring, selected date.

Accent (teal) reserved for: (1) selected EV/Достъпно filter chips, (2) the "Моя" tile state chip and its tile left-border, (3) occupancy bar fill in zone header. Never for generic buttons or links.

Contrast: all text ≥ 4.5:1 on its background (muted `#667085` on `#fff` = 5.0:1; use only for ≥14px text). State is never conveyed by color alone (icon + text on every chip/tile).

---

## Screens & Interaction Contract

### Shell (`core/layout`)
- Toolbar 56px primary: left "🅿 ParkEasy" (links to `/availability`); right: user name + `mat-menu` with "Изход". Guest: no right content on auth pages.
- Content container max-width 1100px, centered, padding md (16) on < 600px, xl (32) otherwise.
- Admin link is NOT rendered in Phase 4 (admin UI is Phase 5); `adminGuard` exists but no admin route.
- Logout: calls `POST /api/auth/logout`, clears the in-memory token, navigates to `/login`.

### Auth (001-A) — `/login`, `/register` (guestGuard)
- Centered `mat-card` 380px, logo "🅿 ParkEasy" (Display), fields stacked with md gap, full-width filled submit button, text link to the other screen beneath.
- Login: Имейл, Парола. Register: Име (max 100), Имейл, Парола (min 8 — D-17 overrides the sketch's 6).
- Validation on blur and on submit; error under the field via `mat-error`. `email_taken` → error on the Имейл field. Submit disabled and shows inline spinner while pending; fields stay filled on failure.
- Wrong credentials (`invalid_credentials` or equivalent code) → form-level error banner above the button (role="alert"), not a snackbar.
- Success → navigate to valid internal `returnUrl` else `/availability`. Focus moves to first invalid field on failed submit; on page load focus is on the first field.
- Password field has a visibility toggle (icon button, `aria-label` "Покажи паролата"/"Скрий паролата").

### Availability (002-C) — `/availability` (authGuard)
- Filter card at top: Дата (datepicker, today..+14, Europe/Sofia), Зона (select, first option "Всички зони", options from `GET /api/zones`), chips "⚡ Зарядна станция" and "♿ Достъпно" (toggle). Filters live in URL query params (`date`, `zoneId`, `ev`, `accessible`); invalid values fall back to defaults (today, all zones, off).
- Every filter change refetches `GET /api/availability` (server filters, `switchMap` cancels stale requests); a thin indeterminate `mat-progress-bar` under the filter card shows pending while the previous content stays visible.
- Zones render as stacked sections (lg gap). Zone header: name (Heading) + determinate occupancy bar + text "{free}/{total} свободни". Zones with `total = 0` are hidden while any filter is active.
- Tiles in a CSS grid `repeat(auto-fill, minmax(190px, 1fr))`, gap 12px, ordered by spot number; wrap naturally on phones (one/two columns).
- Tile content: spot number (Heading), state chip (icon + text), ⚡/♿ feature chips (icon + `aria-label` text "Зарядна станция"/"Достъпно място") when applicable.
- Tile states (D-12), view-only, no buttons:

| State | Chip text | Icon | Visual |
|-------|-----------|------|--------|
| free | Свободно | check_circle | success chip, white tile |
| taken | Заето | block | neutral chip, muted tile (text stays ≥4.5:1) |
| mine | Моя | person | teal chip + 4px teal left border |
| offered | Предложено | schedule | amber chip on `#fff4d6` tile |

- Tile component API: `spot` input, optional `actions` content slot / output events, stateless; Phase 5 adds the "Резервирай" button and dialogs without changing inputs. Phase 4 renders no disabled/non-working buttons.
- Full zone (`free = 0`, `total > 0`): header shows chip "Пълна". The "Запиши ме в чакащ списък" button is NOT shown in Phase 4 (deferred to Phase 5); `canWaitlist` is parsed in the DTO but not rendered.
- Responsive: ≤ 600px filters stack vertically full-width; chips wrap.
- Accessibility: tile grid is `role="list"`, tile is `role="listitem"` with `aria-label` "Място {no}, {state}[, зарядна][, достъпно]"; zone sections are `<section aria-labelledby>`; loading region `aria-busy`; errors `role="alert"`.

### Not in this phase
Reservation dialog, waitlist button, my-reservations, history, offer banner, admin screens (Phase 5).

---

## Copywriting Contract

| Element | Copy |
|---------|------|
| Primary CTA (login) | Вход |
| Primary CTA (register) | Регистрация |
| Auth switch links | „Нямате профил? Регистрация“ / „Вече имате профил? Вход“ |
| Logout | Изход |
| Empty state heading (no spots at all) | Няма налични места |
| Empty state body | Няма активни места за избраната дата. Опитайте с друга дата. |
| Empty state heading (filters) | Няма места, отговарящи на филтрите |
| Zone with total = 0, no filters (zone header) | Няма места (no occupancy bar, no "Пълна" chip) |
| Empty state body (filters) | Променете филтрите или ги изчистете. Бутон: „Изчисти филтрите“ |
| Loading | Зареждане на местата… |
| Error state (data) | Не успяхме да заредим местата. Проверете връзката си и опитайте пак. Бутон: „Опитай пак“ |
| Error: 429 | Твърде много опити. Опитайте отново след {n} сек. (n от `Retry-After`) |
| Error: network/5xx (generic) | Възникна проблем със сървъра. Опитайте отново след малко. |
| Error: unknown code | Нещо се обърка. Опитайте отново. |
| Form: email invalid | Въведете валиден имейл. |
| Form: required | Полето е задължително. |
| Form: password short | Паролата трябва да е поне 8 знака. |
| Form: name long | Името може да е до 100 знака. |
| `email_taken` | Този имейл вече е регистриран. |
| Invalid credentials | Грешен имейл или парола. |
| Session expired (after failed refresh redirect) | Сесията ви изтече. Влезте отново. (shown on /login ONLY when the URL has `reason=expired`; only the auth interceptor sets it, after a failed refresh with 401, redirecting to `/login?reason=expired[&returnUrl=...]`; authGuard sends only `returnUrl`, so a guest's first visit to /availability shows no message) |
| Destructive confirmation | none in this phase (logout is non-destructive, no confirmation) |

All codes map through one shared translator (D-16) with the unknown-code fallback above.

---

## UI Considerations

Applicable state considerations resolved: 7 covered, 1 backstop, 1 unresolved

| Category | Element(s) | Status | Resolution / Reason |
|----------|------------|--------|---------------------|
| loading | availability list | ✅ covered | Indeterminate progress bar + `aria-busy`; first load shows "Зареждане на местата…" (see Copywriting) |
| empty | availability list | ✅ covered | Two empty variants (no spots / filters) with documented copy; "Изчисти филтрите" resets URL params |
| error | availability list, auth forms | ✅ covered | "Опитай пак" retry for data; field/form errors for auth; 429 shows `Retry-After` seconds |
| partial | zone with all tiles taken | ✅ covered | Zone shows "0/{total} свободни" and chip "Пълна"; tiles still render |
| zero-one-many | zones, spots | ✅ covered | Zones with `total = 0` hidden under filters; single-tile zone renders normally in grid |
| overflow | tile grid | ✅ covered | `auto-fill` grid wraps; no fixed column count |
| invalid input | URL query params | ✅ covered | Invalid date/zone/flags replaced by defaults (D-09) |
| long-text | zone name, user name in toolbar | 🧪 backstop | Zone name wraps (no truncation); toolbar user name truncates with ellipsis at 20ch + `title` tooltip — verify visually at 360px |
| midnight rollover | date filter | ⚠ unresolved | Open page across midnight: planner assumes today is recomputed on each fetch (D-10, D-19 test covers calculation), no live ticker |

---

## Registry Safety

| Registry | Blocks Used | Safety Gate |
|----------|-------------|-------------|
| shadcn official | none (Tool: none) | not applicable |
| third-party | none | not applicable |

---

## Checker Sign-Off

- [ ] Dimension 1 Copywriting: PASS
- [ ] Dimension 2 Visuals: PASS
- [ ] Dimension 3 Color: PASS
- [ ] Dimension 4 Typography: PASS
- [ ] Dimension 5 Spacing: PASS
- [ ] Dimension 6 Registry Safety: PASS
- [ ] Dimension 7 Inventory Provenance: PASS

**Approval:** pending

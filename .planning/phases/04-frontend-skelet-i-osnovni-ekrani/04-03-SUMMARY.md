---
phase: 04-frontend-skelet-i-osnovni-ekrani
plan: 03
subsystem: frontend
tags: [angular, material, auth-forms, theme, i18n]
requires: [04-02]
provides: [login-screen, register-screen, app-shell, monday-date-adapter, bg-locale]
affects: [04-04]
tech-stack:
  added: []
  patterns: [reactive-forms, standalone-components, content-projection-shell]
key-files:
  created:
    - src/parkeasy-web/src/app/core/layout/shell.component.ts
    - src/parkeasy-web/src/app/core/i18n/monday-date-adapter.ts
    - src/parkeasy-web/src/app/core/i18n/monday-date-adapter.spec.ts
    - src/parkeasy-web/src/app/features/auth/register.component.ts
    - src/parkeasy-web/src/app/features/auth/register.component.spec.ts
    - src/parkeasy-web/src/app/features/auth/auth-form.scss
    - src/parkeasy-web/src/app/features/auth/auth-forms.spec.ts
  modified:
    - src/parkeasy-web/src/styles.scss
    - src/parkeasy-web/src/app/app.ts
    - src/parkeasy-web/src/app/app.html
    - src/parkeasy-web/src/app/app.scss
    - src/parkeasy-web/src/app/app.spec.ts
    - src/parkeasy-web/src/app/app.config.ts
    - src/parkeasy-web/src/app/app.routes.ts
    - src/parkeasy-web/src/app/features/auth/login.component.ts
key-decisions:
  - "Angular Material has no indigo/teal palette: violet/cyan seed mat.theme, sketch colours override --mat-sys-primary/tertiary"
  - "Shell uses content projection; App root renders <app-shell><router-outlet/></app-shell> (router-outlet was missing after plan 02); health-check card removed"
metrics:
  duration: ~15min
  completed: 2026-12-17
status: complete
actuals:
  tokens: 14000
  tasks: 3
  commits: 3
plan_head_before: 0b4483b07b4b71280d1adcbdfd53decdd48e72c7
plan_head_after: c7ce2a2cf3326ea1492f6123a8af62b0c3feb939
---

# Phase 4 Plan 03: Theme, shell, login/register Summary

Reactive-form login/register (Material, Bulgarian copy, email_taken on field, pending spinner, safeReturnUrl redirects), indigo/teal themed shell with user menu, bg locale and a Monday-first NativeDateAdapter subclass.

## Commits
- 0613c6b feat: tracer - register/login forms, /register route
- 79277ed feat: theme, locale, Monday adapter, shell, router-outlet
- c7ce2a2 test: auth-form specs (validation, returnUrl, expired message)

## Verification
Full Karma suite: 81/81 pass; `ng build` succeeds. Manual checks M-1..M-3 deferred to phase-end verification per plan.

## Deviations from Plan
- **[Rule 3 - Blocking]** `provideNoopAnimations` in the register spec failed to build (`@angular/animations` not installed, no new packages allowed); removed it.
- **[Rule 3]** No indigo/teal Material palette exists; used violet/cyan seeds with token overrides (see decisions).
- **[Rule 1]** Added `@Injectable()` to MondayNativeDateAdapter to silence a DI deprecation warning.
- Removed the health-check card from App (replaced root per plan); `index.html` already had `lang="bg"`, so it was not modified.
- Login screen was implemented fully in Task 1 (expired message included); Task 3 added specs only.

## Known Stubs
None.

## Self-Check: PASSED

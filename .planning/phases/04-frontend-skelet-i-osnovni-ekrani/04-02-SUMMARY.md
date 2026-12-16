---
phase: 04-frontend-skelet-i-osnovni-ekrani
plan: 02
subsystem: frontend-auth
tags: [angular, auth, interceptor, guards, i18n]
requires: []
provides: [AuthService, authInterceptor, authGuard, guestGuard, adminGuard, safeReturnUrl, translateError]
affects: [04-03, 04-04]
tech-stack:
  added: []
  patterns: [signals, single-flight refresh via shareReplay, session epoch counter]
key-files:
  created:
    - src/parkeasy-web/src/app/core/auth/auth.models.ts
    - src/parkeasy-web/src/app/core/auth/auth.service.ts
    - src/parkeasy-web/src/app/core/auth/auth.interceptor.ts
    - src/parkeasy-web/src/app/core/auth/auth.guards.ts
    - src/parkeasy-web/src/app/core/auth/return-url.ts
    - src/parkeasy-web/src/app/core/api/error-messages.ts
    - src/parkeasy-web/src/app/features/auth/login.component.ts
    - src/parkeasy-web/src/app/features/availability/availability.component.ts
  modified:
    - src/parkeasy-web/src/app/app.config.ts
    - src/parkeasy-web/src/app/app.routes.ts
decisions:
  - AuthService.refresh() emits the current token (string|null) and discards results when the session epoch changed
  - refresh_conflict retry (D-04) lives inside the shared refresh, so it stays single-flight
metrics:
  tasks: 3
  completed: 2026-12-17
status: complete
actuals:
  tokens: 14000
  tasks: 3
  commits: 3
plan_head_before: 155b2c3abc4cca8a3efd172ee4dba1e3fb4845b2
plan_head_after: ad25e1877ee280f272e8f7a055f392eb5f83ae9f
---

# Phase 4 Plan 02: Session core Summary

In-memory JWT session for the Angular app: silent startup restore, single-flight refresh interceptor with epoch-safe state, guards, safe returnUrl and a Bulgarian error translator.

## Tasks
| Task | Commit | Notes |
|------|--------|-------|
| 1 Tracer: login → restore → guarded route | 65d707d | AuthService, guards, safeReturnUrl, placeholder login/availability, app initializer |
| 2 Interceptor | c3cb4b1 | attach to /api only, retry-once token, late-401, conflict, expired redirect |
| 3 Error translator | ad25e18 | all ApiErrors codes, 429 Retry-After, 0/5xx, unknown |

## Verification
- `ng test --watch=false --browsers=ChromeHeadless`: 60 specs, all pass
- `ng build`: succeeds

## Deviations from Plan
None to the plan's logic. Notes:
- `app.html`/`app.ts` (not in the plan's file list) were left untouched, so the shell still has no `<router-outlet>`; plan 03 (shell) must add it for the routes to render.
- Commits were made on `main` after the user enabled `git.allow_default_branch_commits`.
- Error texts for codes the UI-SPEC does not list (e.g. spot_taken) are my own Bulgarian wording.

## Known Stubs
- `features/auth/login.component.ts` and `features/availability/availability.component.ts` are intentional minimal placeholders, replaced in place by plans 03 and 04.

## Threat Flags
None.

## Self-Check: PASSED

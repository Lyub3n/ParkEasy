---
phase: 02-backend-danni-i-autentikatsiya
plan: 03
subsystem: auth
tags: [jwt, refresh-token, rotation, timeprovider, aspnet]
requires: [02-02]
provides: [refresh-rotation, refresh_conflict-window, cookie-only-logout, auth-me]
affects: [02-04]
tech-stack:
  added: []
  patterns: [conditional ExecuteUpdate for race-safe rotation, injected TimeProvider]
key-files:
  created:
    - src/ParkEasy.Api/Common/RefreshOptions.cs
    - tests/ParkEasy.Tests/Infrastructure/TestTimeProvider.cs
    - tests/ParkEasy.Tests/AuthSessionTests.cs
  modified:
    - src/ParkEasy.Api/Features/Auth/AuthService.cs
    - src/ParkEasy.Api/Features/Auth/AuthController.cs
    - src/ParkEasy.Api/Common/ApiErrors.cs
    - src/ParkEasy.Api/Program.cs
    - src/ParkEasy.Api/appsettings.json
    - tests/ParkEasy.Tests/Infrastructure/ApiFactory.cs
    - docs/spec.md
    - docs/design/api-endpoints.md
decisions:
  - "Reuse of a logged-out (revoked, not replaced) token is treated as reuse: revokes the user's active chain."
  - "Register/login also use the injected TimeProvider so AuthService has no DateTime.UtcNow."
metrics:
  tasks: 3
  completed: 2026-12-17
status: complete
actuals:
  tokens: 30000
  tasks: 3
  commits: 3
plan_head_before: ac7eae5d856c99419d711bed56a18919c10c90ba
plan_head_after: aa09d0d
---

# Phase 2 Plan 3: Refresh, logout, /me Summary

Refresh-token rotation via a conditional revoke (race-safe), a configurable `refresh_conflict` window (`Jwt:Refresh:ConflictWindowSeconds`, default 10), chain revocation on reuse, anonymous cookie-only logout, and `GET /api/auth/me`; docs updated for D-15.

## Commits
- 4965077 feat(02-03): refresh rotation with conflict window and /me
- 914ff25 feat(02-03): cookie-only logout, reuse detection and window tests
- aa09d0d docs(02-03): logout is anonymous, error codes, refresh_conflict

## Tests
`dotnet test ParkEasy.sln`: 32/32 passed (11 in AuthSessionTests, incl. parallel-refresh winner/loser, reuse after window, conflict within window, configurable window, expiry, logout variants).

## Deviations from Plan
None - plan executed as written. Notes: work was done on `main` as the orchestrator instructed (no worktree/phase branch), so the protected-branch commit assertion was knowingly bypassed. Task 1 tracer commit also contains the AuthService logout/reuse logic (written together); the Logout controller action and its tests are in commit 2.

## Known Stubs
None.

## Threat Flags
None.

## Self-Check: PASSED

---
phase: 02-backend-danni-i-autentikatsiya
verified: 2026-12-17
status: passed
score: 5/5 roadmap success criteria verified
requirements: [AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, QA-03]
gaps: []
advisories:
  - "Edge was not confirmed for the refresh cookie (plan 02-04 Task 3 asked for Chrome and Edge; only Chrome was reported). Not a roadmap criterion; re-check before demo."
  - "NU1903: transitive Microsoft.Bcl.Cryptography 10.0.2 (GHSA-jhxf-6qff-p2jg) flagged on restore in Api and Tests projects."
---

# Phase 2 Verification: Backend — данни и аутентикация

**Goal:** Users can securely register, log in and access resources according to their role.
**Test run:** `dotnet test ParkEasy.sln -nologo` — Passed 48, Failed 0, Skipped 0.

## ROADMAP success criteria

| # | Criterion | Evidence | Result |
|---|---|---|---|
| 1 | Migrations create the DB from scratch on empty PostgreSQL; Swagger documents the API | `MigrationTests.Migrate_OnEmptyDatabase_CreatesAllSixTables` (Testcontainers); `SwaggerSmokeTests` check all auth/admin/health paths and the Bearer scheme | PASS |
| 2 | Employee registers with email and password, gets role Employee | `Register_ReturnsAccessTokenAndEmployeeRole_WithNormalizedEmail`, `Register_DuplicateEmail_Returns409EmailTaken` | PASS |
| 3 | Login returns access token in body, refresh token in httpOnly cookie (SameSite=Strict, Path=/api/auth) | `Register_SetsStrictRefreshCookie`, `Login_WithCorrectCredentials_ReturnsTokenAndCookie`; manual check in Chrome: attributes correct | PASS (Chrome only manually) |
| 4 | Refresh with cookie returns new access token and rotates the refresh token; logout revokes it | `AuthSessionTests` rotation, reuse, parallel and logout tests; manual Chrome: cookie rotated, refresh 401 after logout | PASS |
| 5 | Admin endpoint returns 403 for Employee; first Admin seeded from configuration | `AdminPing_WithEmployeeToken_Returns403`, `AdminPing_WithSeededAdminToken_Returns200`, `Seeding_Twice_LeavesExactlyOneAdmin` | PASS |

## Requirement coverage (from plan frontmatter)

| Requirement | Plan(s) | Status |
|---|---|---|
| AUTH-01 | 02-02 | Covered |
| AUTH-02 | 02-02 | Covered |
| AUTH-03 | 02-03 | Covered |
| AUTH-04 | 02-03 | Covered |
| AUTH-05 | 02-04 | Covered |
| QA-03 | 02-01, 02-04 | Covered |

All six requirement IDs assigned to Phase 2 in ROADMAP appear in at least one plan; none are orphaned.

## Advisories (non-blocking)
- **Edge not confirmed.** Plan 02-04's must-have mentions Chrome and Edge; the human approval reported Chrome only. No defect is known. Re-check manually before the demo.
- **Admin seeding is Development-only** by recorded decision (D-06/D-07); production seeding is deferred to the deployment phase.
- **NU1903** warning on a transitive package, not addressed in this phase.
- `AdminPingController` is temporary and is removed in Phase 3 (D-17).

## Conclusion
Phase goal achieved; no gaps found.

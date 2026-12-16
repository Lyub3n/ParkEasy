---
phase: 02-backend-danni-i-autentikatsiya
plan: 04
subsystem: auth
tags: [roles, admin-seed, swagger, bearer, test-matrix, cookie-verification]
requires: [02-03]
provides: [admin-ping, admin-seed, swagger-bearer, d18-test-matrix]
affects: [phase-3]
tech-stack:
  added: []
  patterns: [Swagger operation filter limited to [Authorize] operations, idempotent seeder, explicit empty-string config overrides in tests]
key-files:
  created:
    - src/ParkEasy.Api/Common/AdminSeeder.cs
    - src/ParkEasy.Api/Common/BearerSecurityOperationFilter.cs
    - src/ParkEasy.Api/Features/Auth/AdminPingController.cs
    - tests/ParkEasy.Tests/AdminAndSeedTests.cs
  modified:
    - src/ParkEasy.Api/Program.cs
    - src/ParkEasy.Api/Features/Auth/AuthController.cs
    - tests/ParkEasy.Tests/Infrastructure/ApiFactory.cs
    - tests/ParkEasy.Tests/SwaggerSmokeTests.cs
decisions:
  - "Admin seeding, like migrations (D-06), runs in Development only in this phase; non-Development seeding is out of scope and deferred to the deployment phase (D-07)."
  - "Seed values live in user-secrets only; appsettings.json contains no Seed:Admin values."
  - "Swagger Bearer requirement is applied through an operation filter only to [Authorize] operations, so anonymous endpoints stay unlocked."
metrics:
  tasks: 3
  completed: 2026-12-17
status: complete
actuals:
  tokens: 40000
  tasks: 3
  commits: 2
plan_head_before: d8ffaa2bbf4cd02002995b5bce038d5daaf08d70
plan_head_after: 141fabcac97c72ec3e41a5f60d1ea34e0730c2e3
---

# Phase 2 Plan 4: Roles, Admin seed, Swagger Bearer, test matrix Summary

Role-based authorization (`GET /api/admin/ping`: 401 / 403 Employee / 200 Admin), an idempotent Development-only first-Admin seed from user-secrets, a Swagger `Bearer` JWT scheme applied only to protected operations, and the full D-18 test matrix (48 tests, all passing).

## Commits
- 8d08e64 feat(02-04): add roles and admin seed (Task 1, tracer)
- 141fabc test(02-04): complete auth test matrix (Task 2)
- Task 3 was a manual checkpoint (no commit).

## Seeding decision (D-06/D-07)
The `AdminSeeder.SeedAsync` call in `Program.cs` sits inside the same `IsDevelopment()` branch as `MigrateAsync`. Seeding in non-Development environments is **out of scope for this phase and deferred to the deployment phase**. If either seed key is missing, or the password is shorter than 8, nothing is seeded and startup does not fail. If an Admin already exists, nothing is created.

Developer setup (values are not tracked in files):
```
dotnet user-secrets set Seed:Admin:Email "<email>" --project src/ParkEasy.Api
dotnet user-secrets set Seed:Admin:Password "<password>" --project src/ParkEasy.Api
```

## D-18 test matrix
| D-18 item | Test(s) |
|---|---|
| Registration | `AuthRegisterLoginTests.Register_ReturnsAccessTokenAndEmployeeRole_WithNormalizedEmail`, `Register_SetsStrictRefreshCookie` |
| Duplicate email | `Register_DuplicateEmail_Returns409EmailTaken`, `Register_ConcurrentSameEmail_OneSucceedsOneConflict` |
| Wrong password | `Login_WrongPasswordAndUnknownEmail_ReturnIdentical401` |
| Rotation | `AuthSessionTests.Refresh_WithValidCookie_ReturnsNewAccessTokenAndDifferentCookie`, `Refresh_RevokesOldTokenAndLinksSuccessor`, `Refresh_Parallel_ExactlyOneWinnerAndOneConflict` |
| Reuse of a revoked token | `Reuse_AfterConflictWindow_RevokesChainAndClearsCookie`, `Conflict_WithinWindow_RevokesNothingAndKeepsCookie` |
| Logout | `Logout_WithOnlyCookie_Returns204_ClearsCookieAndRevokes`, `Logout_AccessTokenStillValidButRefreshFails` |
| 401 / 403 / 200 for admin | `AdminAndSeedTests.AdminPing_WithoutToken_Returns401`, `AdminPing_WithEmployeeToken_Returns403`, `AdminPing_WithSeededAdminToken_Returns200` |
| Seed idempotency / no seed config | `Seeding_Twice_LeavesExactlyOneAdmin`, `Startup_WithSeedKeysEmpty_SucceedsAndSeedsNoAdmin` |
| Migration on empty DB | `MigrationTests.Migrate_OnEmptyDatabase_CreatesAllSixTables` |
| Both partial unique indexes | `PartialUniqueIndexes_ExistWithActiveStatusFilter`, `ActiveReservations_ForSameSpotAndDate_ViolateUnique_ButCancelledDoesNot` |
| Swagger | `SwaggerSmokeTests.SwaggerDocument_ListsPath` (register, login, refresh, logout, me, admin ping, health), `SwaggerDocument_DefinesBearerJwtScheme`, `SwaggerDocument_SecurityRequirementOnlyOnProtectedOperations` |

Full run: `dotnet test ParkEasy.sln -nologo` — Passed 48, Failed 0, Skipped 0.

## Manual cookie verification (Task 3, D-14)
- **Chrome: PASSED.** Cookie `parkeasy_refresh` had the correct attributes (HttpOnly, Secure, SameSite=Strict, Path=/api/auth); `POST /api/auth/refresh` returned a new access token and rotated the cookie; refresh returned 401 after logout.
- **Edge: NOT CONFIRMED.** The human approval covered Chrome only and did not mention Edge. The plan's acceptance criterion ("same in Edge") is therefore not evidenced. This is a documented gap in manual evidence, not a known defect. Re-check Edge before the demo.
- API process stopped; port 5080 confirmed free (D-20).

## Deviations from Plan
None for code — plan executed as written. The Edge check in Task 3 was not confirmed (see above).

## Notes
- **NU1903:** restore reports `Microsoft.Bcl.Cryptography 10.0.2` (transitive, GHSA-jhxf-6qff-p2jg, high severity) in both the Api and Tests projects. It was first noted in 02-02 and is not addressed here. Track it for a dependency bump before release.
- `AdminPingController` is temporary and is removed in Phase 3 (D-17).

## Known Stubs
None.

## Threat Flags
None beyond the plan's threat model.

## Self-Check: PASSED
Commits 8d08e64 and 141fabc exist; created files exist; 48/48 tests pass.

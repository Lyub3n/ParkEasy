---
phase: 02-backend-danni-i-autentikatsiya
plan: 01
subsystem: database
tags: [efcore, npgsql, postgres, testcontainers, migrations]
requires:
  - phase: 01-dizayn
    provides: ER diagram, API skeleton, PostgreSQL docker-compose
provides:
  - 6 domain entities and enums
  - AppDbContext with partial unique indexes and CHECK constraint
  - InitialCreate migration
  - Testcontainers-backed ApiFactory reusable by later plans
affects: [02-02, 02-03, 02-04, phase-03]
actuals:
  tokens: 14000
  tasks: 3
  commits: 3
plan_head_before: 6cca9d13a30db6d1041b080412f3a9069811fcef
plan_head_after: f8b93bf05310f45c545f0095781ed79bb94f4ceb
tech-stack:
  added: [Microsoft.EntityFrameworkCore.Design 10.0.16, Microsoft.EntityFrameworkCore.Relational 10.0.16, Testcontainers.PostgreSql 4.x, dotnet-ef 10.0.16 (local tool)]
  patterns: [Development-only auto-migration, shared xUnit collection fixture with one PostgreSQL container]
key-files:
  created:
    - src/ParkEasy.Api/Domain/*.cs
    - src/ParkEasy.Api/Data/AppDbContext.cs
    - src/ParkEasy.Api/Data/Migrations/*_InitialCreate*.cs
    - tests/ParkEasy.Tests/Infrastructure/ApiFactory.cs
    - tests/ParkEasy.Tests/MigrationTests.cs
    - dotnet-tools.json
  modified:
    - src/ParkEasy.Api/Program.cs
    - src/ParkEasy.Api/ParkEasy.Api.csproj
    - tests/ParkEasy.Tests/SwaggerSmokeTests.cs
    - tests/ParkEasy.Tests/ParkEasy.Tests.csproj
key-decisions:
  - "MigrateAsync only when IsDevelopment (D-06)"
  - "Pinned EF Core Relational 10.0.16 explicitly so test project and API resolve the same EF version"
requirements-completed: [QA-03]
status: complete
duration: 25min
completed: 2026-12-17
---

# Phase 2 Plan 1: Data layer and test infrastructure Summary

EF Core 10 schema with all 6 entities, partial unique indexes and CHECK in a single InitialCreate migration, applied automatically only in Development, with a Testcontainers PostgreSQL `ApiFactory` for all later plans.

## Accomplishments
- 6 entities + enums matching `docs/design/er-diagram.md`; enums stored as strings, timestamptz, xmin row versions, Restrict/Cascade delete behaviors.
- InitialCreate migration containing `UX_Reservation_Spot_Date_Active`, `UX_Reservation_User_Date_Active`, other indexes and `CK_Reservation_Pending_OfferExpiresAt`.
- `Program.cs` registers `AppDbContext` (fails with a clear message if `ConnectionStrings:Default` is empty).
- `ApiFactory` (postgres:17, matches docker-compose) exposed through the `Api` xUnit collection; `Settings` dictionary for later plans.

## Task Commits
1. Task 1 (tracer): `6fbc4b2` entities, DbContext, migration
2. Task 2: `236504b` Program.cs wiring + ApiFactory
3. Task 3: `f8b93bf` MigrationTests (+ EF Relational pin)

## Tests
`dotnet test ParkEasy.sln`: 7 passed, 0 failed (1 Swagger smoke + 6 MigrationTests). MigrationTests: empty-DB creates 6 tables, both partial unique indexes with WHERE Pending/Confirmed, CHECK violation 23514, user round-trip + duplicate email 23505, active-reservation uniqueness 23505 while Cancelled is allowed, and a sanity test that the factory host uses the container host/port.

## Deviations from Plan

**1. [Rule 3 - Blocking] EF Core version mismatch (10.0.15 vs 10.0.16)**
- **Issue:** Design package (PrivateAssets=all) pulled EF 10.0.16 into the API, while the test project resolved 10.0.15 → CS1705.
- **Fix:** Added explicit `Microsoft.EntityFrameworkCore.Relational` 10.0.16 reference to ParkEasy.Api.csproj.
- **Commit:** f8b93bf

**2. [Rule 2 - Missing critical] Extra test** `Factory_UsesContainerDatabase` (6 MigrationTests instead of the planned 5) to confirm user-secrets do not redirect tests to the developer database.

**3. Tooling:** Task 1 verify (build) was run with a dummy `ConnectionStrings__Default` environment variable only for `dotnet ef migrations add`; Program.cs wiring (Task 2) was written before the migration was generated but committed in Task 2.

Package versions `10.0.*` resolved to 10.0.16.

## Known Stubs
None.

## Threat Flags
None.

## Self-Check: PASSED
Files and commits (6fbc4b2, 236504b, f8b93bf) verified present; only one InitialCreate migration exists.

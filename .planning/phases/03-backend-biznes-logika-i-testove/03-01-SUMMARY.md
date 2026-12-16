---
phase: 03-backend-biznes-logika-i-testove
plan: 01
subsystem: api
tags: [zones, spots, office-clock, demo-seed, postgres-locking]
requires: [phase-02 auth, EF schema]
provides: [zone/spot CRUD, OfficeClock, DemoSeeder]
affects: [03-02, 03-03, 03-04, 03-05]
tech-stack:
  added: []
  patterns: [service+controller per feature, FOR UPDATE in explicit transaction, ProblemDetails with code]
key-files:
  created:
    - src/ParkEasy.Api/Common/OfficeClock.cs
    - src/ParkEasy.Api/Common/DemoSeeder.cs
    - src/ParkEasy.Api/Features/Zones/ZoneDtos.cs
    - src/ParkEasy.Api/Features/Zones/ZoneService.cs
    - src/ParkEasy.Api/Features/Zones/ZonesController.cs
    - src/ParkEasy.Api/Features/Zones/SpotsController.cs
    - tests/ParkEasy.Tests/ZoneSpotTests.cs
  modified:
    - src/ParkEasy.Api/Common/ApiErrors.cs
    - src/ParkEasy.Api/Program.cs
    - src/ParkEasy.Api/appsettings.json
    - tests/ParkEasy.Tests/AdminAndSeedTests.cs
    - tests/ParkEasy.Tests/SwaggerSmokeTests.cs
    - tests/ParkEasy.Tests/Infrastructure/TestTimeProvider.cs
  deleted:
    - src/ParkEasy.Api/Features/Auth/AdminPingController.cs
key-decisions:
  - "Zone/spot deactivation locks the row with FOR UPDATE inside an explicit transaction (D-10)"
  - "Deactivating a zone leaves spots' IsActive untouched (D-09)"
requirements-completed: [ZONE-01, ZONE-02, ZONE-03]
status: complete
duration: ~25m
completed: 2026-12-17
actuals:
  tokens: 30000
  tasks: 3
  commits: 3
plan_head_before: c36329b149364b33310845fd497bf86cce916ecb
plan_head_after: 860413242bcb5ccc6700e32f334a6e16fefda43f
---

# Phase 3 Plan 01: Zones, Spots, OfficeClock, Demo Seed Summary

Admin zone/spot management with 409 `has_future_reservations` semantics under row locking, an Office-timezone clock over TimeProvider, a Development-only demo seed, and AdminPing removed.

## Tasks
1. Tracer: zones create/read, OfficeClock, ApiErrors helpers, AdminPing removed, role tests moved to POST /api/zones — `ed68f8f`
2. Spots CRUD, activate/deactivate with FOR UPDATE, waitlist Waiting→Cancelled on zone deactivation — `ba76f94`
3. DemoSeeder (3 zones, Zone C has 2 spots), Development only; Swagger path coverage — `8604132`

## Verification
`dotnet test ParkEasy.sln -nologo`: 66 passed, 0 failed (ZoneSpotTests: 14).

## Deviations from Plan
- Pre-existing `DateTime.UtcNow` remains in `Features/Auth/TokenService.cs` (JWT notBefore/expires). The task-1 acceptance grep ("returns nothing") is therefore not literally met. Left unchanged: it is Phase 2 auth code, JWT validation uses the real clock, and switching it is out of scope. Logged for a later cleanup. No new `DateTime.Now/UtcNow` in the new src code (tests use `DateTime.UtcNow` for fixture timestamps only).
- Added `TestTimeProvider.SetUtcNow` (test infra) for the OfficeClock timezone test.
- Demo-seed test uses a fresh database via `WithWebHostBuilder` instead of clearing zone tables.
- `gsd_run` CLI was not available in the environment; STATE.md/ROADMAP.md/REQUIREMENTS.md were updated manually.
- No migration needed: unique indexes on Zone.Name and (ZoneId, Label) already existed.

## Known Stubs
None.

## Threat Flags
None (new endpoints covered by T-03-01..05).

## Self-Check: PASSED

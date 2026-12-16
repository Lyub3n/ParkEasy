---
phase: 03-backend-biznes-logika-i-testove
plan: 02
subsystem: api
tags: [availability, reservations, concurrency, postgres-locking, unique-index]
requires: [03-01 zones/spots, OfficeClock]
provides: [ReservationService, AvailabilityService, DeadlockRetry, TestApiClient]
affects: [03-03, 03-04, 03-05]
tech-stack:
  added: []
  patterns: [FOR SHARE zone-then-spot locks, 23505 mapped by index name, ResResult error carrier]
key-files:
  created:
    - src/ParkEasy.Api/Common/DeadlockRetry.cs
    - src/ParkEasy.Api/Features/Reservations/ReservationDtos.cs
    - src/ParkEasy.Api/Features/Reservations/ReservationService.cs
    - src/ParkEasy.Api/Features/Reservations/ReservationsController.cs
    - src/ParkEasy.Api/Features/Availability/AvailabilityDtos.cs
    - src/ParkEasy.Api/Features/Availability/AvailabilityService.cs
    - src/ParkEasy.Api/Features/Availability/AvailabilityController.cs
    - tests/ParkEasy.Tests/Infrastructure/TestApiClient.cs
    - tests/ParkEasy.Tests/ReservationTests.cs
    - tests/ParkEasy.Tests/AvailabilityTests.cs
    - tests/ParkEasy.Tests/ReservationConcurrencyTests.cs
  modified:
    - src/ParkEasy.Api/Common/ApiErrors.cs
    - src/ParkEasy.Api/Program.cs
key-decisions:
  - "Double-booking exclusion rests on the partial unique indexes; 23505 maps by constraint name to spot_taken / user_already_reserved"
  - "Create locks zone then spot FOR SHARE, matching FOR UPDATE deactivation in 03-01"
requirements-completed: [RES-03, RES-04, RES-05]
status: complete
duration: ~35m
completed: 2026-12-17
actuals:
  tokens: 40000
  tasks: 3
  commits: 3
plan_head_before: 9e64280b492e5a9666de2b2e68b386c001685840
plan_head_after: b12a524d574f43205e03303701f296e73e5a6513
---

# Phase 3 Plan 02: Availability and Reservations Summary

Reservation create/get/mine/cancel and grouped availability, with double-booking excluded by DB partial unique indexes and proven by parallel-request tests.

## Tasks
1. Tracer: POST /api/reservations, FOR SHARE locks, 23505 mapping, ApiErrors helpers, DeadlockRetry, TestApiClient — `2e3535f`
2. Horizon/inactive validation, GET {id}, GET mine (paged), DELETE cancel, GET /api/availability — `efc2ed6`
3. Concurrency tests (20-way same spot, one user two spots x10, zone-deactivation race x10, cancelled+new row) — `b12a524`

## Verification
- `dotnet test ParkEasy.sln -nologo`: 82 passed, 0 failed.
- ReservationConcurrencyTests: 4 tests, passed on 3 consecutive runs.

## Deviations from Plan
- `gsd_run` CLI unavailable; STATE/ROADMAP/REQUIREMENTS edited by hand. QA-01 left Pending (completed by later plans).
- DeadlockRetry is created and used by create-reservation; it detects `PostgresErrorCodes.DeadlockDetected` (40P01; literal appears in the doc comment).
- Tests do not move the clock (shared factory clock); horizon/past-date cases use real today ±N and DB-seeded past reservations.
- Cancel concurrency conflict returns offer_not_pending after reload. Waitlist offering on cancel deferred to 03-03 as planned.
- `canWaitlist` = zone active and zero free matching spots (literal plan wording, also true for a zone with zero matching spots).

## Known Stubs
None.

## Threat Flags
None beyond T-03-06..10 (mitigated: unique indexes + parallel test, 404 for foreign resources, sub claim only, pageSize cap, parameterized SQL).

## Self-Check: PASSED

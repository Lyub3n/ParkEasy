---
phase: 06-testvane-dokumentatsiya-demo
plan: 01
subsystem: api
tags: [seeding, demo-data, postgres, xunit, testcontainers]
requires:
  - phase: 05-frontend
    provides: admin dashboard that consumes the seeded reservations
provides:
  - Flag-gated idempotent DemoDataSeeder (8 employees, 30-day history, upcoming reservations)
affects: [06-02, 06-03]
actuals:
  tokens: 11000
  tasks: 2
  commits: 2
plan_head_before: 7c9adec299a967d0d8bae5349aa153c60af615e5
plan_head_after: 262a6eed16358e4903a2bfd41795022234d74439
commits: 2
tech-stack:
  added: []
  patterns: [per-test fresh database on the shared Testcontainers instance]
key-files:
  created:
    - src/ParkEasy.Api/Common/DemoDataSeeder.cs
    - tests/ParkEasy.Tests/DemoDataSeederTests.cs
  modified:
    - src/ParkEasy.Api/Program.cs
    - tests/ParkEasy.Tests/Infrastructure/ApiFactory.cs
key-decisions:
  - "Reservations are seeded only when the Reservations table is empty (D-23); otherwise skipped with a log line"
  - "ApiFactory pins Seed:Demo:Enabled=false and an empty password via the in-memory source (D-22)"
  - "No weekend dates, no today, Zone C only in the past; no waitlist rows (D-08)"
requirements-completed: [QA-04]
status: complete
---

# Phase 6 Plan 01: Demo data seeder Summary

Flag-gated (`Seed:Demo:Enabled` + `Seed:Demo:Password`) Development-only seeder that creates 8 `@example.com` employees and a deterministic 30-day reservation history plus upcoming reservations, idempotent and safe against the unique indexes.

## Tasks
1. Tracer: flag/password gate, one demo user who can log in - `a7baac6`
2. Expansion: 8 users, history and upcoming reservations, behaviour tests (red first, 5 failing, then green) - `262a6ee`

## Verification
`dotnet test tests/ParkEasy.Tests`: 141 passed, 0 failed (12 DemoDataSeederTests).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] Build output locked by a running ParkEasy.Api process (PID 44196)**
- **Fix:** ran the tests with `--artifacts-path C:\tmp\pe-artifacts` instead of killing the process; no repo files changed.

**2. [Minor] Task 1 file recreated in Task 2**
- DemoDataSeeder.cs was deleted and recreated with the expanded content because the create tool cannot overwrite; the result is the same file.

## Known Stubs
None.

## Threat Flags
None. The seeder is Development-only, off by default, Employee role only, and the password is read from configuration and never logged.

## Self-Check: PASSED
Files exist; commits a7baac6 and 262a6ee are ancestors of HEAD.

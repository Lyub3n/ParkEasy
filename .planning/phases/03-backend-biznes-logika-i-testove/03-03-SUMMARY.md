---
phase: 03-backend-biznes-logika-i-testove
plan: 03
subsystem: api
tags: [waitlist, fifo, skip-locked, savepoint, offers]
requires: [03-02 ReservationService, DeadlockRetry, TestApiClient]
provides: [WaitlistOfferService, WaitlistService, WaitlistController, accept/decline endpoints]
affects: [03-04, 03-05]
tech-stack:
  added: []
  patterns: [FOR UPDATE OF w SKIP LOCKED candidate query, savepoint around second SaveChanges, zone-then-spot FOR SHARE locks]
key-files:
  created:
    - src/ParkEasy.Api/Features/Waitlist/WaitlistOptions.cs
    - src/ParkEasy.Api/Features/Waitlist/WaitlistOfferService.cs
    - src/ParkEasy.Api/Features/Waitlist/WaitlistService.cs
    - src/ParkEasy.Api/Features/Waitlist/WaitlistDtos.cs
    - src/ParkEasy.Api/Features/Waitlist/WaitlistController.cs
    - tests/ParkEasy.Tests/WaitlistTests.cs
  modified:
    - src/ParkEasy.Api/Common/ApiErrors.cs
    - src/ParkEasy.Api/Features/Reservations/ReservationService.cs
    - src/ParkEasy.Api/Features/Reservations/ReservationsController.cs
    - src/ParkEasy.Api/Features/Zones/ZoneService.cs
    - src/ParkEasy.Api/Program.cs
    - docs/spec.md
    - docs/design/api-endpoints.md
key-decisions:
  - "Offer expiry = min(now + OfferTtl, end of the reserved office day)"
  - "POST /api/waitlist runs ProcessWaitingAsync after insert, closing the join-vs-cancel race immediately"
  - "Cancel/decline run in one transaction: zone+spot FOR SHARE, first SaveChanges, then OfferFreedSpotAsync with its own savepoint"
requirements-completed: [WAIT-01, WAIT-02, WAIT-03, WAIT-04]
status: complete
duration: ~45m
completed: 2026-12-17
actuals:
  tokens: 45000
  tasks: 2
  commits: 3
plan_head_before: 408f1eddc51c8bafbd12eb056a6e8476ed6a3c8e
plan_head_after: 40d299f9c8ae9ecfc4fa13f3ce3e018cff5bebc9
---

# Phase 3 Plan 03: Waitlist Summary

Waitlist signup, FIFO offers on cancel/decline via a single WaitlistOfferService (SKIP LOCKED, savepoint-protected second SaveChanges), accept/decline/leave, ProcessWaitingAsync hooks in zone/spot admin, with tests and docs.

## Tasks
1. Tracer: join, cancel, offer, accept end-to-end — `ebdf846`
2. ProcessWaitingAsync hooks (spot create/activate/edit, zone activate), FIFO/skip/filter/decline/race tests — `7ce54a5`; spec 4.7 + API codes — `40d299f`

## Verification
- `dotnet test ParkEasy.sln -nologo`: 93 passed, 0 failed.
- WaitlistTests (11 tests): passed on 3 consecutive runs (incl. 10-round join-vs-cancel race).
- `SKIP LOCKED` appears only in WaitlistOfferService.cs.

## Deviations from Plan
- `gsd_run` unavailable; STATE/ROADMAP/REQUIREMENTS edited by hand.
- [Rule 1 - Test infra] The shared TestTimeProvider is frozen, so CreatedAt ties made FIFO order random; the tests advance the clock 1 s before each join (production uses real time).
- WAIT-03 TTL cases: a custom `Waitlist:OfferTtl=00:10:00` and the 23:30 end-of-day case are covered by unit tests of `WaitlistOfferService.ComputeExpiry` rather than separate hosts/clock moves (shared factory clock); the default 2h case is verified end-to-end with tolerance.
- Expiry uses end of the reserved date (not of "today") so offers for future days are not cut short.
- docs/spec.md 4.7 already existed (before 4.6); reordered after 4.6 and annotated with D-numbers.
- Expired status (worker, plan 03-05) on accept maps to 410 offer_expired.

## Known Stubs
None.

## Threat Flags
None beyond T-03-14..19 (owner checks return 404; FIFO SKIP LOCKED + partial unique indexes; savepoint around second SaveChanges; Version concurrency with reload; parameterized raw SQL).

## Self-Check: PASSED

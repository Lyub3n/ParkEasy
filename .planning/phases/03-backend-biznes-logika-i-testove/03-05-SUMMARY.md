---
phase: 03-backend-biznes-logika-i-testove
plan: 05
subsystem: api
tags: [waitlist, offer-expiry, background-worker, superseded, concurrency, savepoint]
requires: [03-03 WaitlistOfferService, 03-04 dashboard]
provides: [OfferExpiryService, OfferExpiryWorker, Superseded closing, concurrency tests]
affects: [phase-04, phase-05]
tech-stack:
  added: []
  patterns: [per-offer short transaction with Version checks, conditional hosted service, PeriodicTimer worker with per-tick try/catch]
key-files:
  created:
    - src/ParkEasy.Api/Features/Waitlist/OfferExpiryService.cs
    - src/ParkEasy.Api/Features/Waitlist/OfferExpiryWorker.cs
    - tests/ParkEasy.Tests/OfferExpiryTests.cs
    - tests/ParkEasy.Tests/SupersededTests.cs
    - tests/ParkEasy.Tests/WaitlistConcurrencyTests.cs
  modified:
    - src/ParkEasy.Api/Features/Waitlist/WaitlistOptions.cs
    - src/ParkEasy.Api/Features/Waitlist/WaitlistOfferService.cs
    - src/ParkEasy.Api/Features/Waitlist/WaitlistService.cs
    - src/ParkEasy.Api/Features/Reservations/ReservationService.cs
    - src/ParkEasy.Api/Features/Availability/AvailabilityService.cs
    - src/ParkEasy.Api/Program.cs
    - src/ParkEasy.Api/appsettings.json
    - tests/ParkEasy.Tests/Infrastructure/ApiFactory.cs
    - tests/ParkEasy.Tests/WaitlistTests.cs
    - tests/ParkEasy.Tests/SwaggerSmokeTests.cs
key-decisions:
  - "Worker is registered only when Waitlist:Worker:Enabled is not false; interval is Waitlist:Worker:IntervalSeconds (default 30)"
  - "AcceptAsync now runs in one transaction (zone, spot FOR SHARE) with deadlock retry so Superseded closing is atomic with Confirmed"
requirements-completed: [WAIT-05, WAIT-06, WAIT-07, QA-01, QA-02]
status: complete
duration: ~60m
completed: 2026-12-17
actuals:
  tokens: 40000
  tasks: 3
  commits: 3
plan_head_before: 30eea91029a0724228251c5e6dbdb9257d463272
plan_head_after: c14aa1cbd811c1080d028ee9b68eb8787208d16b
---

# Phase 3 Plan 05: Offer Expiry, Superseded and Concurrency Summary

Lazy and background offer expiry, Superseded closing on Confirmed (direct create or accept), and parallel-request tests proving the two-zone simultaneous cancel and accept/expiry/decline races.

## Tasks
1. Lazy offer expiry hooked into availability, POST /reservations, POST /waitlist, accept, decline, GET /waitlist/mine, GET /reservations/mine; past-date Waiting entries become Expired — `41141b7`
2. OfferExpiryWorker (config-disableable) and Superseded closing — `41141b7` (tests `6d68277`)
3. Concurrency tests, swagger path checks, QA audit — `c14aa1c`

Tasks 1 and 2 share one source commit because they touch the same files (ReservationService, Program.cs).

## Verification
- `dotnet test ParkEasy.sln -nologo`: 121 passed, 0 failed, 0 skipped on 3 consecutive runs (also 112/112 x3 before the concurrency tests).
- OfferExpiryTests 5, SupersededTests 5, WaitlistConcurrencyTests 3 (10/10/5 rounds each).

## QA-01 / QA-02 audit (item to passing test)
- Reservation conflict: `ReservationTests.Reserve_ThenSecondUserSameSpot_Returns409SpotTaken`, `ReservationConcurrencyTests.TwentyParallelReservations_SameSpotAndDate_ExactlyOneWins`, `OneUserTwoSpotsInParallel_ExactlyOneWins`
- Queue (FIFO/offers): `WaitlistTests.Fifo_OffersInOrder_AndDeclineChainsToNext`, `JoinRacingCancel_NeverLeavesWaitingUserWithFreeSpot`
- User in two zones, simultaneous cancel in both (QA-01): `WaitlistConcurrencyTests.TwoZones_SimultaneousCancel_UserGetsExactlyOnePending`; parallel cancels in one zone: `TwoParallelCancels_OneZone_ProduceTwoDistinctOffers`
- Offer expiry (QA-02): `OfferExpiryTests.Availability_ExpiresOverdueOffer_AndOffersToNext`, `DirectReservation_AfterExpiry_DoesNotOvertakeQueue`, `Accept_AfterExpiry_Returns410_AndSecondAcceptReturns409`, `WaitlistMine_And_ReservationsMine_TriggerExpiry`, `Join_And_Decline_TriggerExpiry`, `SupersededTests.Worker_WhenRunning_ExpiresOfferWithoutHttpTraffic`, `WaitlistConcurrencyTests.AcceptRacingExpiry_And_AcceptRacingDecline_EndInOneTerminalState`
- Auth/refresh rotation (QA-02): `AuthSessionTests.Refresh_RevokesOldTokenAndLinksSuccessor`, `Refresh_Parallel_ExactlyOneWinnerAndOneConflict`, `Reuse_AfterConflictWindow_RevokesChainAndClearsCookie`
- Dashboard (QA-02): `DashboardTests.Summary_MatchesHandComputedValues`, `Occupancy_IncludesZeroDaysAndFiltersByZone`, `TopUsers_OrdersByConfirmedAndHidesSensitiveFields`
- Superseded (WAIT-07): `SupersededTests.DirectConfirmed_SupersedesWaitingEntriesInOtherZones`, `Accept_SupersedesOtherEntries_AndLeavesOtherUsersQueuedIntact`, `PendingOnly_ClosesNothing_AndDeclineKeepsOtherQueues`
- Savepoint (WAIT-06): exercised by the two-zone test (second offer hits 23505 on the user/date index and moves to the next candidate)

## Deviations from Plan
- [Rule 1 - Behavior change] Two 03-03 tests (`Offer_SkipsUserWithReservation_AndHonorsFilters`, `ProcessWaiting_OffersToUserSkippedEarlier`) assumed a Waiting entry survives its owner's Confirmed reservation elsewhere. WAIT-07 now closes it as Superseded, so I updated the assertions; the second test now makes the user "skipped" through a Pending offer instead.
- Test clock not advanced for expiry: tests set `OfferExpiresAt` into the past in the DB (relative to the test clock). This avoids moving the shared clock for the other tests.
- The Offered-with-other-Pending branch of Superseded closing cannot occur in practice. The user/date unique index allows one active reservation per user and day, so the branch is defensive. `PendingOffer_BlocksDirectReservation_AndClosesNothing` documents it.
- The accept-vs-expiry race is exercised with an overdue offer (the clock is frozen, so a live straddle is not possible); a true two-outcome race is covered by accept vs decline on a live offer.
- AcceptAsync was restructured into a transaction with deadlock retry (needed for atomic Superseded closing).
- `grep "admin/ping"` still matches `ZoneSpotTests.cs`, which asserts the endpoint is gone (404, absent from swagger); docs and src are clean.
- `gsd_run` unavailable; STATE/ROADMAP/REQUIREMENTS edited by hand.

## Known Stubs
None.

## Threat Flags
None beyond T-03-16..20 (savepoint plus two-zone test; Version tokens with reload; worker per-tick try/catch and config disable; lock order zone then spot with 40P01 retry).

## Self-Check: PASSED

---
phase: 05-frontend-rezervatsii-i-admin-chast
plan: 01
subsystem: api
tags: [reservations, history, paging]
requires: []
provides:
  - "GET /api/reservations/mine?view=history"
affects: [05-04]
key-files:
  modified:
    - src/ParkEasy.Api/Features/Reservations/ReservationsController.cs
    - src/ParkEasy.Api/Features/Reservations/ReservationService.cs
    - tests/ParkEasy.Tests/ReservationTests.cs
    - docs/spec.md
    - docs/design/api-endpoints.md
decisions:
  - "History = Date < office today (OfficeClock.Today) OR status not Pending/Confirmed; unknown view returns 400 validation_error"
status: complete
commits: 2
plan_head_before: 66fd3d1ea6306bcdc469c5507338921142da967b
plan_head_after: 5b63e90503965e9489a54c82a0a0d32d987df927
actuals:
  tokens: 4000
  tasks: 2
  commits: 2
---

# Phase 5 Plan 1: view=history Summary

`view=history` on `GET /api/reservations/mine` filters before counting, so total and paging cover the history set. It uses the existing `OfficeClock.Today`.

## Tasks
1. Tracer: controller to service filter, with a test (commit 3fbb1c6).
2. Edge-case tests (today's rows excluded, yesterday included, paging 2/5, isolation, `view=bogus` returns 400, `HISTORY` is case-insensitive) and docs (commit 5b63e90).

Full suite: 129/129 passed.

## Deviations from Plan
- **[Process]** The Task 2 edge-case tests were written alongside the Task 1 tests and landed in the Task 1 commit. The Task 2 commit has docs only.
- **[Rule 1 - Test fix]** `ReservationStatus` has no `Superseded` value. The test uses Declined/Expired/Cancelled instead. A Pending seed row needs `OfferExpiresAt` because of the `CK_Reservation_Pending_OfferExpiresAt` constraint.
- `gsd_run` was not available in the shell. ROADMAP.md was updated manually (checkbox and progress row). STATE.md was updated manually. Requirements were not marked complete, because RES-06 is shared with the UI plans.

## Known Stubs
None.

## Self-Check: PASSED

---
phase: 04-frontend-skelet-i-osnovni-ekrani
plan: 01
subsystem: api
tags: [availability, waitlist, errors, docs]
requires: []
provides:
  - "canWaitlist rule (total>0, free=0, no active reservation for caller that date)"
  - "409 no_matching_spots on POST /api/waitlist"
affects: [phase-04 frontend availability screen, phase-05 waitlist UI]
tech-stack:
  added: []
  patterns: [ApiErrors helper per 409 code]
key-files:
  created: []
  modified:
    - src/ParkEasy.Api/Features/Availability/AvailabilityService.cs
    - src/ParkEasy.Api/Features/Waitlist/WaitlistService.cs
    - src/ParkEasy.Api/Common/ApiErrors.cs
    - tests/ParkEasy.Tests/AvailabilityTests.cs
    - tests/ParkEasy.Tests/WaitlistTests.cs
    - docs/spec.md
    - docs/design/api-endpoints.md
key-decisions:
  - "D-31/D-32/D-33 implemented as planned"
requirements-completed: [RES-01]
metrics:
  duration: ~15min
  completed: 2026-12-17
status: complete
actuals:
  tokens: 6000
  tasks: 3
  commits: 3
plan_head_before: 724f5d87a42dd5d23e054bdfca30094a261dfcbc
plan_head_after: 0ee566c37013e424d5ea785cbc8a7047806ff40c
commits: 3
---

# Phase 4 Plan 1: Backend canWaitlist and no_matching_spots Summary

`canWaitlist` is now truthful (non-empty zone, full, caller has no active reservation that day) and waitlist joins that can never be satisfied return 409 `no_matching_spots`.

## Commits
- ae0fbe1 feat(04-01): canWaitlist rule (D-31)
- 48ae47e feat(04-01): 409 no_matching_spots (D-32)
- 0ee566c docs(04-01): docs update (D-33)

## Verification
`dotnet test ParkEasy.sln`: 127 passed, 0 failed (121 prior + 6 new). RED observed before each implementation (3 availability failures, 1 waitlist failure).

## Deviations from Plan

**1. [Rule 1 - Test adjustment]** Existing `Availability_ShowsCountsStatesAndHidesIdentities` asserted canWaitlist=true for user `a`, who holds a reservation that day; under D-31 that is now false. Updated it to assert false for `a` and true for a fresh user. Commit ae0fbe1.

**2. [Process]** Commits were made directly on `main`; the user explicitly approved this (git.allow_default_branch_commits=true set in config.json afterward). Tracer gate: verify end-to-end passed (7/7 availability tests) before expansion.

Also updated docs/spec.md waitlist prerequisites text with `no_matching_spots`.

## Known Stubs
None.

## Threat Flags
None. T-04-01 mitigated by no_matching_spots.

## Self-Check: PASSED
Modified files exist; commits ae0fbe1, 48ae47e, 0ee566c are ancestors of HEAD.

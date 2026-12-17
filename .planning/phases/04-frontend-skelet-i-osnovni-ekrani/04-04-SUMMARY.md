---
phase: 04-frontend-skelet-i-osnovni-ekrani
plan: 04
subsystem: frontend
tags: [angular, material, availability, datepicker, url-state]
requires: [04-01, 04-03]
provides: [availability screen /availability, AvailabilityApi, ZonesApi, office-date helpers, SpotTile]
affects: [phase-05 reservation UI]
tech-stack:
  added: []
  patterns: [switchMap with inner catchError, query-param driven state, stateless tile with content slot]
key-files:
  created:
    - src/parkeasy-web/src/app/core/api/availability.models.ts
    - src/parkeasy-web/src/app/core/api/availability.api.ts
    - src/parkeasy-web/src/app/core/api/zones.api.ts
    - src/parkeasy-web/src/app/shared/office-date.ts
    - src/parkeasy-web/src/app/features/availability/availability-filters.ts
    - src/parkeasy-web/src/app/features/availability/spot-tile.component.ts
    - src/parkeasy-web/src/app/features/availability/zone-section.component.ts
  modified:
    - src/parkeasy-web/src/app/features/availability/availability.component.ts
decisions:
  - "Date input readonly; opened by click/Enter/Space/ArrowDown; no typed parsing"
  - "Errors caught inside switchMap inner pipe; retry Subject merged via combineLatest"
metrics:
  duration: ~15m
  completed: 2026-12-17
status: complete
actuals:
  tokens: 28000
  tasks: 3
  commits: 3
plan_head_before: 490c38714b5cc41e0017b03f8c04642835b998eb
plan_head_after: 8eec96640bdd2ffa6f5b1a452f540ce101a88139
---

# Phase 4 Plan 04: Availability Screen Summary

Availability screen at `/availability`: Europe/Sofia date picker (today..+14), server-side zone/EV/accessible filters kept in URL query params, zone sections with view-only icon+text tiles, and loading/empty/error states with working retry.

## Commits
- 4825f01 Task 1 (tracer): models, API, office-date, ZoneSection, SpotTile
- 8f68dd0 Task 2: filter parse/serialise, ZonesApi, filter card
- 8eec966 Task 3: states and component specs

## Verification
- Full Karma suite: 110/110 pass. `npm run build` succeeds.
- Tracer gate: office-date and ZoneSection specs re-run green before expansion.

## Deviations from Plan
- Tasks 2 and 3 both edit `availability.component.ts`; the "typing never changes the date" spec checks readonly + keydown (a synthetic `input` event bypasses `readonly` and would hit the adapter parse path, which cannot happen in a real browser).
- No other deviations.

## Deferred / Notes
- Pre-existing build warning: initial bundle 503 kB vs 500 kB budget (was 503.04 kB before the lazy availability chunk was extended; not caused by this plan). Not fixed (out of scope).
- While a refetch is pending, previous zone content is replaced by the loading text (view state resets on switchMap) instead of staying visible; the UI-SPEC "previous content stays" nicety is not implemented.
- Manual checks M-1..M-3 are left for phase-end verification per plan.

## Known Stubs
None. `canWaitlist` is parsed but intentionally not rendered.

## Threat Flags
None. T-04-11 mitigated by parseFilters; T-04-12 by Angular interpolation only.

## Self-Check: PASSED
All created files exist; commits 4825f01, 8f68dd0, 8eec966 are in HEAD.

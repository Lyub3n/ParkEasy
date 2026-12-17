---
phase: 05-frontend-rezervatsii-i-admin-chast
plan: 02
subsystem: ui
tags: [angular, reservations, dialogs, availability, karma]
requires: ["05-01"]
provides:
  - "ReservationsApi (create, cancel, accept, decline, mine)"
  - "Reserve and cancel dialogs on availability tiles"
  - "actionsFor tile action logic"
affects: [05-03, 05-04]
key-files:
  created:
    - src/parkeasy-web/src/app/core/api/reservations.models.ts
    - src/parkeasy-web/src/app/core/api/reservations.api.ts
    - src/parkeasy-web/src/app/features/availability/reserve-dialog.component.ts
    - src/parkeasy-web/src/app/features/availability/cancel-dialog.component.ts
    - src/parkeasy-web/src/app/features/availability/spot-actions.ts
    - src/parkeasy-web/src/app/features/availability/spot-actions.spec.ts
    - src/parkeasy-web/src/app/features/availability/reserve-tracer.spec.ts
    - src/parkeasy-web/src/app/features/availability/reserve-flow.spec.ts
  modified:
    - src/parkeasy-web/src/app/features/availability/availability.component.ts
    - src/parkeasy-web/src/app/features/availability/zone-section.component.ts
    - src/parkeasy-web/src/app/features/availability/zone-section.component.spec.ts
decisions:
  - "Dialogs run the HTTP call themselves and take an onFailure callback; the page reloads availability and mine on every failure and on success (D-05)"
  - "Pending signal is set before subscribe and the POST/DELETE has no retry operator, so one click sequence sends one request (T-05-04)"
  - "The mine lookup is `GET /api/reservations/mine?from=D&to=D` driven by the same retry subject as availability; lookup errors yield an empty list and don't end the stream"
status: complete
commits: 3
plan_head_before: 384f93af9add06fa212a469cbb84af3ea9361c04
plan_head_after: d719d353a0d31659c148e64e438900b3efc2a45d
actuals:
  tokens: 9000
  tasks: 3
  commits: 3
---

# Phase 5 Plan 2: Reserve and cancel from tiles Summary

An employee can reserve a free spot and cancel a Confirmed reservation from the availability tiles. Every conflict shows a translated Bulgarian message in the dialog and refreshes the data.

## Tasks
1. **Tracer** (57bba3e): ReservationsApi and models, ReserveDialog, `reserve` output on ZoneSection, mine lookup on the page, and a spec proving one POST `{spotId, date}` followed by reloads of availability and mine.
2. **Tile actions** (99f949f): pure `actionsFor` / `reservationForSpot` with specs, CancelDialog, the "Вече имате резервация за тази дата" line, and reload on failure.
3. **Reservation screen specs** (d719d35): reserve, cancel, double click, and 409 spot_taken, user_already_reserved, spot_inactive and unknown code, 400 date_out_of_range, 410 offer_expired, 404, 500 and network error.

## Verification
- Karma: 144/144 passed (ChromeHeadless).
- `npm run build` exits 0.
- Not run: manual checks M-1 and M-2 (deferred to phase verification).

## Deviations from Plan

**1. [Rule 1 - Bug] Phase 4 ZoneSection spec asserted no buttons on a free tile**
- **Found during:** Task 1
- **Issue:** `zone-section.component.spec.ts` ("partially free zone…") expected `button` to be null, which contradicts D-02.
- **Fix:** Changed the assertion to expect the "Резервирай" button.
- **Commit:** 57bba3e

**2. [Scope] Mine lookup added in Task 1 instead of Task 2**
- The tracer needs "mine is re-requested", so the `mine` stream was built in Task 1. Task 2 added the logic that consumes it.

## Known Stubs
None. Offer actions for Pending/offered tiles are intentionally not rendered; plan 05-03 adds them.

## Deferred Issues
- `npm run build` warns that the initial bundle is 510.35 kB, over the 500 kB budget. I did not check whether the warning predates this plan; the lazy-loaded availability chunk should not affect the initial bundle.

## Threat Flags
None.

## Self-Check: PASSED
All created files exist; commits 57bba3e, 99f949f, d719d35 are on main.

---
phase: 05-frontend-rezervatsii-i-admin-chast
plan: 05
subsystem: ui
tags: [angular, admin, zones, spots, dialogs, karma]
requires: ["05-04"]
provides:
  - "Lazy /admin/zones route guarded by authGuard + adminGuard, 'Зони' nav link for Admin only"
  - "AdminZonesApi client (zones/spots CRUD and activate/deactivate)"
  - "Master-detail admin screen with zone/spot dialogs, confirm-deactivate dialog, 409 banner, inactive-zone semantics"
affects: [05-06]
key-files:
  created:
    - src/parkeasy-web/src/app/core/api/admin-zones.api.ts
    - src/parkeasy-web/src/app/features/admin-zones/admin-zones.component.ts
    - src/parkeasy-web/src/app/features/admin-zones/zone-dialog.component.ts
    - src/parkeasy-web/src/app/features/admin-zones/spot-dialog.component.ts
    - src/parkeasy-web/src/app/features/admin-zones/confirm-deactivate-dialog.component.ts
    - src/parkeasy-web/src/app/features/admin-zones/admin-zones.component.spec.ts
    - src/parkeasy-web/src/app/features/admin-zones/zone-spot-dialogs.spec.ts
    - src/parkeasy-web/src/app/features/admin-zones/admin-zones-route.spec.ts
  modified:
    - src/parkeasy-web/src/app/core/layout/shell.component.ts
    - src/parkeasy-web/src/app/app.routes.ts
decisions:
  - "Zones are always fetched with includeInactive=true; the 'Показвай неактивни' toggle filters client-side, so toggling costs no request"
  - "Dialogs call the API themselves; duplicate_name becomes a field error (setErrors duplicate) cleared on value change; the confirm dialog closes with 'conflict' on 409 has_future_reservations so the page shows the banner"
  - "Selected zone lives in ?zone=; unknown or hidden ids fall back to the first visible zone without rewriting the URL"
metrics:
  tasks: 3
status: complete
commits: 3
plan_head_before: 54802d34ab37960e451576970d71b99e95dd07f6
plan_head_after: 9dc6f351e7f1e19377171ae241cc0a647c1d40d2
actuals:
  tokens: 40000
  tasks: 3
  commits: 3
---

# Phase 5 Plan 5: Admin Zones and Spots Summary

Admin-only `/admin/zones` master-detail screen (zone list left, spot table right, zone in `?zone=`) with create/edit dialogs, confirmed deactivation, a red 409 banner and clear inactive-zone messaging.

## Tasks

| Task | Commit | Notes |
| ---- | ------ | ----- |
| 1 Tracer: route, nav link, list + spots | 7f6a1e1 | route spec: non-admin redirected, admin request carries includeInactive=true, nav link Admin-only |
| 2 Zone/spot dialogs | 300a62c | field-level duplicate_name, one request on double click, max lengths |
| 3 Activate/deactivate, 409 banner, inactive semantics | 9dc6f35 | full suite 217 green, production build ok |

## Deviations from Plan

None - plan executed as written. Minor notes: `zones.api.ts` was left untouched (`ZoneDto` is re-exported from `admin-zones.api.ts`), so the availability filter is unaffected. The route spec swaps the `availability` route for a stub so a redirected non-admin does not boot the real availability screen.

## Known Stubs

None.

## Deferred / Notes

- The production build reports an initial-bundle budget warning (549.83 kB vs 500 kB). The admin route is lazy and not part of the initial chunk. I did not investigate whether it predates this plan; it is not an error (build exit 0).
- Manual checks M-1/M-2 are deferred to phase verification (`human_verify_mode=end-of-phase`).

## Threat Flags

None. T-05-15..18 mitigated: adminGuard on the route and Admin-only nav link, client max lengths mirror the backend, Angular interpolation only, confirmation dialog on deactivation.

## Self-Check: PASSED

All created files exist; commits 7f6a1e1, 300a62c, 9dc6f35 are on main.

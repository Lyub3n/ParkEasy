---
phase: 05-frontend-rezervatsii-i-admin-chast
plan: 06
subsystem: ui
tags: [angular, admin, dashboard, chart, karma]
requires: ["05-05"]
provides:
  - "Lazy /admin/dashboard route guarded by authGuard + adminGuard, 'Дашборд' nav link for Admin only"
  - "DashboardApi client (summary, occupancy, top-users with from/to yyyy-MM-dd)"
  - "Pure calculation module (daily sum/sum occupancy, zone occupancy with capped bar, today occupancy, cancellation rate)"
  - "Period presets in ?period= (Europe/Sofia today), CSS chart with data table, zone bars, top users"
affects: []
key-files:
  created:
    - src/parkeasy-web/src/app/core/api/dashboard.models.ts
    - src/parkeasy-web/src/app/core/api/dashboard.api.ts
    - src/parkeasy-web/src/app/features/admin-dashboard/dashboard-period.ts
    - src/parkeasy-web/src/app/features/admin-dashboard/dashboard-calc.ts
    - src/parkeasy-web/src/app/features/admin-dashboard/occupancy-chart.component.ts
    - src/parkeasy-web/src/app/features/admin-dashboard/admin-dashboard.component.ts
    - src/parkeasy-web/src/app/features/admin-dashboard/dashboard-period.spec.ts
    - src/parkeasy-web/src/app/features/admin-dashboard/dashboard-calc.spec.ts
    - src/parkeasy-web/src/app/features/admin-dashboard/dashboard-tracer.spec.ts
    - src/parkeasy-web/src/app/features/admin-dashboard/admin-dashboard.component.spec.ts
  modified:
    - src/parkeasy-web/src/app/core/layout/shell.component.ts
    - src/parkeasy-web/src/app/app.routes.ts
decisions:
  - "Daily chart value is sum(confirmed)/sum(activeSpots) across zones, null (empty column, 'няма данни') when no active spots; no chart library added"
  - "Summary, occupancy and top-users each load, fail and retry independently via sectionState; 'Заетост днес' is derived from the occupancy rows for today"
  - "Zone bar is capped at 100% while the text shows the real value; above 80% is amber with the 'Висока заетост' chip"
metrics:
  tasks: 3
requirements-completed: [DASH-01, DASH-02, DASH-03, QA-05]
status: complete
commits: 3
plan_head_before: 0d014113b88b705e59b2888dbb49e42c53f7eb6f
plan_head_after: cacae53fe61c977b5e9709594ce339b7f92e1a36
actuals:
  tokens: 28000
  tasks: 3
  commits: 3
---

# Phase 5 Plan 6: Admin Dashboard Summary

Admin-only `/admin/dashboard` with period chips kept in `?period=`, KPI cards, a CSS daily-load chart with a screen-reader data table, per-zone occupancy bars and a top-users table, all backed by unit-tested pure calculations.

## Tasks

| Task | Commit | Notes |
| ---- | ------ | ----- |
| 1 Tracer: route, period, summary KPIs | 8b2d863 | non-admin redirected, default from/to sent, nav link Admin-only |
| 2 Calculations, chart, zones, top users | f3c4807 | sum/sum daily value, capped bars, >80% amber + text |
| 3 Component specs | cacae53 | per-section failure/retry, period switch refetch, empty state, 120% zone |

## Verification

- Full Karma suite: 240 SUCCESS
- `npm run build`: exit 0 (initial bundle budget warning 550 kB vs 500 kB; the dashboard is a lazy chunk and does not affect the initial bundle)
- `dotnet test ParkEasy.sln`: 129 passed

## Deviations from Plan

None - plan executed exactly as written. (Spec detail: chip clicks in tests target the inner `button.mdc-evolution-chip__action`.) Work was done directly on `main` as instructed by the orchestrator.

## Threat Flags

None. T-05-19..22 mitigated: adminGuard on route, admin-only link, period whitelist, Angular interpolation only.

## Known Stubs

None.

## Manual verification pending (end-of-phase)

M-1 (seeded data matches API, URL updates on period switch) and M-2 (360px readability, keyboard access to "Данни по дни").

## Self-Check: PASSED

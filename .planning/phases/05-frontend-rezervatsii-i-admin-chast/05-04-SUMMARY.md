---
phase: 05-frontend-rezervatsii-i-admin-chast
plan: 04
subsystem: ui
tags: [angular, my-reservations, pagination, navigation, badge, karma]
requires: ["05-01", "05-03"]
provides:
  - "Lazy authGuard-protected /my-reservations route with Оферти, Предстоящи, Чакам за място, История sections"
  - "status-labels (Bulgarian text + icon for reservation and waitlist statuses)"
  - "Shell navigation: data-driven NAV_LINKS (requiresAdmin flag), offer badge, mat-menu at <=600px"
affects: [05-05, 05-06]
key-files:
  created:
    - src/parkeasy-web/src/app/shared/status-labels.ts
    - src/parkeasy-web/src/app/shared/status-labels.spec.ts
    - src/parkeasy-web/src/app/features/my-reservations/my-reservations.component.ts
    - src/parkeasy-web/src/app/features/my-reservations/history-section.component.ts
    - src/parkeasy-web/src/app/features/my-reservations/upcoming-section.component.ts
    - src/parkeasy-web/src/app/features/my-reservations/waiting-section.component.ts
    - src/parkeasy-web/src/app/features/my-reservations/section-state.ts
    - src/parkeasy-web/src/app/features/my-reservations/my-reservations.component.spec.ts
    - src/parkeasy-web/src/app/features/my-reservations/history-section.component.spec.ts
    - src/parkeasy-web/src/app/core/layout/shell.component.spec.ts
  modified:
    - src/parkeasy-web/src/app/core/layout/shell.component.ts
    - src/parkeasy-web/src/app/app.routes.ts
decisions:
  - "Every section loads independently through sectionState() (errors caught in the inner pipe, previous data kept while reloading); the parent's refreshAll() bumps one tick signal and calls MyDataStore.refresh() after every accept/decline/cancel/leave, success or failure"
  - "Badge accessible name is put on the nav link (aria-label 'Моите резервации, N чакащи оферти') because matBadge content is aria-hidden"
metrics:
  tasks: 3
status: complete
commits: 3
plan_head_before: 394003d5674fe3d90ceecbe614d6294309db01ce
plan_head_after: c1d3cd1ff1b8a7ce9285e85bb2edbaf1f3a3ef56
actuals:
  tokens: 30000
  tasks: 3
  commits: 3
---

# Phase 5 Plan 4: My Reservations Summary

Lazy `/my-reservations` screen with four always-visible sections (offers, upcoming, waiting, paged history of 10 via `view=history`), each with its own loading/empty/error state, plus shell navigation with an offer-count badge and a mobile menu.

## Tasks

| Task | Commit | Notes |
| ---- | ------ | ----- |
| 1 Tracer: route + paged history + status labels | 6cb8960 | 7 specs green |
| 2 Offers/Upcoming/Waiting sections + shell nav | d5850d0 | shell spec 3 green |
| 3 Screen specs | c1d3cd1 | full suite 198/198, production build OK |

## Deviations from Plan

- **[Rule 3 - Blocking]** Task 2's ShellComponent badge: `matBadgeDescription` renders inside an aria-hidden node, so the `N чакащи оферти` text was moved to the link's `aria-label`.
- Executed directly on `main` as instructed by the orchestrator (no worktree/phase branch); the protected-branch guard was overridden by explicit user instruction.
- `MyDataStore.upcoming` is not populated by this screen; the Upcoming section keeps its own state (the store signal remains unused).
- Offer accept/decline logic is duplicated from AvailabilityComponent in MyReservationsComponent rather than extracted (small, avoids touching plan 03 files).

## Known Issues

- `ng build` warns that the initial bundle exceeds the 500 kB budget (543.99 kB); build exits 0. Not verified whether it pre-existed this plan.
- Manual checks M-1 (>10 rows paginator) and M-2 (360px nav) are left for phase verification.
- Requirement QA-05 is not marked complete (plans 05-05/05-06 share it); RES-06 and WAIT-08 are marked complete.

## Self-Check: PASSED

Files exist, commits 6cb8960, d5850d0, c1d3cd1 are on main; full Karma suite 198/198 and `npm run build` succeed. `dotnet test` was not re-run (no backend changes).

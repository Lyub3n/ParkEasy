---
phase: 05-frontend-rezervatsii-i-admin-chast
plan: 03
subsystem: ui
tags: [angular, waitlist, offers, polling, signals, karma]
requires: ["05-02"]
provides:
  - "WaitlistApi and models (join, mine, leave)"
  - "MyDataStore: waitlist/offers/upcoming signals, 30 s visibility-aware polling, clearing on logout and user change"
  - "Zone-header join/leave, offer banner with countdown, accept/decline, tile offer actions"
affects: [05-04]
key-files:
  created:
    - src/parkeasy-web/src/app/core/api/waitlist.models.ts
    - src/parkeasy-web/src/app/core/api/waitlist.api.ts
    - src/parkeasy-web/src/app/core/state/my-data.store.ts
    - src/parkeasy-web/src/app/core/state/my-data.store.spec.ts
    - src/parkeasy-web/src/app/shared/countdown.ts
    - src/parkeasy-web/src/app/shared/countdown.spec.ts
    - src/parkeasy-web/src/app/features/availability/waitlist-dialog.component.ts
    - src/parkeasy-web/src/app/features/availability/leave-waitlist-dialog.component.ts
    - src/parkeasy-web/src/app/features/availability/offer-banner.component.ts
    - src/parkeasy-web/src/app/features/availability/decline-offer-dialog.component.ts
    - src/parkeasy-web/src/app/features/availability/waitlist-tracer.spec.ts
    - src/parkeasy-web/src/app/features/availability/waitlist-offers.spec.ts
  modified:
    - src/parkeasy-web/src/app/features/availability/availability.component.ts
    - src/parkeasy-web/src/app/features/availability/zone-section.component.ts
    - src/parkeasy-web/src/app/features/availability/spot-actions.ts
    - src/parkeasy-web/src/app/features/availability/spot-actions.spec.ts
decisions:
  - "MyDataStore.refresh() is a no-op without a signed-in user; an effect on the user id bumps a generation counter, clears every signal, restarts polling and emits userChanged, and responses from an older generation are dropped (D-10)"
  - "Offer expiry: the offer list is replaced by each server answer, but an offer already shown survives (flagged expired) while the server still lists it; one reload per offer id via an expiredRequested set (D-08)"
  - "offersChanged/userChanged reload only spots and the date's reservation (separate reload$ subject), so they do not loop back into the store"
  - "Tests use jasmine.clock (the app is zoneless, so fakeAsync is unavailable) and a stubbed AuthService with a writable user signal"
metrics:
  tasks: 3
status: complete
commits: 3
plan_head_before: 31c1dea26248336ea465e6b9b1642c0269d67cdd
plan_head_after: a748c70ba2adf3207b3549d754772788463f5432
actuals:
  tokens: 21000
  tasks: 3
  commits: 3
---

# Phase 5 Plan 3: Waitlist and offers Summary

An employee can join the waitlist from a full zone, see "Чакате" / "Имате оферта", leave the list, and accept or decline an offer from a yellow banner with a live countdown. A polling store refreshes offers every 30 s and wipes all data on logout or user change.

## Tasks
1. **Tracer** (1ead7fe): WaitlistApi, join/leave dialogs, zone-header chips and buttons, one-POST tracer spec.
2. **Offers** (75a47dd): MyDataStore with polling, generation guard and clearing; countdown helper; OfferBanner; DeclineOfferDialog; accept/decline on banner and own Pending tile; offered tiles stay empty.
3. **Specs** (a748c70): 19 screen specs (join flags, 409/400 codes, leave, double click, accept errors, expiry, user change, poll-triggered reload).

## Verification
- Karma: 177/177 passed (ChromeHeadless); `npm run build` exits 0.
- Initial bundle warning (510.66 kB vs 500 kB budget) is the same one 05-02 reported; the new code lives in the lazy availability chunk.
- Not run: manual checks M-1 and M-2 (deferred to phase verification, per human_verify_mode=end-of-phase).

## Deviations from Plan

**1. [Rule 1 - Bug] Plan 05-02 spec asserted no actions for mine+Pending / offered**
- **Found during:** Task 2
- **Issue:** `spot-actions.spec.ts` said "none here (plan 03)" for mine+Pending.
- **Fix:** Updated to expect `['acceptOffer','declineOffer']` for mine+Pending and `[]` for offered (D-04).
- **Commit:** 75a47dd

**2. [Scope] fakeAsync replaced by jasmine.clock**
- The project has no zone.js, so `fakeAsync` is unavailable; the plan's "fakeAsync" expiry tests use `jasmine.clock()` with `mockDate`.

**3. [Scope] Waitlist loads only when signed in**
- Task 1's tracer spec needed an authenticated stub once `refresh()` was gated on the session (T-05-08).

## Auth Gates
None.

## Known Stubs
`MyDataStore.upcoming` is cleared on logout but not loaded here; plan 05-04 fills it. Intentional.

## Deferred Issues
- Requirements WAIT-08 and QA-05 are not marked complete: sibling plans (05-04, 05-05/06) still list them.

## Threat Flags
None.

## Self-Check: PASSED
All created files exist; commits 1ead7fe, 75a47dd, a748c70 are on main.

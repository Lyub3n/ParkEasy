---
phase: 04-frontend-skelet-i-osnovni-ekrani
verified: 2026-12-17T00:15:00Z
status: human_needed
score: 4/4 must-haves verified
covered_files:
  - ".planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-01-PLAN.md"
  - ".planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-01-SUMMARY.md"
  - ".planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-02-PLAN.md"
  - ".planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-02-SUMMARY.md"
  - ".planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-03-PLAN.md"
  - ".planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-03-SUMMARY.md"
  - ".planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-04-PLAN.md"
  - ".planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-04-SUMMARY.md"
  - "src/parkeasy-web/src/app/app.routes.ts"
  - "src/parkeasy-web/src/app/core/auth/auth.interceptor.ts"
  - "src/parkeasy-web/src/app/core/auth/auth.service.ts"
  - "src/parkeasy-web/src/app/features/availability/availability.component.ts"
covered_digest: "v4:sha256:f04f214279b0f26dc1dfdead6c5b5314d3989227e1c9a6e09da46c77c4ab5c5c"
behavior_unverified: 0
overrides_applied: 0
human_verification:
  - test: "Register/login in a real browser against the running backend (docker compose + API on :5080, `ng serve`), then press F5 on /availability"
    expected: "Session is restored via the httpOnly refresh cookie through the dev proxy, with no redirect to /login. After the cookie is cleared, F5 leads to /login?returnUrl=..."
    why_human: "Unit tests mock HttpClient; the real cookie/proxy/CORS round trip is not exercised by any automated test."
  - test: "Open /availability, pick dates with the datepicker (today..+14, Monday-first), switch zone, toggle EV/accessible chips, resize to mobile width"
    expected: "Zones and spots render per UI-SPEC, the URL query params update, the empty-filter state and clear button work, and the layout is acceptable."
    why_human: "Visual appearance, layout and datepicker UX cannot be verified by grep or unit tests."
---

# Phase 4: Frontend — скелет и основни екрани Verification Report

**Phase Goal:** Потребителят може да влезе в Angular приложението и да разглежда наличните места
**Verified:** 2026-12-17
**Status:** human_needed
**Re-verification:** No — initial verification

## Observable Truths

| # | Truth (ROADMAP SC) | Status | Evidence |
|---|---|---|---|
| 1 | Register/login via forms; session restored on reload (in-memory access token, refresh cookie) | ✓ VERIFIED | `AuthService` keeps the token and user in signals only (no web storage outside spec assertions). `provideAppInitializer(restoreSession)` in `app.config.ts` posts `/api/auth/refresh`. `login.component.ts` and `register.component.ts` exist with specs (`auth-forms.spec.ts`, `register.component.spec.ts`). The routes `/login` and `/register` are behind `guestGuard`. The real cookie round trip is a human item. |
| 2 | Protected routes redirect guests to login; interceptor attaches the token and refreshes on 401 | ✓ VERIFIED | `/availability` has `canActivate: [authGuard]`, which redirects to `/login?returnUrl`. The interceptor attaches `Bearer ${token}` only for `/api/` URLs. On 401 it makes a single-flight refresh (shareReplay), retries once (RETRIED token), skips auth endpoints, and sends the user to `/login?reason=expired` after a refresh 401. `auth.guards.spec.ts` and `auth.interceptor.spec.ts` pass. |
| 3 | Employee picks a date (today..+14) and sees free spots by zone | ✓ VERIFIED | `AvailabilityComponent` has a datepicker with min=today and max=`maxDate`. `parseFilters` clamps the URL date to the range. It calls `GET /api/availability?date=`, and `visibleZones` feeds `app-zone-section`. The backend `availability` endpoint exists. Component and filter specs pass. |
| 4 | Employee filters by zone and by EV/accessibility | ✓ VERIFIED | The zone `mat-select` and the EV/accessible chips write the query params. These map to the `zoneId`, `hasEvCharger` and `isAccessible` API params. Empty zones are hidden while a filter is active, and there is an empty state with a clear button. `availability-filters.spec.ts` passes. |

**Score:** 4/4 truths verified. Items that need a real browser are listed under Human Verification.

## Requirements Coverage

| Requirement | Status | Evidence |
|---|---|---|
| RES-01 (view free spots by date and zone) | ✓ SATISFIED | Truth 3, plus `availability.api.ts` and the zone sections |
| RES-02 (filter spots by EV/accessibility) | ✓ SATISFIED | Truth 4 |

No orphaned requirements were found.

## Automated Checks (run by the verifier)

| Check | Result |
|---|---|
| `dotnet test ParkEasy.sln` | 127 passed, 0 failed |
| `ng test --watch=false --browsers=ChromeHeadless` | 110/110 SUCCESS |
| `ng build` | Succeeds; one warning: initial bundle 503 kB vs 500 kB budget |

## Anti-Patterns

| File | Pattern | Severity |
|---|---|---|
| `auth.interceptor.spec.ts` | Spec "401 from auth endpoints does not trigger refresh" has no expectations (Jasmine WARN), so it is a weak test | ⚠️ Warning |
| `angular.json` | Initial bundle exceeds the 500 kB budget by 3 kB | ℹ️ Info |
| `Microsoft.Bcl.Cryptography` 10.0.2 | NU1903 high-severity advisory warning in the backend | ℹ️ Info (a pre-existing dependency issue) |

No TBD/FIXME/XXX markers or web-storage use were found in the phase's source files. Storage references appear only in specs, as assertions that nothing is stored.

## Human Verification Required

1. **Session restore on a real stack.** Register or log in, then reload `/availability`. Expected: the session is restored through the refresh cookie and the dev proxy. After the cookie is cleared, a reload goes to `/login`.
2. **Availability UX.** Use the datepicker, zone select and chips, then resize to mobile. Expected: matches UI-SPEC and the URL params update. Layout and datepicker feel cannot be checked automatically.

## Gaps Summary

No blocking gaps. All four roadmap success criteria are implemented, wired and covered by passing tests. The status is `human_needed` only because the real-browser cookie/proxy flow and the visual UX are not covered by automated checks.

Not verified: the plan 04-01 backend change (canWaitlist / 409 `no_matching_spots`) was not traced separately. The 127 backend tests pass and `no_matching_spots` exists in `ApiErrors.cs`. It is outside the roadmap SCs for RES-01/02.

---

_Verified: 2026-12-17_
_Verifier: gsd-verifier_

---
status: complete
date: 2026-12-17
---

# Quick task: hide Reserve after a permanent reserve failure

**Task:** In the "Резервиране на място" dialog, when the spot is already reserved, remove the Резервирай button so only Назад remains.

**Decision (--discuss):** hide Резервирай only for permanent errors (`spot_taken`, `user_already_reserved`, `spot_inactive`, `date_out_of_range`, `no_matching_spots`, `not_found`); transient failures (network/5xx/429/unknown) keep it so the user can retry.

**Changes:** `reserve-dialog.component.ts` (`canRetry` signal + `PERMANENT_ERRORS`), `reserve-flow.spec.ts` (failure table now asserts Reserve visibility per case).

**Verification:** `npm --prefix src/parkeasy-web test -- --watch=false --browsers=ChromeHeadless` — 249/249 passed.

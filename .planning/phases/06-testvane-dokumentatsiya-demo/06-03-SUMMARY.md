---
phase: 06-testvane-dokumentatsiya-demo
plan: 03
subsystem: docs
tags: [readme, e2e-checklist, demo]
requires: [06-01, 06-02]
provides: [Bulgarian README, blank manual E2E checklist]
affects: [README.md, docs/e2e-checklist.md]
key-files:
  created: [docs/e2e-checklist.md]
  modified: [README.md]
decisions: []
status: partial
actuals:
  tokens: 9000
  tasks: 3
  commits: 2
plan_head_before: 3434bca
plan_head_after: 28eec3d
---

# Phase 6 Plan 03: README and E2E checklist Summary

Bulgarian README (quick start, ports, seeds, tests, troubleshooting, fresh-DB warning, Copilot placeholder, 15-20 min demo scenario) and a blank manual E2E checklist. **Status: Tasks 1-3 done; Task 4 (human checkpoint) is pending the user.**

## Task 4 pending (user)

The user must run the demo on a fresh database following the README, fill Result/Date and Tester in `docs/e2e-checklist.md`, and paste their own text into the `COPILOT-NOTE-PLACEHOLDER` block. The agent marked no checklist cells.

## Commits

- a28f576 docs(06-03): Bulgarian README quick start path (Task 1)
- 28eec3d docs(06-03): complete README sections, demo scenario and blank E2E checklist (Task 2)
- Task 3 changed no files (all checks passed), so it has no commit.

## Verification (direct commands, no scripts added)

- Clean clone from a fresh GUID temp folder, after Task 1 commit: `dotnet build` OK (0 warnings, 0 errors), `dotnet test` 141/141 passed, `npm ci` OK, `npm run build` OK.
- Task 2 gate: all required literals present; no `Seed__`, `Jwt__`, `proposal-copilot` or "Edge"; 8 checklist rows with blank Result/Date.
- Task 3: secret-like/private-key scan, wrong-key grep and relative link check clean on README.md, docs/e2e-checklist.md, .env.example; clean-clone replay after Task 2 commit passed (build, 141 tests, npm ci, npm build).
- Limit: no live start; no user-secrets command and no API run from the clone; no docker compose down -v.

## Deviations from Plan

None in substance. A running ParkEasy.Api process (PID 44196, not started by me) exists; it was not touched and did not lock the clone's build output. A stray temp file I created was removed before any commit.

## Known Stubs

The Copilot note is an intentional placeholder (D-18), resolved by the user in Task 4.

## Self-Check: PASSED

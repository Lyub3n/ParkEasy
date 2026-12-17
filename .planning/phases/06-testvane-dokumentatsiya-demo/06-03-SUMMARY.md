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
status: complete
actuals:
  tokens: 9000
  tasks: 4
  commits: 5
plan_head_before: 3434bca
plan_head_after: dc08b63
---

# Phase 6 Plan 03: README and E2E checklist Summary

Bulgarian README (quick start from the repo root, ports, seeds, tests, troubleshooting, fresh-DB warning, Copilot note, 15-20 min demo scenario) and the manual E2E checklist, completed by the user. **Status: all 4 tasks done.**

## Task 4 (user) — done

The user ran the demo on a fresh database following the README, filled Result/Date/Tester in `docs/e2e-checklist.md` (all 8 steps: Мина, 17.12.2026) and replaced the Copilot placeholder with their own text. The agent did not edit those cells or text.

## Commits

- a28f576 docs(06-03): Bulgarian README quick start path (Task 1)
- 28eec3d docs(06-03): complete README sections, demo scenario and blank E2E checklist (Task 2)
- 49e547b docs(06-03): README runnable from repo root; waitlist source for Expired/Declined demo rows
- dc08b63 docs(06-03): user-completed E2E checklist, Copilot note and README wording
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

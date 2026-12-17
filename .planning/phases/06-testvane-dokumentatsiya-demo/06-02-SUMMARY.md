---
phase: 06-testvane-dokumentatsiya-demo
plan: 02
status: complete
requirements: [QA-04]
---

# 06-02 Summary — clear NU1903 and bundle budget warning

## Baseline (Task 1)
- `dotnet build ParkEasy.sln --no-incremental`: exit 0, NU1903 reported for ParkEasy.Api and ParkEasy.Tests (Microsoft.Bcl.Cryptography 10.0.2, GHSA-jhxf-6qff-p2jg; transitive).
- `npm run build`: exit 0, warning "bundle initial exceeded maximum budget" — 550.06 kB vs 500 kB.
- Patched version per advisory: first patched 10.x = 10.0.16.

## Changes
- Task 2: user approved the pin (owner/version check) — checkpoint answered.
- Task 3: `src/ParkEasy.Api/ParkEasy.Api.csproj` — explicit `PackageReference Microsoft.Bcl.Cryptography 10.0.16` (also clears NU1903 for the test project, which references the API). No NoWarn.
- `src/parkeasy-web/angular.json` — initial `maximumWarning` 500kB -> 600kB; `maximumError` 1MB unchanged. Rationale: all routes are already lazy (`loadComponent`); the 550 kB initial bundle is the Angular + Material runtime, so no cheap size win exists.

## Verification (direct commands)
| Command | Exit | Result |
|---|---|---|
| dotnet build ParkEasy.sln --no-incremental | 0 | NU1903 count 0 |
| npm --prefix src/parkeasy-web run build | 0 | budget warning count 0 |
| dotnet test ParkEasy.sln | 0 | 141 passed |
| npm --prefix src/parkeasy-web test -- --watch=false --browsers=ChromeHeadless | 0 | 249 passed |

Note: builds/tests used `--artifacts-path C:\tmp\pe-artifacts` because a running ParkEasy.Api process locked the default output.

---
phase: 06-testvane-dokumentatsiya-demo
verified: 2026-12-17
status: passed
requirements: [QA-04]
---

# Phase 6 Verification

**Goal:** Продуктът е проверен от край до край, документиран и готов за демонстрация.

| # | Success criterion | Evidence | Result |
|---|-------------------|----------|--------|
| 1 | E2E сценарий (регистрация → резервация → отказ → оферта → админ дашборд) минава без грешки | `docs/e2e-checklist.md`: 8/8 стъпки „Мина“, 17.12.2026, попълнено от потребителя (Tester: Lyubomir Velchev) | PASS |
| 2 | README: старт (docker-compose, backend, frontend), бележка за Copilot, демо сценарий | README.md: quick start от корена на репото, тайни, демо данни, тестове, проблеми, сценарий 15-20 мин; бележката за Copilot е написана от потребителя | PASS |
| 3 | Демото се изпълнява по README върху свежа база | Потребителят е изпълнил сценария върху свежа база (чеклист) ; DemoDataSeeder тестове (12) зелени | PASS |

## Automated checks
- `dotnet build ParkEasy.sln`: 0 NU1903 (Microsoft.Bcl.Cryptography pinned 10.0.16).
- `npm --prefix src/parkeasy-web run build`: no budget warning (initial warning raised to 600kB, error 1MB unchanged).
- `dotnet test`: 141/141 passed; `npm test` (headless): 249/249 passed.
- Clean-clone check (06-03): build, test, `npm ci`, `npm run build` OK.

## Requirements
- QA-04: satisfied (README, Copilot note, demo scenario, E2E checklist).

## Notes
- Mid-run adjustments after review: README commands made runnable from repo root; Expired/Declined demo reservations use the Waitlist source (asserted in tests).

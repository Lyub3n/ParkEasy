# Phase 6: Тестване, документация, демо - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Verify the product end to end, document it (README, QA-04) and make it demoable on a fresh database. No new features, no email reminders, no deployment, no Playwright/E2E-01.

</domain>

<decisions>
## Implementation Decisions

### E2E verification
- **D-01:** Documented manual checklist, no Playwright (E2E-01 stays out of scope).
- **D-02:** Flow: register -> reserve -> conflict -> join waitlist -> cancel -> offer -> accept -> admin dashboard.
- **D-03:** Record real results and the date. The user runs the checklist; never mark a step as passed on the user's behalf.

### Demo data
- **D-04:** Extend the Development-only seeder, off by default behind a config flag (e.g. `Seed:Demo:Enabled`), idempotent.
- **D-05:** About 8 fictional employees (@example.com); past reservations for the last 30 days with mixed statuses plus some for the coming days so the dashboard has data. Dates relative to the office today.
- **D-06:** Respect the unique indexes and the one-reservation-per-day rule.
- **D-07:** Shared demo password only from user-secrets; if missing, skip seeding with a log message.
- **D-08:** Keep one zone free so the live demo flow works.
- **D-09:** Cover the demo seeder with tests.
- **D-10:** For the demo, shorten offers with the `Waitlist__OfferTtl` environment variable; the 2h default stays.

### README (Bulgarian, PowerShell commands)
- **D-11:** Sections: what it is, stack and short architecture with links to `docs/`, prerequisites, start from a clean clone, ports, first admin, demo data, tests, troubleshooting, Copilot note (placeholder only, D-18), 15-20 min demo scenario (two employees in separate browser sessions + admin).

### Fresh database
- **D-12:** Documented steps only, no reset script. Warn clearly that `docker compose down -v` deletes all ParkEasy data.
- **D-13:** Never touch the other container `postgres-db` or port 5432; ParkEasy stays on 5433.
- **D-14:** Secrets only in `.env` and user-secrets; README uses placeholders.
- **D-15:** Verify the README against a clean clone in a separate folder (build/test/npm only, see D-20); the database reset is left to the user.

### Warnings
- **D-16:** Resolve NU1903 if a compatible patched version exists.
- **D-17:** Resolve the frontend bundle budget warning.

### Revision decisions (user review, locked)
- **D-18:** Copilot note in README: do NOT use or reference `docs/proposal-copilot.md`. Leave a clearly marked placeholder block (e.g. `<!-- ПОСТАВЕТЕ СОБСТВЕНИЯ ТЕКСТ ЗА COPILOT -->` plus a visible "TODO: текст за Copilot — попълва се от автора" line); the user pastes their own text. The agent writes no Copilot prose.
- **D-19:** Config key syntax: user-secrets and appsettings use colons (`Seed:Demo:Enabled`, `Seed:Demo:Password`, `Jwt:Key`). Double underscores are valid only for environment variables (e.g. `Waitlist__OfferTtl`). Never document `Seed__Demo__*` for user-secrets.
- **D-20:** The clean clone shares `UserSecretsId` with the user's project. Plans NEVER run `dotnet user-secrets set/remove/clear` and never run the API from the clone, and never print secret values. Key names come from the code, not from the user's secrets. Clone check = `dotnet build`, `dotnet test`, `npm ci`, `npm run build` only.
- **D-21:** README start steps include `Jwt:Key`: minimum 32 bytes (UTF-8), from `JwtOptions.Validate()`, with a PowerShell command that generates a random value.
- **D-22:** `ApiFactory` (tests) explicitly sets `Seed:Demo:Enabled=false` and an empty `Seed:Demo:Password` by default so tests never depend on the user's user-secrets; only the demo seeder tests override them.
- **D-23:** Demo seeder seeds reservations only if the Reservations table is empty; otherwise it skips and logs why. A unique violation is never reported as success. A test with a pre-existing reservation is required.
- **D-24:** Demo scenario (Zone C = C1 EV + C2 accessible): employee 1 reserves C1; employee 2 turns on the EV filter, sees Zone C full and joins the waitlist; scenario also covers registration, cancel, offer, accept and the admin dashboard, using exact UI labels verified against the frontend.
- **D-25:** No scripts are added to the repository (no verify-*.ps1 or similar). Checks run as direct commands; results are recorded in the SUMMARY.
- **D-26:** The Edge refresh-cookie check passed in Phase 5 UAT; no "re-check in Edge" notes in plans or README.

### the agent's Discretion
- Exact checklist format, README wording, seed data details within the constraints above.

</decisions>

<canonical_refs>
## Canonical References

- `.planning/ROADMAP.md` (Phase 6), `.planning/REQUIREMENTS.md` (QA-04), `.planning/STATE.md`
- `docs/` (assignment.md, spec.md, design), `docker-compose.yml`, `.env.example`
- Existing seeder in `src/ParkEasy.Api`; tests in `tests/ParkEasy.Tests/AdminAndSeedTests.cs`

</canonical_refs>

<deferred>
## Deferred Ideas

- Playwright E2E (E2E-01), email reminders, deployment/non-Development seeding.

</deferred>

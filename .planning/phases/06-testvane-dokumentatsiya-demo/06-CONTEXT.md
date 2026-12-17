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
- **D-11:** Sections: what it is, stack and short architecture with links to `docs/`, prerequisites, start from a clean clone, ports, first admin, demo data, tests, troubleshooting, Copilot note, 15-20 min demo scenario (two employees in separate browser sessions + admin).

### Fresh database
- **D-12:** Documented steps only, no reset script. Warn clearly that `docker compose down -v` deletes all ParkEasy data.
- **D-13:** Never touch the other container `postgres-db` or port 5432; ParkEasy stays on 5433.
- **D-14:** Secrets only in `.env` and user-secrets; README uses placeholders.
- **D-15:** Verify the README against a clean clone in a separate folder; the database reset is left to the user.

### Warnings
- **D-16:** Resolve NU1903 if a compatible patched version exists.
- **D-17:** Resolve the frontend bundle budget warning.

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

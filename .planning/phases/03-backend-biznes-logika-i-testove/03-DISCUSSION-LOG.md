# Phase 3: Backend — бизнес логика и тестове - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-12-17
**Phase:** 3-Backend — бизнес логика и тестове
**Areas discussed:** Структура на кода, Дашборд, Деактивиране/редакция, Време, Seed и ред на работа, Грешки и статуси

---

## All areas (single batch)

The user selected all six areas and answered with a complete decision set (free text) instead of picking from options.

**User's choice:** Controllers + feature folders + shared `WaitlistOfferService`; added `ProcessWaitingAsync`, deadlock retry (3x), worker toggle; deactivation semantics with FOR SHARE/FOR UPDATE; Europe/Sofia with `TimeProvider`; grouped availability; dashboard definitions (92 days, top 10, paging 20/100); error code catalog (404 for foreign resources); Development demo seed (3 zones, one with 2 spots); remove admin ping; four plans/commits; extra concurrency tests.
**Notes:** User also asked to update `docs/spec.md` with the waitlist additions (D-07).

---

## the agent's Discretion

Config key names, DTO shapes, deadlock-retry mechanism.

## Deferred Ideas

Email reminder worker (bonus).

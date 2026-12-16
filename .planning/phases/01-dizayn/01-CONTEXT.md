# Phase 1: Дизайн - Context

**Gathered:** 2026-12-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Ясен дизайн на системата и работещ празен скелет: ER диаграма, списък с API endpoint-и, скици на екраните, скелет на backend + Angular и PostgreSQL в docker-compose. Без entities, миграции и JWT (те са Фаза 2).

</domain>

<decisions>
## Implementation Decisions

### Дизайн артефакти
- **D-01:** ER диаграмата е Mermaid в `docs/design/er-diagram.md`.
- **D-02:** Списъкът с API endpoint-и е в `docs/design/api-endpoints.md`.
- **D-03 [informational]:** Скиците са HTML в `docs/design/sketches/`; потребителят ги прави отделно с `/gsd-sketch` преди планирането — НЕ са задача за изпълнение в плановете.
- **D-04:** Обхват на скиците (без дребни детайли): логин/регистрация; свободни места с филтри и чакащ списък; моите резервации с оферта; админ зони и места; админ дашборд.

### Скелет на проектите
- **D-05:** Структура: `ParkEasy.sln`, `src/ParkEasy.Api` (net10.0, controllers, Swagger, `GET /health`), `tests/ParkEasy.Tests` (xUnit), `src/parkeasy-web` (Angular standalone, SCSS, Angular Material с готова тема).
- **D-06:** Nullable е включен; без допълнителни analyzers.
- **D-07:** Папките в backend са по функционалности, както в `docs/spec.md`.
- **D-08:** Без entities, миграции и JWT във Фаза 1.

### Dev среда
- **D-09:** `docker-compose.yml` съдържа само PostgreSQL, host порт 5433 (в контейнера 5432; `5433:5432`), именуван volume. Причина: host порт 5432 е зает от друг проект (контейнер `postgres-db`).
- **D-10:** Паролата е в `.env` (извън Git); в Git е само `.env.example`.
- **D-11:** Connection string на API-то е в user-secrets.
- **D-12:** Angular ползва dev proxy към API-то, без CORS.
- **D-13:** `GET /health` проверява и връзката с базата.

### Commit-и
- **D-14:** Отделни commit-и за: ER диаграма, endpoint-и, backend, frontend, docker.

### the agent's Discretion
- Конкретни имена на Angular тема/цветове, версия на PostgreSQL образа, ред на папките извън описаното в spec.md.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Спецификация и задание
- `docs/spec.md` — архитектура (структура на папки, ~ред 66 docker-compose), модел на данни, endpoint-и, план по етапи (~ред 309)
- `docs/assignment.md` — задание; етап "Дизайн" (~ред 85)
- `docs/proposal-copilot.md` — предложение/контекст за Copilot
- `.planning/REQUIREMENTS.md` — DES-01, DES-02
- `.planning/ROADMAP.md` — Phase 1 цели и критерии за успех

</canonical_refs>

<code_context>
## Existing Code Insights

Greenfield: в репото има само `docs/`, `.planning/`, `.github/`, `README.md`, `AGENTS.md`. Няма код за преизползване.

</code_context>

<specifics>
## Specific Ideas

No specific requirements — open to standard approaches

</specifics>

<deferred>
## Deferred Ideas

None — discussion stayed within phase scope

</deferred>

---

*Phase: 1-Дизайн*
*Context gathered: 2026-12-16*

# Phase 2: Backend — данни и аутентикация - Context

**Gathered:** 2026-12-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Потребителите сигурно се регистрират, влизат и достъпват ресурси според ролята си. Във фаза 2 се прави само auth логиката (register/login/refresh/logout, роли, seed на Admin) върху пълната схема на базата. Без зони, резервации и опашка (те са Фаза 3).

</domain>

<decisions>
## Implementation Decisions

Следва `docs/spec.md` и `docs/design/`; тук са само допълнителните решения.

### Парола и потребители
- **D-01:** Парола: минимум 8 символа, без други правила.
- **D-02:** Имейлът се записва с trim и малки букви.
- **D-03:** Дублиран имейл → 409 с code `email_taken`, гарантирано и от unique индекса (race-safe).
- **D-04:** Без lockout. Rate limiting по IP на login и register; лимитът е настройка в конфигурацията, за да не пречи на тестовете.

### Миграции и seed
- **D-05:** Всички 6 entities, индекси (вкл. двата partial unique) и CHECK ограничения от ER диаграмата са в първата миграция. Във фаза 2 няма логика за зони, резервации и опашка.
- **D-06:** EF Core 10. Миграциите се прилагат автоматично само в Development.
- **D-07:** Засява се само първият Admin, ако още няма такъв. Имейлът и паролата му са в user-secrets.
- **D-08:** Демо зони и места се добавят във Фаза 3, само в Development.

### Грешки и валидации
- **D-09:** DataAnnotations, без FluentValidation.
- **D-10:** Всички грешки са ProblemDetails с поле `code`. Невалидни данни → 400.
- **D-11:** Грешен вход → 401 `invalid_credentials` с едно и също съобщение, без да се издава дали имейлът съществува.

### Токени и cookie
- **D-12:** Access 15 мин, refresh 7 дни, clock skew 30 сек (настройки в `Jwt:*`).
- **D-13:** JWT: HMAC-SHA256, ключ от user-secrets, минимум 32 байта. При липсващ или къс ключ приложението спира с ясно съобщение. Claims: `sub`, `email`, `role`.
- **D-14:** Cookie-то винаги е `Secure; HttpOnly; SameSite=Strict; Path=/api/auth`, включително в dev. Задължителна проверка, че работи на `http://localhost` в Chrome и Edge.
- **D-15:** `logout` работи само с refresh cookie, без валиден access токен. В `docs/spec.md` и `docs/design/api-endpoints.md` е записан като `auth` → да се обнови на „анонимен, чете refresh cookie“. Обновяването на двата документа е задача в плановете.

### Авторизация и Swagger
- **D-16:** Роли с `[Authorize(Roles = "Admin")]`. Swagger с Bearer схема за access токена.
- **D-17:** `GET /api/admin/ping` само за проверка на 401/403; маха се във Фаза 3.

### Тестове
- **D-18:** Testcontainers PostgreSQL. Покритие: регистрация, дублиран имейл, грешна парола, ротация, повторна употреба на отменен токен, logout, 401 и 403 за admin, миграция върху празна база, наличие на двата partial unique индекса.

### Commit-и и процеси
- **D-19 [informational]:** Отделни commit-и: (1) entities и миграция, (2) auth, (3) роли и seed, (4) тестове.
- **D-20 [informational]:** Ако проверка пуска API-то, накрая се спира цялото дърво от процеси и се потвърждава, че порт 5080 е свободен. Не се спират процеси, които не са пуснати от агента.

### the agent's Discretion
- Механизъм за rate limiting (вграденият ASP.NET `RateLimiter` е предпочитан), имена на конфигурационните ключове, структура на папките в рамките на `docs/spec.md`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Спецификация и дизайн
- `docs/spec.md` — аутентикация (~ред 78–85), модел на данни (~ред 91+), endpoint-и (~ред 251), настройки (~ред 301), тестове (~ред 329)
- `docs/design/er-diagram.md` — 6 entities, индекси, CHECK, delete behavior
- `docs/design/api-endpoints.md` — auth endpoint-и и бележки (ред 17–20, 77–97); да се обнови за logout
- `docs/assignment.md` — задание; етап „Backend — данни и аутентикация“ (~ред 86)

### Планиране
- `.planning/REQUIREMENTS.md` — AUTH-01..05, QA-03
- `.planning/ROADMAP.md` — Phase 2 цели и критерии за успех
- `.planning/phases/01-dizayn/01-CONTEXT.md` — решения от Фаза 1 (структура, порт 5433, user-secrets за connection string, .env)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/ParkEasy.Api` — скелет (.NET 10, Swagger, `GET /health` с проверка на DB), Npgsql.EntityFrameworkCore.PostgreSQL 10.0.4.
- `tests/ParkEasy.Tests` — xUnit проект.

### Established Patterns
- Папки по функционалности (spec.md); connection string в user-secrets; PostgreSQL на host порт 5433; API на порт 5080.

### Integration Points
- `Program.cs` (DI, JWT, Swagger, middleware); Angular dev proxy към API-то (Фаза 4 ще ползва cookie/refresh).

</code_context>

<specifics>
## Specific Ideas

Cookie с `Secure` трябва да работи на `http://localhost` (Chrome и Edge го третират като secure context) — да се провери ръчно.

</specifics>

<deferred>
## Deferred Ideas

- Демо зони/места seed — Фаза 3 (само Development).
- Премахване на `GET /api/admin/ping` — Фаза 3.

</deferred>

---

*Phase: 2-Backend — данни и аутентикация*
*Context gathered: 2026-12-16*

# Phase 3: Backend — бизнес логика и тестове - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Зоните, резервациите и чакащият списък работят коректно и конкурентно-безопасно, доказано с тестове. Фазата включва всички останали API endpoint-и от `docs/spec.md` §5 (зони/места, наличност, резервации, чакащ списък, админ дашборд). Фази 4 и 5 са само frontend.

</domain>

<decisions>
## Implementation Decisions

Основа са `docs/spec.md` §3–5 и §7 и решенията от Фаза 2 (ProblemDetails с `code`, DataAnnotations, Testcontainers); тук са само допълнителните решения.

### Структура на кода
- **D-01:** Контролери, както във Фаза 2; папки по функционалност.
- **D-02:** `OfferFreedSpot` е в един общ `WaitlistOfferService`, ползван от отказ, decline, изтичане и `ProcessWaitingAsync`.

### Чакащ списък — допълнения към spec.md
- **D-03:** `ProcessWaitingAsync(zone, date)`: за зона и дата с `Waiting` записи и подходящо свободно място пуска `OfferFreedSpot`. Вика се от worker-а на ~30 сек и след добавяне, активиране или редакция на място. Покрива записване, паралелно с отказ, и потребител, прескочен заради `Pending`, който после я е отказал.
- **D-04:** При deadlock (PostgreSQL `40P01`) цялата операция се повтаря до 3 пъти.
- **D-05:** `DELETE` на `Pending` резервация или на `Offered` запис е същото като `decline`.
- **D-06:** `OfferExpiryWorker` се изключва с настройка; в тестовете методите (`ProcessExpiredAsync`, `ProcessWaitingAsync`) се викат директно.
- **D-07:** `docs/spec.md` се допълва с D-03..D-06 (нова подсекция 4.7 в §4).

### Деактивиране и редакция на зони/места
- **D-08:** „Бъдещи активни“ са `Pending`/`Confirmed` с дата >= днес → 409 `has_future_reservations`. При успешно деактивиране `Waiting` записите за зоната стават `Cancelled`.
- **D-09:** Деактивирана зона не променя `IsActive` на местата; за резервация трябва и двете да са активни. Редакция на EV/достъпност е позволена винаги.
- **D-10:** Резервирането заключва реда на мястото и зоната с `FOR SHARE`, а деактивирането — с `FOR UPDATE`, за да не се разминат.

### Време
- **D-11:** `Office:TimeZone` = `Europe/Sofia`. „Днес“ и „край на деня“ са в тази зона; в базата е UTC. Само `TimeProvider`, без `DateTime.Now/UtcNow`.
- **D-12:** Резервация и отказ за днес са позволени до края на деня.

### Наличност
- **D-13:** Отговорът е групиран по зони: свободни/общо, може ли да се запише в списъка, и места със състояние `free`, `taken`, `mine` или `offered`. Не показва кой е резервирал.

### Дашборд
- **D-14:** Заетост = `Confirmed` / активни места в зоната към момента, по дни, включително дните с 0. Период до 92 дни.
- **D-15:** Най-активни = брой `Confirmed` за периода, по подразбиране 10.
- **D-16:** Summary: общо резервации, средна заетост, откази, чакащи в момента.
- **D-17:** Списъците с резервации са с `page` и `pageSize` (по подразбиране 20, максимум 100).

### Грешки
- **D-18:** 409: `spot_taken`, `user_already_reserved`, `spots_available`, `already_waiting`, `has_future_reservations`, `duplicate_name`, `offer_not_pending`. 410: `offer_expired`. 400: `date_out_of_range`, `spot_inactive`.
- **D-19:** Чужд ресурс връща 404, не 403.

### Seed и тестове
- **D-20:** Демо seed само в Development, ако няма зони: 3 зони, едната само с 2 места (за лесна демонстрация на чакащия списък).
- **D-21:** `GET /api/admin/ping` се маха; тестовете за 401/403 минават към `POST /api/zones`.
- **D-22:** Всички тестове от spec.md §7 са задължителни, плюс: записване, паралелно с отказ; ново място при чакащи; деактивиране, паралелно с резервация.

### Планове и commit-и
- **D-23 [informational]:** Отделни планове и commit-и: (1) зони/места и seed; (2) наличност и резервации; (3) чакащ списък и изтичане; (4) дашборд. Тестовете са в същия план като логиката.

### the agent's Discretion
- Имена на конфигурационни ключове (напр. за изключване на worker-а), точна структура на DTO-тата, механизъм за повторение при `40P01`.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Спецификация и дизайн
- `docs/spec.md` — §3 (гаранция чрез индекс), §4 (чакащ списък, `OfferFreedSpot`, изтичане, savepoint), §5 (endpoint-и, настройки), §7 (ключови тестове)
- `docs/design/er-diagram.md` — entities, индекси, CHECK, delete behavior
- `docs/design/api-endpoints.md` — списък с endpoint-и
- `docs/assignment.md` — задание

### Планиране
- `.planning/REQUIREMENTS.md` — ZONE-01..03, RES-03..05, WAIT-01..07, QA-01, QA-02
- `.planning/ROADMAP.md` — Phase 3 цели и критерии за успех
- `.planning/phases/02-backend-danni-i-autentikatsiya/02-CONTEXT.md` — решения за грешки, тестове, auth

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/ParkEasy.Api` — DbContext, 6 entities, миграции (вкл. двата partial unique индекса), auth, ProblemDetails, rate limiting.
- `tests/ParkEasy.Tests` — xUnit + Testcontainers PostgreSQL инфраструктура.

### Established Patterns
- Папки по функционалност; контролери; DataAnnotations; ProblemDetails с `code`; Admin seed само в Development.

### Integration Points
- `Program.cs` (DI, hosted service, `TimeProvider`); `/api/admin/ping` се маха; Angular (Фази 4–5) ще ползва тези endpoint-и.

</code_context>

<specifics>
## Specific Ideas

Демо seed с една зона само от 2 места, за да се показва лесно чакащият списък.

</specifics>

<deferred>
## Deferred Ideas

- Email напомняне (бонус, `ReminderWorker`) — не е в обхвата на тази фаза.

</deferred>

---

*Phase: 3-Backend — бизнес логика и тестове*
*Context gathered: 2026-12-17*

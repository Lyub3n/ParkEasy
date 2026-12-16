# ParkEasy

## What This Is

Уеб приложение за резервация на паркоместа в офис: служителите резервират място за конкретен ден, отказват резервации и се записват в чакащ списък; администраторите управляват зони/места и следят натовареността. Разработва се от един разработчик за 5 дни с GitHub Copilot (bootcamp задание). Подробна спецификация: `docs/spec.md`; задание: `docs/assignment.md`.

## Core Value

Никога две активни резервации за едно място в един ден, дори при едновременни заявки — гарантирано от базата данни (partial unique index), а мястото, освободено при отказ, се предлага справедливо на първия в чакащия списък.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] Регистрация/логин (JWT; refresh в httpOnly cookie, access само в паметта), роли Employee/Admin
- [ ] Админ управлява зони и места (EV зарядна, достъпно място), деактивиране
- [ ] Наличност за дата с филтри (зона, EV)
- [ ] Резервация на място (1 активна на ден, днес..+14 дни) и отказ
- [ ] Чакащ списък по зона+дата с оферти (TTL 2 ч, настройка), accept/decline, изтичане
- [ ] История на резервациите
- [ ] Админ дашборд (заетост, топ потребители, график)
- [ ] Unit/интеграционни тестове за резервация, конфликт, опашка (вкл. две зони с едновременен отказ)
- [ ] README, бележка за Copilot, демо

### Out of Scope

- Мулти-тенантност / няколко офиса — един офис е достатъчен за заданието
- Деактивиране на потребители — не е в заданието
- Автоматично анулиране на резервации при деактивиране на зона/място — връща се 409
- Email напомняния — бонус, само ако остане време (`IEmailSender` + `ReminderWorker`)
- Clean Architecture/MediatR/Hangfire — излишни за 5 дни и един разработчик

## Context

- Greenfield; в репото има само `docs/`.
- Bootcamp с GitHub Copilot; демо в края; изисква се commit история по етапи.
- Архитектура: един ASP.NET Core проект по функционалности + `ParkEasy.Tests` + Angular; Testcontainers PostgreSQL за конкурентни тестове.

## Constraints

- **Tech stack**: .NET 10, EF Core Code First, PostgreSQL, Angular (последна стабилна, standalone, Material), Swagger, xUnit + NSubstitute
- **Timeline**: 5 дни, един разработчик
- **Security**: refresh токен в httpOnly cookie (SameSite=Strict, Path=/api/auth), access токен само в паметта
- **Correctness**: инвариантите се налагат от partial unique индекси; `IsRowVersion()` (xmin) за оферти

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Един backend проект, папки по функционалност | Без излишни слоеве за 5 дни | — Pending |
| Partial unique индекси (SpotId,Date) и (UserId,Date) за Pending/Confirmed | Коректност при конкурентност | — Pending |
| Оферта = `Pending` резервация, държи мястото; TTL 2 ч (настройка) | Запазва реда на опашката | — Pending |
| Изтичане: lazy обработка преди проверка за наличност + BackgroundService | Коректност без зависимост от таймер | — Pending |
| Отказ: два `SaveChanges` в една транзакция + savepoint при предлагане | Освобождава индекса; отказът не пада | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-16 after initialization*

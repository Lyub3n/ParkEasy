# Roadmap: ParkEasy

## Overview

ParkEasy се изгражда за 5 дни от един разработчик в 6 етапа по плана от `docs/assignment.md`: дизайн и скелет, backend данни и аутентикация, backend бизнес логика с тестове, frontend скелет и основни екрани, frontend резервации и админ част, финално тестване, документация и демо. Ядрото (без двойни резервации, справедлива опашка) се доказва с тестове във Фаза 3.

## Phases

- [x] **Phase 1: Дизайн** - ER диаграма, endpoint-и, скици, скелет на двата проекта и PostgreSQL (docker-compose)
- [x] **Phase 2: Backend — данни и аутентикация** - EF Core модели, миграции, DbContext, JWT с refresh cookie, роли
- [x] **Phase 3: Backend — бизнес логика и тестове** - Зони/места, резервации, чакащ списък, валидации, всички API endpoint-и, unit/интеграционни тестове (вкл. изтичане/auth/дашборд)
- [x] **Phase 4: Frontend — скелет и основни екрани** - Angular, routing, auth interceptor, логин/регистрация, зони/места
- [x] **Phase 5: Frontend — резервации и админ част** (completed 2026-12-17, UAT 6/6 passed) - Резервации, оферти/чакащ списък, история, админ дашборд, админ UI за зони/места (само frontend)
- [x] **Phase 6: Тестване, документация, демо** (completed 2026-12-17) - Ръчно/E2E тестване, README, бележка за Copilot, демо

## Phase Details

### Phase 1: Дизайн
**Goal**: Има ясен дизайн на системата и работещ празен скелет, върху който може да се строи
**Depends on**: Nothing (first phase)
**Requirements**: DES-01, DES-02
**Success Criteria** (what must be TRUE):
  1. ER диаграма, списък с API endpoint-и и скици на екраните са налични в `docs/` и могат да се прегледат
  2. `docker-compose up` стартира PostgreSQL, до който backend проектът се свързва
  3. Backend проектът (със Swagger) и Angular проектът се стартират и показват начална страница/отговор
**Plans**: 5 plans

Plans:
- [x] 01-01-PLAN.md — ER диаграма (Mermaid) в docs/design/er-diagram.md
- [x] 01-02-PLAN.md — Списък с API endpoint-и в docs/design/api-endpoints.md
- [x] 01-03-PLAN.md — PostgreSQL в docker-compose + .env.example
- [x] 01-04-PLAN.md — Backend скелет (.NET 10, Swagger, GET /health с проверка на DB, xUnit)
- [x] 01-05-PLAN.md — Angular скелет (standalone, SCSS, Material, dev proxy)

### Phase 2: Backend — данни и аутентикация
**Goal**: Потребителите могат сигурно да се регистрират, влизат и достъпват ресурси според ролята си
**Depends on**: Phase 1
**Requirements**: AUTH-01, AUTH-02, AUTH-03, AUTH-04, AUTH-05, QA-03
**Success Criteria** (what must be TRUE):
  1. Миграциите създават базата от нулата върху празен PostgreSQL, а Swagger документира API-то
  2. Служител се регистрира с email и парола и получава роля Employee
  3. При вход access токенът се връща в тялото, а refresh токенът е в httpOnly cookie (SameSite=Strict, Path=/api/auth)
  4. Извикване на refresh с cookie връща нов access токен и ротира refresh токена; logout отменя refresh токена
  5. Admin endpoint връща 403 за Employee; първият Admin се засява от конфигурация
**Plans**: 4 plans

Plans:
**Wave 1**
- [x] 02-01-PLAN.md — Entities, DbContext, InitialCreate миграция, Testcontainers инфраструктура

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 02-02-PLAN.md — Register/login, JWT, refresh cookie, ProblemDetails, rate limiting

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 02-03-PLAN.md — Refresh с ротация, logout, /me, обновяване на spec/api-endpoints

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 02-04-PLAN.md — Роли, Admin seed, admin ping, Swagger Bearer, тестова матрица, ръчна проверка на cookie

### Phase 3: Backend — бизнес логика и тестове
**Goal**: Зоните, резервациите и чакащият списък работят коректно и конкурентно-безопасно, доказано с тестове
**Depends on**: Phase 2
**Requirements**: ZONE-01, ZONE-02, ZONE-03, RES-03, RES-04, RES-05, WAIT-01, WAIT-02, WAIT-03, WAIT-04, WAIT-05, WAIT-06, WAIT-07, QA-01, QA-02
**Success Criteria** (what must be TRUE):
  1. Админ създава/редактира зони и места (EV, достъпно), а деактивиране при бъдещи активни резервации връща 409
  2. Служител резервира свободно място (макс. една активна на ден, днес..+14 дни); паралелни заявки за същото място дават точно една успешна и 409 за останалите
  3. Отказ на резервация предлага мястото на първия подходящ чакащ (FIFO, прескачайки потребители с активна резервация); офертата важи `Waitlist:OfferTtl`, може да се accept/decline, а изтеклите се обработват lazy и от BackgroundService
  4. Отказът не пада при конфликт на предлагането (savepoint), а Confirmed резервация затваря другите чакания на потребителя за деня (Superseded)
  5. Тестове (xUnit + Testcontainers PostgreSQL) покриват резервация, конфликт и опашка, вкл. потребител в две зони с едновременен отказ и в двете, и минават
  6. Всички останали API endpoint-и от `docs/spec.md` са готови и работят през Swagger: наличност с филтри, моите резервации и история, моите чакания и напускане на списъка, админ отчети (заетост, топ потребители, обобщение, резервации по дата/зона); фази 4 и 5 са само frontend
  7. Тестове за изтичане на оферти, auth/refresh ротация и дашборд заявките минават (QA-02)
**Plans**: 5 plans

Plans:
**Wave 1**
- [x] 03-01-PLAN.md — Зони/места (CRUD, деактивиране с 409), OfficeClock, demo seed, махане на AdminPing

**Wave 2** *(blocked on Wave 1 completion)*
- [x] 03-02-PLAN.md — Наличност, резервации (създаване, отказ, история), тестове за конфликт и паралелни заявки

**Wave 3** *(blocked on Wave 2 completion)*
- [x] 03-03-PLAN.md — Чакащ списък: записване, оферти (FIFO), accept/decline, ProcessWaitingAsync, spec 4.7 и API документация

**Wave 4** *(blocked on Wave 3 completion)*
- [x] 03-04-PLAN.md — Админ дашборд (заетост, топ потребители, обобщение) и админ списък с резервации

**Wave 5** *(blocked on Wave 4 completion)*
- [x] 03-05-PLAN.md — Изтичане на оферти (lazy + worker), Superseded, тестове за конкурентност/savepoint, QA-01/QA-02 одит

### Phase 4: Frontend — скелет и основни екрани
**Goal**: Потребителят може да влезе в Angular приложението и да разглежда наличните места
**Depends on**: Phase 2, Phase 3
**Requirements**: RES-01, RES-02
**Success Criteria** (what must be TRUE):
  1. Потребител се регистрира и влиза през формите; след презареждане сесията се възстановява (access токен в паметта, refresh cookie)
  2. Защитените маршрути пренасочват неаутентикирани към логин; auth interceptor прикачва токена и опреснява при 401
  3. Служителят избира дата (днес до +14 дни) и вижда свободните места по зони
  4. Служителят филтрира местата по зона и по EV/достъпност
**Plans**: 4 plans

Plans:
**Wave 1**
- [x] 04-01-PLAN.md — Backend поправка: canWaitlist правило и 409 no_matching_spots (D-31..D-33)
- [x] 04-02-PLAN.md — Сесия: AuthService, interceptor с единичен refresh, guards, преводач на грешки + тестове

**Wave 2** *(blocked on 04-02)*
- [x] 04-03-PLAN.md — Тема indigo/teal, bg locale, shell, екрани за вход и регистрация

**Wave 3** *(blocked on 04-01, 04-03)*
- [x] 04-04-PLAN.md — Екран наличност: дата, зона, EV/достъпност филтри в URL, плочки, състояния

**UI hint**: yes

### Phase 5: Frontend — резервации и админ част
**Goal**: Служителите управляват резервациите и опашката си от UI, а админът следи натовареността
**Depends on**: Phase 4
**Requirements**: RES-06, WAIT-08, DASH-01, DASH-02, DASH-03, QA-05
**Success Criteria** (what must be TRUE):
  1. Служителят резервира място и отказва резервация от екрана за резервация; конфликт показва ясно съобщение
  2. Служителят вижда предстоящите и миналите си резервации (история)
  3. Служителят се записва в чакащ списък, вижда статуса на записванията и офертите си, приема/отказва оферта и напуска списъка
  4. Админът вижда заетост на зоните по дни, най-активните потребители и прост график за натовареност (данните идват от endpoint-ите, готови във Фаза 3)
  5. Frontend unit тестове за auth interceptor, guards и екрана за резервация минават
  6. Админът създава, редактира и деактивира/активира зони и места от UI; при 409 вижда ясно съобщение
**Plans**: 6 plans

Plans:
- [x] 05-01-PLAN.md — Backend: `view=history` за `GET /api/reservations/mine` + тестове и документация
- [x] 05-02-PLAN.md — Резервиране и отказ от плочките, диалози, тестове на екрана за резервация
- [x] 05-03-PLAN.md — Чакащ списък и оферти (банер, брояч, polling, изчистване при logout)
- [x] 05-04-PLAN.md — Моите резервации (оферти, предстоящи, чакам, история) и навигация с badge
- [x] 05-05-PLAN.md — Админ зони и места (master-detail, диалози, 409 банер)
- [x] 05-06-PLAN.md — Админ дашборд (KPI, график, топ потребители, заетост по зони)

**UI hint**: yes

### Phase 6: Тестване, документация, демо
**Goal**: Продуктът е проверен от край до край, документиран и готов за демонстрация
**Depends on**: Phase 5
**Requirements**: QA-04
**Success Criteria** (what must be TRUE):
  1. Ръчен/E2E сценарий регистрация → резервация → отказ → оферта → админ дашборд минава без грешки
  2. README съдържа инструкции за стартиране (docker-compose, backend, frontend), бележка за Copilot и демо сценарий
  3. Демото може да се изпълни по сценария от README върху свежа база
**Plans**: 3/3 plans executed

Plans:
- [x] 06-01-PLAN.md — Demo данни: флаг-управляем, идемпотентен Development seeder с тестове
- [x] 06-02-PLAN.md — Предупреждения: NU1903 и бюджет на frontend bundle
- [x] 06-03-PLAN.md — README (BG), ръчен E2E чеклист, проверка от чист clone

## Progress

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Дизайн | 5/5 | Complete | 2026-12-16 |
| 2. Backend — данни и аутентикация | 4/4 | Complete | 2026-12-17 |
| 3. Backend — бизнес логика и тестове | 5/5 | Complete | 2026-12-17 |
| 4. Frontend — скелет и основни екрани | 4/4 | Complete | 2026-12-17 |
| 5. Frontend — резервации и админ част | 6/6 | Complete | 2026-12-17 |
| 6. Тестване, документация, демо | 3/3 | Complete | 2026-12-17 |

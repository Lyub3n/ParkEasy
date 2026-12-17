# Requirements: ParkEasy

**Defined:** 2026-12-16
**Core Value:** Никога две активни резервации за едно място в един ден, дори при едновременни заявки; освободеното при отказ място се предлага справедливо на първия в чакащия списък.

## v1 Requirements

### Design & Skeleton

- [x] **DES-01**: Налични са ER диаграма, списък с API endpoint-и и скици на екраните
- [x] **DES-02**: Работещ скелет на backend, frontend и PostgreSQL в docker-compose

### Authentication

- [x] **AUTH-01**: Служителят може да се регистрира с email и парола (получава роля Employee)
- [x] **AUTH-02**: Потребителят може да влезе; access токенът се държи само в паметта, refresh токенът е в httpOnly cookie
- [x] **AUTH-03**: Сесията се възстановява след презареждане на страницата чрез refresh cookie (с ротация на токена)
- [x] **AUTH-04**: Потребителят може да излезе (refresh токенът се отменя)
- [x] **AUTH-05**: Endpoint-ите за администратор са достъпни само за роля Admin; първият Admin се засява от конфигурация

### Zones & Spots

- [x] **ZONE-01**: Админът може да създава и редактира зони
- [x] **ZONE-02**: Админът може да създава и редактира места в зона (етикет, EV зарядна, достъпно място)
- [x] **ZONE-03**: Админът може да деактивира/активира зона или място; при бъдещи активни резервации операцията връща 409

### Reservations

- [x] **RES-01**: Служителят вижда свободните места за избрана дата (днес до +14 дни)
- [x] **RES-02**: Служителят може да филтрира местата по зона и по ел. зарядна станция (и достъпност)
- [x] **RES-03**: Служителят може да резервира свободно място за дата, най-много една активна (Pending/Confirmed) резервация на ден
- [x] **RES-04**: Две активни резервации за едно място в един ден са невъзможни, включително при паралелни заявки (409 при конфликт)
- [x] **RES-05**: Служителят може да откаже своя резервация (до края на деня ѝ)
- [x] **RES-06**: Служителят вижда предстоящите и миналите си резервации (история)

### Waitlist

- [x] **WAIT-01**: Служителят може да се запише в чакащ списък за зона+дата (с филтри EV/достъпно), само ако няма подходящо свободно място и няма Pending/Confirmed за деня
- [x] **WAIT-02**: При отказ освободеното място се предлага на първия подходящ чакащ (FIFO), прескачайки потребители с Pending/Confirmed за деня
- [x] **WAIT-03**: Офертата (Pending) държи мястото и важи срок, настройваем с `Waitlist:OfferTtl` (по подразбиране 2 часа, не повече от края на деня)
- [x] **WAIT-04**: Служителят може да приеме (accept) или откаже (decline) оферта; при decline мястото се предлага на следващия
- [x] **WAIT-05**: Изтеклите оферти се маркират Expired и мястото се предлага на следващия преди проверка за наличност и преди нова резервация; фонов worker ги обработва и без трафик
- [x] **WAIT-06**: Отказът на резервация не се проваля при конфликт на предлагането (savepoint; опит със следващия чакащ)
- [x] **WAIT-07**: При Confirmed резервация останалите чакания на потребителя за деня се затварят (Superseded)
- [x] **WAIT-08**: Служителят вижда статуса на записванията си и може да напусне списъка

### Admin Dashboard

- [x] **DASH-01**: Админът вижда заетост на зоните по дни
- [x] **DASH-02**: Админът вижда най-активните потребители
- [x] **DASH-03**: Админът вижда прост график за натовареност

### Quality & Delivery

- [x] **QA-01**: Тестове за резервация, конфликт и опашка (unit + интеграционни с Testcontainers PostgreSQL), включително потребител в две зони с едновременен отказ и в двете
- [x] **QA-02**: Тестове за изтичане на оферти, auth/refresh ротация и дашборд
- [x] **QA-03**: Swagger/OpenAPI документация на API-то и миграции, създаващи базата от нулата
- [x] **QA-04**: README с инструкции за стартиране, бележка за Copilot и демо сценарий
- [x] **QA-05**: Frontend unit тестове за auth interceptor, guards и екрана за резервация

## v2 Requirements

### Notifications

- **NOTF-01**: Email напомняне ден преди резервацията (ReminderWorker + IEmailSender)
- **NOTF-02**: Известие при получена оферта от чакащ списък

### Testing

- **E2E-01**: Playwright/Cypress сценарий: регистрация → резервация → отказ → админ дашборд

## Out of Scope

| Feature | Reason |
|---------|--------|
| Няколко офиса / мулти-тенантност | Един офис е достатъчен за заданието |
| Деактивиране на потребители | Не е в заданието; опростява модела |
| Автоматично анулиране при деактивиране на зона/място | Връща се 409; по-просто за 5 дни |
| Clean Architecture / MediatR / Hangfire | Излишни слоеве за един разработчик и 5 дни |

## Traceability

| Requirement | Phase | Status |
|-------------|-------|--------|
| DES-01 | Phase 1 | Complete |
| DES-02 | Phase 1 | Complete |
| AUTH-01 | Phase 2 | Complete |
| AUTH-02 | Phase 2 | Complete |
| AUTH-03 | Phase 2 | Complete |
| AUTH-04 | Phase 2 | Complete |
| AUTH-05 | Phase 2 | Complete |
| QA-03 | Phase 2 | Complete |
| ZONE-01 | Phase 3 | Complete |
| ZONE-02 | Phase 3 | Complete |
| ZONE-03 | Phase 3 | Complete |
| RES-03 | Phase 3 | Complete |
| RES-04 | Phase 3 | Complete |
| RES-05 | Phase 3 | Complete |
| WAIT-01 | Phase 3 | Complete |
| WAIT-02 | Phase 3 | Complete |
| WAIT-03 | Phase 3 | Complete |
| WAIT-04 | Phase 3 | Complete |
| WAIT-05 | Phase 3 | Complete |
| WAIT-06 | Phase 3 | Complete |
| WAIT-07 | Phase 3 | Complete |
| QA-01 | Phase 3 | Complete |
| QA-02 | Phase 3 | Complete |
| RES-01 | Phase 4 | Complete |
| RES-02 | Phase 4 | Complete |
| RES-06 | Phase 5 | Complete |
| WAIT-08 | Phase 5 | Complete |
| DASH-01 | Phase 5 | Complete |
| DASH-02 | Phase 5 | Complete |
| DASH-03 | Phase 5 | Complete |
| QA-05 | Phase 5 | Complete |
| QA-04 | Phase 6 | Complete |

**Coverage:**
- v1 requirements: 32 total
- Mapped to phases: 32 ✓
- Unmapped: 0

---
*Requirements defined: 2026-12-16*
*Last updated: 2026-12-16 after initialization*

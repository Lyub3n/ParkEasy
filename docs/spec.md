# ParkEasy — спецификация

Основа: `docs/proposal-copilot.md`, съобразено с `docs/assignment.md`. Без код.

## 0. Изисквания vs. предположения

### Изисквания от заданието (assignment.md)
- Стек: .NET, EF Core Code First, PostgreSQL, Angular (последна стабилна, standalone, Angular Material), JWT access/refresh, роли Employee/Admin, Swagger, xUnit/NUnit + Moq/NSubstitute.
- Админ управлява зони и места (атрибути: ел. зарядна станция, за хора с увреждания); може да ги деактивира.
- Служителят вижда свободни места за дата, филтрира по зона и зарядна станция, резервира **едно място на ден**, отказва резервация.
- Системата **не допуска две активни резервации за едно място в един ден**.
- Чакащ списък: когато зоната е пълна, служителят се записва; при отказ мястото се предлага на първия в реда.
- История на минали резервации; админ дашборд (заетост по зони/дни, най-активни потребители, график).
- Бонус: email напомняне ден преди (background job).
- Минимум един unit тест за: резервация, конфликт, чакащ списък. Commit-и по етапи, README, бележка за Copilot.

### Решения, взети с теб
| Тема | Решение |
|---|---|
| Версия | **.NET 10** |
| Токени | Access токен само в паметта на Angular; **refresh токен в httpOnly cookie** |
| Хоризонт | Днес до +14 дни; минали дати и дати след +14 се отхвърлят |
| Лимит | Най-много 1 активна (`Pending` или `Confirmed`) резервация на потребител на ден |
| Обхват на чакащ списък | Зона + дата; по желание филтър по атрибути (EV / достъпно място) |
| Срок на офертата | **Настройка** `Waitlist:OfferTtl`, по подразбиране **2 часа** |
| Изтичане | `IHostedService` + задължителна lazy проверка при заявка (виж т. 4) |

### Мои предположения (оспорими)
- Една организация/един офис; без мулти-тенантност.
- Дата на резервация е `DateOnly` в локалната зона на офиса (конфигурируема, напр. `Europe/Sofia`); всички timestamp-и са UTC.
- Регистрацията създава само Employee; първият Admin се засява (seed) от конфигурация. Няма деактивиране на потребители.
- Отказ е възможен до края на деня на резервацията (не за минали дати).
- Оферта не може да надхвърли края на деня на резервацията: `OfferExpiresAt = min(now + OfferTtl, край на деня Date в зоната на офиса)`.
- Деактивиране на зона/място се отказва (409), ако има бъдещи активни резервации/оферти.
- Администраторът също може да резервира.
- Записване в чакащ списък е позволено само ако в зоната (с избраните атрибути) **няма** свободно място и потребителят няма `Pending`/`Confirmed` за деня.
- Един потребител е най-много веднъж в списъка за зона+дата (в активно състояние); може да чака в **няколко** зони за един ден.
- Email-ите са бонус; интерфейс `IEmailSender` с лог имплементация.
- Angular dev сървърът ползва proxy към API (същ origin), за да няма credentialed CORS за cookie-то.

---

## 1. Архитектура

**Модуларен монолит в един ASP.NET Core (.NET 10) проект, организиран по функционалности, + тестов проект + Angular.** Без Repository над EF и без отделни Domain/Application/Infrastructure асемблита.

```
ParkEasy/
├─ docs/
├─ src/
│  ├─ ParkEasy.Api/                    # единственият backend проект
│  │  ├─ Program.cs                    # DI, JWT, Swagger, middleware, hosted services
│  │  ├─ Data/                         # AppDbContext, Configurations/*.cs (Fluent API), Migrations/
│  │  ├─ Domain/                       # Entities + enums
│  │  ├─ Features/
│  │  │  ├─ Auth/                      # AuthController, AuthService, TokenService, DTOs
│  │  │  ├─ Zones/                     # ZonesController (+Spots), ZoneService, DTOs
│  │  │  ├─ Reservations/              # ReservationsController, ReservationService, OfferExpiryService
│  │  │  ├─ Waitlist/                  # WaitlistController, WaitlistService, OfferExpiryWorker
│  │  │  ├─ Dashboard/                 # DashboardController, DashboardService (read-only заявки)
│  │  │  └─ Notifications/             # IEmailSender, ReminderWorker (бонус)
│  │  └─ Common/                       # ProblemDetails/exception middleware, TimeProvider, настройки
│  └─ parkeasy-web/                    # Angular (standalone): core/ features/ shared/
├─ tests/
│  └─ ParkEasy.Tests/                  # Unit/ + Integration/ (Testcontainers PostgreSQL)
├─ docker-compose.yml                  # PostgreSQL за dev
└─ README.md
```

**Слоеве (логически):** Controller (HTTP, валидация на входа) → Service (бизнес правила и транзакции, ползва директно `AppDbContext`) → EF Core/PostgreSQL. Интерфейси само където помагат на тестове (`IEmailSender`, `TimeProvider`).

**Защо:** един разработчик/5 дни — всеки допълнителен проект е boilerplate без печалба; `DbContext` вече е Unit of Work + Repository; папки по функционалност съвпадат със GSD фазите и Angular features; критичната логика (конкурентност) стъпва на базата, затова тестове са срещу реален PostgreSQL.

**Отхвърлена алтернатива:** Clean Architecture с 4 проекта + MediatR — ~30% повече boilerplate, няма втори клиент/хранилище, които да оправдаят изолацията. Слоевете се извличат лесно по-късно, понеже `Features/` са разделени.

**Други избори:** Controllers вместо Minimal APIs (по-добра Swagger анотация); без FluentValidation; Hangfire отхвърлен — `BackgroundService` покрива и изтичането, и напомнянията.

### Аутентикация (JWT)
- `POST /auth/login` и `/auth/register` връщат **access токен в тялото** (кратък живот, напр. 15 мин) и поставят **refresh токен в cookie**: `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`.
- Angular държи access токена **само в памет** (signal в `AuthService`); не ползва localStorage/sessionStorage. При презареждане на страницата приложението вика `POST /auth/refresh` (cookie-то се праща автоматично) за нов access токен; interceptor-ът прави същото при 401 (с single-flight, за да не се пускат паралелни refresh-ове).
- В базата се пази само хешът на refresh токена; ротация при всеки refresh; повторна употреба на отменен токен → отмяна на цялата верига. `logout` отменя токена и изтрива cookie-то. `logout` работи само с refresh cookie-то и не изисква валиден access токен.
- CSRF: `SameSite=Strict` + cookie ограничено до `/api/auth` + refresh endpoint не изпълнява друго действие, освен издаване на токени. Access токенът не е в cookie → останалите endpoint-и не са уязвими на CSRF.
- Swagger: Bearer схема за access токена; `/auth/refresh` работи в Swagger през браузърното cookie.

**Алтернатива, отхвърлена:** и двата токена в localStorage — достъпни за XSS. Refresh в cookie + access в памет ограничава щетата от XSS до живота на access токена.

---

## 2. EF Core модели (Code First)

Ключове: `Guid` за всички таблици. Enum-ите се съхраняват като string (`HasConversion<string>()`). Всички `*At` са `timestamptz` (UTC).

**Optimistic concurrency:** в `Reservation` и `WaitlistEntry` има `uint Version`, конфигурирано с `.IsRowVersion()` (Npgsql го мапва към системната колона `xmin`). Не се ползват остарелите `UseXminAsConcurrencyToken`/ръчни колони.

### User
| Поле | Тип | Ограничение |
|---|---|---|
| Id | Guid | PK |
| Email | string(256) | required, **unique index** (нормализиран lower-case) |
| PasswordHash | string | required (`PasswordHasher<T>`) |
| FullName | string(100) | required |
| Role | enum `Employee/Admin` | required |
| CreatedAt | DateTime | |

### RefreshToken
Id, UserId (FK → User, cascade), TokenHash (string, **unique index**), ExpiresAt, RevokedAt?, ReplacedByTokenHash?, CreatedAt.

### Zone
Id, Name (string(100), **unique**), Description?, IsActive. 1:N към Spot (`Restrict`; деактивираме, не триеме).

### Spot
| Поле | Тип | Ограничение |
|---|---|---|
| Id | Guid | PK |
| ZoneId | Guid | FK → Zone, required |
| Label | string(20) | required; **unique (ZoneId, Label)** |
| HasEvCharger | bool | |
| IsAccessible | bool | |
| IsActive | bool | |

Индекс: `(ZoneId, IsActive)`.

### Reservation
| Поле | Тип | Ограничение |
|---|---|---|
| Id | Guid | PK |
| SpotId | Guid | FK → Spot, `Restrict` |
| UserId | Guid | FK → User, `Restrict` |
| Date | DateOnly | required (`date`) |
| Status | enum | `Pending` (оферта), `Confirmed`, `Cancelled`, `Expired`, `Declined` |
| Source | enum | `Direct`, `Waitlist` |
| OfferExpiresAt | DateTime? | задължително за `Pending` (CHECK) |
| CreatedAt, UpdatedAt | DateTime | |
| Version | uint | `.IsRowVersion()` → `xmin` |

**Индекси и ограничения:**
1. `UX_Reservation_Spot_Date_Active` — **unique (SpotId, Date) WHERE Status IN ('Pending','Confirmed')**.
2. `UX_Reservation_User_Date_Active` — **unique (UserId, Date) WHERE Status IN ('Pending','Confirmed')**.
3. `IX_Reservation_User_Date (UserId, Date DESC)` — история.
4. `IX_Reservation_Date_Status (Date, Status)` — дашборд/заетост.
5. `IX_Reservation_Pending_Expiry (OfferExpiresAt) WHERE Status = 'Pending'`.
6. CHECK: `(Status <> 'Pending') OR (OfferExpiresAt IS NOT NULL)`.

### WaitlistEntry
| Поле | Тип | Ограничение |
|---|---|---|
| Id | Guid | PK |
| ZoneId, UserId | Guid | FK, `Restrict` |
| Date | DateOnly | |
| RequireEvCharger | bool | филтър |
| RequireAccessible | bool | филтър |
| Status | enum | `Waiting`, `Offered`, `Fulfilled`, `Expired`, `Cancelled`, `Superseded` |
| OfferedReservationId | Guid? | FK → Reservation |
| CreatedAt | DateTime | FIFO ред, tie-break по Id |
| Version | uint | `.IsRowVersion()` |

`Superseded` = затворено автоматично, защото потребителят получи `Confirmed` резервация за деня (т. 4.6).

**Индекси:** unique `(UserId, ZoneId, Date) WHERE Status IN ('Waiting','Offered')`; `(ZoneId, Date, CreatedAt) WHERE Status = 'Waiting'`.

> `Pending` резервация е оферта, която **държи** мястото; затова участва в същите unique индекси като `Confirmed`.

---

## 3. Гаранция „няма две активни резервации за място в ден“

**Основен механизъм: ограничение в базата, не код в приложението.**
- Partial unique index `(SpotId, Date) WHERE Status IN ('Pending','Confirmed')` прави второ активно вмъкване физически невъзможно, при произволен брой нишки/инстанции.
- Сервизът прави `INSERT` и хваща `DbUpdateException` с `PostgresException.SqlState == "23505"`, като по името на нарушения индекс връща `409 Conflict` (`ProblemDetails`): `spot_taken` или `user_already_reserved`. Предварителната проверка е само за по-добър UX.
- Отказ/изтичане: `UPDATE ... Status = 'Cancelled'/'Expired'` излиза от индекса; мястото веднага е свободно. Историята се пази.

**Валидации преди INSERT:** датата е в [днес, днес+14]; мястото и зоната са активни.

**Алтернативи (отхвърлени):**
| Алтернатива | Защо не |
|---|---|
| `lock`/`SemaphoreSlim` в приложението | Само в един процес; не пази при няколко инстанции/рестарт |
| `SERIALIZABLE` + retry | По-сложно и по-тежко; не гарантира повече от unique индекса |
| `SELECT ... FOR UPDATE` / advisory locks | Няма ред за заключване преди INSERT; индексът е по-прост |
| Само optimistic concurrency | Пази срещу презапис, не срещу вмъкване на втори ред |
| Материализирани „слотове“ (ред на място за ден) | Много редове и job за генериране; partial index дава същото |

`Version` (xmin) се ползва само за конкурентни accept/decline/cancel/expire на една и съща оферта; при `DbUpdateConcurrencyException` операцията се презарежда и решава спрямо актуалния статус (напр. вече `Expired` → отговор 409/410).

---

## 4. Чакащ списък

### 4.1 Записване
`POST /api/waitlist` с `{zoneId, date, requireEvCharger?, requireAccessible?}`. Предпоставки: валидна дата, потребителят няма `Pending`/`Confirmed` за деня, зоната е активна и няма свободно място, отговарящо на филтрите. Преди проверката за наличност се изпълнява обработка на изтеклите оферти (т. 4.3). Ако зоната изобщо няма активно място, отговарящо на филтрите → 409 `no_matching_spots`. Иначе → 409.

### 4.2 Отказ на резервация и предлагане (единен алгоритъм `OfferFreedSpot`)
Всичко в **една явна транзакция** (`BeginTransaction`), с **две отделни `SaveChanges`**:

1. **Първи `SaveChanges`:** резервацията става `Cancelled` (проверка по `Version`). Така мястото излиза от partial индекса, преди да се вмъкне нов ред за него (иначе EF може да подреди командите така, че INSERT предхожда UPDATE и индексът да се наруши временно).
2. Избор на кандидат: първият `WaitlistEntry` със `Status='Waiting'` за `(ZoneId, Date)` по `CreatedAt, Id`, с `FOR UPDATE SKIP LOCKED`, чиито филтри съвпадат с освободеното място и чийто потребител **няма резервация със статус `Pending` или `Confirmed` за този ден** (НЕ СЪЩЕСТВУВА такава в `Reservation`). Потребители с такива резервации се прескачат.
3. **Втори `SaveChanges`:** вмъква `Reservation` (`Pending`, `Source='Waitlist'`, `OfferExpiresAt = min(now + OfferTtl, край на деня)`) за освободеното място и сменя записа на `Offered` (с `OfferedReservationId`).
4. Commit.

**Състезание на (UserId, Date):** кандидатът може да е получил `Pending` в друга зона от паралелна транзакция, непотвърдена в момента на избора. Тогава вторият `SaveChanges` нарушава `UX_Reservation_User_Date_Active` (23505):
- Втората стъпка се изпълнява зад **savepoint** (EF Core ползва savepoint при `SaveChanges` в явна транзакция; ако е нужно — изрично `CreateSavepoint`/`RollbackToSavepoint`), така че грешката на PostgreSQL не „отравя“ транзакцията и първият `SaveChanges` (отказът) остава.
- Неуспелите промени се премахват от change tracker-а; **опитваме със следващия чакащ** (стъпка 2) в цикъл.
- Нарушение на `UX_Reservation_Spot_Date_Active` на този етап (мястото е заето) → спираме предлагането, без грешка за потребителя.
- Ако няма повече подходящи чакащи → мястото остава свободно.
- **Отказът на резервацията никога не се проваля заради неуспешно предлагане.**

Докато офертата е `Pending`, мястото е държано → никой не може да го „прескочи“ с директна резервация.

### 4.3 Изтичане на оферти — преди всичко останало
`OfferExpiryService.ProcessExpiredAsync()`: за всяка `Pending` с `OfferExpiresAt <= now` (в собствена кратка транзакция, с проверка по `Version`):
1. Първо `SaveChanges`: резервацията → `Expired`, записът на потребителя → `Expired` (не се връща в опашката).
2. След това се изпълнява `OfferFreedSpot` (т. 4.2, стъпки 2–4) за освободеното място → следващият чакащ получава оферта.
3. Ако записът е вече обработен от друг (`DbUpdateConcurrencyException`), се пропуска.

**Редът е гарантиран:** `ProcessExpiredAsync()` се вика **в началото** на: `GET /availability`, `POST /reservations`, `POST /waitlist`, `accept`/`decline`, `GET /waitlist/mine` и `GET /reservations/mine` — т.е. **преди проверката за наличност и преди създаването на нова резервация**. Така изтекла оферта никога не блокира място и мястото първо се предлага на следващия в опашката, а не на пристигналия директно потребител. Сканирането е евтино (partial индекс по `OfferExpiresAt`).

`OfferExpiryWorker : BackgroundService` вика същия метод на всеки ~30 сек (за случаите без трафик и за известия); коректността не зависи от него.

### 4.4 Отговор на потребителя
- `accept`: (след 4.3) `Pending → Confirmed`; записът → `Fulfilled`; прилага се т. 4.6. Ако офертата вече е `Expired` → 410/409.
- `decline`: `Pending → Declined` (първи `SaveChanges`), записът → `Cancelled`, после `OfferFreedSpot`.

### 4.5 Допълнителни правила
- Записите за минала дата изтичат в края на деня.
- Потребител може да напусне списъка (`DELETE /waitlist/{id}`).
- Директна резервация, когато има чакащи за зоната: възможна само за място, което не е държано от оферта (индексът го гарантира).

### 4.6 Затваряне на останалите чакания при `Confirmed`
Когато резервация стане `Confirmed` (директно създаване или `accept`), в същата транзакция всички останали записи на потребителя за същия ден със `Status IN ('Waiting','Offered')` се затварят като `Superseded` (за `Offered` — и свързаната им `Pending` резервация → `Cancelled`, а мястото се предлага на следващия чрез `OfferFreedSpot`). Забележка: при `Pending` не се затваря нищо — ако офертата бъде отказана/изтече, потребителят запазва местата си в другите опашки.

**Алтернативи (отхвърлени):**
| Алтернатива | Защо не |
|---|---|
| Автоматично потвърждаване на мястото за първия | Заданието казва „предлага се“; потребителят може да не иска |
| Офертата не държи мястото | Нарушава реда на опашката |
| Оферта към всички едновременно | Не е FIFO; надпревара |
| Отделна `Offer` таблица | `Pending` резервация вече носи данните и ползва същия индекс |
| Единствен `SaveChanges` за отказ + оферта | Рискът от временно нарушение на индекса при подредба на командите; не позволява чист savepoint отказ |
| Hangfire/Quartz за изтичане | Прекалено тежко; хостван сервиз + lazy проверка са достатъчни |
| Само background job за изтичане | Изтекла оферта би блокирала място до следващия цикъл и би позволила прескачане на опашката |

### 4.7 Допълнения (Фаза 3)
- **D-03** `ProcessWaitingAsync(zoneId, date)`: за зона и дата с `Waiting` записи и подходящо свободно място пуска `OfferFreedSpot`. Вика се от `OfferExpiryWorker` на ~30 сек и след добавяне, активиране или редакция на място (и след активиране на зона). Покрива записване, паралелно с отказ (извиква се и след `POST /waitlist`), и потребител, прескочен заради `Pending`, който после я е отказал.
- **D-04** При deadlock (PostgreSQL `40P01`) цялата операция се повтаря до 3 пъти.
- **D-05** `DELETE` на `Pending` резервация или на `Offered` запис е същото като `decline`.
- **D-06** `OfferExpiryWorker` се изключва с настройка; в тестовете `ProcessExpiredAsync` и `ProcessWaitingAsync` се викат директно.
- **D-02** `OfferFreedSpot` е в общ `WaitlistOfferService`, ползван от отказ, decline, изтичане и `ProcessWaitingAsync`.
- Ред на заключване навсякъде: първо ред на зоната, после на мястото.

---

## 5. API endpoint-и

Всичко под `/api`, JSON, грешки като `ProblemDetails`. Swagger с Bearer схема.

**Auth**
| Метод | Път | Достъп |
|---|---|---|
| POST | `/auth/register` | анонимен (access в тялото, refresh cookie) |
| POST | `/auth/login` | анонимен (access в тялото, refresh cookie) |
| POST | `/auth/refresh` | анонимен (чете refresh cookie, ротира го) |
| POST | `/auth/logout` | анонимен, чете refresh cookie (отменя refresh, трие cookie) |
| GET | `/auth/me` | auth |

**Зони и места**
| Метод | Път | Достъп |
|---|---|---|
| GET | `/zones` | auth (активни; Admin може `?includeInactive=true`) |
| POST | `/zones` | Admin |
| GET/PUT | `/zones/{id}` | auth / Admin |
| POST | `/zones/{id}/deactivate`, `/activate` | Admin |
| GET | `/zones/{zoneId}/spots` | auth |
| POST | `/zones/{zoneId}/spots` | Admin |
| PUT | `/spots/{id}` | Admin |
| POST | `/spots/{id}/deactivate`, `/activate` | Admin |

**Наличност**
| Метод | Път | Достъп |
|---|---|---|
| GET | `/availability?date=&zoneId=&hasEvCharger=&isAccessible=` | auth (първо обработва изтеклите оферти) |

`canWaitlist` на зона е `true` само когато `total > 0`, `free = 0` и потребителят няма `Pending`/`Confirmed` резервация за деня (във всяка зона).

**Резервации**
| Метод | Път | Достъп |
|---|---|---|
| POST | `/reservations` `{spotId, date}` | Employee/Admin |
| GET | `/reservations/mine?from=&to=&status=&view=history&page=&pageSize=` | auth |
| GET | `/reservations/{id}` | собственик/Admin |
| DELETE | `/reservations/{id}` (отказ) | собственик/Admin |
| POST | `/reservations/{id}/accept` | собственик на офертата |
| POST | `/reservations/{id}/decline` | собственик на офертата |

**Чакащ списък**
| Метод | Път | Достъп |
|---|---|---|
| POST | `/waitlist` | auth |
| GET | `/waitlist/mine` | auth (статус и срок на офертата) |
| DELETE | `/waitlist/{id}` | собственик |

**Админ / дашборд**
| Метод | Път | Достъп |
|---|---|---|
| GET | `/admin/dashboard/occupancy?from=&to=&zoneId=` | Admin |
| GET | `/admin/dashboard/top-users?from=&to=&take=` | Admin |
| GET | `/admin/dashboard/summary?from=&to=` | Admin |
| GET | `/admin/reservations?date=&zoneId=` | Admin |

**Бонус:** вътрешен `ReminderWorker` (без endpoint) — ден преди, за `Confirmed`.

**Настройки (`appsettings`):** `Waitlist:OfferTtl` (default `02:00:00`), `Office:TimeZone`, `Booking:HorizonDays` (14), `Jwt:*` (access lifetime, refresh lifetime).

---

## 6. План за 5 дни

| Ден | Работа | Резултат в края на деня |
|---|---|---|
| **1 — Дизайн + данни + auth** | Финализиране на спецификацията; ER диаграма (Mermaid); solution (.NET 10) + Angular скелет; docker-compose с PostgreSQL; entities, Fluent конфигурации, partial indexes, `IsRowVersion()`, първа миграция; JWT login/register/refresh (cookie), роли, seed на Admin; Swagger | Работеща БД с миграции; логин през Swagger; ER диаграма и списък с endpoint-и |
| **2 — Бизнес логика + ключови тестове** | CRUD зони/места; availability; резервация, отказ (двата `SaveChanges`), 409 обработка; `OfferExpiryService` + lazy викане; чакащ списък (запис, избор на кандидат, оферта, accept/decline, затваряне на чакания, savepoint fallback); `OfferExpiryWorker`; глобален error handler. **Тестове в същия ден:** резервация, конфликт, опашка (unit + Testcontainers), вкл. теста за потребител в две зони с едновременен отказ | API, покриващо потребителски истории 1–6 и 8; зелени тестове за резервация, конфликт и опашка |
| **3 — Допълнителни тестове + дашборд + FE скелет** | Тестове за auth/refresh ротация, изтичане на оферти (`FakeTimeProvider`), дашборд; BE дашборд заявки; Angular: routing, auth interceptor (access в памет, refresh през cookie, single-flight), guards, логин/регистрация, зони/места | Дашборд endpoint-и; фронтенд, който се логва и чете данни |
| **4 — FE резервации + админ** | Наличност (дата, филтри), резервиране, мои резервации + история, отказ, чакащ списък + оферта с обратно броене; админ: зони/места, дашборд с графика | Функционално приложение от край до край |
| **5 — Качество, документация, демо** | Ръчно/E2E (по желание Playwright); поправки; README; бележка за Copilot; (бонус) email напомняне; демо сценарий | README, чиста git история, готово демо; резерв за бъгове |

Риск: Ден 2 е най-натоварен (логика + тестове). Ако изостава, CRUD на зони/места се опростява до минимум (seed + само create/deactivate), а `Dashboard` вече е в Ден 3; бонусът и Playwright отпадат първи.

---

## 7. Ключови тестове

**Unit (xUnit + NSubstitute/`FakeTimeProvider`):**
- Резервация: днес и +14 приети; вчера и +15 отхвърлени; неактивно място/зона отхвърлени.
- „1 на ден“: втора резервация (`Pending` или `Confirmed`) на същия потребител → отказ.
- Отказ: само собственик/Admin; минала дата не се отказва.
- Опашка: запис отхвърлен при свободно място; FIFO; **прескачане на потребители с `Pending` или `Confirmed` за деня**; уважаване на EV/accessible филтър.
- Оферта: TTL по подразбиране 2 ч и от настройка; ограничена до края на деня; accept преди срока → `Confirmed`; accept след срока → отказ; decline → следващият; празна опашка → мястото е свободно.
- Изтичане: `Pending` с изтекъл срок → `Expired` и мястото се предлага на следващия **преди** проверката за наличност и **преди** нова резервация (директен опит за резервация на изтеклото място не изпреварва опашката).
- `Confirmed` затваря другите чакания на потребителя за деня (`Superseded`); `Pending` не ги затваря.
- Auth: refresh ротация, повторна употреба на отменен токен, роли.

**Интеграционни (WebApplicationFactory + Testcontainers PostgreSQL):**
- **Конфликт:** 20 паралелни `POST /reservations` за едно място/дата → точно един 201, останалите 409.
- **1 на ден при конкурентност:** един потребител, две места, паралелно → един успех.
- **Отказ + опашка (race):** два паралелни отказа с двама чакащи в една зона → различни оферти, без дубликати.
- **Потребител в две зони, едновременен отказ и в двете:** един потребител е първи в опашките на зона A и зона B за един и същи ден; паралелно се отказват резервации и в двете. Очаква се: и двата отказа успяват (резервациите са `Cancelled`); потребителят има **точно една** `Pending`; нарушението на `(UserId, Date)` не проваля нито един отказ; в другата зона офертата отива на следващия подходящ чакащ или мястото остава свободно; няма отровена транзакция.
- **Оферта държи мястото:** докато има `Pending`, директна резервация на същото място → 409.
- **Изтичане при заявка:** изтекла оферта + `GET /availability`/`POST /reservations` без работещ worker → оферта `Expired`, следващият чакащ има нова оферта.
- **Освобождаване след отказ:** мястото може да се резервира; историята съдържа `Cancelled`.
- **Миграции:** базата се създава от нулата; partial индексите и CHECK съществуват.
- **Дашборд:** очаквани агрегати върху малък seed.

**Frontend:** Jasmine за auth interceptor (access само в памет, refresh при 401, single-flight), guard-ове, компонента за оферта с таймер; по желание Playwright: регистрация → резервация → отказ → админ дашборд.

---

## Открити рискове
- Partial unique индекси и `IsRowVersion()`/`xmin` са Npgsql-специфични; миграциите се преглеждат ръчно.
- PostgreSQL отхвърля команди в транзакция след грешка, освен ако не е ползван savepoint — fallback логиката в т. 4.2 трябва да е покрита с интеграционния тест.
- Copilot може да предложи „проверка преди запис“ вместо индекс, `InMemory` тестове или токен в localStorage — отхвърлят се при review.
- Времева зона и `DateOnly`: „днес“ и „край на деня“ се определят от настройката на офиса, не от UTC.

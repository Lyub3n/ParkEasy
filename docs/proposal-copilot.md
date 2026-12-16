# ParkEasy — архитектурно предложение

Статус: предложение, без код. Автор: софтуерен архитект (Copilot).

## 0. Изисквания vs. предположения

### Изисквания от заданието (assignment.md)
- Стек: .NET 8+, EF Core Code First, PostgreSQL, Angular (standalone, Material), JWT access/refresh, роли Employee/Admin, Swagger, xUnit/NUnit + Moq/NSubstitute.
- Админ управлява зони и места (атрибути: ел. зарядна станция, за хора с увреждания); може да ги деактивира.
- Служителят вижда свободни места за дата, филтрира по зона и зарядна станция, резервира **едно място на ден**, отказва резервация.
- Системата **не допуска две активни резервации за едно място в един ден**.
- Чакащ списък: когато зоната е пълна, служителят се записва; при отказ мястото се предлага на първия в реда.
- История на минали резервации; админ дашборд (заетост по зони/дни, най-активни потребители, график).
- Бонус: email напомняне ден преди (background job).
- Минимум един unit тест за: резервация, конфликт, чакащ списък. Commit-и по етапи, README, бележка за Copilot.

### Решения, взети с теб (отговори на въпросите)
| Тема | Решение |
|---|---|
| Хоризонт | Днес до +14 дни; минали дати и дати след +14 се отхвърлят |
| Лимит | Най-много 1 активна резервация на потребител на ден |
| Обхват на чакащ списък | Зона + дата; по желание филтър по атрибути (EV / достъпно място) |
| Срок на офертата | 15 минути |
| Изтичане | `IHostedService` + проверка при всяка заявка (lazy) |

### Мои предположения (оспорими)
- Една организация/един офис; без мулти-тенантност.
- Дата на резервация е `DateOnly` в локалната зона на офиса (конфигурируема, напр. `Europe/Sofia`); всички timestamp-и са UTC.
- Регистрацията създава само Employee; първият Admin се засява (seed) от конфигурация.
- Отказ е възможен до края на деня на резервацията (не за минали дати).
- Деактивиране на зона/място се отказва (409), ако има бъдещи активни резервации/оферти (по-просто от автоматично анулиране).
- Администраторът също може да резервира (има и правата на Employee).
- Записване в чакащ списък е позволено само ако в зоната (с избраните атрибути) **няма** свободно място.
- Един потребител е най-много веднъж в чакащия списък за зона+дата и не може да чака, ако вече има активна резервация за деня.
- Email-ите са бонус и се оставят за края; интерфейс `IEmailSender` с лог имплементация.

---

## 1. Архитектура

**Модуларен монолит в един ASP.NET Core проект, организиран по функционалности (vertical slices), + отделен тестов проект + Angular.** Без Repository слой над EF и без отделни Domain/Application/Infrastructure асемблита.

```
ParkEasy/
├─ docs/
├─ src/
│  ├─ ParkEasy.Api/                    # единственият backend проект
│  │  ├─ Program.cs                    # DI, JWT, Swagger, middleware, hosted services
│  │  ├─ Data/                         # AppDbContext, Configurations/*.cs (Fluent API), Migrations/
│  │  ├─ Domain/                       # Entities + enums (без логика за инфраструктура)
│  │  ├─ Features/
│  │  │  ├─ Auth/                      # AuthController, AuthService, TokenService, DTOs
│  │  │  ├─ Zones/                     # ZonesController (+Spots), ZoneService, DTOs
│  │  │  ├─ Reservations/              # ReservationsController, ReservationService, DTOs
│  │  │  ├─ Waitlist/                  # WaitlistController, WaitlistService, OfferExpiryWorker
│  │  │  ├─ Dashboard/                 # DashboardController, DashboardService (read-only заявки)
│  │  │  └─ Notifications/             # IEmailSender, ReminderWorker (бонус)
│  │  └─ Common/                       # ProblemDetails/exception middleware, TimeProvider, валидация
│  └─ parkeasy-web/                    # Angular (standalone), core/ features/ shared/
├─ tests/
│  └─ ParkEasy.Tests/                  # Unit/ + Integration/ (Testcontainers PostgreSQL)
├─ docker-compose.yml                  # PostgreSQL за dev
└─ README.md
```

**Слоеве (логически, не като проекти):** Controller (HTTP, валидация на входа) → Service (бизнес правила и транзакции, ползва директно `AppDbContext`) → EF Core/PostgreSQL. Services са зад интерфейси само там, където помага за тестове (`IEmailSender`, `TimeProvider`).

**Защо:**
- Един разработчик/5 дни: всеки допълнителен проект означава DI-подготовка, mapping и навигация без печалба.
- `DbContext` вече е Unit of Work + Repository; обвивката му затруднява транзакции и `Include`.
- Папки по функционалност съвпадат със структурата на GSD фазите и на Angular features.
- Критичната логика (конкурентност) разчита на **базата**, затова тестовете трябва да са срещу реален PostgreSQL, а не срещу mock-нато репозитори.

**Отхвърлена алтернатива:** Clean Architecture с 4 проекта (Domain/Application/Infrastructure/Api) + MediatR. Отхвърлена: ~30% повече boilerplate, няма втори клиент/хранилище, които да оправдаят изолацията; рискът е да се изяде времето за бизнес логиката и фронтенда. Ако приложението расте, слоевете се извличат лесно, понеже `Features/` вече са разделени.

**Други избори:** Controllers вместо Minimal APIs (по-добра Swagger анотация и по-познато), FluentValidation пропуснат — DataAnnotations/ръчни проверки са достатъчни. Hangfire отхвърлен (допълнителна таблица/dashboard) — `BackgroundService` покрива и изтичането на оферти, и напомнянията.

---

## 2. EF Core модели (Code First)

Ключове: `Guid` (v7/`Guid.CreateVersion7()` където е възможно) за всички таблици. Enum-ите се съхраняват като string (`HasConversion<string>()`). Всички `*At` са `timestamptz` (UTC).

### User
| Поле | Тип | Ограничение |
|---|---|---|
| Id | Guid | PK |
| Email | string(256) | required, **unique index** (нормализиран lower-case) |
| PasswordHash | string | required (ASP.NET `PasswordHasher<T>`) |
| FullName | string(100) | required |
| Role | enum `Employee/Admin` | required |
| IsActive | bool | default true |
| CreatedAt | DateTime | |

### RefreshToken
Id, UserId (FK → User, cascade), TokenHash (string, **unique index**), ExpiresAt, RevokedAt?, ReplacedByTokenHash?, CreatedAt. Съхранява се само хешът; ротация при всеки refresh; повторна употреба на отменен токен → отмяна на веригата.

### Zone
Id, Name (string(100), **unique**), Description?, IsActive (bool). Връзка 1:N към Spot (`Restrict` при delete — деактивираме, не триеме).

### Spot
| Поле | Тип | Ограничение |
|---|---|---|
| Id | Guid | PK |
| ZoneId | Guid | FK → Zone, required |
| Label | string(20) | required; **unique (ZoneId, Label)** |
| HasEvCharger | bool | |
| IsAccessible | bool | |
| IsActive | bool | |

Индекс: `(ZoneId, IsActive)` за търсене на свободни места.

### Reservation (централната таблица)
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
| RowVersion | uint (`xmin`) | optimistic concurrency token (Npgsql `UseXminAsConcurrencyToken` / `IsRowVersion`) |

**Индекси и ограничения:**
1. `UX_Reservation_Spot_Date_Active` — **unique (SpotId, Date) WHERE Status IN ('Pending','Confirmed')** (partial unique index).
2. `UX_Reservation_User_Date_Active` — **unique (UserId, Date) WHERE Status IN ('Pending','Confirmed')** (правилото „1 на ден“).
3. `IX_Reservation_User_Date (UserId, Date DESC)` — история.
4. `IX_Reservation_Date_Status (Date, Status)` — дашборд/заетост.
5. `IX_Reservation_Pending_Expiry (OfferExpiresAt) WHERE Status = 'Pending'` — работникът за изтичане.
6. CHECK: `(Status <> 'Pending') OR (OfferExpiresAt IS NOT NULL)`.

### WaitlistEntry
| Поле | Тип | Ограничение |
|---|---|---|
| Id | Guid | PK |
| ZoneId, UserId | Guid | FK, `Restrict` |
| Date | DateOnly | |
| RequireEvCharger | bool | предпочитание (филтър) |
| RequireAccessible | bool | предпочитание (филтър) |
| Status | enum | `Waiting`, `Offered`, `Fulfilled`, `Expired`, `Cancelled` |
| OfferedReservationId | Guid? | FK → Reservation |
| CreatedAt | DateTime | определя реда (FIFO), tie-break по Id |

**Индекси:** unique `(UserId, ZoneId, Date) WHERE Status IN ('Waiting','Offered')`; `(ZoneId, Date, CreatedAt) WHERE Status = 'Waiting'` за избор на следващия.

> Забележка: „Pending“ резервация е оферта, която **държи** мястото, затова участва в същите unique индекси като `Confirmed`.

---

## 3. Гаранция „няма две активни резервации за място в ден“

**Основен механизъм: ограничение в базата, не код в приложението.**
- Partial unique index `(SpotId, Date) WHERE Status IN ('Pending','Confirmed')` прави второ активно вмъкване физически невъзможно, независимо колко инстанции/нишки има.
- Сервизът просто прави `INSERT` и **хваща** `DbUpdateException` с `PostgresException.SqlState == "23505"` → превежда към `409 Conflict` (`ProblemDetails`: „Мястото вече е заето“). Предварителната проверка „свободно ли е?“ е само за по-добро съобщение/UX, не за коректност.
- Същото за „1 на ден на потребител“ — вторият индекс; нарушение → `409` с различен код (`user_already_reserved`).

**Анулиране/отказ:** `UPDATE ... SET Status='Cancelled'` излиза извън индекса; мястото веднага може да се резервира отново (нов ред). Историята се пази.

**Валидации преди INSERT (в същата транзакция):** датата е в [днес, днес+14]; мястото и зоната са активни; ролята/потребителят е активен.

**Тест на конкурентност:** N (напр. 20) паралелни заявки за същото място/дата с различни потребители → точно 1 успех (201), останалите 409.

**Алтернативи (отхвърлени):**
| Алтернатива | Защо не |
|---|---|
| `lock` / `SemaphoreSlim` в приложението | Работи само в един процес; не пази при няколко инстанции/рестарт; не пази от ръчни SQL промени |
| `SERIALIZABLE` транзакции + retry | Повече retry логика, по-тежко, а не гарантира повече от unique индекса |
| `SELECT ... FOR UPDATE` / advisory locks | Работи, но е сложно за липсващи редове (няма какво да заключим преди INSERT); индексът е по-прост и по-надежден |
| Само optimistic concurrency (`xmin`) | Пази срещу презапис на съществуващ ред, не срещу вмъкване на втори ред |
| Предварителна материализация на „слотове“ (ред на място за всеки ден) | Огромно количество редове, нужда от job за генериране; partial index дава същото без това |

`xmin` RowVersion на `Reservation` се ползва само за защита при едновременно accept/decline/cancel/expire на една и съща оферта (виж т. 4).

---

## 4. Чакащ списък

**Запис:** `POST /api/waitlist` с `{zoneId, date, requireEvCharger?, requireAccessible?}`. Допустимо само ако: датата е валидна (днес..+14), потребителят няма активна резервация за деня, зоната е активна и **няма свободно място, което отговаря на филтрите**. Иначе → 409 („има свободно място, резервирай директно“).

**При отказ на `Confirmed` резервация** (в **същата транзакция** като отказа):
1. Резервацията става `Cancelled`.
2. Търси се следващият `WaitlistEntry` със `Status='Waiting'` за `(ZoneId, Date)`, подреден по `CreatedAt, Id`, чийто филтри съвпадат с освободеното място (EV/достъпност) и чийто потребител няма активна резервация за този ден. Селекцията е с `FOR UPDATE SKIP LOCKED`, за да не вземат две паралелни отказа един и същи човек.
3. Ако има такъв: създава се `Reservation` за **освободеното място** със `Status='Pending'`, `Source='Waitlist'`, `OfferExpiresAt = now + 15 мин`; записът в списъка става `Offered` (с `OfferedReservationId`). Пращаме известие (бонус: email).
4. Ако няма подходящ: мястото просто остава свободно (общ резултат за директна резервация).

**Докато офертата е `Pending`, мястото е държано** (участва в unique индекса) → никой не може да го „прескочи“ с директна резервация.

**Отговор на потребителя:**
- `POST /api/reservations/{id}/accept` → `Pending → Confirmed`, записът → `Fulfilled`.
- `POST /api/reservations/{id}/decline` → `Pending → Declined`, записът → `Cancelled`; веднага се предлага на следващия (стъпка 2).
- Приемането след `OfferExpiresAt` → `410 Gone`/409 и офертата се третира като изтекла.

**Ако не отговори (15 мин):**
- `OfferExpiryWorker : BackgroundService` на всеки ~30 сек намира `Pending` с `OfferExpiresAt <= now`, маркира ги `Expired`, записът на потребителя → `Expired` (губи мястото си в реда — не се връща в опашката) и предлага мястото на следващия (както в т. 4.2).
- Допълнителна **lazy** проверка при всяка заявка към резервации/свободни места/accept: изтеклите оферти се третират като невалидни (и при възможност се обработват), така че коректността не зависи от точността на worker-а. Предложението е идемпотентно (guard със `Status = 'Pending'` + xmin).
- Ако никой няма в списъка → мястото се освобождава.

**Допълнителни правила:** записите за минала дата изтичат с края на деня; потребител може сам да напусне списъка (`DELETE`); при деактивиране на зона/място чакащите се нотифицират/отменят (извън MVP — само блокираме деактивирането).

**Алтернативи (отхвърлени):**
| Алтернатива | Защо не |
|---|---|
| Автоматично потвърждаване на мястото за първия в реда | Заданието казва „предлага се“; потребителят може вече да не е заинтересован |
| Офертата не държи мястото (всеки може да резервира) | Нарушава реда; първият в списъка губи гарантирано право |
| Оферта към всички чакащи едновременно (кой първи) | Не е FIFO; предизвиква надпревара и състезание |
| Хубав отделен `Offer` модел | Допълнителна таблица; `Pending` резервация вече носи нужните данни и ползва същия индекс |
| Hangfire/Quartz за изтичане | Прекалено тежко за един таймер; хостван сервиз + lazy проверка са достатъчни |

---

## 5. API endpoint-и

Всичко под `/api`, JSON, грешки като `ProblemDetails`. Swagger с Bearer схема.

**Auth**
| Метод | Път | Достъп |
|---|---|---|
| POST | `/auth/register` | анонимен |
| POST | `/auth/login` | анонимен |
| POST | `/auth/refresh` | анонимен (refresh token) |
| POST | `/auth/logout` | auth (отменя refresh) |
| GET | `/auth/me` | auth |

**Зони и места**
| Метод | Път | Достъп |
|---|---|---|
| GET | `/zones` | auth (само активни; Admin може `?includeInactive=true`) |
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
| GET | `/availability?date=&zoneId=&hasEvCharger=&isAccessible=` | auth (места със статус free/taken) |

**Резервации**
| Метод | Път | Достъп |
|---|---|---|
| POST | `/reservations` `{spotId, date}` | Employee/Admin |
| GET | `/reservations/mine?from=&to=&status=&page=` | auth (предстоящи и история) |
| GET | `/reservations/{id}` | собственик/Admin |
| DELETE | `/reservations/{id}` (отказ) | собственик/Admin |
| POST | `/reservations/{id}/accept` | собственик на офертата |
| POST | `/reservations/{id}/decline` | собственик на офертата |

**Чакащ списък**
| Метод | Път | Достъп |
|---|---|---|
| POST | `/waitlist` | auth |
| GET | `/waitlist/mine` | auth (със статус и срок на офертата) |
| DELETE | `/waitlist/{id}` | собственик |

**Админ / дашборд**
| Метод | Път | Достъп |
|---|---|---|
| GET | `/admin/dashboard/occupancy?from=&to=&zoneId=` | Admin (заетост по зона по дни) |
| GET | `/admin/dashboard/top-users?from=&to=&take=` | Admin |
| GET | `/admin/dashboard/summary?from=&to=` | Admin (общи числа + данни за графика) |
| GET | `/admin/reservations?date=&zoneId=` | Admin |
| GET | `/admin/users` (по желание) | Admin |

**Бонус:** вътрешен `ReminderWorker` (без endpoint) — на ден преди, за `Confirmed`.

---

## 6. План за 5 дни

| Ден | Работа | Резултат в края на деня |
|---|---|---|
| **1 — Дизайн + данни + auth** | Финализиране на този документ; ER диаграма (Mermaid); solution + Angular скелет; docker-compose с PostgreSQL; entities, Fluent конфигурации, partial indexes, първа миграция; JWT login/register/refresh, роли, seed на Admin; Swagger | Работеща БД с миграции; логин през Swagger; ER диаграма и списък с endpoint-и (този файл) |
| **2 — Бизнес логика** | CRUD зони/места; availability; резервация, отказ, 409 обработка; чакащ списък (записване, оферта, accept/decline); `OfferExpiryWorker` + lazy проверка; глобален error handler | API, покриващо всички потребителски истории 1–6, 8 (през Swagger) |
| **3 — Тестове + FE скелет** | Unit тестове (правила, оферти с `FakeTimeProvider`); интеграционни тестове с Testcontainers (конкурентност, партиални индекси); дашборд заявки; Angular: routing, auth interceptor (с refresh), guards, логин/регистрация, списък зони/места | Зелени тестове за резервация/конфликт/чакащ списък; фронтенд, който се логва и чете данни |
| **4 — FE резервации + админ** | Екран за наличност (дата, филтри), резервиране, мои резервации + история, отказ, чакащ списък + оферта с обратно броене; админ: зони/места, дашборд с графика (ng2-charts/Chart.js) | Функционално приложение от край до край |
| **5 — Качество, документация, демо** | Ръчно/E2E през основния flow (по желание Playwright); поправки; README; бележка за Copilot; (бонус) email напомняне; подготовка на демо сценарий | README, чиста git история, готово демо; резерв за бъгове |

Буфер: ако Ден 2 закъснее, бонусът и Playwright отпадат първи; дашбордът се свежда до една заявка + една графика.

---

## 7. Ключови тестове

**Unit (xUnit + NSubstitute/FakeTimeProvider; EF InMemory/SQLite НЕ се ползва за индексите):**
- Резервация: валидна дата (днес, +14) се приема; вчера и +15 се отхвърлят; неактивно място/зона се отхвърлят.
- Правило „1 на ден“: втора резервация на същия потребител за деня → отказ.
- Отказ: само собственик/Admin; минала дата не се отказва.
- Чакащ списък: записване е отхвърлено, когато има свободно място; FIFO избор; пропускане на потребител с вече активна резервация; уважаване на EV/accessible филтър.
- Оферта: accept преди срока → `Confirmed`; accept след срока → отказ; decline → следващият получава оферта; изтичане → следващият; празна опашка → мястото е свободно.
- Auth: refresh ротация, повторна употреба на отменен токен, авторизация по роли.

**Интеграционни (WebApplicationFactory + Testcontainers PostgreSQL):**
- **Конфликт:** 20 паралелни `POST /reservations` за същото място/дата → точно един 201, останалите 409.
- **1 на ден при конкурентност:** един потребител, две различни места, паралелно → един успех.
- **Отказ + опашка (race):** два паралелни отказа с двама чакащи → всеки получава различна оферта, никой не се дублира.
- **Оферта държи мястото:** докато има `Pending`, директна резервация на същото място → 409.
- **Освобождаване след отказ:** мястото може да се резервира отново; историята съдържа `Cancelled`.
- **Миграции:** базата се създава от нулата; partial индексите съществуват.
- **Дашборд:** заявките дават очакваните агрегати върху малък seed набор.

**Frontend:** Jasmine тестове за auth interceptor (подмяна на токен/refresh), guard-овете и компонента за оферта с таймер; по желание един Playwright сценарий: регистрация → резервация → отказ → админ дашборд.

---

## Открити рискове
- Partial unique индекси и `xmin` изискват Npgsql-специфична конфигурация; миграциите трябва да се прегледат ръчно.
- Copilot може да предложи „проверка преди запис“ вместо индекс или `InMemory` тестове — и двете да се отхвърлят при review.
- Времева зона и `DateOnly`: „днес“ се определя от настройката на офиса, не от UTC.

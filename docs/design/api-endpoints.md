# ParkEasy — API endpoint-и

Контракт според `docs/spec.md` (секции 1, 3, 4, 5). Всички бизнес маршрути са под `/api`, JSON, грешки като `ProblemDetails`. Операционният `GET /health` е извън `/api` префикса.

Колона „Фаза“ — коя фаза от roadmap-а го имплементира.

## Операционни

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| GET | `/health` | анонимен | Статус на API-то и проверка на връзката с PostgreSQL (200 / 503) | 1 |

## Auth

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| POST | `/api/auth/register` | анонимен | Регистрация на Employee; access токен в тялото, refresh cookie | 2 |
| POST | `/api/auth/login` | анонимен | Вход; access токен в тялото, refresh cookie | 2 |
| POST | `/api/auth/refresh` | анонимен | Чете refresh cookie, ротира го, връща нов access токен | 2 |
| POST | `/api/auth/logout` | анонимен (чете refresh cookie) | Отменя refresh токена и изтрива cookie; не изисква access токен | 2 |
| GET | `/api/auth/me` | auth | Текущ потребител | 2 |

## Зони и места

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| GET | `/api/zones` | auth | Активни зони; Admin може `?includeInactive=true` | 3 |
| POST | `/api/zones` | Admin | Създаване на зона | 3 |
| GET | `/api/zones/{id}` | auth | Зона по Id | 3 |
| PUT | `/api/zones/{id}` | Admin | Редакция на зона | 3 |
| POST | `/api/zones/{id}/deactivate` | Admin | Деактивиране (409 при бъдещи активни резервации/оферти) | 3 |
| POST | `/api/zones/{id}/activate` | Admin | Активиране | 3 |
| GET | `/api/zones/{zoneId}/spots` | auth | Места в зона | 3 |
| POST | `/api/zones/{zoneId}/spots` | Admin | Добавяне на място | 3 |
| PUT | `/api/spots/{id}` | Admin | Редакция на място | 3 |
| POST | `/api/spots/{id}/deactivate` | Admin | Деактивиране (409 при бъдещи активни резервации/оферти) | 3 |
| POST | `/api/spots/{id}/activate` | Admin | Активиране | 3 |

## Наличност

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| GET | `/api/availability?date=&zoneId=&hasEvCharger=&isAccessible=` | auth | Свободни места; първо обработва изтеклите оферти. `canWaitlist` на зона = `total > 0` и `free = 0` и потребителят няма `Pending`/`Confirmed` резервация за деня | 3 |

## Резервации

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| POST | `/api/reservations` | Employee/Admin | Резервация `{spotId, date}` | 3 |
| GET | `/api/reservations/mine?from=&to=&status=&view=history&page=&pageSize=` | auth | Моите резервации и история. `view=history`: дата преди днес (офис ден) ИЛИ статус различен от Pending/Confirmed; total и странициране са върху този филтър; друга стойност на `view` → 400 validation_error | 3 |
| GET | `/api/reservations/{id}` | собственик/Admin | Резервация по Id | 3 |
| DELETE | `/api/reservations/{id}` | собственик/Admin | Отказ (до края на деня на резервацията) | 3 |
| POST | `/api/reservations/{id}/accept` | собственик на офертата | Приемане на оферта (`Pending → Confirmed`); 410 `offer_expired`, 409 `offer_not_pending` | 3 |
| POST | `/api/reservations/{id}/decline` | собственик на офертата | Отказ от оферта (`Pending → Declined`), 204; следва оферта към следващия; `DELETE` на `Pending` е същото | 3 |

## Чакащ списък

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| POST | `/api/waitlist` | auth | Записване `{zoneId, date, requireEvCharger?, requireAccessible?}` | 3 |
| GET | `/api/waitlist/mine` | auth | Моите записи със статус и срок на офертата | 3 |
| DELETE | `/api/waitlist/{id}` | собственик | Напускане на списъка (`Waiting → Cancelled`; `Offered` = decline на офертата; чужд запис → 404) | 3 |

## Админ / дашборд

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| GET | `/api/admin/dashboard/occupancy?from=&to=&zoneId=` | Admin | Заетост по зони/дни | 3 |
| GET | `/api/admin/dashboard/top-users?from=&to=&take=` | Admin | Най-активни потребители | 3 |
| GET | `/api/admin/dashboard/summary?from=&to=` | Admin | Обобщение | 3 |
| GET | `/api/admin/reservations?date=&zoneId=` | Admin | Резервации по дата/зона | 3 |

Бонус: вътрешен `ReminderWorker` (без endpoint) — напомняне ден преди за `Confirmed`.

## Auth контракт

- `register` и `login` връщат access токен (кратък живот, напр. 15 мин) в тялото и поставят refresh токена в cookie: `HttpOnly; Secure; SameSite=Strict; Path=/api/auth`.
- Останалите заявки носят `Authorization: Bearer <access token>`; access токенът не е в cookie.
- Refresh токенът се ротира при всеки `refresh`; в базата се пази само хешът му. Cookie-то се казва `parkeasy_refresh`.
- `logout` е идемпотентен, връща `204` и не изисква access токен: чете само refresh cookie-то, отменя токена и изтрива cookie-то (без cookie или с непознат токен също е `204`).
- `POST /api/auth/refresh`: при липсващ, непознат, изтекъл или отменен токен връща `401 invalid_refresh_token`. Повторна употреба на заменен токен след прозореца за конфликт отменя всички активни токени на потребителя и изтрива cookie-то.
- `refresh_conflict`: `401`, когато представеният токен е заменен преди по-малко от `Jwt:Refresh:ConflictWindowSeconds` (по подразбиране 10 s), например при два едновременни refresh-а (два таба). Нищо не се отменя, cookie-то НЕ се изтрива, защото браузърът вече държи новия токен; клиентът просто повтаря заявката или презарежда сесията.

## Грешки

Всички грешки са `ProblemDetails` с поле `code`.

| Код | Случай |
|---|---|
| 409 `email_taken` | Имейлът вече е регистриран |
| 401 `invalid_credentials` | Грешен имейл или парола (без разкриване кое) |
| 401 `invalid_refresh_token` | Липсващ, непознат, изтекъл или отменен refresh токен |
| 401 `refresh_conflict` | Токенът е заменен току-що (в рамките на прозореца), без отмяна и без изтриване на cookie |
| 400 `validation_error` | Невалидни данни |
| 429 `rate_limited` | Твърде много заявки към login/register |
| 409 `spot_taken` | Мястото вече има активна резервация/оферта за деня |
| 409 `user_already_reserved` | Потребителят вече има `Pending`/`Confirmed` за деня (и при запис в списъка) |
| 409 `spots_available` | `POST /api/waitlist`, докато има свободно подходящо място |
| 409 `no_matching_spots` | `POST /api/waitlist`, когато зоната няма активно място, отговарящо на EV/accessible изискванията |
| 409 `already_waiting` | Потребителят вече е `Waiting`/`Offered` за зоната и деня |
| 409 `has_future_reservations` | Деактивиране на зона/място с бъдещи `Pending`/`Confirmed` |
| 409 `duplicate_name` | Име на зона / етикет на място вече съществува |
| 409 `offer_not_pending` | Резервацията/офертата не е `Pending` (accept/decline/DELETE) |
| 410 `offer_expired` | `accept` на изтекла оферта |
| 400 `date_out_of_range` | Дата извън хоризонта (минала или след +14 дни) |
| 400 `spot_inactive` | Мястото или зоната е неактивна |
| 400 `validation_error` | Невалидни данни |
| 404 `not_found` | Липсващ или чужд ресурс (accept/decline/leave на чужд запис) |
| 403 | Не-Admin към Admin маршрути |
| 503 | `/health`, когато базата е недостъпна (без изтичане на детайли) |

## Поведение

- Lazy изтичане: `availability`, `POST /reservations`, `POST /waitlist`, `accept`/`decline`, `GET /waitlist/mine` и `GET /reservations/mine` първо обработват изтеклите оферти, след което проверяват наличност.
- Хоризонт на резервиране: днес до +14 дни; минали дати и дати след +14 се отхвърлят.
- Настройки: `Waitlist:OfferTtl` (по подразбиране `02:00:00`), `Office:TimeZone`, `Booking:HorizonDays` (14), `Jwt:*` (живот на access и refresh токени).

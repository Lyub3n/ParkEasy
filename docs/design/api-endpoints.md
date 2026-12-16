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
| POST | `/api/auth/logout` | auth | Отменя refresh токена и изтрива cookie | 2 |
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
| GET | `/api/availability?date=&zoneId=&hasEvCharger=&isAccessible=` | auth | Свободни места; първо обработва изтеклите оферти | 3 |

## Резервации

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| POST | `/api/reservations` | Employee/Admin | Резервация `{spotId, date}` | 3 |
| GET | `/api/reservations/mine?from=&to=&status=&page=` | auth | Моите резервации и история | 3 |
| GET | `/api/reservations/{id}` | собственик/Admin | Резервация по Id | 3 |
| DELETE | `/api/reservations/{id}` | собственик/Admin | Отказ (до края на деня на резервацията) | 3 |
| POST | `/api/reservations/{id}/accept` | собственик на офертата | Приемане на оферта (`Pending → Confirmed`) | 3 |
| POST | `/api/reservations/{id}/decline` | собственик на офертата | Отказ от оферта (`Pending → Declined`) | 3 |

## Чакащ списък

| Метод | Път | Достъп | Описание | Фаза |
|---|---|---|---|---|
| POST | `/api/waitlist` | auth | Записване `{zoneId, date, requireEvCharger?, requireAccessible?}` | 3 |
| GET | `/api/waitlist/mine` | auth | Моите записи със статус и срок на офертата | 3 |
| DELETE | `/api/waitlist/{id}` | собственик | Напускане на списъка | 3 |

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
- Refresh токенът се ротира при всеки `refresh`; в базата се пази само хешът му.

## Грешки

Всички грешки са `ProblemDetails`.

| Код | Случай |
|---|---|
| 409 `spot_taken` | Мястото вече има активна резервация/оферта за деня |
| 409 `user_already_reserved` | Потребителят вече има `Pending`/`Confirmed` за деня |
| 410 / 409 | `accept` на вече изтекла оферта |
| 403 | Не-Admin към Admin маршрути |
| 503 | `/health`, когато базата е недостъпна (без изтичане на детайли) |

## Поведение

- Lazy изтичане: `availability`, `POST /reservations`, `POST /waitlist`, `accept`/`decline`, `GET /waitlist/mine` и `GET /reservations/mine` първо обработват изтеклите оферти, след което проверяват наличност.
- Хоризонт на резервиране: днес до +14 дни; минали дати и дати след +14 се отхвърлят.
- Настройки: `Waitlist:OfferTtl` (по подразбиране `02:00:00`), `Office:TimeZone`, `Booking:HorizonDays` (14), `Jwt:*` (живот на access и refresh токени).

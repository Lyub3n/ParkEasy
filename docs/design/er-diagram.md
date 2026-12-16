# ParkEasy — ER диаграма

Модел на данните според `docs/spec.md` (секции 2 и 3). Имплементира се във Фаза 2 (EF Core Code First).

Легенда: `PK` — първичен ключ, `FK` — външен ключ, `UK` — уникално ограничение. Всички `*At` са `timestamptz` (UTC); enum-ите се съхраняват като string.

```mermaid
erDiagram
    User ||--o{ RefreshToken : "има"
    Zone ||--o{ Spot : "съдържа"
    Spot ||--o{ Reservation : "се резервира"
    User ||--o{ Reservation : "прави"
    Zone ||--o{ WaitlistEntry : "има чакащи"
    User ||--o{ WaitlistEntry : "чака"
    Reservation |o--o{ WaitlistEntry : "OfferedReservationId"

    User {
        Guid Id PK
        string Email UK "256, lower-case"
        string PasswordHash
        string FullName "100"
        string Role "Employee | Admin"
        DateTime CreatedAt
    }

    RefreshToken {
        Guid Id PK
        Guid UserId FK
        string TokenHash UK
        DateTime ExpiresAt
        DateTime RevokedAt "nullable"
        string ReplacedByTokenHash "nullable"
        DateTime CreatedAt
    }

    Zone {
        Guid Id PK
        string Name UK "100"
        string Description "nullable"
        bool IsActive
    }

    Spot {
        Guid Id PK
        Guid ZoneId FK
        string Label "20, UK заедно със ZoneId"
        bool HasEvCharger
        bool IsAccessible
        bool IsActive
    }

    Reservation {
        Guid Id PK
        Guid SpotId FK
        Guid UserId FK
        DateOnly Date
        string Status "Pending | Confirmed | Cancelled | Expired | Declined"
        string Source "Direct | Waitlist"
        DateTime OfferExpiresAt "nullable, задължително за Pending"
        DateTime CreatedAt
        DateTime UpdatedAt
        uint Version "xmin"
    }

    WaitlistEntry {
        Guid Id PK
        Guid ZoneId FK
        Guid UserId FK
        DateOnly Date
        bool RequireEvCharger
        bool RequireAccessible
        string Status "Waiting | Offered | Fulfilled | Expired | Cancelled | Superseded"
        Guid OfferedReservationId FK "nullable"
        DateTime CreatedAt "FIFO"
        uint Version "xmin"
    }
```

## Индекси и ограничения

**Reservation** (гарантират основната стойност — няма две активни резервации за място в ден):

| Име | Дефиниция |
|---|---|
| `UX_Reservation_Spot_Date_Active` | unique `(SpotId, Date)` WHERE `Status IN ('Pending','Confirmed')` |
| `UX_Reservation_User_Date_Active` | unique `(UserId, Date)` WHERE `Status IN ('Pending','Confirmed')` |
| `IX_Reservation_User_Date` | `(UserId, Date DESC)` — история |
| `IX_Reservation_Date_Status` | `(Date, Status)` — дашборд/заетост |
| `IX_Reservation_Pending_Expiry` | `(OfferExpiresAt)` WHERE `Status = 'Pending'` |
| CHECK | `(Status <> 'Pending') OR (OfferExpiresAt IS NOT NULL)` |

**WaitlistEntry:**
- unique `(UserId, ZoneId, Date)` WHERE `Status IN ('Waiting','Offered')`;
- FIFO индекс `(ZoneId, Date, CreatedAt)` WHERE `Status = 'Waiting'` (tie-break по `Id`).

**Други:**
- `Spot`: unique `(ZoneId, Label)`; индекс `(ZoneId, IsActive)`.
- `User.Email` — unique; `Zone.Name` — unique; `RefreshToken.TokenHash` — unique.

## Конкурентност

`Version` в `Reservation` и `WaitlistEntry` е конфигурирано с `IsRowVersion()` и Npgsql го мапва към системната колона `xmin`. Ползва се само за конкурентни accept/decline/cancel/expire на една и съща оферта; при `DbUpdateConcurrencyException` операцията се презарежда и решава спрямо актуалния статус.

## Статуси

- `Reservation.Status`: `Pending` (оферта), `Confirmed`, `Cancelled`, `Expired`, `Declined`.
- `Reservation.Source`: `Direct`, `Waitlist`.
- `WaitlistEntry.Status`: `Waiting`, `Offered`, `Fulfilled`, `Expired`, `Cancelled`, `Superseded` (затворено автоматично, защото потребителят получи `Confirmed` резервация за деня).

## Бележки

- `Pending` резервация е оферта, която **държи** мястото; затова участва в същите unique индекси като `Confirmed`.
- Delete behavior: `Restrict` за Zone→Spot, Spot→Reservation, User→Reservation (и за Zone/User→WaitlistEntry); `Cascade` само за User→RefreshToken. Зони и места се деактивират, не се трият.

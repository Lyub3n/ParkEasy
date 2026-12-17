# Phase 5: Frontend — резервации и админ част - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Служителят резервира и отказва място от плочките, записва се в чакащ списък, вижда и приема/отказва оферти, и вижда предстоящите и миналите си резервации. Админът вижда дашборд (заетост, най-активни потребители, график) и управлява зони и места от UI. Backend DTO-тата от Фаза 2/3 се ползват както са. Единственото изключение е малката backend добавка `view=history` (D-01), която е отделен план и commit преди екраните.

</domain>

<decisions>
## Implementation Decisions

### Backend добавка (отделен план и commit преди екраните)
- **D-01:** `GET /api/reservations/mine` приема `view=history`: дата преди днес ИЛИ статус различен от `Pending` и `Confirmed`. Страниране и `total` са върху този филтър. Добави тестове и обнови `docs/spec.md` и `docs/design/api-endpoints.md`.

### Резервиране и отказ (плочки)
- **D-02:** „Резервирай“ е само на свободна плочка и отваря диалог с място, зона и дата. Бутонът е блокиран, докато се изпраща (без двоен клик). Успех: snackbar и обновяване на данните.
- **D-03:** Активната резервация за датата идва от `/reservations/mine?from=D&to=D`. Ако има такава, „Резервирай“ се скрива и се показва защо.
- **D-04:** `state=mine` е и `Pending`, и `Confirmed`. При `Confirmed` плочката има „Откажи“; при `Pending` има „Приеми“ и „Откажи“.
- **D-05:** При 409, 410, мрежова грешка или 5xx данните се зареждат наново, защото действието може да е минало. Няма автоматично повторение на POST.

### Чакащ списък и оферти
- **D-06:** „Запиши ме“ е в заглавието на зоната при `canWaitlist=true`. Изискванията за EV и достъпност идват от филтрите и се показват в диалога. Ако потребителят вече чака със статус Waiting (`/waitlist/mine`), вместо бутона пише „Чакате“ с „Напусни“; при статус Offered пише „Имате оферта“ без „Напусни“ (напускането би отказало офертата мълчаливо).
- **D-07:** Офертата е жълт банер в Наличност и Моите резервации, плюс брояч в менюто. Проверка на всеки 30 сек, само при влязъл потребител и видим таб; при нова или изчезнала оферта Наличност презарежда местата и резервацията за датата.
- **D-08:** Обратно броене до `OfferExpiresAt`. На 0 бутоните се блокират, пише „Офертата изтече.“ и данните се обновяват веднъж за оферта; изтеклата остава видима до следващия отговор на сървъра. Диалогът за отказ казва, че човекът излиза от опашката.
- **D-09:** Без позиция в опашката (API-то не я връща). Показва се откога чака.
- **D-10:** При logout И при смяна на `user.id` (напр. друг вход в друг таб, върнат при refresh) се изчистват всички данни, проверката спира/рестартира, данните на отворения екран се презареждат, а късен отговор за стария потребител се игнорира — следващият потребител не вижда чужди данни. — **Reversibility:** costly — сигурностна гаранция между потребители.

### Моите резервации (`/my-reservations`)
- **D-11:** Секции: Оферти, Предстоящи (`Confirmed` от днес, най-близката първа), Чакам за място и История (`view=history`, страници по 10). Всички статуси са на български. Действията (оферта, отказ, напускане) презареждат всички засегнати секции, включително История.
- **D-12:** Всяка секция има свои зареждане, празно и грешка (с „Опитай пак“).

### Админ дашборд (`/admin/dashboard`, `adminGuard`)
- **D-13:** Период: „Следващите 14 дни“ (по подразбиране), „Последните 7“, „Последните 30“. „Днес“ е според `Europe/Sofia`. Периодът е в URL.
- **D-14:** KPI: заетост днес, резервации, чакащи в момента, % откази = `cancellations / totalReservations`; при 0 показва „-“. Occupancy от API-то е 0..1, не процент.
- **D-15:** Графика по дни = сбор `Confirmed` / сбор `activeSpots` за всички зони (не средно от процентите). CSS или SVG, без нова библиотека, с таблица за екранни четци.
- **D-16:** Топ потребители и заетост по зони. Над 80% е амбър, с текст, не само цвят. Лентата спира на 100%, числото показва реалната стойност.

### Админ зони и места (`/admin/zones`, `adminGuard`)
- **D-17:** Master-detail по 004-A; избраната зона е в URL. Превключвател за неактивни; създаване и редакция в диалог. `duplicate_name` се показва на полето.
- **D-18:** Деактивирането иска потвърждение; за зона пише, че чакащите се отписват. 409 `has_future_reservations` е червен банер и нищо не се променя.
- **D-19:** В неактивна зона личи, че местата ѝ не са достъпни, дори да са активни.

### Навигация и структура
- **D-20:** Наличност и Моите резервации за всички; Дашборд и Зони само за Admin. На телефон е меню. Всички нови маршрути са lazy.
- **D-21:** Продължават D-01..D-17 от Фаза 4 (токен в памет, филтри в URL, `Europe/Sofia`, превод на `code` към български, loading/empty/error състояния, плочка с input/output).

### Тестове (QA-05)
- **D-22:** Interceptor и guards вече са готови (Фаза 4) — не се дублират. Нови: резервиране, отказ, двоен клик, всеки 409 и 410, записване с филтри, изтичане на оферта, спиране на проверката и чисти данни при logout, изчисленията в дашборда, 409 при деактивиране.

### Планове и изпълнение
- **D-23:** Отделни планове и commit-и, изпълнение един по един: (1) backend добавка; (2) резервиране и отказ; (3) чакащ списък и оферти; (4) Моите резервации; (5) админ зони; (6) админ дашборд.

### the agent's Discretion
- Имена на файлове/сервизи, конкретни Material компоненти, точна структура на DTO интерфейсите (по реалния backend), механизъм за брояч и 30-секунден polling, избор между CSS и SVG за графиката.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Спецификация и API
- `docs/spec.md` — правила за резервации, оферти, чакащ списък; да се обнови (D-01)
- `docs/design/api-endpoints.md` — endpoint-и и кодове на грешки (reservations, waitlist, zones/spots, admin/dashboard); да се обнови (D-01)
- `docs/assignment.md` — задание

### UI дизайн
- `.github/skills/sketch-findings-ParkEasy/SKILL.md` — обща посока
- `.github/skills/sketch-findings-ParkEasy/references/employee-flows.md` — 002-C плочки/зони, 003-A оферта и Моите резервации
- `.github/skills/sketch-findings-ParkEasy/references/admin.md` — 004-A зони/места, 005-A дашборд
- `.github/skills/sketch-findings-ParkEasy/references/theme.md` — indigo/teal тема
- `.github/skills/sketch-findings-ParkEasy/sources/003-my-reservations/`, `004-admin-zones-spots/`, `005-admin-dashboard/` — оригинални HTML скици

### Планиране и предишни решения
- `.planning/REQUIREMENTS.md` — RES-06, WAIT-08, DASH-01..03, QA-05
- `.planning/ROADMAP.md` — Phase 5 цели и критерии
- `.planning/phases/04-frontend-skelet-i-osnovni-ekrani/04-CONTEXT.md` — auth, филтри, плочки (D-12), състояния, превод на грешки
- `.planning/phases/03-backend-biznes-logika-i-testove/03-CONTEXT.md` — оферти, чакащ списък, кодове на грешки, Europe/Sofia
- `.planning/phases/02-backend-danni-i-autentikatsiya/02-CONTEXT.md` — токени, cookie, ProblemDetails `code`

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/parkeasy-web` — Angular 22 standalone, Material/CDK, Karma+Jasmine; готови auth interceptor, guards (`authGuard`, `guestGuard`, `adminGuard`), екран Наличност с плочки (готови за действия, D-12 от Фаза 4), общ превод на `code`.
- `src/ParkEasy.Api` — готови endpoint-и за reservations, waitlist, zones/spots и `admin/dashboard`.

### Established Patterns
- Signals за състояние, RxJS за HTTP, Reactive Forms, `core/` `features/` `shared/`, lazy routes.
- ProblemDetails с `code`; 404 за чужд ресурс.

### Integration Points
- `GET /api/availability`, `/api/reservations/mine`, `/api/waitlist/mine`, `/api/admin/dashboard/{occupancy,top-users,summary}`, `/api/zones`, `/api/spots`.
- Backend добавката `view=history` в `reservations/mine` (D-01).

</code_context>

<specifics>
## Specific Ideas

Ползвай реалните DTO-та от backend-а като източник на типовете. Офертата е жълт банер (sketch 003-A), не само диалог.

</specifics>

<deferred>
## Deferred Ideas

- Админ списък с резервации (`/api/admin/reservations`) — извън обхвата.
- WebSocket/реално време и имейл известия — извън обхвата.
- Демо данни — Фаза 6.

</deferred>

---

*Phase: 5-Frontend — резервации и админ част*
*Context gathered: 2026-12-17*

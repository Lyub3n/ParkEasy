# Phase 4: Frontend — скелет и основни екрани - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Потребителят може да се регистрира, да влезе в Angular приложението (сесията се възстановява след презареждане) и да разглежда наличните места за дата (днес..+14 дни), филтрирани по зона и EV/достъпност. Във Фазата плочките са само за преглед; резервации, чакащ списък, история и админ UI са във Фаза 5. Backend договорът (DTO-тата от Фаза 2/3) е готов и се ползва както е. Единственото изключение е малката backend поправка в D-31..D-33.

</domain>

<decisions>
## Implementation Decisions

### Сесия и auth interceptor
- **D-01:** Access токенът е само в паметта (signal в `AuthService`), никога в localStorage/sessionStorage. — **Reversibility:** costly — сигурностна гаранция от проекта (refresh в httpOnly cookie).
- **D-02:** При старт `provideAppInitializer` вика `POST /api/auth/refresh`. 401 = гост, без съобщение. При мрежова грешка приложението пак се зарежда.
- **D-03:** При 401 се прави един общ refresh за всички паралелни заявки, после всяка се повтаря само веднъж. 401 от `login`, `register`, `refresh` и `logout` не пуска refresh (без цикъл).
- **D-04:** При code `refresh_conflict`: изчакай ~300 ms и опитай refresh още веднъж.
- **D-05:** Неуспешен refresh с 401 изчиства сесията и води към `/login?returnUrl=...`. Мрежова грешка или 5xx не изкарва потребителя.
  - *Clarification (not a changed decision):* само interceptor-ът добавя `reason=expired` към `/login` (`/login?reason=expired[&returnUrl=...]`). `authGuard` пренасочва само с `returnUrl` (без `reason`), затова гост, който отваря защитена страница, не вижда съобщението „Сесията ви изтече“.
- **D-06:** `returnUrl` приема само вътрешни пътища. Токенът се праща само към `/api`.
- **D-07:** `authGuard`, `guestGuard`, `adminGuard`. Вход и регистрация водят към `/availability` (или към валиден `returnUrl`).

### Екран наличност
- **D-08:** Филтрира сървърът (`free` и `canWaitlist` зависят от филтрите), не клиентът.
- **D-09:** Дата, зона, EV и достъпност са в URL query параметри; невалидните се заменят с подразбиране. При бърза смяна старата заявка се отменя (`switchMap`).
- **D-10:** „Днес“ се смята в `Europe/Sofia`, не в зоната на браузъра. Датата се праща като `yyyy-MM-dd` от локалните части, без `toISOString()`.
- **D-11:** Избор от днес до +14 дни. Списъкът със зони идва от `GET /api/zones`.

### Плочки
- **D-12:** Във Фаза 4 само преглед: `free`, `taken`, `mine`, `offered`, с икона и текст, не само цвят. Без неработещи бутони. Компонентът на плочката е готов да приеме действия във Фаза 5 (input/output, без да се чупи API-то му).

### Структура и тема
- **D-13:** `core/` (auth, api, layout), `features/` (auth, availability), `shared/`. Standalone, lazy routes, signals за състояние, RxJS за HTTP, без NgRx, Reactive Forms.
- **D-14:** Тема indigo/teal по sketch-а (`sketch-findings-ParkEasy`) вместо сегашната blue/cyan. Интерфейс на български, bg locale, седмица от понеделник. Работи и на телефон.

### Състояния и форми
- **D-15:** Всеки екран с данни: зареждане, празно и грешка с „Опитай пак“. Празно заради филтър има „Изчисти филтрите“. Зони с `total = 0` не се показват при активен филтър.
- **D-16:** Един общ превод на `code` към съобщение на български. 429 показва след колко секунди да се опита пак, по `Retry-After`.
- **D-17:** Валидация като в backend-а: валиден email, парола поне 8, име до 100 знака. `email_taken` се показва на полето. Бутонът е блокиран, докато се изпраща.

### Тестове (във Фаза 4)
- **D-18:** Interceptor: прикачване на токен, един refresh при паралелни 401, без цикъл, `refresh_conflict`, неуспешен refresh.
- **D-19:** Guards, returnUrl, възстановяване на сесия, дата около полунощ, филтри и URL.
- **D-20:** Тестът за екрана за резервация остава във Фаза 5 (QA-05).

### Backend поправка (отделен план и commit преди екрана)
- **D-31:** `canWaitlist` е true само ако `total > 0`, `free = 0` и потребителят няма активна резервация за датата.
- **D-32:** `POST /api/waitlist` връща 409 `no_matching_spots`, когато зоната няма активно място, отговарящо на изискванията.
- **D-33:** Добави тестове и обнови `docs/spec.md` и `docs/design/api-endpoints.md` (вкл. новия код в списъка с грешки).

### the agent's Discretion
- Имена на файлове/сервизи, конкретни Material компоненти, точна структура на DTO интерфейсите (по реалния backend), механизъм за превод на кодовете.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Спецификация и дизайн
- `docs/spec.md` — auth (cookie/refresh), endpoint-и, настройки
- `docs/design/api-endpoints.md` — endpoint-и и грешки; да се обнови (D-32)
- `docs/assignment.md` — задание

### UI дизайн
- `.github/skills/sketch-findings-ParkEasy/SKILL.md` и `references/auth.md`, `references/employee-flows.md`, `references/theme.md` — решения 001-A (вход), 002-C (зони с плочки), indigo/teal
- `.planning/sketches/themes/default.css`, `.planning/sketches/themes/shared.css` — компоненти и цветове

### Планиране и предишни решения
- `.planning/REQUIREMENTS.md` — RES-01, RES-02
- `.planning/ROADMAP.md` — Phase 4 цели и критерии
- `.planning/phases/02-backend-danni-i-autentikatsiya/02-CONTEXT.md` — токени, cookie, грешки (`code`), rate limiting
- `.planning/phases/03-backend-biznes-logika-i-testove/03-CONTEXT.md` — D-13 (наличност), D-18 (кодове на грешки), D-11 (Europe/Sofia)

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `src/parkeasy-web` — Angular 22 (standalone), Angular Material/CDK 22, Karma+Jasmine, `proxy.conf.json` към API порт 5080; още без features.
- `src/ParkEasy.Api` — готови endpoint-и за auth, zones, availability, waitlist.

### Established Patterns
- Cookie `Secure; HttpOnly; SameSite=Strict; Path=/api/auth`; ProblemDetails с `code`; 404 за чужд ресурс.

### Integration Points
- Angular dev proxy → API; `GET /api/availability` (групиран по зони, места `free|taken|mine|offered`); малка промяна в availability/waitlist логиката (D-31, D-32).

</code_context>

<specifics>
## Specific Ideas

Backend поправката е отделен план и commit преди екрана за наличност. Реалните DTO-та от backend-а са източникът на типовете във frontend-а.

</specifics>

<deferred>
## Deferred Ideas

- Действия върху плочките (резервация, отказ, чакащ списък) — Фаза 5.
- Тест за екрана за резервация — Фаза 5.

</deferred>

---

*Phase: 4-Frontend — скелет и основни екрани*
*Context gathered: 2026-12-17*

# ParkEasy

Система за резервация на паркоместа в офис.

## Бърз старт (от чисто клониране)

Всички команди са за PowerShell.

**Изисквания:** .NET SDK 10, Node.js с npm, Docker, **PowerShell 7** (командата за генериране на `Jwt:Key` използва `RandomNumberGenerator.GetBytes`, който не е наличен в Windows PowerShell 5.1).

Всички команди по-долу се изпълняват от **корена на хранилището**.

1. Клониране:

   ```powershell
   git clone https://github.com/Lyub3n/ParkEasy.git
   Set-Location ParkEasy
   ```

2. База данни (PostgreSQL на host порт **5433**):

   ```powershell
   Copy-Item .env.example .env
   # редактирайте .env и задайте собствена парола вместо change-me
   docker compose up -d --wait
   ```

   `--wait` връща управлението едва когато базата е готова, така че API-то да не стартира преди нея.

3. Тайни на API (user-secrets, ключовете са с двоеточие). Стойностите по-долу са само примери. `Password` в connection string-а трябва да съвпада с `POSTGRES_PASSWORD` от `.env`:

   ```powershell
   dotnet user-secrets set --project src/ParkEasy.Api "ConnectionStrings:Default" "Host=localhost;Port=5433;Database=parkeasy;Username=parkeasy;Password=YOUR_PASSWORD"
   dotnet user-secrets set --project src/ParkEasy.Api "Jwt:Key" "<генерирана-стойност>"
   dotnet user-secrets set --project src/ParkEasy.Api "Seed:Admin:Email" "admin@example.com"
   dotnet user-secrets set --project src/ParkEasy.Api "Seed:Admin:Password" "YOUR_ADMIN_PASSWORD"
   ```

   `Jwt:Key` трябва да е поне 32 байта (UTF-8), иначе API-то не стартира. Случайна стойност (64 знака, PowerShell 7):

   ```powershell
   [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
   ```

4. Backend (http://localhost:5080). Изисква **свой терминал, който остава отворен** докато работите:

   ```powershell
   dotnet run --project src/ParkEasy.Api
   ```

5. Frontend (http://localhost:4200, проксира `/api` към порт 5080). Отворете **втори терминал** (също от корена на хранилището), който остава отворен:

   ```powershell
   npm --prefix src/parkeasy-web install
   npm --prefix src/parkeasy-web start
   ```

## Какво е

ParkEasy е уеб приложение за резервация на паркоместа за служители: резервация по дни, чакащ списък с оферти при освободено място и административен панел. Основното правило: никога две активни резервации за едно място в един ден.

## Стек и архитектура

- Backend: ASP.NET Core (.NET 10), EF Core, PostgreSQL 17, JWT автентикация.
- Frontend: Angular (Angular Material), в `src/parkeasy-web`.
- Тестове: xUnit + Testcontainers (backend) и Angular unit тестове.
- Документи: [docs/spec.md](docs/spec.md), [docs/assignment.md](docs/assignment.md), [ER диаграма](docs/design/er-diagram.md), [API endpoints](docs/design/api-endpoints.md).

Архитектура: модулен монолит - един ASP.NET Core API, разделен на функционални модули (Auth, Availability, Reservations, Waitlist, Zones, Dashboard), върху една PostgreSQL база. Двойно резервиране се предотвратява на ниво база данни с частични уникални индекси върху активните резервации (по потребител и ден, и по място и ден), така че дори при едновременни заявки втората се отхвърля. При освободено място първият в чакащия списък получава оферта с ограничено време (`Waitlist:OfferTtl`); ако не я приеме, мястото се предлага на следващия. Изтичането на оферти се обработва и от фонов worker (`Waitlist:Worker:Enabled`, `IntervalSeconds`), а освен това мързеливо при всяка конкурентна операция.

## Портове

| Услуга | Адрес |
|--------|-------|
| PostgreSQL (docker) | localhost:5433 |
| API | http://localhost:5080 |
| Frontend | http://localhost:4200 |

## Първи администратор

Създава се при старт на API-то в Development от user-secrets `Seed:Admin:Email` и `Seed:Admin:Password` (виж „Бърз старт“). Влизате с тях през страницата за вход (полета Имейл и Парола).

## Демо данни

По желание, само в Development. Включват се с user-secrets (спрете и стартирайте отново API-то):

```powershell
dotnet user-secrets set --project src/ParkEasy.Api "Seed:Demo:Enabled" "true"
dotnet user-secrets set --project src/ParkEasy.Api "Seed:Demo:Password" "YOUR_DEMO_PASSWORD"
```

- Създават се 8 служители: anna.demo, boris.demo, vera.demo, georgi.demo, daniela.demo, emil.demo, zhana.demo, iliya.demo (всички `@example.com`) със споделената парола от `Seed:Demo:Password` (поне 8 знака).
- Резервациите (30 дни история и предстоящи) се добавят само ако таблицата Reservations е празна.
- Zone C се оставя свободна (C1 със зарядна станция и C2 за хора с увреждания), за да започне демото чисто.
- Демо акаунтите **не** се използват като двамата служители в демото: може вече да имат резервация за деня и тогава не могат да се запишат в чакащия списък. Регистрирайте нови.

## Тестове

```powershell
dotnet test ParkEasy.sln
npm --prefix src/parkeasy-web test
```

Ръчният сценарий от край до край е в [docs/e2e-checklist.md](docs/e2e-checklist.md). Попълва се от човек, не автоматично.

## Проблеми

- **Порт зает:** 5433, 5080 или 4200 се използват от друг процес. Спрете го или сменете порта в конфигурацията.
- **Липсват user-secrets:** API-то не стартира без `ConnectionStrings:Default` и `Jwt:Key`.
- **Jwt:Key твърде къс:** минимум 32 байта (UTF-8); генерирайте го с командата от „Бърз старт“.
- **Няма вход като администратор:** проверете `Seed:Admin:Email` и `Seed:Admin:Password` и рестартирайте API-то.

## Нова (празна) база

**ВНИМАНИЕ: `docker compose down -v` изтрива ВСИЧКИ данни на ParkEasy (volume `parkeasy-pgdata`).** Изпълнявайте го само ако наистина искате празна база:

```powershell
docker compose down -v
docker compose up -d --wait
dotnet run --project src/ParkEasy.Api
```

Миграциите и началните данни се прилагат при старта на API-то в Development.

## Бележка за Copilot

<!-- COPILOT-NOTE-PLACEHOLDER -->
TODO: авторът поставя тук собствен текст за работата с Copilot.

## Демо сценарий (15-20 минути)

Нужни са два браузърни сеанса за двама служители (обикновен прозорец и private window или втори браузър) и администратор. В обвивката, от която стартирате API-то, задайте кратко време на офертата (по подразбиране е 2 часа); двойното подчертаване е правилно само защото е променлива на средата:

```powershell
$env:Waitlist__OfferTtl = "00:02:00"
dotnet run --project src/ParkEasy.Api
```

| Минута | Стъпка |
|--------|--------|
| 0-3 | **Регистрация.** Отворете `/register`: полета Име, Имейл, Парола, бутон Регистрация. Служител 1 (прозорец 1) и служител 2 (прозорец 2), нови `@example.com` потребители. |
| 3-5 | **Резервация.** Прозорец 1, меню Наличност. Zone C има 2 места: C1 (зарядна станция) и C2 (достъпно). На C1 натиснете Резервирай, в диалога „Резервиране на място“ пак Резервирай. Съобщение: „Мястото е резервирано.“ |
| 5-7 | **Конфликт (по избор).** В прозорец 2, заредена преди стъпка 2 (C1 още се води свободно), натиснете Резервирай на C1 и потвърдете. Очаквана грешка в диалога: „Мястото вече е резервирано.“, после данните се опресняват. |
| 7-10 | **Чакащ списък.** Прозорец 2, Наличност: включете чипа „⚡ Зарядна станция“ (по избор Зона = Zone C). Zone C показва само C1, 0/1 свободни и значка Пълна. Натиснете Запиши ме, в диалога „Запиши ме в чакащ списък“ (чип Зарядна станция) Запиши ме. Съобщение: „Записахте се в списъка на чакащите.“; в заглавието на зоната: Чакате. Без филтъра за зарядна станция Zone C е 1/2 свободни (C2 е свободно) и бутон Запиши ме не се показва, затова филтърът е задължителен. |
| 10-12 | **Отказ.** Прозорец 1: на C1 натиснете Откажи резервацията, в диалога „Отказване на резервация“ потвърдете с Откажи резервацията. Съобщение: „Резервацията е отказана.“ |
| 12-15 | **Оферта.** Прозорец 2 получава оферта: банер и плочка с Приеми офертата / Откажи офертата, а зоната показва Имате оферта. Прозорец 2 трябва да е отворен и видим (активен раздел): офертите се опресняват само във видим раздел на всеки 30 секунди, затова офертата може да се появи до около 30 секунди по-късно. Офертата изтича след `Waitlist__OfferTtl`. |
| 15-17 | **Приемане.** Прозорец 2: Приеми офертата. Съобщение: „Мястото е прието.“ Проверете Моите резервации. |
| 17-20 | **Администратор.** Влезте със seed администратора от user-secrets (полета Имейл и Парола), меню Дашборд (и Зони): заетост и данни от демо данните. Изход е в потребителското меню. |

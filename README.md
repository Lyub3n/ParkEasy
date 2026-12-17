# ParkEasy

Система за резервация на паркоместа в офис.

## Бърз старт (от чисто клониране)

Всички команди са за PowerShell.

**Изисквания:** .NET SDK 10, Node.js с npm, Docker.

1. База данни (PostgreSQL на host порт **5433**):

   ```powershell
   Copy-Item .env.example .env
   # редактирайте .env и задайте собствена парола вместо change-me
   docker compose up -d
   ```

2. Тайни на API (user-secrets, ключовете са с двоеточие). Стойностите по-долу са само примери:

   ```powershell
   cd src/ParkEasy.Api
   dotnet user-secrets set "ConnectionStrings:Default" "Host=localhost;Port=5433;Database=parkeasy;Username=parkeasy;Password=YOUR_PASSWORD"
   dotnet user-secrets set "Jwt:Key" "<генерирана-стойност>"
   dotnet user-secrets set "Seed:Admin:Email" "admin@example.com"
   dotnet user-secrets set "Seed:Admin:Password" "YOUR_ADMIN_PASSWORD"
   ```

   `Jwt:Key` трябва да е поне 32 байта (UTF-8), иначе API-то не стартира. Случайна стойност (64 знака):

   ```powershell
   [Convert]::ToBase64String([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(48))
   ```

3. Backend (http://localhost:5080):

   ```powershell
   dotnet run --project src/ParkEasy.Api
   ```

4. Frontend (http://localhost:4200, проксира `/api` към порт 5080):

   ```powershell
   cd src/parkeasy-web
   npm install
   npm start
   ```

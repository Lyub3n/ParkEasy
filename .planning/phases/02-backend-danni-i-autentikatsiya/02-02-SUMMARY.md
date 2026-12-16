---
phase: 02-backend-danni-i-autentikatsiya
plan: 02
subsystem: auth
tags: [jwt, refresh-cookie, rate-limiting, problemdetails, aspnetcore]
requires:
  - phase: 02-01
    provides: entities, AppDbContext, ApiFactory (Testcontainers)
provides:
  - POST /api/auth/register and /api/auth/login
  - JWT bearer authentication, TokenService, RefreshCookie, ApiErrors
  - IP rate limiting policy "auth"
affects: [02-03, 02-04]
tech-stack:
  added: [Microsoft.AspNetCore.Authentication.JwtBearer 10.0.x]
  patterns: [ProblemDetails with code extension, hashed opaque refresh tokens, DataAnnotations validation]
key-files:
  created:
    - src/ParkEasy.Api/Common/ApiErrors.cs
    - src/ParkEasy.Api/Common/JwtOptions.cs
    - src/ParkEasy.Api/Features/Auth/AuthController.cs
    - src/ParkEasy.Api/Features/Auth/AuthService.cs
    - src/ParkEasy.Api/Features/Auth/AuthDtos.cs
    - src/ParkEasy.Api/Features/Auth/TokenService.cs
    - src/ParkEasy.Api/Features/Auth/RefreshCookie.cs
    - tests/ParkEasy.Tests/AuthRegisterLoginTests.cs
  modified:
    - src/ParkEasy.Api/Program.cs
    - src/ParkEasy.Api/appsettings.json
    - src/ParkEasy.Api/ParkEasy.Api.csproj
    - tests/ParkEasy.Tests/Infrastructure/ApiFactory.cs
key-decisions:
  - "Register returns 201; login returns 200"
  - "Rate limiter partitioned by RemoteIpAddress, config RateLimiting:Auth:PermitLimit/WindowSeconds"
requirements-completed: [AUTH-01, AUTH-02]
status: complete
commits: 3
plan_head_before: 7032f107fe5302ce080589d72ce4756a3eca3563
plan_head_after: 073d6fb349f4d32967d3ec3b436faa5b6e1391f3
actuals:
  tokens: 14000
  tasks: 3
  commits: 3
completed: 2026-12-17
---

# Phase 2 Plan 02: Register and Login Summary

Register/login with JWT access tokens (HMAC-SHA256, sub/email/role), SHA-256-hashed opaque refresh tokens in a Secure/HttpOnly/SameSite=Strict/Path=/api/auth cookie, uniform `invalid_credentials`, race-safe `email_taken`, and per-IP rate limiting.

## Setup note
Set the signing key (never in appsettings.json):
`dotnet user-secrets set "Jwt:Key" "<at least 32 bytes>" --project src/ParkEasy.Api`
The app throws InvalidOperationException naming Jwt:Key at startup if missing or under 32 bytes.

## Commits
- f904346 feat: register endpoint (tracer)
- 75678c3 feat: login, uniform errors, duplicate-email tests
- 073d6fb feat: rate limiting and weak-key test

## Deviations from Plan
- Rate-limit config keys were added to appsettings.json in Task 1 (together with Jwt settings) rather than Task 3; the policy itself was wired in Task 3. No behavioral impact.
- Removed `.gitkeep` from Common/ and Features/Auth/ (folders now have files).

## Deferred / Notes
- NuGet warning NU1903 (transitive Microsoft.Bcl.Cryptography 10.0.2, GHSA-jhxf-6qff-p2jg) appears on restore; it was already reported before this plan's work finished (present in both projects). Not addressed — out of scope.

## Known Stubs
None.

## Threat Flags
None beyond plan threat model.

## Test results
`dotnet test ParkEasy.sln`: 21 passed, 0 failed (AuthRegisterLoginTests: 15 incl. theories — register, cookie flags, hashed token, login, duplicate, concurrent duplicate, uniform 401, validation, 429, weak key).

## Self-Check: PASSED

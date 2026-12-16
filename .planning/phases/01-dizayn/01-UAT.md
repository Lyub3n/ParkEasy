---
status: complete
phase: 01-dizayn
source: [01-01-SUMMARY.md, 01-02-SUMMARY.md, 01-03-SUMMARY.md, 01-04-SUMMARY.md, 01-05-SUMMARY.md]
started: 2026-12-16T23:30:00+02:00
updated: 2026-12-16T23:30:00+02:00
---

## Current Test

number: 1
name: Cold Start Smoke Test
expected: |
  Stop any running API/web and the ParkEasy DB container. Run `docker compose up -d`, then start the API
  (http://localhost:5080). Postgres becomes healthy, API boots without errors, and GET /health returns 200 {"status":"OK","database":"up"}.
awaiting: user response

## Tests

### 1. Cold Start Smoke Test
expected: Fresh start of docker compose (port 5433) + API; /health returns 200 with database up.
result: [pending]

### 2. ER diagram
expected: docs/design/er-diagram.md renders a Mermaid erDiagram with all 6 entities, indexes/CHECK, xmin concurrency, status enums and delete behavior.
result: [pending]

### 3. API endpoint list
expected: docs/design/api-endpoints.md lists all spec section 5 endpoints plus GET /health, with access and implementing phase; auth/cookie contract and error codes.
result: [pending]

### 4. Swagger UI
expected: With API running, http://localhost:5080/swagger opens and shows the /health endpoint.
result: [pending]

### 5. Backend tests
expected: `dotnet test` passes (1 test).
result: [pending]

### 6. Angular start page via proxy
expected: With API running, `npm start` in src/parkeasy-web; http://localhost:4200 shows a Material card with the health result (OK / database up).
result: [pending]

### 7. Frontend tests
expected: `ng test` (ChromeHeadless) passes 2/2.
result: [pending]

## Summary

total: 7
passed: 0
issues: 0
pending: 7
skipped: 0

## Gaps

[none yet]

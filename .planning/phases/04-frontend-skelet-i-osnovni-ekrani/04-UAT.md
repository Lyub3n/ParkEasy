---
status: complete
phase: 04-frontend-skelet-i-osnovni-ekrani
source: [04-01-SUMMARY.md, 04-02-SUMMARY.md, 04-03-SUMMARY.md, 04-04-SUMMARY.md]
started: 2026-12-17T02:20:00+02:00
updated: 2026-12-17T02:20:00+02:00
---

## Current Test

[testing complete]

## Tests

### 1. Cold start (API + web)
expected: API and Angular dev server boot cleanly; app loads in the browser.
result: pass

### 2. Register
expected: /register form with Bulgarian copy; validation errors show; an already used email shows the error on the email field; success logs in and redirects.
result: pass

### 3. Login and session restore
expected: Login works, redirects to the requested page (safe returnUrl). Reloading the page keeps you logged in (silent refresh).
result: pass

### 4. Route guards
expected: Logged out, opening /availability redirects to login. Logged in, opening /login redirects away.
result: pass

### 5. App shell
expected: Indigo/teal themed shell with user menu and logout; logout returns to login.
result: pass

### 6. Availability screen
expected: /availability shows zones with spot tiles (icon + text), date picker limited to today..+14 (Monday-first, Bulgarian), readonly input.
result: pass

### 7. Filters and URL state
expected: Zone / EV / accessible filters update the list and are kept in URL query params; reload or share restores them.
result: pass

### 8. Loading, empty and error states
expected: Refetch keeps old zones visible with a thin progress bar; empty state when no matches; error state with a working retry.
result: pass

### 9. Session expiry
expected: When the session expires, you are redirected to login with an "expired" message.
result: pass

## Summary

total: 9
passed: 9
issues: 0
pending: 0
skipped: 0

## Gaps

[none yet]

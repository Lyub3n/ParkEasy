# Auth

## Design Decisions
- 001-A: централна карта 380px (mat-card), лого „🅿 ParkEasy“, полета Имейл/Парола, валидация на blur (имейл формат, парола ≥6), full-width raised бутон „Вход“, линк „Регистрация“ отдолу.

## CSS Patterns
`.center{min-height:100vh;display:flex;align-items:center;justify-content:center}` `.auth{width:380px;max-width:100%}`

## HTML Structures
mat-card > форма > mat-form-field (имейл, парола) > raised бутон; грешка под полето (`.field.err .msg`).

## What to Avoid
- B (split hero): скрива се на мобилен, добавя шум за вътрешно приложение.
- C (табове): смесва два потока в една карта.

## Origin
Sketch 001; sources/001-login/

---
name: sketch-findings-ParkEasy
description: Validated design decisions, CSS patterns, and visual direction from sketch experiments. Auto-loaded during UI implementation on ParkEasy.
---

<context>
## Project: ParkEasy

Вътрешно офис приложение (Angular + Angular Material, български етикети): светло, чисто, Material-стил с indigo основен и teal акцент цвят. Приоритет е яснота на състоянията — свободно/заето/мое, оферта с обратно броене, „зоната е пълна“, отказана деактивация заради бъдещи резервации.

Sketch sessions wrapped: 2026-12-16
</context>

<design_direction>
## Overall Direction

Indigo (#3f51b5) primary, teal (#009688) accent, amber за оферти/предупреждения, червено за грешки. Toolbar 56px в primary цвят, съдържание до 1100px, карти с 1px бордър и лека сянка, uppercase бутони (Material), chips за състояния. Състоянията никога не са само с цвят — винаги текст/икона.
</design_direction>

<findings_index>
## Design Areas

| Area | Reference | Key Decision |
|------|-----------|--------------|
| Auth | references/auth.md | 001-A: централна карта вход, линк към регистрация |
| Employee flows | references/employee-flows.md | 002-C секции по зони с плочки; 003-A банер за оферта най-горе |
| Admin | references/admin.md | 004-A master-detail (зони вляво, mat-table вдясно); 005-A KPI + графика + топ потребители |
| Theme | references/theme.md | Indigo default; shared.css компоненти |

## Theme

Winning theme: `sources/themes/default.css` (компоненти: `sources/themes/shared.css`).

## Source Files

Original sketch HTML (всички варианти) в `sources/`.
</findings_index>

<metadata>
## Processed Sketches

- 001-login
- 002-availability
- 003-my-reservations
- 004-admin-zones-spots
- 005-admin-dashboard
</metadata>

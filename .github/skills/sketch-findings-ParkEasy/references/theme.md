# Theme & shared components

## Design Decisions
Indigo default (`sources/themes/default.css`): primary #3f51b5, accent #009688, warn #f59e0b, danger #d32f2f, success #2e7d32, bg #f5f6fa; Roboto; radius 4/8/12; сенки sm/md/lg. Алтернативата „warm“ е отхвърлена.

## CSS Patterns
Компоненти (toolbar, card, btn raised/warn/accent, chip варианти, field+валидация, table, banner, dialog/scrim, switch, toast) са в `sources/themes/shared.css`; в Angular се мапват към Material (mat-toolbar, mat-card, mat-chip, mat-form-field, mat-table, mat-dialog, MatSnackBar, mat-slide-toggle).

## What to Avoid
Цвят като единствен носител на състояние.

## Origin
Всички скечове; sources/themes/

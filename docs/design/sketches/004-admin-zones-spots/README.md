---
sketch: 004
name: admin-zones-spots
question: "Как админът управлява зони/места, вкл. неактивни с повторно активиране и грешка при бъдещи резервации?"
winner: "A"
tags: [admin, crud]
---

# Sketch 004: Admin zones & spots

## How to View
open .planning/sketches/004-admin-zones-spots/index.html

## Variants
- **A: Master-detail** — зони вляво, места вдясно
- **B: Разгъващи панели** — зона = панел
- **C: Таблица** — плосък списък с места + диалози

## What to Look For
Превключвател „Показвай неактивни“; Активирай/Деактивирай; опитайте да деактивирате зона A или място A-01/B-01 → червено съобщение (409); диалози за нова зона/място.

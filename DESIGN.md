# Design System: SGI Bestiary — Obsidian Grimoire

## 1. Visual Theme & Atmosphere
A high-density, tactical D&D 5e tabletop companion built for the Owlbear Rodeo 520×640px popover and expanded sheet modals. The atmosphere is **Obsidian Grimoire** in dark mode and **Warm Vellum** in light mode: architectural, crisp, high-contrast, and designed for fast one-click combat operations without visual clutter.
- **Density:** Cockpit Dense (8/10) — maximum scannability per vertical pixel with hairline structural dividers instead of heavy nested boxes.
- **Variance:** Controlled Asymmetric (4/10) — aligned typographic hierarchy, fixed-width tabular stat columns, and left-accent turn markers.
- **Motion:** Fluid CSS (5/10) — subtle tactile button presses (`translateY(1px)`), smooth opacity/transform transitions, zero layout shift.

## 2. Color Palette & Roles

### Obsidian Grimoire (Dark Mode — Default inside Owlbear Rodeo)
- **Obsidian Canvas** (`#0F1115`) — Primary popover and modal background (never `#000000`).
- **Slate Surface** (`#161920`) — Primary card, header, and toolbar fill.
- **Elevated Slate** (`#1D212B`) — Active turn cards, modals, dialogs, and hovered interactive rows.
- **Inset Graphite** (`#12151B`) — Form inputs, dice expression bar, and recessed well containers.
- **Hairline Ash** (`#282D3A`) — 1px structural borders and section dividers.
- **Strong Ash** (`#373E4F`) — Focusable input edges and active hairline highlights.
- **Bone Chalk** (`#F1F3F7`) — Primary legible ink and headings.
- **Cool Pewter** (`#939BAD`) — Secondary labels, creature subtypes, metadata captions.

### Warm Vellum (Light Mode)
- **Parchment Canvas** (`#F4F1EA`) — Primary warm neutral background.
- **Alabaster Surface** (`#FCFBF8`) — Primary card and header surface.
- **Elevated Paper** (`#FFFFFF`) — Active dialogs, inputs, and focused cards.
- **Recessed Linen** (`#EAE5DB`) — Segmented tracks, inset wells, and dice bar.
- **Vellum Hairline** (`#D8D1C4`) — 1px structural dividers.
- **Umber Strong** (`#C2B9A8`) — Input borders and active structural outlines.
- **Ironwood Ink** (`#1C1A17`) — Primary high-contrast ink.
- **Stone Sepia** (`#645E54`) — Secondary metadata ink.

### Brand Accent & Desaturated Tactical Telemetry
- **Burnished Crimson (Primary Brand Accent — Dark)** (`#C23B3B`, hover `#D14A4A`) / **Light** (`#A62C2C`, hover `#8E2323`) — Single brand accent for primary CTAs (Spawn, Add to Combat), active navigation tab, crimson stat-block rules, and focus rings. Saturation calibrated below 80%.
- **Verdant Emerald (Vitality / Heal)** (`#2FA877`) — Full HP bars, healing actions, ready status, and successful import states.
- **Tarnished Amber (Active Turn / Warning / Concentration)** (`#D49535`) — Active turn border-left accent (`2px`), concentration pills, injured HP bars, and GM private notes border.
- **Steel Cobalt (Armor Class / Temp HP)** (`#4A8FE7`) — AC shields and temporary HP indicators.

## 3. Typography Rules
- **Display & UI Sans:** `Outfit` (weights 400, 500, 600, 700, 800) — tight tracking (`-0.015em`) on headings, crisp legibility down to `11px` compact badges. `Inter` is explicitly banned.
- **Tabular & Numeric Monospace:** `JetBrains Mono` (weights 500, 600, 700) — mandatory with `font-variant-numeric: tabular-nums` for HP fractions (`27/27`), Armor Class, Initiative scores, Challenge Rating / Level, Ability Modifiers (`+4`), and Dice expressions (`1d20+5`).
- **Hierarchy:** Achieved through subtle weight increments (500 vs 600 vs 700), tabular monospace alignment, and Burnished Crimson section headers rather than oversized text.

## 4. Component Stylings
- **Header & Segmented Nav:** Slim `40px` top bar with brand emblem, compact GM/Player and Scene status pills, and a recessed 5-tab bar (`Biblioteca`, `Cena`, `Combate`, `JSON`, `Config.`) with Burnished Crimson active state and tabular counters.
- **Buttons:** Flat, solid or hairline-outlined, tactile `active:translate-y-[1px]` push feedback, crisp `1px` borders, zero neon outer glows. Primary CTA uses Burnished Crimson (`#C23B3B` / `#A62C2C`); secondary actions use neutral Elevated Slate / Alabaster surfaces with subtle hover tint; semantic damage/heal controls stay compact and desaturated.
- **Cards & Rows:** Hairline `1px` borders (`#282D3A` / `#D8D1C4`), tight `6px`–`10px` radius, zero stacked cards-inside-cards-inside-cards. Active turn card uses an elevated background plus a solid `2px` Tarnished Amber left accent bar and crisp thin HP bar (`4px` height).
- **Inputs & Forms:** Crisp Inset Graphite (`#12151B`) or Elevated Paper (`#FFFFFF`) background with Strong Ash border and Crimson focus ring. Inline error text directly beneath invalid fields — `window.alert` is strictly banned.
- **Loading & Empty States:** Shimmering skeletal rows matching the card silhouette (`sgi-skeleton`) — no generic spinning circles. Empty states use a composed centered icon crest, clear guidance copy, and one direct CTA.

## 5. Layout Principles
- Use `h-dvh` (`100dvh`) flex column shell (`header` + scrollable `main` + persistent bottom `DiceRollerBar` `footer`) tuned for `520px` width without horizontal overflow.
- Strict CSS Grid for ability score matrices (`grid-cols-6`), filter bars, and compact 2-column form sections.
- No overlapping badges or clipped touch targets. Interactive controls maintain clear spacing and `focus-visible` keyboard outlines.

## 6. Motion & Interaction
- Animate strictly via `transform` and `opacity` (150ms–200ms `cubic-bezier(0.22, 1, 0.36, 1)`).
- Tactile press (`translateY(1px)`) on buttons; subtle skeletal shimmer on loading states; instant visual state change when collapsing/expanding tactical turn cards.

## 7. Anti-Patterns (Banned)
- No `#000000` pure black backgrounds.
- No `Inter` font or generic serif fonts (`Times New Roman`, `Georgia`).
- No purple/blue neon "AI glow" gradients or multi-hue rainbow button bars.
- No emojis in UI chrome — use consistent `lucide-react` stroke iconography.
- No external CDN font links inside HTML entrypoints (package fonts locally via `@fontsource` so GitHub Pages subdirectory verification passes cleanly).
- No `window.alert()` dialogs or silent catch blocks swallowing user input errors.

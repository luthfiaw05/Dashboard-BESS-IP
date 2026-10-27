# Design System Master File

> **LOGIC:** When building a specific page, first check `design-system/dashboard-bess-ip/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** Dashboard BESS IP
**Category:** Operational monitoring dashboard (battery energy storage)
**Style:** Vercel Geist, light theme only (no dark mode)
**Source of tokens:** `src/app/globals.css` (Tailwind v4 `@theme`), so use the Tailwind classes, not raw hex

---

## Principles

1. **White and calm.** Pages are `background-200` (#fafafa); cards and panels are `background-100` (#ffffff). Grays carry the UI; color is reserved for meaning (status, data).
2. **Borders over shadows.** Separate surfaces with a 1px border (`border-gray-alpha-400`) or `shadow-border`/`shadow-card`. No large, soft drop shadows.
3. **Dense but readable.** Small type (13–14px labels) with generous line height; numbers in tabular figures (`tabular-nums`).
4. **Color = status.** Green = normal/charging, amber = warning, red = fault/alarm, blue = info/selected/links. Never rely on color alone: pair it with an icon or label.

---

## Color

Scale steps for gray and each accent: 100–300 backgrounds, 400–600 borders, 700–800 solid fills, 900 secondary text, 1000 primary text.

| Role | Class | Value |
|------|-------|-------|
| Page background | `bg-background-200` | #fafafa |
| Card / panel | `bg-background-100` | #ffffff |
| Hover row / subtle fill | `bg-gray-100` | #f2f2f2 |
| Border default | `border-gray-alpha-400` | rgba(0,0,0,.08) |
| Border hover | `border-gray-500` | #c9c9c9 |
| Primary text | `text-gray-1000` | #171717 |
| Secondary text | `text-gray-900` | #666666 |
| Primary button | `bg-gray-1000 text-background-100` | #171717 on white |
| Link / focus / selected | `text-blue-900`, `bg-blue-700` | #0068d6, #0070f3 |
| Success / normal | `green-100` bg, `green-900` text, `green-700` fill | |
| Warning | `amber-100` bg, `amber-900` text, `amber-700` fill | |
| Error / alarm | `red-100` bg, `red-900` text, `red-700` fill | |

Do not use gray-700 or lighter for body text (fails 4.5:1 on white).

Hex values approximate Geist's light palette (Vercel publishes P3 values without hex); adjust in `globals.css` only.

### Chart colors

Series order: `blue-700`, `teal-700`, `purple-700`, `amber-700`, `pink-700`. Gridlines `gray-200`, axis labels `gray-900` at `text-label-12`. Status-coded series (e.g. SoC thresholds) use green/amber/red.

---

## Typography

- **Font:** Plus Jakarta Sans everywhere (`font-sans`), loaded via `next/font` in `layout.tsx`. No monospace face; numbers use `tabular-nums`.

| Utility | Size / line height | Weight | Use |
|---------|--------------------|--------|-----|
| `text-heading-32` | 32 / 40 | 600 | Page title |
| `text-heading-24` | 24 / 32 | 600 | Section title, large KPI value |
| `text-heading-20` | 20 / 26 | 600 | Card title |
| `text-heading-16` | 16 / 24 | 600 | Sub-section |
| `text-heading-14` | 14 / 20 | 600 | Table headers, small titles |
| `text-label-14` | 14 / 20 | 400 | Default UI text, nav |
| `text-label-13` | 13 / 16 | 400 | Meta, table cells |
| `text-label-12` | 12 / 16 | 400 | Captions, axis labels |
| `text-copy-14` | 14 / 24 | 400 | Multi-line paragraphs |
| `text-button-14` | 14 / 20 | 500 | Buttons |

Headings use negative letter-spacing (built into the utilities). Numbers: add `tabular-nums`.

---

## Spacing, radius, elevation

- Spacing: Tailwind 4px scale. Card padding `p-6` (24px), gaps between cards `gap-4`/`gap-6`.
- Radius: `rounded-sm` 6px (buttons, inputs, badges), `rounded-md` 8px (menus), `rounded-lg` 12px (cards, modals).
- Elevation: `shadow-border` (flat), `shadow-card` (cards), `shadow-menu` (popovers/dropdowns), `shadow-modal` (dialogs).
- Max content width: `max-w-7xl` with `px-4 sm:px-6`, the same on every page.

---

## Components

**Button**: height 40px (`h-10 px-4`), small 32px (`h-8 px-3`); `rounded-sm text-button-14 transition-colors duration-150 cursor-pointer`.
- Primary: `bg-gray-1000 text-background-100 hover:bg-gray-1000/90`
- Secondary: `bg-background-100 shadow-border hover:bg-gray-100`
- Tertiary: `hover:bg-gray-alpha-100`
- Error: `bg-red-700 text-white hover:bg-red-900`

**Card**: `rounded-lg bg-background-100 shadow-card p-6`. No lift or scale on hover; if clickable, change the border only (`hover:shadow-[0_0_0_1px_var(--color-gray-500)]`).

**Input**: `h-10 rounded-sm bg-background-100 px-3 text-label-14 shadow-border`, focus uses the global `shadow-focus` ring.

**Badge / status pill**: `rounded-full px-2.5 h-6 text-label-12`, `bg-{color}-100 text-{color}-900`, with a dot or icon.

**Table**: header `text-heading-14 text-gray-900 bg-background-200`, rows `border-b border-gray-alpha-400 hover:bg-gray-100`, numeric columns right-aligned with `tabular-nums`.

**Top bar**: white, `h-16`, bottom border `border-gray-alpha-400`, sticky.

**Icons**: Lucide (or Geist icons), 16px in UI text and 20px in nav, `stroke-width` 1.5–2. No emojis.

---

## Charts

All charts use `PfChart` (`src/components/pf-chart.tsx`), styled after DIgSILENT PowerFactory: black-framed plot area, dotted grid, inward ticks, `[unit]` axis titles, stacked subplots on a shared x-axis, legend under each subplot, title-block footer, crosshair tooltip and a table view. Series colors come from `SERIES` (validated with the dataviz palette checker).

- Time series (power, SoC, energy): line or area chart, area fill at 10–20% opacity.
- Live data: show a "Live"/last-updated label; no flashing; provide pause if auto-updating.
- Always include axis units (kW, kWh, %, °C) and a legend when there are 2+ series.
- Provide a table view or exportable data for accessibility.

---

## Anti-Patterns (Do NOT Use)

- ❌ Dark mode, gradients, glassmorphism, glow effects
- ❌ Heavy drop shadows or hover lift/scale on cards
- ❌ Colored backgrounds for whole sections. Color only for status and data
- ❌ Emojis as icons
- ❌ Gray-700 or lighter for readable text
- ❌ Missing `cursor-pointer` or missing focus states on interactive elements
- ❌ Content jumping when data loads. Use skeletons with a fixed height

---

## Pre-Delivery Checklist

- [ ] Uses token classes from `globals.css` (no stray hex values)
- [ ] Text contrast at least 4.5:1
- [ ] `cursor-pointer` and visible focus on all interactive elements
- [ ] Transitions 150–200ms, `prefers-reduced-motion` respected
- [ ] Status shown with color + icon/label
- [ ] Responsive at 375px, 768px, 1024px, 1440px, with no horizontal scroll
- [ ] Skeletons reserve space for async data

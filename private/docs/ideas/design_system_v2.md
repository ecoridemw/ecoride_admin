# Ecoride Admin Design System (v2 - Modernized)

## Purpose

This document defines the visual and interaction standards for the Ecoride Admin Portal, transitioning the interface to a modern, high-density, shadcn/ui-inspired aesthetic.

The goal is "Operational Fullness": every page must feel complete, utilizing composite layouts (summary cards, charts, and tables) rather than isolated, monolithic components.

---

## 1. Design System North Star

The admin portal is a:

- **Data-Dense Operational Surface:** Prioritizing utility, scanability, and completeness.
- **Component-Driven Interface:** Built on shadcn/ui primitives (Cards, Data Tables, Badges, Dropdowns).
- **Subtly Structured Space:** Utilizing subtle borders and muted backgrounds (`zinc` or `slate` palettes) instead of heavy shadows or gradients to establish hierarchy.

### Core Principles

#### 1.1 The "Finances Page" Standard (Fullness)

No page should consist solely of a table. Every list view (Drivers, Riders, Activity) MUST feature a top row of 3-4 summary metric cards (e.g., Active Drivers, Total Revenue Today, Pending Approvals) to provide immediate context and utilize horizontal space effectively.

#### 1.2 Monochrome with Intentional Color

Remove legacy heavy gradients (e.g., the maroon sidebar). Use a clean, light/dark mode compliant monochrome base. Reserve brand colors (Teal/Red) strictly for primary actions, active states, and critical alerts.

#### 1.3 Reusable Primitives

Rely heavily on standard shadcn/ui layouts:

- `Card`, `CardHeader`, `CardTitle`, `CardContent` for all surface boundaries.
- `Table`, `TableHeader`, `TableRow`, `TableHead`, `TableCell` for data grids.
- `DropdownMenu` for row-level actions (the `...` menu) instead of exposed icon clusters.

---

## 2. Design Tokens (Tailwind / shadcn conventions)

Move away from hardcoded hex values in component classes. Map everything to CSS variables in `globals.css`.

### 2.1 Color Palette

- `--background`: `0 0% 100%` (White) / `224 71% 4%` (Dark)
- `--foreground`: `222.2 47.4% 11.2%` / `213 31% 91%`
- `--card`: `0 0% 100%` / `224 71% 4%`
- `--card-foreground`: `222.2 47.4% 11.2%` / `213 31% 91%`
- `--border`: `214.3 31.8% 91.4%` / `216 34% 17%`
- `--muted`: `210 40% 96.1%` / `223 47% 11%`
- `--primary` (Ecoride Teal): `172 56% 39%`
- `--destructive` (Ecoride Red): `0 84% 60%`

### 2.2 Radius & Elevation

- Replace `--admin-panel-shadow` with subtle borders (`border-border`) and very light shadows (`shadow-sm`).
- `--radius`: `0.5rem` (8px for cards and containers, moving away from the overly rounded 20px look).

### 2.3 Icons

- Absolutely no more custom svg. Only Mui icons
  - Extend the icons barrels
  - Forenav buttons, icons in the buttons must be fontSize 16
  - For icons used in data, fontsize 16 as well.
  
### Refactoring our current buttons, selctiors, search bars and all other toggable/interactive components

- Use shadcn/ui primitives and patterns is also part of this token standardization, but the details of that will be worked out in the implementation phase with the frontend engineer.

---

## 3. Typography & Data Presentation

- **Base Font:** Inter or Geist (cleaner for dense data than Poppins).
- **Data Labels:** Small, uppercase, muted text (`text-xs font-medium text-muted-foreground uppercase tracking-wider`).
- **Data Values:** Standard weight, high contrast (`text-sm font-medium text-foreground`).

### 3.1 Table Architecture

- Remove the heavy teal table headers. Use `bg-muted/50` for table headers with a subtle bottom border.
- Implement sticky headers for long scrolling lists.
- Move actions (Edit, Delete, Verify) into a shadcn `DropdownMenu` triggered by a standard `MoreHorizontal` (three dots) icon at the end of each row to reduce visual clutter.

---

## 4. Layout & Architecture

### 4.1 The Sidebar Shell

- keep the current background as is
- **Badges:** Keep notification badges (like the '8' on Messages), but use the standard shadcn `Badge` component with solid brand colors.
- only this to change is the Shacdn/ui styling of the sidebar buttons - we will keep the same icons and the same structure but we will restyle them to match the shadcn/ui design system - this means removing any custom css classes and replacing them with standard shadcn/ui button styles, and ensuring that active states and hover states are consistent with the new design tokens.

### 4.2 Page Layout Structure

:

1. **Page Header:** Title and global date/status filters.
2. **Metrics Grid:** A `grid-cols-1 md:grid-cols-3 lg:grid-cols-4` layout of `Card` components summarizing the data below.
3. **Data Surface:** The main `Card` containing the filter bar, data table, and pagination footer.

---

## 5. Implementation Checklist

1. Refactor `index.css` to use shadcn/ui CSS variable structures.
2. Strip the sidebar of its background image and gradient; apply standard border and active-state styling.
3. Audit all list pages (Drivers, Riders, Activity) and design 3-4 relevant metric cards to place above the tables.
4. Replace existing custom table markup with standard UI library table components.
5. Consolidate row actions into dropdown menus.

---

## Roles for Implementation

- **Senior Typescript, Vite and Nuxt Engineer (Admin Dashboard):** Responsible for implementing the new design system across the admin dashboard, including refactoring existing components to use shadcn/ui primitives, updating styles to match the new design tokens, and ensuring that all pages adhere to the new layout and typography standards.

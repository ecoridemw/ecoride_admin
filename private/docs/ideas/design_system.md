# Ecoride Admin Design System

## Purpose

This document defines the visual and interaction standards for the Ecoride Admin Portal.

It exists to do four things:

1. Keep all admin routes visually consistent across dashboards, tables, forms, and detail pages.
2. Align page implementation with shared tokens and reusable components already in the codebase.
3. Reduce UI drift as new admin features are added (for example rides activity, finances, and operations pages).
4. Provide practical implementation rules for React + TypeScript + Tailwind contributors.

This file is the source-of-truth for admin visual consistency. If a change intentionally introduces a new pattern, update this document in the same change.

---

## 1. Design System North Star

The admin portal is a:

- Operational control surface for real-time and historical transport workflows.
- Data-first interface where clarity and scanability are prioritized over decorative styling.
- Rounded-panel UI with strong hierarchy and compact desktop density.
- Responsive system that preserves legibility from phone to laptop to large desktop.

### Core Principles

#### 1.1 Operations clarity

Critical information (status, totals, approvals, actions) should be immediately scannable without relying on visual effects.

#### 1.2 Consistency through shared surfaces

Prefer `admin-panel`, `admin-panel-muted`, and `admin-table-shell` before introducing one-off container styles.

#### 1.3 Reusable controls first

Use shared components (`SelectorMenu`, `DateInputField`, `ResponsiveDataSurface`, `ScrollableTabNav`) before custom controls.

#### 1.4 Dense but readable

Desktop pages should support dense workflows while maintaining touch-friendly controls on mobile.

#### 1.5 Role-aware navigation

Sidebar information architecture should remain predictable per role and avoid hidden route islands.

---

## 2. Source of Truth Hierarchy

Implementation references that define this system:

- `src/index.css`: global tokens, radius, panel classes, badges, dark mode adaptation.
- `src/components/layout.css`: sidebar and page transition behavior.
- `src/components/layout.tsx`: role-based nav, badges, shell structure.
- `src/components/selector-menu.tsx`: dropdown visual and behavior patterns.
- `src/components/date-controls.tsx`: date/time control patterns.
- `src/components/responsive-data-surface.tsx`: mobile/desktop data view switching.
- `src/pages/finances-page.tsx`: primary reference for widget and filter composition.
- `src/pages/drivers-page.tsx`, `src/pages/riders-page.tsx`, `src/pages/rides-activity-page.tsx`: canonical table/list patterns.

---

## 3. Design Tokens

### 3.1 Color and Theme Tokens

Defined in `src/index.css`:

- `--teal-card-bg: #2c9c8e`
- `--admin-dark-surface: #080c15`
- `--admin-dark-border: #374151`
- `--admin-dark-text-primary: rgba(255, 255, 255, 1)`
- `--admin-dark-text-secondary: rgba(255, 255, 255, 0.6)`

Status badge palette:

- Green success: `.badge-green`
- Yellow warning: `.badge-yellow`
- Red critical/error: `.badge-red`
- Blue informational: `.badge-blue`
- Gray neutral: `.badge-gray`

### 3.2 Radius Tokens

- `--admin-radius: 20px` (default cards and controls)
- `--admin-radius-lg: 24px` (larger shells)
- `--admin-radius-tight: 6px` (tight utility cases)

### 3.3 Elevation Tokens

- `--admin-panel-shadow: 0 24px 60px -32px rgba(124, 0, 0, 0.377)`
- `--admin-panel-shadow-strong: 0 36px 90px -48px rgba(15, 23, 42, 0.48)`

---

## 4. Typography Rules

- Base family: `Poppins` (global in `src/index.css`).
- Base size: `14px` with compact line height for operational density.
- Page heading utility: `.ecoride-header`.
- Data labels and values:
  - `.ecoride-data-label`
  - `.ecoride-data-value`

### 4.1 Laptop density mode

A laptop-specific media query reduces root font-size to `80%` for mid-width desktop windows to keep dense pages usable.

---

## 5. Surfaces and Layout

### 5.1 Primary surface classes

- `.admin-panel`: default content card for widgets and filters.
- `.admin-panel-muted`: secondary panel for reduced emphasis.
- `.admin-table-shell`: primary shell for data tables and list-heavy views.

### 5.2 Sidebar shell

- Sidebar uses `admin-header-bg` image + gradient treatment.
- Keep collapsed/expanded behavior and mobile slide-in behavior aligned with `layout.tsx` + `layout.css`.

### 5.3 Page transitions

- Use `admin-page-transition` (short, low-latency transition).
- Respect reduced motion preference.

---

## 6. Controls and Inputs

### 6.1 Selector menus

Use `SelectorMenu` with `useDropdownMenu` for controlled, accessible filter dropdowns.

Rules:

- Always provide clear selected labels.
- Close menu on selection.
- Keep option labels concise and sentence case.

### 6.2 Date and date-time inputs

Use `DateInputField` (or `SplitDateTimeField` when date/time are separated).

Rules:

- Validate min/max relationships where relevant.
- Reset pagination when date filters change.

### 6.3 Search and action bars

- Prefer one search input + selector group + reset action.
- Keep controls in one responsive row on desktop and stacked on mobile.

---

## 7. Data Display Patterns

### 7.1 Responsive table/list pattern

Use `ResponsiveDataSurface` for pages that need:

- Card-based mobile presentation.
- Table-based desktop presentation.

### 7.2 Table structure

Recommended conventions:

- Header row with strong contrast (teal-tinted or dark-contrast depending page context).
- Fixed-width columns for predictable scan lines.
- Expandable detail rows for secondary route/timeline context.

### 7.3 Contact data presentation

For user rows (drivers, riders, admins):

- Show both email and phone where available.
- Use `—` fallback for missing values.
- Avoid hiding phone in list rows if the page is used for contact verification.

### 7.4 Pagination

- Keep pagination anchored at the table/list bottom.
- Use rounded buttons with disabled state opacity.

---

## 8. Navigation Architecture

### 8.1 Role-based menus

Sidebar nav is role-scoped:

- Full Admin / Super Admin: operational breadth (drivers, riders, finances, rides activity, configs, messages).
- Corporate Admin: company-specific sections.
- Fleet Manager: fleet-focused subset.

### 8.2 Nav consistency rules

- Every routed page intended for regular usage should have a discoverable sidebar entry for applicable roles.
- Active state logic should account for nested routes.

---

## 9. Motion and Feedback

- Keep transition durations short (`~180ms` to `220ms`).
- Avoid continuous map or chart motion that interrupts operations.
- Use haptics/visual emphasis only when it improves operational awareness.

---

## 10. Accessibility and Usability

- Use semantic table markup for desktop data grids.
- Maintain visible focus and hover states.
- Use text labels for badges/actions, not icon-only controls for core actions.
- Keep mobile touch targets large enough for field operations.

---

## 11. Implementation Checklist

When adding or modifying an admin page:

1. Use shared surfaces and shared controls first.
2. Verify mobile and desktop rendering.
3. Add clear status semantics and fallback values.
4. Keep filter state, pagination, and query refresh behavior predictable.
5. Confirm route discoverability in sidebar for the intended role.
6. Update this design system doc if a new reusable pattern is introduced.

---

## 12. Immediate Standardization Targets

The following areas should continue converging on this system:

- Keep rides activity, riders, and drivers pages aligned on table shell and filter-row composition.
- Standardize contact field handling (email + phone + fallback) across all list pages.
- Reuse finance-style metric widgets where operational summary cards are needed.
- Continue reducing one-off classes when equivalent shared utilities already exist.

---

## 13. Portal Modals & Form Input Standards

All detail entry portals and modal dialogs across all platform areas (including privileged admin modals, scheduling panels, and corporate-scoped pages) follow the `SchedulingPanel` / `Create Promotion` primitive standard:

- **Backdrop Overlay**: `fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm`
- **Modal Surface Container**: `max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl space-y-4`
- **Form Controls**: Use central CSS input classes (`.input`, `.input-promotion`, `.input-corporate`) or `SelectorMenu` (built with `useDropdownMenu()`).
- **Form Labels**: `block text-xs font-semibold text-foreground mb-1`
- **Sub-card Sections**: Group form sections in structured sub-cards (`rounded-xl border border-border bg-card p-4 space-y-3 shadow-sm`) with uppercase section headers.
- **Action Buttons**: Use standard button primitives (`.btn-primary`, `.btn-secondary`, `.btn-green`, `.btn-danger`).

---

## 14. Date Format Specification (`DD-MM-YYYY`)

- **Date Part Standard**: Every single page, table cell, portal, and metadata surface MUST present the date portion using `DD-MM-YYYY` (e.g. `26-07-2026` or `26-07-2026, 22:45:00`).
- **Typography**: Formatted date strings use `text-xs font-mono` for optimal numerical readability across table rows and audit trails.
- **Central Utility**: All date formatting delegates to `formatDate` from `src/utils/formatters.ts` or `formatAdminDate`.

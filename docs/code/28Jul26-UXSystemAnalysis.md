# Ecoride Admin Corporate UX System Analysis

Date: 28 July 2026  
Scope: every TSX page now under `src/pages/corporate/`, plus the two supplied reference screenshots where they illuminate the requested workflows.

## Executive summary

The corporate dashboard already had a strong shared-component foundation, especially for page headers, metrics, tables, pagination, selectors, periods, help content, and status presentation. The audit found that the remaining inconsistencies were concentrated in four areas: native date/time inputs, a locally invented tab strip, repeated card shells, and modal containers that did not follow the established portal standard.

All instances found in the corporate page scope were aligned. The resulting corporate pages use shared primitives in `src/components/` for text, numeric and textarea fields, dates, tabs, cards, metrics, status pills, selectors, period controls, tables, pagination, responsive data surfaces, and help portals. The new centralized form wrappers preserve the repository-defined `input-corporate` styling contract while removing page-local field implementations.

## Reference screenshot observations

### Driver update SMS

The first screenshot showed a mismatch between selection state and recipient state: the dialog reported 52 selected drivers while presenting an empty, invalid phone input. That made a valid bulk selection look incomplete and gave no way to inspect or amend recipients. The corrected flow presents a clickable `Selected N Phone Numbers` badge, opens a portal-based recipient picker, and lets the operator select, remove, clear, or re-add drivers with phone numbers.

### Marketing showcase media

The supplied marketing showcase view showed a comprehensive editor and preview but no reversible action for a newly selected local image. The existing saved-image removal option did not solve this before-save case. The editor now exposes `Clear selected image`, resets the file input, and returns the preview to its non-local-image state without requiring a replacement file.

## Corporate page inventory and audit result

| Page | Existing shared primitives | Finding | Resolution |
| --- | --- | --- | --- |
| `corporate-admin-dashboard-page.tsx` | `PageHeader`, `CorporatePeriodControls`, `MetricsGrid`, `MetricCard`, `DataCard`, standard tables, `StatusPill` | No invented form, date, dropdown, modal, or tab control found. | Retained as the reference implementation. |
| `corporate-admin-rides-page.tsx` | Period controls, `DataSelector`, cards, metrics, pagination, responsive surfaces, standard tables, `StatusPill`, help portal | Search uses the defined `input-corporate` primitive; all complex controls were already shared. | No structural replacement required. |
| `corporate-admin-drivers-page.tsx` | Cards, metrics, pagination, standard tables | Online/offline presentation duplicated semantic status colors. | Replaced availability styling with `StatusPill`. |
| `corporate-admin-department-spending-page.tsx` | Period controls, cards, metrics, standard tables, help portal | No custom dropdown/date/modal implementation found. | No structural replacement required. |
| `corporate-admin-employees-page.tsx` | `DataSelector`, `DepartmentSelector`, cards, metrics, pagination, standard tables | Employee editor used local text-field wrappers, a nonstandard modal shell, and locally colored status states. | Reused `TextInputField`, moved the editor to `document.body` with the standard modal contract, and replaced all semantic badges with `StatusPill`. |
| `corporate-admin-controls-page.tsx` | `SelectorMenu`, `DepartmentSelector`, `StatusPill`, help portal | Local `TextField`/`NumberField` implementations, native time/date fields, and four duplicated card shells bypassed shared primitives. | Replaced them with `TextInputField`, `NumberInputField`, `DateInputField`, and `DataCard`. |
| `corporate-admin-finance-page.tsx` | `PageHeader`, `StatusPill` | Invoice, sustainability, anomaly, and metric shells duplicated the card and metric primitives. | Replaced repeated surfaces with `DataCard` and the local metric implementation with `MetricCard`. |
| `corporate-admin-workforce-page.tsx` | Cards, metrics, `StatusPill`, help portal | Basic text/number fields, two native `datetime-local` wrappers, and a local tab implementation were invented in-page. | Replaced them with shared form fields, `DateInputField`, and `ScrollableTabNav`. |
| `corporate-page.tsx` | Cards, metrics, selector, responsive tables, row actions, help portal | Company editor fields, three inconsistent portal containers, and company/link/import states duplicated shared behavior. | Reused shared text/textarea fields, standardized dialog surfaces, and replaced every semantic state badge with `StatusPill`. |

The operations corporate page also contained two obsolete commented JSX versions of its metrics and filter toolbar. They were removed so future work cannot accidentally revive a second, divergent control implementation.

## Visual and structural findings

### Typography and hierarchy

Corporate pages consistently use `PageHeader` and repository text tokens. No competing heading scale was introduced during the fixes. Modal headings remain compact and subordinate to their page context.

### Color and status semantics

Company active/inactive, employee linked/unlinked and eligibility, driver online/offline, and CSV import states previously encoded semantic color locally. They now flow through `StatusPill`, so tone mapping and dark-mode behavior have one source of truth. Existing deliberate chart and informational colors were left intact.

### Spacing and surfaces

The Controls and Finance pages used several `rounded-2xl ... shadow-sm` shells that recreated the same semantic card. Those have been replaced by `DataCard`, giving the pages the shared radius, padding, border, background, spacing, and shadow contract. Dashboard, Spending, Drivers, Employees, Rides, and Workforce were already substantially aligned.

### Interactive controls

No native `<select>` remains in the corporate page scope. Complex selections use `SelectorMenu`, `DataSelector`, or `DepartmentSelector`. Date and date-time entry uses `DateInputField`; ordinary form entry uses `TextInputField`, `NumberInputField`, or `TextAreaField`. Specialized search-with-icon, checkbox, and file-upload controls retain the approved `input-corporate`/native semantics where a more specialized shared primitive does not exist. Workforce navigation now has tab roles, selection state, keyboard focus behavior, and horizontal overflow handling through `ScrollableTabNav`.

### Modal behavior

All corporate modal overlays now use the shared modal contract: z-index 200, black 50% backdrop, `backdrop-blur-sm`, responsive padding, bounded viewport height, card tokens, border, rounded-xl radius, and shadow-2xl. The employee editor now renders through a body portal, preventing ancestor stacking and overflow rules from clipping it.

## Accessibility and responsive behavior

- `ScrollableTabNav` supplies `role="tablist"`, `role="tab"`, `aria-selected`, focus order, disabled state, and horizontal scrolling.
- `DateInputField` preserves native date/time semantics while centralizing labels, helper text, and focus styling.
- The SMS recipient badge exposes `aria-haspopup="dialog"`; the recipient portal provides a labelled dialog, explicit close control, individual checkboxes, bulk selection, and selection counts.
- Corporate modals remain viewport-bounded and vertically scrollable on small screens.
- Existing responsive tables and mobile cards were retained; no desktop-only replacement was introduced.

## Architecture result

The page layer is now grouped by domain:

- `src/pages/corporate/`
- `src/pages/rides/`
- `src/pages/user-centre/`
- `src/pages/settings/`
- `src/pages/finances/`
- `src/pages/services/`
- `src/pages/root/`

All routes import directly from the new domain locations. Page-local imports were adjusted one level deeper, the calendar stylesheet moved with its page, and no compatibility proxy files remain at `src/pages/`.

## Residual observations

The production bundle continues to emit the pre-existing Vite large-chunk warning. This is a performance/code-splitting concern rather than a corporate control consistency defect, and changing route loading strategy was outside this request. Browser-native rendering inside `DateInputField` can still vary slightly by platform, but its layout, label, spacing, and theme contract are now consistent.

# ecoride_admin desktop UX standardisation audit

Issue: https://github.com/ecoridemw/ecoride_admin/issues/166 (part of #149).
Source: `main` with all eight mobile packages merged (the audit was taken on a local merge identical to `b25c21d`). All `file:line` refer to `src/`; line numbers can drift as later tasks land, so search for the quoted code if a line does not match.
Renders: desktop renders at 1440 px of 54 routes and their main panels, made with dummy data and a stubbed API by the render harness used for the mobile overhaul (kept on the orchestrator's machine, not in this repository); `metrics.json` from that harness holds the measurements quoted here.
Method: static reading plus greps over `pages/` and `components/`, plus the harness measurements at 1440 px (font sizes, table widths, rounded boxes). Counts are grep counts (lines or files, stated per finding).

## 1. The standard per UI role

Rules come from `AGENTS.md` (layout rules 1-4, date format, portal and form standard), `design_system.md` and `design_system_v2.md`. Where a rule and a shared component disagree, the row says so.

| Role | Standard | Reference page | Notes |
| --- | --- | --- | --- |
| Page header | `PageHeader` (`data-page-primitives.tsx:172`): title, optional subtitle, optional `right` slot. No eyebrow or back link above it. | `rides-activity-page.tsx:2484` (right slot = `btn-green` primary action) | Primary create/add action belongs in `right`. Back links duplicate the global back button. |
| Metric tiles | `MetricsGrid` / `MetricsGridFive` + `MetricCard` (`:219`, `:238`, `:255`): value, label, note, `border-l-4`, `-mx-gutter px-gutter`. | `riders-page.tsx:~290`, `rides-activity-page.tsx:~2098` | `FinanceHeadlineCard` is a second tile (label above value). Tile value size `text-base sm:text-xl` is not the `.admin-text-metric` token. |
| Table | `TableSurface` > `StandardTable` > `StandardTableHead` > `StandardHeadCell` (`:345-:504`); row actions in `RowActionsMenu` in the last column with `sticky-actions-head/cell` (`index.css:1518`). | `sessions-page.tsx:~268`, `relations-page.tsx:~276`, `riders-page.tsx:615` | Default text size `text-sm`, pages override to `text-xs` in about 38 places (vs about 24 `text-sm`). |
| Tab strip | `ScrollableTabNav` inside `PAGE_TAB_WRAPPER` / `PAGE_TAB_NAV` (`shared-classes-2.tsx:19-21`), placed above `PageHeader`. | `sessions-page.tsx:173`, `super-admin-page.tsx:312` | Count pill is `text-[10px]` (`scrollable-tab-nav.tsx:114`). |
| Filter bar | `DataCard` + `DataCardHeader` (`:314`, `:334`) with `SelectorMenu`/`DataSelector`, `SearchInputControl` (`form-controls.tsx:~455`), `AdminPeriodSelector`, Reset button. | `rides-activity-page.tsx` filter block (`~2620-2700`), `admin-actions-page.tsx:~400` | `SearchInputControl` exists but only `layout.tsx:1050` and `global-search-modal.tsx:151` use it. |
| Period / date controls | Operations: `AdminPeriodSelector` (red active tab). Corporate: `CorporatePeriodControls` > `DateRangeTabs` (grey segmented). Date entry: `DateInputField` / `SplitDateTimeField` (`date-controls.tsx`). | `riders-page.tsx`, `corporate-admin-dashboard-page.tsx:~150` | Two period UIs are by portal scope; only the second prints ISO dates. |
| Selectors | `SelectorMenu` + `useDropdownMenu`; no raw `<select>` (0 found). | `all-transactions-page.tsx` filters | Compliant. |
| Status | `StatusPill` (`status-pill.tsx`, tones via `statusToneMap`). | `relations-page.tsx`, `corporate-admin-drivers-page.tsx` | `.badge-*` classes and hand-built pills duplicate it. |
| Notices (inline error, success, info) | AGENTS rule 1: plain text in the semantic colour with `role="alert"` or `role="status"`; no tinted box. No shared component exists. | `pending-drivers-page.tsx` panel errors, e.g. `:4015` (`<p className="mb-2 text-xs text-red-600">`) | Needs a shared `InlineNotice` (see D3). |
| Toast / transient feedback | `ActionSnackbar` (`action-snackbar.tsx`) via `useQueryErrorNotice`. | `relations-page.tsx`, `wallet-allocation-panel.tsx` | Only 13 files use it. |
| Confirmation | `useAdminDialog()` confirm/prompt (`context/admin-dialog-context.tsx`, rendered as `AdminSidePanel`). | `driver-detail-page.tsx:651`, `super-admin-page.tsx` | Browser `confirm()` is used in two pages. |
| Side panel | `AdminSidePanel`; header via `PageHeader` with a `btn-secondary-round` close; body `p-4`; footer `PANEL_BOTTOM_STYLE` sticky at every width. | `wallet-allocation-panel.tsx:511` (header) and `:1627` (footer, `sticky bottom-0 z-10`) | Owner: all footers on it (section 2, finding F1). |
| Buttons | `btn-green` (teal) = primary on operations; `btn-secondary`; `btn-danger`; `btn-primary` is brand red (admin) or blue (corporate scope, `index.css:101`); `btn-blue` = tinted blue. | `account-settings-page.tsx`, `rides-activity-page.tsx` | Aliases in `index.css:930-1000`: `btn-red` = `btn-danger`, `btn-tertiary` = `btn-secondary`, `btn-green-light` = `btn-green` (0 uses). `btn btn-secondary` (9 uses) relies on an undefined `.btn`. |
| Pagination | `DataPagination` (`:580`). | `riders-page.tsx`, `admin-actions-page.tsx` | |
| Dates | `formatDate` (`utils/formatters.ts:62`) -> `DD-MM-YYYY, HH:mm:ss`; table cells `text-xs font-mono`. | `riders-page.tsx:797` | `FormatDateOptions.mode` (`:3-8`) is declared and ignored: no date-only output. |
| Money | `formatMK` (`:27`): `MWK 1,234`; `formatMKDecimal` (`:38`). | `dashboard-page.tsx`, `rides-activity-page.tsx` | `formatMoney` (`:15`, Intl, locale-dependent) is a second standard (39 files). |
| Section headings | `.admin-text-section` (`index.css:300`, 14 files). | `dashboard-page.tsx` | 12 other raw `h2/h3` class sets in use. |
| Form labels | AGENTS: `block text-xs font-semibold text-foreground mb-1`. | none | 0 uses of the documented string; shared fields use `text-xs text-foreground` (TextInputField `form-controls.tsx:~192`), `text-xs text-muted-foreground` (Number/Date fields) and pages use `font-medium text-gray-700` (25), `text-foreground` (24), `text-muted-foreground` (18). Owner decision needed (open question Q1). |
| Icons | MUI icons through `icons-barrel`, `fontSize` 16 (design_system_v2 section 2.3). | `data-page-primitives.tsx:~620` | 51 inline `<svg>` in 14 files; icon `fontSize` 18/20/22/24 in 57 places. |

## 2. Findings by role, ranked by number of files or routes affected (IDs F1-F17 are stable references)

Count = files (F) or routes (R) affected. "Fix" names the shared component.

### F1. Side-panel footer and scroll container (63 files, 90 panels)
Render evidence: `driver-detail__panel-suspend__1440.png` (footer sits mid-panel under the form, no muted band, not sticky) against `admin-wallets__panel-wallet-allocation__1440.png` (muted band at the bottom). Tasks #163 and #164 exist; exact list in section 5.
- `PANEL_BOTTOM_STYLE` is `flex justify-end gap-2 bg-muted border-y border-border py-4 px-4 -mx-4` (`shared-classes-2.tsx:5`): no `sticky`, relies on a `p-4` parent.
- 22 panels use it; only `wallet-allocation-panel.tsx:1627` and `special-rewards.tsx:1905` (non-inline) are sticky at every width; 7 are sticky below `sm` only (`max-sm:sticky max-sm:bottom-[-1rem]`); 13 are not sticky.
- 46 panels build their own footer (`border-t pt-4`, `flex-row-reverse border-t bg-gray-50`, `flex gap-2`, `mt-auto flex gap-2 pt-2`, `max-sm:sticky ... bg-card`); 4 have inline action buttons with no footer wrapper; 18 are view-only.
- `overflow-y-auto` / `overflow-hidden` on the first child of 43 panels (37 of them with a footer) makes that wrapper the sticky container, so `sticky bottom-0` cannot stick (section 5, column "Blocks").
- Body padding differs per panel: `p-4`, `p-5`, `p-6`, `px-gutter`, or none. Hard-coded `bg-white` in 13 panel files (dark mode): `driver-disbursement-operations.tsx` (9), `system-configs-page.tsx` (10), `restrict-driver-access-dialog.tsx`, `special-rewards.tsx`, `targeted-disbursement-dialog.tsx`, `admin-user-details-dialog.tsx`, `fleets-page.tsx`, `promotions-page.tsx`, `driver-detail-page.tsx`, `pending-drivers-page.tsx`, `register-driver-page.tsx`, `super-admin-page.tsx`, `vehicle-approvals-page.tsx`.
- Header: 3 treatments. `PageHeader` with a `btn-secondary-round` close (`ride-deletion-dialog.tsx:~85`, `ride-cash-correction-dialog.tsx`, `pending-ride-booking-dialog.tsx`, `admin-ride-booking-dialog.tsx`, `marketing-showcase-image-crop-dialog.tsx`); `<header className="flex items-start justify-between border-b px-5 py-4">` and variants in 10 files (`wallet-audit-drawer.tsx:151`, `wallet-deallocation-panel.tsx`, `payment-investigation-panel.tsx`, `platform-funding-panel.tsx`, `driver-owing-forgiveness-dialog.tsx`, `wallet-allocation-panel.tsx:511`, `favorite-drivers-panel.tsx`, `reward-recipients-panel.tsx`, `special-rewards.tsx:354`, `vehicle-detail-dialog.tsx`); raw `h2/h3` in the rest. Some panels have a close button (X), others close only through the footer.
- Fix: `PANEL_BOTTOM_STYLE` (sticky, `bottom-0`, `z-10`) plus a panel body that is `flex min-h-full flex-col` with no inner scroll container; `AdminSidePanel` owns the scroll.

### F3. Money formatting has three behaviours (about 60 files)
- `formatMoney` (Intl, locale-dependent, `utils/formatters.ts:15`): 39 files (`finances-page.tsx` 42 calls, `driver-disbursement-operations.tsx` 28, `special-rewards.tsx` 26, `wallet-audit-drawer.tsx` 20, ...).
- `formatMK` / `formatMKDecimal` (hard-coded `MWK 1,234`): 15 files (`dashboard-page.tsx` 12, `corporate-admin-rides-page.tsx` 11, ...).
- Hand-built `MWK ${x.toLocaleString()}` literals: `fleet-manager-dashboard-page.tsx:190,193,215,234,240,318,384`, `system-configs-page.tsx:2375,2379,2383,2387,2463,2530,2534,3344`, `driver-detail-page.tsx:1564,1778,2045,2074,2101`, `pending-drivers-page.tsx:691,2058,2144,2301,2392`, `corporate-company-detail-page.tsx:450`, `external-balances-data.ts:122`, `dashboard-page.tsx:152`.
- Local functions that shadow the shared name with different output (2 decimals): `ride-completion-dialog.tsx:34`, `ride-cash-correction-dialog.tsx:35`. `hotspot-heatmap.tsx:403` prints `MK 1,200` (the currency code policy is `MWK`). `finances-page.tsx:196` has its own compact formatter; `dashboard-page.tsx:140-160` another. `admin-messages-page.tsx` shows `MWK 412,300.00` (`formatMKDecimal`) where every other tile shows whole kwacha.
- Fix: one MWK formatter family in `utils/formatters.ts`; page tasks delete the literals.

### F4. Status pills and badges (about 45 files)
Render evidence: `rides-activity__page__1440.png` (solid `badge-deep-green/blue` pills) against `finances-transactions__page__1440.png` and `riders__page__1440.png` (tinted pills); `system-configs__page__1440.png` (`True` solid green, `False` tinted red, `Database override` tinted).
- `StatusPill`: 29 files. `.badge-*`: about 25 files (`driver-detail-page.tsx` 66 lines, `drivers-page.tsx` 21, `system-configs-page.tsx` 12, `promotions-page.tsx` 10, `rides-activity-page.tsx` 10, `super-admin-page.tsx` 10, `referrals-page.tsx` 8, `special-rewards.tsx` 8). Hand-built `bg-<c>-100 text-<c>-800 rounded-full` pills: `pending-drivers-page.tsx` (15), `finances-page.tsx` (9), `register-driver-page.tsx` (8), `vehicle-approvals-page.tsx` (6), `driver-detail-page.tsx` (4), `driver-disbursement-operations.tsx` (4).
- 14 local status mappers re-implement `statusToneMap`: `drivers-page.tsx:1645`, `riders-page.tsx:89`, `all-transactions-page.tsx:128`, `finances-page.tsx:252`, `promotions-page.tsx:344`, `super-admin-page.tsx:69`, `vehicle-approvals-page.tsx:269,284`, `driver-detail-page.tsx:1011,1031,3017`, `driver-live-tracking-page.tsx:42`, `calendar-page.tsx:127`, `rides-activity-page.tsx:288-296`.
- Tab count pill `text-[10px]` (`scrollable-tab-nav.tsx:114`) is smaller than `StatusPill` (12 px); 10 px text appears on 16 routes at 1440.
- Fix: route all status text through `StatusPill`; make `.badge-*` an alias of `.status-pill-*`.

### F8. Table behaviour (about 45 routes)
- Horizontal scroll at 1440 (content width about 1170): `promotions` 1780 (`promotions-page.tsx:1603`), `referrals` 1700 (`referrals-page.tsx:330`), `fleets` 1424, `rides-activity` 1324, `riders` 1320 (`riders-page.tsx:630`), `fare-disputes` 1280 (`:317`), `marketing-showcases` 1270, `rewards` 1250, `corporate` 1204, `system-configs` 1196, `finances-transactions` 1180 (`all-transactions-page.tsx:608`). `fare-disputes__page__1440.png` and `marketing-showcases__page__1440.png` cut the last columns.
- Numeric columns not right-aligned although `text-right` exists on riders/finances/corporate-finance: `all-transactions-page.tsx` (Amount), `rides-activity-page.tsx` (Fare), `corporate-page.tsx` (4 numeric heads), `promotions-page.tsx` (Redemptions), `referrals-page.tsx`, `fleets-page.tsx`, `criticality-centre-page.tsx`, `fare-disputes-page.tsx`, `pending-ride-bookings-section.tsx`, `ride-funnel-section.tsx`, `special-rewards.tsx`, `payment-investigation-panel.tsx`, `reward-recipients-panel.tsx`, `corporate-billing-settings.tsx`.
- Raw header markup instead of `StandardTableHead`/`StandardHeadCell`: `fleet-manager-dashboard-page.tsx:339-354` (old `bg-teal-600/80 text-white` header), `promotions-page.tsx:1615`, `rider-activity-tabs.tsx:260,443` (`table-head-standard`).
- Actions column not sticky: `relations-page.tsx:293`, `marketing-showcases-page.tsx:1309,1567`, `corporate-driver-assignments-card.tsx:284`, `corporate-admin-employees-page.tsx:624`. Header cells in `StandardHeadCell` also differ: `Actor` and `Comment` centred in `admin-actions-page.tsx` while sibling headers are left.
- Text size: `text-xs` vs `text-sm` per table (see section 1).
- Client sort on a paginated table: `corporate-admin-employees-page.tsx:606` uses `DataPagination` with the default `sortMode="client"` (sorts one page only); most other paginated tables set `sortMode="server"`. Verify with real paging.
- Hand-built pagination: `finances-page.tsx:~1425-1450` ("Prev", "Page x of y"), `rider-activity-tabs.tsx:376-392`, `send-custom-message-dialog.tsx:732`, `driver-activity-drawer.tsx:547`.
- Fix: table primitives get `numeric` alignment and a sticky actions pair; page tasks lower `min-w` or move low-value columns into a detail row.

### F2. Inline notices drawn as tinted rounded boxes (44 files, 133 class lines; mobile hides them with 304 `max-sm:!rounded-none` overrides in at least 50 files)
Render evidence: `pending-approvals__page__1440.png`, `corp-dashboard__page__1440.png` (Attention needed), `calendar__page__1440.png`, `account__page__1440.png`.
- Standard: plain text + role, no box (AGENTS rule 1). No shared component; the mobile packages added per-page `PHONE_PLAIN_NOTICE` / `PHONE_PLAIN_SECTION` (`pending-drivers-page.tsx:207-212`, `vehicle-approvals-page.tsx:37-40`) that strip the box only below `sm`, so desktop still draws `rounded-lg border border-red-200 bg-red-50 p-4`.
- Semantic text colour varies: `text-red-500` (15), `-600` (115), `-700` (117), `-800` (23), `text-destructive` (75); success `green-600/700` and `emerald-600/700`; warning `amber-600/700`, `yellow-700`.
- Worst files (tinted box lines): `pending-drivers-page.tsx` (21), `calendar-page.tsx` (14), `account-settings-page.tsx` (8), `grant-admin-page.tsx` (6), `driver-detail-page.tsx` (6), `system-configs-page.tsx` (6), `corporate-page.tsx` (6), `driver-disbursement-operations.tsx` (6), `vehicle-approvals-page.tsx` (5), `finances-page.tsx` (5), `super-admin-page.tsx` (4); every corporate-admin page has 1 error block (`corporate-admin-drivers-page.tsx:47`, `...department-spending-page.tsx:63`, `...finance-page.tsx:92`, `...dashboard-page.tsx:111`, `...rides-page.tsx`, `corporate-company-detail-page.tsx:323,332`).
- `ERROR_CARD` (`shared-classes-2.tsx:30`, `rounded-md border border-red-200 bg-red-100`) is the one shared notice class and breaks the rule itself (used in `send-custom-message-dialog.tsx` only).
- Fix: new `InlineNotice` (tone, role, plain text, optional action) and delete the `PHONE_PLAIN_*` constants and the matching `max-sm:!rounded-none` overrides.

### F6. Empty, loading and error states (about 40 files)
- No `EmptyState` / `LoadingState` / `ErrorState` component. About 13 distinct wrappers: `p-8 text-center text-xs text-muted-foreground` (9), `py-8 text-center text-sm max-sm:text-xs ...` (6), `py-12 ...` (4), `p-8 text-center text-muted-foreground` (4), dashed boxes `rounded-md border border-dashed ... p-10` (7, boxes again), table `colSpan` rows with 6 different paddings.
- Loading text `Loading ...` in about 30 files (`system-configs-page.tsx` 7, `admin-messages-page.tsx` 4, `finances-page.tsx` 4, ...); spinner/skeleton in 16.
- Fix: `DataState` (empty / loading / error) shared component.

### F12. Typography drift (32 of 54 routes off the scale at 1440)
From `metrics.json` (computed px at 1440 after the 80% root; shell text is 9.6, 11.2, 12.8 and 16): off-scale sizes: `calendar` 10px x13, 12px x12, 9.2px x7; `marketing-showcases` 9, 10, 11px (29 nodes); `admin-actions` 11px x21; `dashboard-fleet-manager` 14px x16; `corp-company-policies` 14px x12; `drivers` 10px x21; `promotions` and `rewards` 19.2px (icon ligature text, see Q3); `driver-detail` 24px x4; `dashboard` 22px x2 and 28.8px; login/forgot-password own scale.
- 136 `text-[Npx]` literals (`send-custom-message-dialog.tsx` 13, `marketing-showcases-page.tsx` 12, `dashboard-page.tsx` 12, `calendar-page.tsx` 10, `register-driver-page.tsx` 9, `send-driver-update-sms-dialog.tsx` 8, `drivers-page.tsx` 7, `admin-message-widget-editor.tsx` 7, `finances-page.tsx` 6).
- `.input` is 14 px (`index.css:248`) while its sibling rule says `text-xs`; labels and table text are 12 px.
- Section headings: 12 class sets across 100+ headings; `.admin-text-section` in 14 files only. `MetricCard` value uses `text-base sm:text-xl` (`data-page-primitives.tsx:278`, `finance-headline-card.tsx:39`) not `.admin-text-metric` (2 files).
- Non-token greys: `bg-gray-*` 141 in 24 files, `text-gray-*` 126 in 16, `border-gray-*` 81 in 15, `bg-white` 134 in 34 files (dark mode and the project colour roles).

### F9. Rounded boxes outside notices (30 files, 32 measured on 1440 renders)
Measured `roundedBoxes` at 1440: `calendar` 13, `marketing-showcases` 7, `corporate-company-detail` 7, `driver-detail` 4, `corp-company-billing` 4, `corp-company-policies` 3; grep boxed blocks: `calendar-page.tsx` (35 lines), `pending-drivers-page.tsx` (34), `driver-detail-page.tsx` (19), `vehicle-approvals-page.tsx` (16), `register-driver-page.tsx` (14), `corporate-page.tsx` (12), `admin-messages-page.tsx` (11), `forgot-password-page.tsx` (10), `drivers-page.tsx` (9), `fleet-manager-dashboard-page.tsx` (9), `scheduling-panel.tsx` (9), `driver-disbursement-operations.tsx` (10), `system-configs-page.tsx` (9), `vehicle-detail-dialog.tsx` (8), `account-settings-page.tsx` (7), `driver-live-tracking-page.tsx` (6). Panel lists drawn as bordered boxes: `wallet-allocation-panel.tsx` recipient list (`admin-wallets__panel-wallet-allocation__1440.png`).
Fix: divider rows (`divide-y divide-border`), as on the Dashboard.

### F17. Form labels and fields (all form pages)
See section 1 (labels). Also date fields: 3 label colours across `DateInputField` (muted), `SplitDateTimeField` (foreground, `date-controls.tsx:~85`).

### F7. Dates: no date-only output, wrapped cells, ISO strings (about 25 files)
Render evidence: `riders__page__1440.png`, `rides-activity__page__1440.png` (`12-10-2025,` over `04:30:00` in a 2-3 line cell), `rewards__page__1440.png` (`06-12-2026,` only, time clipped), `corp-dashboard__page__1440.png` (`2026-11-01 - 2026-11-16`).
- `formatDate` always appends `, HH:mm:ss` (`formatters.ts:62-72`); `mode: 'date'` is typed and ignored. Date-only fields (valid until, expiry, claim deadline, schedule) wrap in the mono cell.
- Non-standard output: `date-range-tabs.tsx:~108` prints raw `${from} – ${to}` (ISO) in all 5 corporate pages + `corporate-account-health-section.tsx`; `system-configs-page.tsx:2335,2338` (`split('T')[0]`); `marketing-showcase-impressions-panel.tsx:138` (`slice(0,10)`); `calendar-page.tsx:859` (locale time); `dashboard-page.tsx:116` Intl formatter.
- Local wrappers that add nothing: `formatDate` redefinitions in `corporate-page.tsx:1977`, `vehicle-approvals-page.tsx:265`, `fleets-page.tsx:189,766` (passes `locale: 'en-US'`, ignored), `formatRideDate` (`corporate-admin-rides-page.tsx:49`), `formatPromotionDate`, `formatDayLabel`, `formatFullDayLabel`.
- Native date inputs print `yyyy/mm/dd` in the harness (`DateInputField` sets `lang="en-GB"`): `pending-approvals`, `promotions`, `rewards` renders.
- Fix: implement `mode: 'date'`; `DateRangeTabs` summary through `formatDate`; page tasks delete wrappers.

### F11. Primary action placement and button style (about 25 pages)
- Header `right` slot: `rides-activity-page.tsx:2505` (btn-green), `analytics-page.tsx:783` (btn-green), `drivers-page.tsx:761` (btn-secondary), `admin-messages-page.tsx:1089` (tinted btn-blue + tinted green), `pending-drivers-page.tsx:1691`, `all-transactions-page.tsx` (btn-secondary link).
- Filter bar: `promotions-page.tsx:1309`, `system-configs-page.tsx:1869` (btn-blue), `marketing-showcases-page.tsx:905`, `fleets-page.tsx:286,310` (btn-blue), `super-admin-page.tsx:345`, `special-rewards.tsx:2276` (below the filters, right), `corporate-page.tsx:849,872`, `corporate-admin-employees-page.tsx:386`.
- Row under the header: `calendar-page.tsx:695-725` (`New inspection`, `New task`, red `Review vehicle queue` with arrow, `btn-red`).
- Back button in the right slot (duplicates the global back button): `account-settings-page.tsx:529`, `corporate-company-detail-page.tsx:311`.
- Primary colour: teal `btn-green` (25 files) vs `btn-primary` red/blue (40 files) vs tinted `btn-blue` (11) vs `btn-red` tinted (7); raw `<button>` with `bg-*`: `calendar-page.tsx` (9), `driver-detail-page.tsx` (6), `register-driver-page.tsx` (4), `corporate-page.tsx` (4), `fleets-page.tsx:966` (raw grey button).
- Fix: Create/Add in `PageHeader.right` with `btn-green`; Back removed.

### F5. Search field copied into 19 files
- `SearchInputControl` (`form-controls.tsx:455-529`) already has the pill style, 2.6rem padding, search icon, clear button and shortcut badge. 19 pages repeat `InputControl className="input-corporate rounded-full" style={{paddingLeft:'2.6rem'}}` + `EcorideSearchIcon` without the clear button: `system-configs-page.tsx:1842`, `admin-actions-page.tsx:411`, `rides-activity-page.tsx:2648`, `super-admin-page.tsx:358`, `riders-page.tsx:398`, `vehicle-approvals-page.tsx:456`, `pending-drivers-page.tsx:1710`, `drivers-page.tsx:845`, `admin-wallet-audit-page.tsx:237`, `all-transactions-page.tsx:355`, `promotions-page.tsx:1318`, `referrals-page.tsx:177`, `finances-page.tsx:1175`, `criticality-centre-page.tsx:556`, `marketing-showcases-page.tsx:891`, `fleets-page.tsx:320`, `special-rewards.tsx:2200`, `forgot-password-page.tsx:405,454,508` (icon inputs).
- Fix: replace each with `SearchInputControl`.

### F15. Inline SVG instead of MUI icons (14 files, 51 svg)
`register-driver-page.tsx` (22), `driver-detail-page.tsx` (5), `promotions-page.tsx` (4), `fleet-manager-dashboard-page.tsx` (4), `driver-document-crop-dialog.tsx` (3), `vehicle-approvals-page.tsx` (2), `login-page.tsx` (2), `dashboard-page.tsx` (2), and 1 each in `super-admin-page.tsx`, `rides-activity-page.tsx:2492`, `special-rewards.tsx`, `selector-menu.tsx`, `hotspot-heatmap.tsx`, `calendar-task-drawer.tsx`. Icon sizes 12 (`corporate-admin-employees-page.tsx:365,386`), 18, 20, 22, 24 in 57 places against the 16 standard.

### F16. Page header (7 routes)
Raw `<h1>`: `admin-credential-reset-page.tsx:75` (`text-xl`), `driver-live-tracking-page.tsx:66,105,164` (`text-lg`); `driver-detail-page.tsx:1178` custom avatar+badges header; `calendar-page.tsx` actions outside `right`; login `PageHeader props/microProps` overrides (`login-page.tsx:326-341`); `google-maps-limits-settings.tsx` has no header (embedded block).

### F13. Metric tiles (6 routes diverge)
- `FinanceHeadlineCard` puts the label above the value and adds a delta pill (`finances__page__1440.png`); `MetricCard` puts value first (`riders__page__1440.png`).
- Own tiles instead of `MetricsGrid`: `dashboard-page.tsx` (5 `text-xl` blocks), `fleet-manager-dashboard-page.tsx` (no `MetricCard`), `calendar-page.tsx:1173,1185` (`border-l-4` boxes), `pending-drivers-page.tsx:2568`, `corporate-page.tsx` (2).
- Column count is set by `gridSize` (3/4/5) through a template class `xl:grid-cols-${gridSize}` (`data-page-primitives.tsx:226`): no Tailwind safelist exists, so a size that appears nowhere as a literal is not generated.
- Fix: `MetricsGrid` with a static map; `FinanceHeadlineCard` label order aligned.

### F14. Native `confirm()` and custom toasts (5 files)
- `confirm(` (browser dialog, bypasses `AdminDialogProvider`): `pending-drivers-page.tsx:804,1350,1366,1875,2525,2873,3069,3292`, `driver-detail-page.tsx:1347,1459,2932,2969`.
- Own dark toasts: `drivers-page.tsx:1597,1610`, `driver-detail-page.tsx:2597` (`fixed bottom-5 right-5 ... bg-emerald-950/90`); `signal-r-context.tsx:647` another style. `ActionSnackbar` has only `error` and `info` tones.

### F10. Records shown as stacked cards or rows on desktop (3 pages)
Rule 3 requires `StandardTable`. `pending-approvals__page__1440.png` (all four tabs): `pending-drivers-page.tsx:1935,2568,2919` (`admin-mobile-data-card`, `card mr-5 -ml-5`); `vehicle-approvals-page.tsx` (vehicle requests tab, same markup); `admin-messages-page.tsx:~1020-1060` (message rows with inline expansion, `messages__page__1440.png`).

## 3. Per page (desktop 1440)

Table px = widest `StandardTable` at 1440 from `metrics.json` (content width about 1170). Boxes = measured `roundedBoxes`. Renders = `after-integration/<slug>__{page,full}__1440.png` unless stated. Panels = `<slug>__panel-<name>__1440.png`.

| Route | Page file | Table px / boxes | Divergences (file:line) |
| --- | --- | --- | --- |
| login | root/login-page.tsx | - / 0 | Own type scale (title 28.8); `PageHeader props/microProps` `:326-341`; `btn-primary !bg-[#17202e]`; 2 inline svg. |
| forgot-password | root/forgot-password-page.tsx | - / 3 | 10 boxed blocks, 3 hand pills, icon inputs `:405,454,508`, `text-gray-700` labels. |
| reset-credentials | root/admin-credential-reset-page.tsx | - / 1 | Raw `h1` `:75`; rounded-xl card `:69`; tinted notice. |
| dashboard | root/dashboard-page.tsx | - / 0 | Own tile blocks, `formatCompactMetricValue` `:152,160`, `Intl.DateTimeFormat` `:116`, 2 svg, 12 `text-[Npx]`, 22 px text; `View Rides` tinted `btn-blue`. |
| analytics | analytics/analytics-page.tsx | - / 1 | Mostly standard; 1 tinted notice, 4 date calls; panel `report-editor` footer `analytics-report-editor.tsx:480,742` PBS, not sticky. |
| calendar | rides/calendar-page.tsx | 817 (fc) / 13 | Header actions as a row `:695-725` (red `btn-red` link button); 35 boxed lines, 14 tinted notices; local segmented controls `ScrollableTabNav` x6 `:75-86,787-896`; own status tones `:127`; 10 px text x13; no `MetricsGrid`; `border-l-4` boxes `:1173,1185`. |
| account / corp-account | settings/account-settings-page.tsx | - / 0 | 8 tinted notices, 7 boxed lines (avatar), Back in header `:529`, `btn-green` x6. |
| pending-approvals | user-centre/pending-drivers-page.tsx | - / 1 | Card list, not table `:1935,2568,2919`; 21 tinted notices; 8 native `confirm`; 15 hand pills; search copy `:1710`; `Pending/Reviewed` `ClickableSelectorTab` above header `:1654`; 5 reject panels with own footers (section 5). Panel renders: none at 1440. |
| pending-approvals-vehicles | user-centre/vehicle-approvals-page.tsx | - / 0 | Card list, local `getStatusBadge` `:269-283`, `PHONE_PLAIN_*` `:37-40`, 16 boxed lines, `text-gray-700` labels, search copy `:456`, 2 svg. |
| drivers / drivers-deactivated | user-centre/drivers-page.tsx | 1176 / 2 | Own dark toasts `:1597,1610`, local `getStatusBadge` `:1645`, 23 badge lines, search copy `:845`, `btn-secondary` header actions; 21 nodes at 10 px; map+leaderboard above the table. Panel `driver-activity` view-only. |
| drivers-new | user-centre/register-driver-page.tsx | - / 0 | 22 inline svg, 14 boxed lines, 14 hand pills, `bg-white` panel `:2981`. Panel `register-modal`. |
| driver-detail | user-centre/driver-detail-page.tsx | - / 4 | 70 badge/pill lines (`getStatusBadge` `:1011,1031,3017`), 4 native `confirm`, toast `:2597`, MWK literals `:1564,1778,2045-2101`, custom header `:1178`, 19 boxed lines, `btn-blue` header action. Panels `suspend`, `revoke-block`, `vehicle-detail`: footers `:1580`(own), `:2848`,`:4535` (PBS). |
| driver-live-tracking | user-centre/driver-live-tracking-page.tsx | - / 0 | Raw `h1` x3 `:66,105,164`; rounded info card; Back link `:116`. |
| riders | user-centre/riders-page.tsx | 1320 / 1 | Local `getRiderStatusBadge` `:89`; search copy `:398`; only page with right-aligned numerics; no header action, no Reset. Panels `book-ride` (`admin-ride-booking-dialog.tsx:1656`), `rider-details` (view-only). |
| relations | user-centre/relations-page.tsx | 1176 / 1 | Closest to standard; Actions not sticky `:293`; panel footer `:394` own. |
| sessions | user-centre/sessions-page.tsx | 1176 / 1 | Closest to standard (reference); panel `row-panel` `min-w-[640px]` `:469`, view-only. |
| promotions | services/promotions-page.tsx | 1780 / 1 | Create in filter bar `:1309`; raw `<th>` `:1615`; 4 inline svg; `getStatusBadge` `:344`; MWK value tiles ok; panel footers `:1867,2517` PBS plain. |
| rewards | services/rewards-page.tsx + components/special-rewards.tsx | 1250 / 1 | Create below filters `:2276`; date `06-12-2026,` clipped; panels: `create-reward` own footer `:794`, `reward-details` PBS `:1015`, `reward-recipients` no footer. |
| referrals | services/referrals-page.tsx | 1700 / 1 | Table 1700; 8 badge lines; PBS `:564`. |
| marketing-showcases | services/marketing-showcases-page.tsx | 1270 / 7 | 7 boxed previews; Create in filter bar `:905`; Actions not sticky `:1309,1567`; 9-11 px text x29; PBS `:2351`. |
| finances | finances/finances-page.tsx | 1176 / 1 | `FinanceHeadlineCard`; hand pagination `:~1425`; 9 hand pills + `getStatusClasses` `:252`; `formatCompactMoney` `:196`; search copy `:1175`. Panel `driver-ledger` view-only. |
| rides-activity (+pending-bookings) | rides/rides-activity-page.tsx, components/pending-ride-bookings-section.tsx | 1324 / 1, 1176 | Solid `badge-deep-*` pills `:288-296`; Fare not right-aligned; 8 native date inputs; min-w 1100 `pending-ride-bookings-section.tsx:146`. Panel `pending-booking`: PBS `:249`. |
| finances-transactions | finances/all-transactions-page.tsx | 1180 / 1 | Amount not right-aligned; `getTransactionStatusBadge` `:128`; `Customer` header breaks mid-word; date wraps 3 lines. Panels `payment-investigation` (view-only), `payout-batch`. |
| finances-disbursements | finances/disbursements-page.tsx, components/driver-disbursement-operations.tsx | 1176 / 1 | 28 `formatMoney`; mixed `btn-blue/red/green`; 9 `bg-white`; 4 panels, 1 footer `:2673`. |
| criticality | services/criticality-centre-page.tsx | 1176 / 1 | `btn btn-secondary`/`btn btn-primary` `:1042,1050`; inline panel actions `:1000-1071` (no footer); 3 tinted notices; search copy `:556`. |
| fare-disputes (+guide, detail, new) | services/fare-dispute*.tsx | 1280 / 1; detail 1176 x2 | Table 1280 `:317`; Reported not right-aligned; guide wizard nav `:160`. |
| admin-wallets | finances/admin-wallet-audit-page.tsx | 1176 / 1 | Min-w 960 `:400`; search copy `:237`. Panels `wallet-allocation` (PBS sticky), `wallet-deallocation` (inline submit `~:498`), `wallet-audit` (view-only), `allocation-review`. |
| fleets | services/fleets-page.tsx | 1424 / 1 | Create in filter bar `:286,310`; local `formatDate`/`formatCurrency` `:189,193,766`; raw grey button `:966`; panels own footers `:686-709`, `:963`. |
| corporate | corporate/corporate-page.tsx | 1204 / 1 | 12 boxed lines, 6 tinted; local `formatCurrency` `:710,1669`, `formatDate` `:1977`; 4 panels with own footers `:1414,1605,1901,2163`; numerics not right-aligned. |
| corporate-company-detail, corp-company-detail, corp-company-profile | corporate/corporate-company-detail-page.tsx | 5 x 1176 / 7 | Back in right slot `:311`; MWK literal `:450`; dense one-line JSX `:473-478`; native date inputs; section headings `text-xs`. |
| grant-admin / corp-grant-admin | user-centre/grant-admin-page.tsx | - / 0 | 6 tinted notices, `text-gray-700` labels, panel footer `:757` own. |
| super-admin | user-centre/super-admin-page.tsx | 1176 / 1 | `getAdminRoleBadge` `:69`; Create in filter row `:345`; search copy `:358`; panels `:~859` own, `:1086` PBS. |
| system-configs | settings/system-configs-page.tsx | 1196 / 1 | MWK literals `:2375-2534,3344`; ISO dates `:2335,2338`; `Add Configuration` `:1869` in filter bar; 12 badge lines; `True` solid vs `False` tinted; 5 panels (4 PBS, 1 own `:3881`), 10 `bg-white`. |
| external-balances | settings/external-balances-page.tsx | 1176 / 1 | Own `number()` helper `external-balances-data.ts:26`, MWK literal `:122`. |
| admin-actions | settings/admin-actions-page.tsx | 1176 / 1 | 21 nodes at 11 px; 20 clipped cells; `Actor`/`Comment` headers centred; search copy `:411`. |
| dashboard-fleet-manager | services/fleet-manager-dashboard-page.tsx | 1178 / 0 | Old teal header `:339-354`; no `MetricCard`; MWK literals x7; 14 px text x16; 4 inline svg; 9 boxed lines. |
| messages / corp-messages | services/admin-messages-page.tsx | - / 1 | Rows with inline expansion (rule 3); `formatMKDecimal` tile; 2 tinted header buttons. |
| corp-dashboard | corporate/corporate-admin-dashboard-page.tsx | 1176 / 1 | `Attention needed` boxes; ISO date range `date-range-tabs.tsx:~108`; error block `:111`. |
| corp-company-rides | corporate/corporate-admin-rides-page.tsx | 1176 / 1 | Wrapper `formatRideDate` `:49`. |
| corp-company-spending | corporate/corporate-admin-department-spending-page.tsx | 1176 / 1 | `text-xs` table, error block `:63`. |
| corp-company-employees | corporate/corporate-admin-employees-page.tsx | 1176 / 2 | Client sort + `DataPagination` `:606`; 12 px icons `:365,386`; own panel footer `:252`. |
| corp-company-drivers | corporate/corporate-admin-drivers-page.tsx | 1176 / 1 | Error block `:47` (`text-sm`, others `text-xs`). |
| corp-company-policies | corporate/corporate-admin-controls-page.tsx | - / 3 | 14 px text x12; 3 boxed blocks. |
| corp-company-billing | corporate/corporate-admin-finance-page.tsx | 1176, 775 / 4 | 4 boxed blocks, error block `:92`. |
| fare-disputes-new | services/fare-dispute-new-page.tsx | - / 0 | No divergence found. |

## 4. Task breakdown

Rules for every task: no new dependencies, no `npm run lint`; scope is desktop plus shared; phone behaviour must not change (packages A-H are merged or merging). Verification line `V`:
`V = npx tsc --noEmit` + `npm run qa:page-primitives` + `npm run qa:page-tours` + `node harness/render.mjs <checkout> <out> --only <slugs> --widths 1440,390` compared with `harness after-integration` (heavy commands under the shared lock, `render.mjs` takes it itself).
Sizes: S = 1-2 files, M = 3-5 files (new files count). Page tasks are by file count; large pages are flagged.
Existing tasks: #163 (foundation footer), #164 (panel footers). Section 5 gives their file lists.

### Phase 0: Foundation (shared files; D1-D5 have disjoint files and can run in parallel)

## Task D1: MWK and date formatters
**Description:** One MWK formatter family and a real date-only mode. `formatMoney` keeps its signature but returns the same string as `formatMK` for MWK. `FormatDateOptions.mode` (`'date'` | `'dateTime'`) is implemented. `DateRangeTabs` prints its summary through `formatDate`.
**Acceptance criteria:**
- [ ] `formatMoney(1234, 'MWK')` equals `formatMK(1234)` (`MWK 1,234`), independent of browser locale.
- [ ] `formatDate(x, { mode: 'date' })` returns `DD-MM-YYYY`; default output unchanged.
- [ ] Corporate date-range summary shows `DD-MM-YYYY – DD-MM-YYYY`.
**Verification:** `V` with `--only corp-dashboard,finances,riders`; compare strings in renders.
**Dependencies:** None.
**Files:** `src/utils/formatters.ts`, `src/components/date-range-tabs.tsx`.
**Scope:** S

## Task D2: Table and tile primitives
**Description:** Numeric alignment and a sticky actions pair in the table primitives, `MetricCard` on the metric token, `MetricsGrid` static column map, `FinanceHeadlineCard` label order aligned, `DataPagination` invalid class fixed (`py-0.5.5`, `:643,690,698`).
**Acceptance criteria:**
- [ ] `StandardHeadCell` accepts `numeric` (right-aligned head and a documented cell class); `StandardActionsHead`/`StandardActionsCell` wrap `sticky-actions-*`.
- [ ] `MetricsGrid gridSize={3|4|5}` generates fixed classes without a template string.
- [ ] `MetricCard` and `FinanceHeadlineCard` render value and label in the same order and size.
**Verification:** `V` with `--only riders,finances,fare-disputes,relations`.
**Dependencies:** None (#163 also edits `MetricCard`: run after #163 or merge its change first).
**Files:** `src/components/data-page-primitives.tsx`, `src/components/finance-headline-card.tsx`, `src/components/row-actions-menu.tsx`.
**Scope:** M

## Task D3: Notice, state, status and token foundations
**Description:** Add `InlineNotice` (tone, role, plain text, optional action; no box at any width) and `DataState` (empty, loading, error) to the barrel. Make `.badge-*` an alias of `.status-pill-*`, give `.input` one font size (`index.css:244-253` declares two), bring tab count pills to 11 px, and mark `btn-red`, `btn-tertiary`, `btn-green-light` and the undefined `.btn` as deprecated aliases (page tasks stop using them).
**Acceptance criteria:**
- [ ] `InlineNotice` renders plain semantic-colour text with `role="alert"` (error) or `role="status"`; one red, one green, one amber.
- [ ] `DataState` has the one empty/loading/error layout (`py-8 text-center text-xs text-muted-foreground`).
- [ ] `.badge-green/red/yellow/blue/gray` render as the matching `.status-pill-*`; `.input` has one size.
**Verification:** `V` with `--only riders,drivers,system-configs`.
**Dependencies:** None.
**Files:** `src/components/inline-notice.tsx` (new), `src/components/data-state.tsx` (new), `src/components/index.ts`, `src/index.css`, `src/components/scrollable-tab-nav.tsx`.
**Scope:** M

## Task D4: Form label standard
**Description:** Apply the label standard chosen in Q1 to every shared field so pages stop overriding it.
**Acceptance criteria:**
- [ ] `TextInputField`, `NumberInputField`, `DateInputField`, `SplitDateTimeField`, `TextAreaField`, `CheckboxField` use one label class.
- [ ] `labelClassName` overrides in pages are no longer needed for colour or weight.
**Verification:** `V` with `--only account,grant-admin,drivers-new`.
**Dependencies:** Q1 answered.
**Files:** `src/components/form-controls.tsx`, `src/components/date-controls.tsx`.
**Scope:** S

## Task D5: Snackbar tones
**Description:** Add a `success` tone to `ActionSnackbar` and restyle the SignalR toast with the same tokens, so the three dark toasts can be removed in the page tasks.
**Acceptance criteria:**
- [ ] `ActionSnackbar tone="success"` exists with `role="status"`, same placement and duration as the other tones.
- [ ] `signal-r-context.tsx` toast block uses the same colours and typography.
**Verification:** `V` with `--only drivers`.
**Dependencies:** None.
**Files:** `src/components/action-snackbar.tsx`, `src/context/signal-r-context.tsx` (toast block only).
**Scope:** S

### Checkpoint: Foundation
- [ ] `V` green; desktop renders of riders, finances, drivers, system-configs, admin-wallets unchanged except the targeted differences.
- [ ] Owner confirms Q1, Q2 below.

### Phase 1: Panel footers (#163, #164 as written; file lists in section 5)
- #163 foundation footer (files: `shared-classes-2.tsx`, `admin-side-panel.tsx`, `data-page-primitives.tsx` for the MetricCard note, `selector-menu.tsx`).
- #164a operations footers; #164b services and admin footers. Both depend on #163.

### Checkpoint: Footers
- [ ] No panel footer outside `PANEL_BOTTOM_STYLE`; footers visible on long forms at 390, 360, 1440.

### Phase 2: Page tasks (disjoint files; parallel after Phase 0; tasks marked P contain panels and rebase on #164)
Each task applies, to its own files only: `SearchInputControl`, `InlineNotice` (and deletes `PHONE_PLAIN_*` and the `max-sm:!rounded-none` pairs), `StatusPill`, MWK/date formatters (delete literals and local wrappers), `DataState`, `numeric` alignment and sticky actions, icon sizes 16 and MUI icons, `bg-card` for `bg-white`, divider rows for boxed lists, header actions in `right`, `text-[Npx]` and `text-gray-*` to tokens. Acceptance criteria and verification are the same for all: no tinted notice box, no local status mapper, no `MWK ${...}` literal, no raw `svg`, no `text-[Npx]` below 11, in the listed files (`grep` returns nothing for those patterns); desktop render of each slug shows the standard; `V` with the listed slugs.

## Task E1: Drivers registry (drivers-page and helpers)
**Files:** `pages/user-centre/drivers-page.tsx`, `components/driver-leaderboard.tsx`, `components/driver-performance-cards.tsx`, `components/hotspot-heatmap.tsx` (`MK` -> `MWK`). Also swap the two dark toasts for `ActionSnackbar`. **Slugs:** drivers, drivers-deactivated. **Deps:** D1, D3, D5. **Scope:** M

## Task E2: Driver detail
**Files:** `pages/user-centre/driver-detail-page.tsx` (large: 70 badge lines, 4 `confirm` to `useAdminDialog`), `components/vehicle-detail-dialog.tsx`. P. **Slugs:** driver-detail. **Deps:** D1, D3, D5, #164a. **Scope:** M (large file)

## Task E3: Pending approvals to standard table
**Files:** `pages/user-centre/pending-drivers-page.tsx` (card lists `:1935,2568,2919` to `StandardTable`; 8 `confirm` to `useAdminDialog`; 21 notices; 15 pills). P. **Slugs:** pending-approvals. **Deps:** D1-D3, #164a. **Scope:** M (large file; split by tab if needed)

## Task E4: Vehicle approvals and register driver
**Files:** `pages/user-centre/vehicle-approvals-page.tsx` (card list to table), `pages/user-centre/register-driver-page.tsx` (22 svg to MUI). P. **Slugs:** pending-approvals-vehicles, drivers-new. **Deps:** D1-D3, #164a. **Scope:** M

## Task E5: Riders and rides
**Files:** `pages/user-centre/riders-page.tsx`, `pages/rides/rides-activity-page.tsx` (badge pills `:288-296` to `StatusPill`), `components/rider-activity-tabs.tsx` (raw `thead`, hand pagination to `DataPagination`), `components/pending-ride-bookings-section.tsx`, `components/ride-funnel-section.tsx`. **Slugs:** riders, rides-activity, rides-activity-pending-bookings. **Deps:** D1-D3. **Scope:** M

## Task E6: Finances
**Files:** `pages/finances/finances-page.tsx` (hand pagination, 9 pills, local formatters), `pages/finances/all-transactions-page.tsx` (Amount right-aligned, `getTransactionStatusBadge`), `pages/finances/admin-wallet-audit-page.tsx`. **Slugs:** finances, finances-transactions, admin-wallets. **Deps:** D1-D3. **Scope:** M

## Task E7: Disbursements
**Files:** `pages/finances/disbursements-page.tsx`, `components/driver-disbursement-operations.tsx` (P, 28 `formatMoney`, `bg-white` x9), `components/targeted-disbursement-dialog.tsx` (P). **Slugs:** finances-disbursements. **Deps:** D1, D3, #164a. **Scope:** M

## Task E8: Promotions and referrals
**Files:** `pages/services/promotions-page.tsx` (Create moved to header `right`, raw `th` `:1615`, 4 svg), `pages/services/referrals-page.tsx`. P. **Slugs:** promotions, referrals. **Deps:** D1-D3, #164b. **Scope:** S (large file)

## Task E9: Marketing showcases
**Files:** `pages/services/marketing-showcases-page.tsx` (7 boxed previews to divided rows, sticky Actions), `components/marketing-showcase-impressions-panel.tsx` (`slice(0,10)` date). P. **Slugs:** marketing-showcases. **Deps:** D1-D3, D2, #164b. **Scope:** S

## Task E10: Rewards
**Files:** `pages/services/rewards-page.tsx`, `components/special-rewards.tsx` (P; Create to header `right`, 26 `formatMoney`). **Slugs:** rewards. **Deps:** D1, D3, #164b. **Scope:** S

## Task E11: Cases and disputes pages
**Files:** `pages/services/criticality-centre-page.tsx` (P-adjacent: inline actions), `pages/services/fare-disputes-page.tsx`, `pages/services/fare-dispute-detail-page.tsx`, `pages/services/fare-dispute-guide-page.tsx`, `pages/services/fare-dispute-new-page.tsx`. **Slugs:** criticality, fare-disputes, fare-disputes-guide, fare-dispute-detail, fare-disputes-new. **Deps:** D1-D3. **Scope:** M

## Task E12: Case components
**Files:** `components/case-review-controls.tsx`, `components/fare-dispute-evidence.tsx`, `components/fare-dispute-actors.tsx`, `components/campaign-audit-log.tsx`, `components/ride-fare-evidence.tsx`. **Slugs:** criticality, fare-dispute-detail. **Deps:** D1, D3. **Scope:** M

## Task E13: Messages and fleets
**Files:** `pages/services/admin-messages-page.tsx` (rows to `StandardTable`, header buttons to one style, `formatMKDecimal` tile), `pages/services/fleets-page.tsx` (Create to header, local formatters, raw button; P), `pages/services/fleet-manager-dashboard-page.tsx` (old header to `StandardHeadCell`, KPI tiles to `MetricCard`, MWK literals). **Slugs:** messages, fleets, dashboard-fleet-manager. **Deps:** D1-D3, #164b. **Scope:** M

## Task E14: System configs
**Files:** `pages/settings/system-configs-page.tsx` (P; MWK literals `:2375-2534,3344`, ISO dates, `True`/`False` pills, `bg-white` x10, Add Configuration to header). **Slugs:** system-configs. **Deps:** D1, D3, #164b. **Scope:** S (large file)

## Task E15: Settings pages
**Files:** `pages/settings/account-settings-page.tsx` (Back removed, 8 notices), `pages/settings/admin-actions-page.tsx` (11 px text, header alignment), `pages/settings/external-balances-page.tsx`, `pages/settings/external-balances-data.ts`, `pages/settings/google-maps-limits-settings.tsx`. **Slugs:** account, admin-actions, external-balances. **Deps:** D1-D3. **Scope:** M

## Task E16: Access and admin management
**Files:** `pages/root/login-page.tsx`, `pages/root/forgot-password-page.tsx`, `pages/root/admin-credential-reset-page.tsx` (raw `h1` to `PageHeader`), `pages/user-centre/grant-admin-page.tsx` (P), `pages/user-centre/super-admin-page.tsx` (P). **Slugs:** login, forgot-password, reset-credentials, grant-admin, super-admin. **Deps:** D1-D3, #164b. **Scope:** M

## Task E17: Dashboard and analytics
**Files:** `pages/root/dashboard-page.tsx` (own tiles to `MetricsGridFive`/`MetricCard` if Q2 = yes, `formatCompactMetricValue`, 12 `text-[Npx]`, 2 svg), `pages/analytics/analytics-page.tsx`, `components/malawi-clock.tsx`. **Slugs:** dashboard, analytics. **Deps:** D1, D2, D3, Q2. **Scope:** M

## Task E18: Calendar
**Files:** `pages/rides/calendar-page.tsx` (+ `calendar-page.css`), `components/calendar-task-drawer.tsx` (P), `components/scheduling-panel.tsx` (P). Header actions into `right`, boxed cards to dividers, local segmented controls to shared tabs, tones to `StatusPill`. **Slugs:** calendar. **Deps:** D1, D3, #164b. **Scope:** M

## Task E19: Driver tracking, sessions, relations
**Files:** `pages/user-centre/driver-live-tracking-page.tsx` (raw `h1` x3 to `PageHeader`, rounded card), `pages/user-centre/relations-page.tsx` (sticky Actions, P), `pages/user-centre/sessions-page.tsx`. **Slugs:** driver-live-tracking, relations, sessions. **Deps:** D2, D3, #164a. **Scope:** M

## Task E20: Corporate (operations portal)
**Files:** `pages/corporate/corporate-page.tsx` (P; 12 boxed lines, local `formatCurrency`/`formatDate`), `pages/corporate/corporate-company-detail-page.tsx` (Back removed, MWK literal, one-line JSX `:473-478` reformatted), `components/corporate-account-health-section.tsx`, `components/corporate-billing-settings.tsx`, `components/corporate-driver-assignments-card.tsx` (P). **Slugs:** corporate, corporate-company-detail, corp-company-detail. **Deps:** D1-D3, #164b. **Scope:** M

## Task E21: Corporate admin pages
**Files:** `pages/corporate/corporate-admin-dashboard-page.tsx`, `corporate-admin-department-spending-page.tsx`, `corporate-admin-drivers-page.tsx`, `corporate-admin-finance-page.tsx`, `corporate-admin-rides-page.tsx`. Error blocks to `InlineNotice`, `Attention needed` boxes to dividers. **Slugs:** corp-dashboard, corp-company-spending, corp-company-drivers, corp-company-billing, corp-company-rides. **Deps:** D1-D3. **Scope:** M

## Task E22: Corporate admin forms and people
**Files:** `pages/corporate/corporate-admin-employees-page.tsx` (P; server sort with `DataPagination`, 12 px icons), `pages/corporate/corporate-admin-controls-page.tsx`, `pages/corporate/corporate-admin-workforce-page.tsx`, `components/corporate-period-controls.tsx`. **Slugs:** corp-company-employees, corp-company-policies. **Deps:** D1-D3, #164b. **Scope:** M

## Task E23: Ride dialogs
**Files:** `components/ride-completion-dialog.tsx`, `components/ride-cash-correction-dialog.tsx` (local `formatMoney` removed), `components/ride-cancellation-dialog.tsx`, `components/ride-cancellation-rating-dialog.tsx`, `components/ride-reassignment-dialog.tsx` (notices to `InlineNotice`). P. **Slugs:** rides-activity (panels). **Deps:** D1, D3, #164a. **Scope:** M

## Task E24: Wallet panels
**Files:** `components/wallet-allocation-panel.tsx`, `components/wallet-deallocation-panel.tsx`, `components/wallet-audit-drawer.tsx`, `components/wallet-recipient-selector.tsx`, `components/wallet-audience-ranges.tsx` (recipient list drawn as a bordered box to divider rows; 50 `formatMoney`). P. **Slugs:** admin-wallets (panels). **Deps:** D1, D3, #164a. **Scope:** M

## Task E25: Messaging and activity panels
**Files:** `components/send-custom-message-dialog.tsx` (13 `text-[Npx]`, hand pagination `:732`), `components/send-driver-update-sms-dialog.tsx` (8 `text-[Npx]`), `components/admin-message-widget-editor.tsx` (7), `components/driver-activity-drawer.tsx` (hand pagination `:547`), `components/rider-details-dialog.tsx`. P. **Slugs:** messages, drivers, riders (panels). **Deps:** D1, D3, #164a/b. **Scope:** M

## Task E26: Driver and payment panels
**Files:** `components/restrict-driver-access-dialog.tsx`, `components/revoke-and-block-driver-dialog.tsx`, `components/suspend-driver-dialog.tsx`, `components/driver-owing-forgiveness-dialog.tsx`, `components/rating-forgiveness-dialog.tsx` (tinted notices to `InlineNotice`, `bg-white` to `bg-card`). P. **Slugs:** driver-detail (panels). **Deps:** D3, #164a. **Scope:** M

### Checkpoint: Complete
- [ ] `grep` for tinted notice boxes, `confirm(`, `MWK ${`, `paddingLeft: '2.6rem'`, `local status mappers` returns nothing outside shared files.
- [ ] Desktop renders of all 54 routes reviewed against section 1; `qa:visual` unchanged outside targets.

Parallelism: E1-E26 touch disjoint files (checked against sections 2 and 3). E2, E3, E4, E7-E10, E13, E14, E16, E18-E20, E22-E26 share files with #164a/b and rebase on them. Files not listed in any E task (`components/layout.tsx`, `admin-ride-booking-dialog.tsx`, `pending-ride-booking-dialog.tsx`, `ride-deletion-dialog.tsx`, `platform-funding-panel.tsx`, `payment-investigation-panel.tsx`, `fare-dispute-driver-payouts.tsx`, `reward-recipients-panel.tsx`, `marketing-showcase-*-dialog.tsx`, `corporate-help-portal.tsx`, `assign-actor-panel.tsx`) get a final grep sweep after Phase 2.

## 5. Side-panel footers: exact file list for #163 and #164

Legend: PBS = uses `PANEL_BOTTOM_STYLE`. Footer: `PBS-all` (sticky at every width), `PBS-sm` (sticky below `sm` only), `PBS-flat` (PBS, not sticky), `own` (own classes, must move to PBS), `inline` (action buttons inside the body, no footer wrapper), `view` (no footer, nothing to change). Blocks = the panel's first child has `overflow-y-auto` or `overflow-hidden` (blocks `sticky`). Task: A = #164 operations, B = #164 services and admin, F = #163 foundation.

| # | File:panel line | Footer (line) | Blocks | Task |
| --- | --- | --- | --- | --- |
| 1 | components/admin-document-portal.tsx:77 | own `:149` | yes | B |
| 2 | components/admin-ride-booking-dialog.tsx:1042 | PBS-sm `:1656` | no | A |
| 3 | components/admin-user-details-dialog.tsx:73 | view | - | - |
| 4 | components/analytics-report-editor.tsx:173 | PBS-flat `:480` | yes | B |
| 5 | components/analytics-report-editor.tsx:560 | PBS-flat `:742` | yes | B |
| 6 | components/assign-actor-panel.tsx:109 | own `~:186` | yes | A |
| 7 | components/calendar-task-drawer.tsx:356 | own `:652` | no | B |
| 8 | components/corporate-driver-assignments-card.tsx:442 | own `:513` | yes | B |
| 9 | components/corporate-driver-assignments-card.tsx:535 | own `:612` | yes | B |
| 10 | components/corporate-help-portal.tsx:338 | own `:430` | yes | B |
| 11 | components/document-preview-portal.tsx:68 | own `:117` | no | B |
| 12 | components/driver-activity-drawer.tsx:198 | view | - | - |
| 13 | components/driver-disbursement-operations.tsx:2146 | view | yes | - |
| 14 | components/driver-disbursement-operations.tsx:2312 | inline `:2418-2460` | yes | A |
| 15 | components/driver-disbursement-operations.tsx:2518 | view | yes | - |
| 16 | components/driver-disbursement-operations.tsx:2589 | own `:2673` | no | A |
| 17 | components/driver-document-crop-dialog.tsx:240 | own `:490,503` | no | A |
| 18 | components/driver-owing-forgiveness-dialog.tsx:109 | own `:218` | no | A |
| 19 | components/fare-dispute-driver-payouts.tsx:160 | own `:206` | no | B |
| 20 | components/favorite-drivers-panel.tsx:126 | view | - | - |
| 21 | components/global-search-modal.tsx:134 | view | - | - |
| 22 | components/marketing-showcase-delete-dialog.tsx:24 | own `:78` | no | B |
| 23 | components/marketing-showcase-image-crop-dialog.tsx:233 | PBS-sm `:460` | no | B |
| 24 | components/payment-investigation-panel.tsx:110 | view | - | - |
| 25 | components/pending-ride-booking-dialog.tsx:104 | PBS-sm `:249` | yes | A |
| 26 | components/platform-funding-panel.tsx:98 | inline `:316,371` | no | A |
| 27 | components/profile-picture-portal.tsx:18 | view | - | - |
| 28 | components/rating-forgiveness-dialog.tsx:30 | own `:64` | no | A |
| 29 | components/restrict-driver-access-dialog.tsx:163 | own `:441` | yes | A |
| 30 | components/revoke-and-block-driver-dialog.tsx:194 | own `:465` | no | A |
| 31 | components/reward-recipients-panel.tsx:186 | view (PBS commented out `:595`) | - | B |
| 32 | components/ride-cancellation-dialog.tsx:32 | own `:101` | no | A |
| 33 | components/ride-cancellation-rating-dialog.tsx:36 | own `:80` | no | A |
| 34 | components/ride-cash-correction-dialog.tsx:96 | PBS-sm `:228` | no | A |
| 35 | components/ride-completion-dialog.tsx:107 | own `:353` | no | A |
| 36 | components/ride-deletion-dialog.tsx:77 | PBS-sm `:179` | no | A |
| 37 | components/ride-reassignment-dialog.tsx:118 | own `:288` | no | A |
| 38 | components/rider-details-dialog.tsx:112 | view | - | - |
| 39 | components/scheduling-panel.tsx:449 | own `:843` | no | B |
| 40 | components/send-custom-message-dialog.tsx:540 | PBS-flat `:1134` | yes | B |
| 41 | components/send-driver-update-sms-dialog.tsx:289 | own `:472` | yes | A |
| 42 | components/send-driver-update-sms-dialog.tsx:500 | view | yes | - |
| 43 | components/special-rewards.tsx:354 | own `:794` | no | B |
| 44 | components/special-rewards.tsx:900 | PBS-flat `:1015` | yes | B |
| 45 | components/special-rewards.tsx:1170 | PBS-flat `:1324` | yes | B |
| 46 | components/special-rewards.tsx:1993 | PBS conditional `:1905` | - | B |
| 47 | components/standard-column-table.tsx:127 | own `:168` | no | B |
| 48 | components/suspend-driver-dialog.tsx:42 | own `:137` | no | A |
| 49 | components/targeted-disbursement-dialog.tsx:222 | own `:355` | yes | A |
| 50 | components/vehicle-detail-dialog.tsx:237 | view | - | - |
| 51 | components/wallet-allocation-panel.tsx:511 | PBS-all `:1627` (model) | no | A |
| 52 | components/wallet-audit-drawer.tsx:150 | view | - | - |
| 53 | components/wallet-deallocation-panel.tsx:251 | inline `~:498,568` | no | A |
| 54 | context/admin-dialog-context.tsx:93 | own `:131` | no | B |
| 55 | pages/corporate/corporate-admin-employees-page.tsx:140 | own `:252` | no | B |
| 56 | pages/corporate/corporate-page.tsx:1155 | own `:1414` | yes | B |
| 57 | pages/corporate/corporate-page.tsx:1470 | own `:1605` | yes | B |
| 58 | pages/corporate/corporate-page.tsx:1674 | own `:1901` | yes | B |
| 59 | pages/corporate/corporate-page.tsx:1982 | own `:2163` | yes | B |
| 60 | pages/finances/finances-page.tsx:1465 | view | - | - |
| 61 | pages/services/criticality-centre-page.tsx:772 | inline `:1000-1071` | yes | B |
| 62 | pages/services/fare-dispute-guide-page.tsx:154 | own wizard nav `:160` | no | B |
| 63 | pages/services/fleets-page.tsx:577 | own `:686-709` | yes | B |
| 64 | pages/services/fleets-page.tsx:771 | own `:963` | yes | B |
| 65 | pages/services/marketing-showcases-page.tsx:1632 | PBS-sm `:2351` | yes | B |
| 66 | pages/services/promotions-page.tsx:1815 | PBS-flat `:1867,2517` | yes | B |
| 67 | pages/services/referrals-page.tsx:472 | PBS-sm `:564` | yes | B |
| 68 | pages/settings/system-configs-page.tsx:2731 | PBS-flat `:2905` | yes | B |
| 69 | pages/settings/system-configs-page.tsx:2926 | PBS-flat `:3131` | yes | B |
| 70 | pages/settings/system-configs-page.tsx:3152 | PBS-flat `:3452` | yes | B |
| 71 | pages/settings/system-configs-page.tsx:3473 | PBS-flat `:3563` | yes | B |
| 72 | pages/settings/system-configs-page.tsx:3584 | own `:3881` | yes | B |
| 73 | pages/user-centre/driver-detail-page.tsx:1513 | own `:1580` | yes | A |
| 74 | pages/user-centre/driver-detail-page.tsx:2740 | PBS-flat `:2848` | yes | A |
| 75 | pages/user-centre/driver-detail-page.tsx:4078 | PBS-flat `:4535` | yes | A |
| 76 | pages/user-centre/grant-admin-page.tsx:716 | own `:757` | yes | B |
| 77 | pages/user-centre/pending-drivers-page.tsx:3968 | own `~:4018` | yes | A |
| 78 | pages/user-centre/pending-drivers-page.tsx:4046 | own `~:4073` | no | A |
| 79 | pages/user-centre/pending-drivers-page.tsx:4104 | own `~:4133` | no | A |
| 80 | pages/user-centre/pending-drivers-page.tsx:4163 | own `~:4190` | no | A |
| 81 | pages/user-centre/pending-drivers-page.tsx:4220 | own `~:4245` | no | A |
| 82 | pages/user-centre/pending-drivers-page.tsx:4290 | view | yes | - |
| 83 | pages/user-centre/register-driver-page.tsx:2969 | view (page action row `:2909` is not a footer) | yes | A |
| 84 | pages/user-centre/relations-page.tsx:349 | own `:394` | no | A |
| 85 | pages/user-centre/sessions-page.tsx:362 | view | no | - |
| 86 | pages/user-centre/super-admin-page.tsx:793 | own `~:859` | no | B |
| 87 | pages/user-centre/super-admin-page.tsx:976 | PBS-flat `:1086` | no | B |
| 88 | pages/user-centre/vehicle-approvals-page.tsx:1002 | own `~:1034` | yes | A |
| 89 | pages/user-centre/vehicle-approvals-page.tsx:1062 | own `~:1091` | yes | A |
| 90 | pages/user-centre/vehicle-approvals-page.tsx:1135 | view | yes | - |

Totals: 90 panel instances in 63 files (the #164 text says about 64). PBS-all 1 (+1 conditional), PBS-sm 7, PBS-flat 13, own 46, inline 4, view 18. `~` lines are approximate (±5).
Design for #163: footer `sticky bottom-0 z-10` inside `AdminSidePanel`'s scroll area; body wrapper `flex min-h-full flex-col`; the footer `mt-auto`; remove the first-child `overflow-y-auto`/`overflow-hidden` from the 37 panels with a footer marked "yes" under Blocks (rows 1, 4, 5, 6, 8, 9, 10, 14, 25, 29, 40, 41, 44, 45, 49, 56-59, 61, 63-77, 88, 89) and from the 6 view-only "yes" rows (13, 15, 42, 82, 83, 90) only if their layout needs it. `bottom-[-1rem]` workarounds (rows 2, 25, 34, 36, 67) go with them.

## 6. Open questions and what I could not determine
- Q1: form label standard. AGENTS says `block text-xs font-semibold text-foreground mb-1`; shared fields use non-bold `text-xs text-foreground` or muted. Which wins?
- Q2: dashboard tiles (`dashboard-page.tsx`) are bordered divider blocks with period tabs inside; convert to `MetricCard`, or keep as the one bespoke page?
- Q3: promotions and rewards renders show the text `local_offer` (and an emoji) where an icon should be; not found in `src` by grep (`local_offer`, `LocalOffer`). Probably an icon font absent in the harness; not verified in a real browser.
- Native `<input type="date">` displays `yyyy/mm/dd` in the harness; real Chrome with `lang="en-GB"` prints `dd/mm/yyyy`, which is still not `DD-MM-YYYY`. Not changeable without a custom picker (out of scope).
- Sticky behaviour is read from markup, not run; confirm with the `qa:visual` footer renders after #163.
- Not covered by the renders: dark mode, toasts, other tabs of multi-tab pages (only `pending-approvals?tab=vehicles` is rendered), the notification centre, and panels at 1440 for pending-drivers, vehicle-approvals, corporate panels, fleets, system-configs, referrals, promotions, marketing showcases, grant-admin, super-admin, calendar and scheduling (the harness has no opener for them): their footer facts come from source only.
- `corporate-admin-employees-page.tsx:606` client sort on a paginated table is inferred from the props; confirm the query is server-paged.
- Page-level counts are grep counts of lines, not rendered elements; `roundedBoxes` in `metrics.json` may include control-like elements.

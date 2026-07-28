# Ecoride Admin Corporate UX System Analysis

Date: 28 July 2026  
Scope: every TSX page under `src/pages/corporate/`, the corporate-only routes in `src/App.tsx`, shared reporting controls, finance/billing components, System Configurations corporate billing controls, and the supplied invoice reference.

## Executive summary

The corporate hub now has one coherent operational and financial model. A persisted reporting period is shared across Dashboard, Rides, Department Spending, Policies/Cost Controls, and Finance. Corporate finance exposes MWK invoices, amount owed, pending and cleared payments, bank instructions, invoice PDFs, and landscape digital logbooks. “Our Drivers” is a read-only view of the company’s centrally allocated dispatch pool.

The operations portal now has a company-specific Billing & Operations workspace. An administrator can issue an invoice/logbook pair, record a bank transfer, clear or reject it, set the company per-kilometre/VAT policy, and replace the allocated driver pool. Ecoride bank accounts and the same per-company rate policy are also managed through a Corporate Billing tab in System Configurations.

The recursive page audit found the remaining invented controls in search fields, checkboxes, file inputs, local money formatting, and local reporting-period state. All were replaced with shared primitives or shared context. A final static sweep reports no raw `input`, `select`, `textarea`, or `table` elements in `src/pages/corporate/`, and no page-local `Intl.NumberFormat`, USD currency, or dollar display.

## Supplied invoice reference

The reference invoice establishes the important hierarchy: customer and invoice identity first; billing period and line calculation next; subtotal/VAT/balance as the financial focus; then bank and payment-reference instructions. The implemented document preserves that hierarchy while making the calculation auditable:

- distance multiplied by the company’s per-kilometre rate;
- adjustments and credits;
- VAT as a configured company rate, defaulting to 17.5%;
- cleared payments and remaining balance;
- immutable Ecoride bank-account snapshot and invoice-number payment reference.

The paired digital logbook uses landscape A4 because its data is inherently tabular. It includes date, billing distance, rider, driver, pickup and drop-off names, pickup and drop-off times, and promotion code. Its footer explains the exceptional-distance rule.

## Corporate page inventory and result

| Page | Finding | Resolution |
| --- | --- | --- |
| `corporate-admin-dashboard-page.tsx` | Reporting period was page-local, so navigation reset the user’s date range. | Replaced local period state with `useCorporateReportingPeriod`; retained shared headers, cards, charts, tables, status, and currency formatting. |
| `corporate-admin-rides-page.tsx` | Reporting range was local and the search field was implemented directly. | Bound the ride query to the shared persisted range and replaced the native search input with `TextInputField`. |
| `corporate-admin-department-spending-page.tsx` | Period selection did not persist across pages. | Bound `CorporatePeriodControls` to the shared reporting context. |
| `corporate-admin-controls-page.tsx` | Department spend ignored the portal reporting range; checkbox groups and local money formatting bypassed primitives. | Added shared period controls, scoped spending queries to it, replaced checkboxes with `CheckboxField`, and replaced local `Intl.NumberFormat` with `formatMoney`. |
| `corporate-admin-finance-page.tsx` | The page exposed only a basic balance and legacy invoice table; no payment ledger, bank instructions, document downloads, or shared period. | Rebuilt with page primitives around amount owed, pending/cleared payments, invoice/logbook actions, payment allocations, bank instructions, sustainability, and anomaly review. |
| `corporate-admin-drivers-page.tsx` | “Preferred pool” exposed add/remove controls and implied fallback to unrelated drivers. | Replaced with read-only “Our Drivers”, showing only Ecoride-allocated drivers and explicitly stating that company rides use this pool only. |
| `corporate-admin-employees-page.tsx` | Eligibility and hidden upload inputs were page-local implementations. | Replaced them with `CheckboxField` and `HiddenFileInput`; retained standard editor, selector, table, and pagination primitives. |
| `corporate-admin-workforce-page.tsx` | Already aligned during the earlier recursive audit. | Retained shared fields, dates, tabs, cards, status, and help portal. No date-range change was added because this page represents current duty-of-care and scheduled workforce state rather than a report. |
| `corporate-page.tsx` | Company list had a direct search input and upload input; financial/dispatch configuration was spread across small profile modals. | Replaced the inputs with primitives and added a primary Billing & Operations route per company while preserving profile and roster actions. |
| `corporate-company-detail-page.tsx` | New workflow required a coherent administrative surface. | Built entirely from shared page, field, date, selector, table, status, and checkbox primitives. It owns company-scoped invoice, payment, policy, and allocation operations. |

## Shared components and architecture

### Reporting period

`CorporateReportingProvider` stores `{ preset, query }` under `ecoride:corporate:reporting-period`. It is mounted above all protected routes, so a date change remains stable while moving between corporate report pages and after a browser refresh. Pages still own non-period filters such as status, department, search, page, and sort.

### Field and selection primitives

The corporate scope now uses:

- `TextInputField`, `NumberInputField`, and `TextAreaField` for ordinary data entry;
- `DateInputField` and `CorporatePeriodControls` for temporal input;
- `DataSelector`, `SelectorMenu`, and `DepartmentSelector` for selection;
- `CheckboxField` for booleans and multi-selection;
- `HiddenFileInput` for controlled upload triggers;
- `DataCard`, `MetricCard`, `StandardTable`, `StatusPill`, `ResponsiveDataSurface`, and `RowActionsMenu` for page structure.

The new checkbox and file primitives live in `src/components/form-controls.tsx`, so page code no longer repeats native input semantics and styling.

### Corporate finance

The corporate view distinguishes:

- amount owed: current open invoice balance after unapplied cleared credit;
- pending verification: transfers recorded but not yet reconciled;
- payments made: non-rejected payment count in the selected date range;
- payments cleared: verified payment count and total in the selected date range.

Invoice and logbook downloads are separate explicit actions. Active receiving-account details are visible to authenticated corporate administrators so they can execute payment; payment-ledger snapshots remain masked. All monetary presentation uses MWK through the shared formatter.

### Operations finance

The company detail page makes the administrative state transition explicit:

1. issue an invoice from completed rides in a bounded period;
2. record bank, transaction reference, amount, and paid-at timestamp;
3. retain the transfer as pending;
4. clear or reject it;
5. only a cleared transfer reduces invoice and company balances.

This ordering is visible rather than hidden behind a single ambiguous “paid” action.

### Driver allocation

The corporate portal cannot edit allocations. Operations selects from eligible, approved, compliant corporate drivers. The selected count remains visible and a save replaces the complete company pool. The corresponding backend hard-filters discovery, sequential offers, direct assignment, acceptance, and targeted SignalR ride-request delivery by company allocation.

## Accessibility and responsive behavior

- Every shared field owns its visible label and native semantics.
- Status is expressed as text inside `StatusPill`, never through color alone.
- Finance tables have explicit headings and horizontal table surfaces for narrow screens.
- Buttons use complete action labels such as `Invoice PDF`, `Logbook`, `Record payment`, `Clear`, and `Reject`.
- Shared date controls preserve native keyboard and browser picker behavior.
- The allocated-driver selector uses labelled shared checkboxes and retains an explicit selected count.

## Validation evidence

- Corporate static primitive sweep: no native page-level `input`, `select`, `textarea`, or `table` remains.
- Corporate currency sweep: no USD/dollar formatting or page-local number formatter remains.
- `npm run lint`: passed with zero warnings.
- `npm run build`: passed; Vite retains the existing large-chunk advisory.

## Residual observations

The production JavaScript bundle remains above Vite’s default chunk-size threshold. Route-level lazy loading is a broader performance change and was not introduced into this financial/dispatch work. Browser-native date-picker chrome may vary across platforms, but its field layout, typography, label, and state are centralized.

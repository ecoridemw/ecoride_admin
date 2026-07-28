# Ecoride Admin Page Primitive Analysis

Date: 28 July 2026  
Scope: every TSX page under `src/pages/` in `ecoride_admin` (36 pages), including both the Operations Admin and Corporate Admin portal scopes.

## Executive summary

The earlier corporate-only result was incomplete. Although the ten files in `src/pages/corporate/` did not contain literal native form controls, several of them used `DataSelector`, whose implementation still rendered Material UI `Select` and `MenuItem`. That meant the source appeared compliant while the browser still showed a second, inconsistent dropdown system. The same recursive audit also found direct native controls across the other page groups: 164 `input`/`select`/`textarea` elements and five direct tables.

The selector defect is now fixed at the shared boundary. `DataSelector` delegates to the repository-standard `SelectorMenu` and `useDropdownMenu`, including keyboard navigation, disabled options, selected state, and an explicit accessible label. All page-level native text, number, password, file, checkbox, search, and textarea controls now pass through shared form primitives. All page-level date and time controls use `DateInputField` or `SplitDateTimeField`. Every page-level table uses `StandardTable`; all native selects were replaced with `DataSelector` or the existing `SelectorMenu`.

The audit was then extended through every shared component composed by those pages. That second pass found the same hidden problem in `DepartmentSelector`, `SchedulingPanel`, `CalendarTaskDrawer`, `SendDriverUpdateSmsDialog`, `RestrictDriverAccessDialog`, and `DriverDisbursementOperations`. Their direct inputs, textareas, dates, and selects were also migrated. Native elements now exist only inside the actual leaf primitives that own them: `form-controls.tsx`, `otp-code-input.tsx`, and `data-page-primitives.tsx`.

An executable architecture check was added as `npm run qa:page-primitives`. It parses all page TSX files and fails when a page introduces a native `input`, `select`, `textarea`, or `table`, imports Material UI controls directly, or uses the low-level `InputControl` for a date/time field.

## Audit method and acceptance rules

The audit combined:

- a recursive file inventory of every `src/pages/**/*.tsx` file;
- TypeScript AST inspection for native controls and direct Material UI control imports;
- source review of shared components and design-system documentation;
- review of selectors, dates, search fields, checkboxes, files, textareas, tables, buttons, portals, responsive surfaces, status treatments, currency, and date formatting;
- lint, TypeScript/Vite build, and Puppeteer visual-capture preparation for both portal scopes.

A page is compliant when ordinary labelled fields use the higher-level field components where practical, composite controls use `InputControl` or `TextAreaControl`, dates use the date primitives, choices use `DataSelector`/`SelectorMenu`, and tables use `StandardTable` inside the established responsive surface. Native buttons remain appropriate because the repository’s button primitive is the shared `.btn-*`/`.admin-icon-button` class system; navigation cards, tabs, disclosure triggers, and row triggers intentionally keep their semantic button markup.

## Root cause

`DataSelector` was presented as a shared component but internally used Material UI. Corporate pages therefore appeared to import the right abstraction while rendering the wrong selector implementation. The stale `.data-selector .Mui*` CSS reinforced that split system. The repair replaces the internals with `SelectorMenu`, removes the dead Material UI selector CSS, and preserves the `DataSelector` API so all consumers receive the fix without page-specific forks. A page-only grep was therefore insufficient; the final guard follows page dependencies into the complete shared-component directory.

## Shared primitive changes

| Primitive | Change |
| --- | --- |
| `DataSelector` | Reimplemented with `SelectorMenu` and `useDropdownMenu`; supports optional visible labels, explicit ARIA labels, placeholders, disabled state, and disabled options. |
| `SelectorMenu` | Added accessible trigger labelling and disabled-option support while retaining keyboard/listbox behavior. |
| `InputControl` | Added as the low-level shared primitive for composite/search/password/file/checkbox controls whose labels and layout are owned by the surrounding UI. |
| `TextAreaControl` | Added as the low-level shared primitive for composite text areas with an external label. |
| `TextInputField`, `NumberInputField`, `TextAreaField`, `CheckboxField`, `HiddenFileInput` | Now render the low-level primitives so styling and behavior have one implementation path. |
| `DateInputField`, `SplitDateTimeField` | Now render `InputControl` internally; page modules are prohibited from using `InputControl` directly for date/time types. |
| `StandardTable` | Replaced the five remaining page-level native table implementations. |

## Composed feature-component inventory

| Component | Hidden finding and resolution |
| --- | --- |
| `department-selector.tsx` | Its custom-department text input was native beneath an otherwise shared selector. Replaced it with `InputControl`. |
| `scheduling-panel.tsx` | Driver selection, meeting fields, date/time controls, and notes were implemented directly. Replaced ordinary controls with `InputControl`/`TextAreaControl` and all three temporal controls with `DateInputField`. |
| `calendar-task-drawer.tsx` | Task fields included two native selects and direct datetime controls. Replaced owner/status with `DataSelector`, dates with `DateInputField`, and remaining fields with shared controls. |
| `send-driver-update-sms-dialog.tsx` | The critical bulk-recipient workflow still rendered native search, message, and selection controls. Replaced them with shared input/textarea primitives while retaining the dedicated recipient portal behavior. |
| `restrict-driver-access-dialog.tsx` | Restriction reason used a native select and the form contained direct inputs/textareas/datetime. Replaced the choice with `DataSelector`, expiry with `DateInputField`, and all remaining controls with shared primitives. |
| `driver-disbursement-operations.tsx` | Search, selection, action reason/reference, and file-related controls bypassed the primitive boundary. Replaced them with `InputControl` and `TextAreaControl`. |

## Complete page inventory

### Corporate

| Page | Finding and resolution |
| --- | --- |
| `corporate-admin-controls-page.tsx` | Verified shared text, number, date/time, checkbox, selector, card, table, and action primitives. No native control remained. |
| `corporate-admin-dashboard-page.tsx` | Verified shared headers, reporting controls, metrics, table surfaces, and standard button classes. No direct form control was present. |
| `corporate-admin-department-spending-page.tsx` | Verified shared reporting-period, selector, table, status, and pagination primitives. |
| `corporate-admin-drivers-page.tsx` | Verified the read-only allocated-driver surface uses shared page/table/status primitives. |
| `corporate-admin-employees-page.tsx` | Verified shared text fields, `DataSelector`, `CheckboxField`, `HiddenFileInput`, responsive table, pagination, and row actions. Its selectors now visibly use the canonical menu because of the `DataSelector` repair. |
| `corporate-admin-finance-page.tsx` | Verified shared reporting period, table surfaces, status, money/date formatters, and action classes. |
| `corporate-admin-rides-page.tsx` | Verified shared search, selectors, dates, expandable table, status, and pagination. Its `DataSelector` instances now use `SelectorMenu`. |
| `corporate-admin-workforce-page.tsx` | Verified shared fields, datetime inputs, selectors, tabs, cards, status, and help portal. |
| `corporate-company-detail-page.tsx` | Verified shared fields, dates, textareas, selectors, checkboxes, tables, status, and pagination. All company/bank selectors now use the canonical menu. |
| `corporate-page.tsx` | Verified shared fields, selectors, checkbox/file primitives, table surfaces, and actions. No native form/table control remained. |

### Finances

| Page | Finding and resolution |
| --- | --- |
| `admin-wallet-audit-page.tsx` | Replaced the direct wallet search input with `InputControl`; retained shared cards, selector menus, table, pagination, drawer, and formatters. |
| `all-transactions-page.tsx` | Replaced the direct transaction search input with `InputControl`; retained shared selectors, table, pagination, and row actions. |
| `disbursements-page.tsx` | This is a composition page for `DriverDisbursementOperations`; no page-local form or table primitive was invented. |
| `finances-page.tsx` | Replaced the direct ledger search input and remaining direct ledger table with `InputControl` and `StandardTable`; existing shared selectors and responsive surfaces remain. |

### Rides

| Page | Finding and resolution |
| --- | --- |
| `calendar-page.tsx` | Replaced the direct calendar search input with `InputControl`; calendar-specific navigation/event buttons remain intentional semantic controls and use the calendar design layer. |
| `rides-activity-page.tsx` | Replaced search with `InputControl` and both direct datetime inputs with labelled `DateInputField` instances; retained `SelectorMenu`, `StandardTable`, pagination, status, and row actions. |

### Root and authentication

| Page | Finding and resolution |
| --- | --- |
| `dashboard-page.tsx` | Replaced the remaining direct activity table with `StandardTable`; existing metric selectors, row actions, charts, and formatting remain shared. |
| `forgot-password-page.tsx` | Replaced all direct email/password controls with `InputControl`; OTP stays on the dedicated `OtpCodeInput` primitive. Login-specific buttons retain the established authentication variants. |
| `login-page.tsx` | Replaced direct email/password controls with `InputControl`; OTP and authentication action variants remain dedicated shared patterns. |

### Services

| Page | Finding and resolution |
| --- | --- |
| `admin-messages-page.tsx` | No direct form/table control was present; message filters and list-row buttons are intentional interactive navigation controls. |
| `criticality-centre-page.tsx` | Replaced search with `InputControl` and the native refund-notification select with `DataSelector`; unavailable delivery methods remain visible as disabled options. |
| `fleet-manager-dashboard-page.tsx` | Replaced the direct recent-rides table with `StandardTable`. |
| `fleets-page.tsx` | Replaced five direct text/email/telephone/search fields and the notes textarea with `InputControl`/`TextAreaControl`; existing selector menus remain canonical. |
| `marketing-showcases-page.tsx` | Replaced nine direct inputs and two textareas with shared controls; both schedule timestamps now use `DateInputField`; selector menus remain canonical and the image-clear action remains explicit. |
| `promotions-page.tsx` | Replaced twelve direct text/number/date/checkbox controls and one textarea with shared primitives; existing selector and split date/time controls remain canonical. |

### Settings

| Page | Finding and resolution |
| --- | --- |
| `account-settings-page.tsx` | Replaced eleven direct file/password/email/OTP-support controls with `InputControl`; the dedicated OTP component remains the primary OTP interaction. |
| `system-configs-page.tsx` | Replaced 24 direct inputs, four native selects, and one textarea. Cadence, weekday, boolean, test-platform, and pricing selectors now use `DataSelector`; time/date fields use date primitives; configuration/pricing tables already use shared tables. |

### User centre

| Page | Finding and resolution |
| --- | --- |
| `deactivated-drivers-page.tsx` | Re-export-only route; it introduces no UI implementation. |
| `driver-detail-page.tsx` | Replaced sixteen inputs, two textareas, and one table with shared controls/table; license, COF, and insurance expiries now use `DateInputField`; existing dedicated SMS, restriction, and disbursement dialogs remain shared. |
| `drivers-page.tsx` | Replaced search and row-selection checkboxes with `InputControl`; retained shared selectors, responsive table, pagination, row actions, profile portal, and bulk-SMS dialog. |
| `grant-admin-page.tsx` | Replaced eight direct email/text/telephone/file/read-only controls with `InputControl`; OTP remains on `OtpCodeInput` and the confirmation portal retains dialog semantics. |
| `pending-drivers-page.tsx` | Replaced eleven direct search/selection controls and ten rejection textareas with shared controls; retained selectors, responsive surfaces, and purpose-built inspection/scheduling components. |
| `register-driver-page.tsx` | Replaced 22 direct fields and one textarea; all expiry dates now use `DateInputField`, while selectors continue through `SelectorMenu`. |
| `riders-page.tsx` | Replaced search with `InputControl` and the remaining direct table with `StandardTable`; retained profile and detail portals. |
| `super-admin-page.tsx` | Replaced search and privilege checkbox controls with `InputControl`; retained shared table, pagination, selector, and OTP/privilege dialogs. |
| `vehicle-approvals-page.tsx` | Replaced search/selection inputs and rejection textareas with shared controls; retained selector menus, responsive surfaces, inspection portal, and standard action styles. |

## Other UX component findings

- Buttons were reviewed separately from form controls. The repository does not define a general React `Button`; `.btn-primary`, `.btn-secondary`, `.btn-outline`, `.btn-danger`, `.btn-green`, and `.admin-icon-button` are the established primitives. Those remain correct. Tabs, disclosure rows, media/profile triggers, calendar events, and full-row navigation buttons intentionally keep contextual styling.
- Purpose-built dialogs already exist for bulk SMS, driver restriction, ride deletion, targeted disbursement, wallet audit, profile pictures, and corporate help. Pages use those where the workflow matches; page-specific multi-step editors remain local because their state and content are not interchangeable with those dialogs.
- Currency/date presentation continues through `formatMK`, `formatMoney`, and `formatDate` where the value is a user-facing financial or date value. Domain-specific duration, distance, percentage, and chart labels remain local presentation helpers.
- Direct MUI icons are permitted; direct MUI form controls are now prohibited in page modules, and `DataSelector` no longer hides a MUI selector internally.

## Validation evidence

- `npm run qa:page-primitives`: passed for all 36 TSX pages and all 31 shared TSX components.
- Recursive raw-element sweep: zero native `input`, `select`, `textarea`, or `table` elements under `src/pages/`.
- Recursive component sweep: native elements remain only in `form-controls.tsx`, `otp-code-input.tsx`, and `data-page-primitives.tsx`, the leaf primitives that own native semantics.
- Recursive date sweep: zero `InputControl` date/time/datetime-local uses under `src/pages/`.
- `npm run lint`: passed with zero warnings.
- `npm run build`: passed; Vite reports only the existing large-chunk advisory.
- Puppeteer visual QA is configured for both Operations and Corporate routes at desktop and mobile widths; authenticated capture requires interactive login and is recorded separately in `artifacts/visual-qa/manifest.json` when completed.

## Residual observations

The production bundle remains above Vite’s default chunk advisory. That is a route-level code-splitting concern, not a page-primitive defect. Native browser picker chrome can vary by platform, but its wrapper, label, spacing, focus state, and page usage are now centralized.

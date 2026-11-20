# ecoride_admin mobile audit (baseline)

Baseline: `origin/main` e259b46, detached worktree `/Users/kabwe/Development/ecoride_worktrees/admin-mobile-baseline`. No repository file was changed.
Renders: `QA/before/` (`index.html` gallery, `metrics.json`). Harness: `QA/harness/README.md`. Phone = 390x844 @2x touch (also 360x780), desktop = 1440x900.
All numbers are measured in Chromium 156 from computed styles and layout; file:line references are to the baseline checkout under `src/`.
`QA` = the local mobile QA folder that holds the render harness, the `before/` and `after-*` renders, `metrics.json` and the galleries (kept outside the repository, not committed).

Coverage: 54 routes rendered (operations 41 incl. fleet-manager dashboard and 3 public auth routes; corporate portal 12 via `VITE_PORTAL_SCOPE=corporate`), 459 images, 0 unstubbed API calls, 0 render failures. Not rendered on their own because they only redirect: `/finances/payments`, `/vehicle-requests`, `/company-budgets`, `/company-approvals`, `*`. Not rendered: dark mode, toasts (need a SignalR event), notification centre, other tabs of multi-tab pages (except `pending-approvals?tab=vehicles`).

## 1. Reference scale (sidebar) and proposed phone scale

Measured on the opened mobile menu (`layout.tsx` aside, `SidebarNavLink` at 1313). Identical at 390 and 360. Desktop differs only because `index.css:238` sets `html{font-size:80%}` for fine-pointer laptops (1180-1512px), so every rem size shrinks 20% there and never on phones.

| Element | Phone 390 / 360 | Desktop 1440 | Source |
| --- | --- | --- | --- |
| Nav item text | 12px / 16px, weight 500 active, 400 inactive | 9.6px / 12.8px | `text-xs` `layout.tsx:1342` |
| Nav item box | 34px high (py-2 8px + 16 line + 2 border), icon 16px, gap 8px, margin 16px, padding 8px | 30.8px | `layout.tsx:1342` |
| Section label (`Critical Actions`) | 12px / 16px weight 500, row 32px (py-2, px-4) | 9.6px | `layout.tsx:580` |
| Brand title (`Admin Portal`) | 16px / 24px weight 500 | 12.8px | `layout.tsx:375` |
| User name / email | 12px / 16px | 9.6px | `layout.tsx:~980` |
| Count badge | 9px (`text-[9px]`), 16px high, min-w 20px | 9px | `layout.tsx:1358` |
| Sidebar | 256px wide (66% of 390), header 85px, close button 44x44 | 230px, header 61.8px | `layout.tsx:350`, `index.css:1605` |

The sidebar uses exactly two text sizes: 16px (titles) and 12px (everything else), one icon size (16px), an 8px gap and a 16px gutter.

Proposed phone scale (apply everywhere; values are px at the 16px root, so they equal the sidebar at 390):

| Role | Today on phones (measured, 51 app pages) | Proposed | Reason |
| --- | --- | --- | --- |
| Page title (`PageHeader` h1) | 16px (51 pages); auth pages 20-24px; two pages 18px | 16 / 24, weight 500 | Equals sidebar brand title |
| Page subtitle | 12px | 12 / 16, muted | Equals nav text |
| Section heading | 12 (17), 14 (53), 16 (15), 18 (7), 20 (1) | 12 / 16, weight 500, foreground, with a `border-b` divider | Equals sidebar section label; hierarchy comes from the divider |
| Metric value (`MetricCard`, `FinanceHeadlineCard`) | 20 (135), 24 (34), 30 (5) | 16 / 24, weight 500 | Same step as the title; stops tiles dominating |
| Body, list value, label, caption | 12 (1917), 13 (219), 14 (132), 11 (246), 10 (9), 9 (6) | 12 / 16; muted for labels | Equals nav text |
| Table cell | 12 (2639), 14 (227: sort arrows and icons), 11 (27) | 12 / 16 | Same |
| Button label | 10 (46), 11 (269), 12 (801), 13 (257), 14 (82), 20-22 (14) | 12 / 16, weight 500 | Same |
| Input and select text | 16 on all 92 inputs (`index.css:753-760`) | 12 / 16, 16 only on iOS Safari (`@supports (-webkit-touch-callout:none)`) | **Owner decision**: iOS zooms on focus below 16px |
| Badge, status pill | 12 (234), 10 (5); sidebar badge 9 | 11 / 16 minimum (sidebar badge 9 -> 11) | 9-10px is not legible |
| Page gutter | main `p-4` 16px; header `px-5` 20px; page blocks `-mx-5 px-5` | 16px everywhere through one `--page-gutter` variable | Removes the 4px overflow |
| Header height | 85px (10% of the screen) | 56px (`py-3`) | |
| Section padding | `space-y-4`, `pb-4`, `pt-4`, `py-5` mixed | 16 vertical between dividers, no side padding other than the gutter | No cards: dividers only |
| Gap | 8 / 12 / 16 / 24 mixed | 8 inside a control group, 12 inside a stat grid or list row, 16 between sections | Sidebar gap is 8 |
| Touch target | 791 of 1644 interactive elements under 40px | 44px minimum (nav items 34 -> 44, inputs 36 -> 44, period tabs 20 -> 44, checkboxes 16 -> 16 visible with a 44 hit area) | Already the rule for buttons at `index.css:1605` |
| Icon | 16px | 16px visible | Sidebar |

## 2. Shared components

Measured totals at 390 over the 54 routes: 45 of 51 app pages overflow sideways by 4px, calendar by 162px and driver detail by 374px; 17 pages show a table wider than the screen (460-1324px) and 17 pages show a list; 791 interactive elements under 40px; 185 clipped or ellipsized text elements; 23 pages contain rounded bordered boxes (50 blocks).

**Layout shell** (`components/layout.tsx`, `layout.css`)
- Header `py-5 px-5` (line 999) = 85px, 20px side padding against 16px page gutter (`main` `p-4`, line 1153).
- Global search and `Refresh Data` are `hidden lg:block` (lines 1026, 1053): on phones the only header actions are back, page guide, notifications and the avatar.
- The mobile menu opens from the avatar button (lines 1096-1113, `aria-label="Open navigation menu"`); the hamburger is commented out (lines 1007-1014). Discoverability and the avatar doubling as menu are the issue.
- Sidebar nav items are 34px (line 1342: `py-2 text-xs`), badges 9px (line 1358). Section rows 32px.
- Notification centre `absolute right-4 top-20 w-[min(92vw,24rem)]` (line 1135): `top-20` (80px) sits inside the 85px header.
- Page transition wrapper `key={pageTransitionKey}` re-mounts every page; fine.
- Shell clips with `overflow-x-hidden` on `main` (1153), `#root` (`index.css:317`) and `body` (`index.css:270`): overflow is silently cut, not scrollable, and `documentElement.scrollWidth` never reports it.

**`PageHeader`** (`data-page-primitives.tsx:172`)
- Title `text-base` 16px is on the target scale. `flex-col gap-4 mb-2` with `right` slot stacks under the title on phones (fine) but `right` content has no `flex-wrap`; callers pass 2-3 buttons that wrap to 2 rows.

**`MetricsGrid`, `MetricsGridFive`, `MetricCard`** (`data-page-primitives.tsx:219, 238, 255`)
- `-mx-5 px-5` (lines 231, 248) assumes a 20px gutter; on phones the 16px gutter makes the block 8px wider than its parent: 4px shell overflow on 45 pages. The same `-mx-5` appears in 31 files / 65 places (page tab wrapper mandated by `AGENTS.md`, `PANEL_BOTTOM_STYLE`, `GRID_STYLE_PROMOS` in `shared-classes-2.tsx:6-12`).
- Always `grid-cols-2`: tiles are 170px wide; values `text-xl` 20px (line 278) wrap or clip long MWK amounts (`MWK 21,904,800`).
- `MetricCard` is `border-l-4` text block (not a card) - correct for the product rule, wrong on size.

**`DataCard`, `DataCardHeader`** (lines 312, 332): `space-y-4 pb-4`, no gutter handling; filter rows inside stack one control per row (5 stacked selects on rides activity, about 520px) so the first screen has no data.

**`ResponsiveDataSurface`** (`responsive-data-surface.tsx`)
- Renders both children and hides one with `sm:hidden` / `hidden sm:block`: double DOM, breakpoint `sm` = 640px so tablets get the desktop table.
- No shared mobile row primitive: each page hand-rolls its list (`admin-mobile-data-card` + `admin-mobile-stat-label/value` in 11 files, `index.css:1486-1500`; custom `space-y-3 p-4` in sessions-page.tsx:219). The stat label is 11px uppercase `#9ca3af` (contrast 2.5:1) and value 13px: neither is on the scale.
- 17 routes show a list at 390. Pages that show a list on phones: pending-approvals, relations, sessions, promotions, rewards, referrals, marketing-showcases, finances (ledger), finances-disbursements, admin-wallets, fleets, corporate, super-admin, system-configs, external-balances, dashboard-fleet-manager, corp-company-rides.
- Pages that still show a table at 390 (17): drivers, drivers-deactivated, riders, rides-activity (+pending bookings), finances-transactions, criticality, fare-disputes, fare-dispute-detail, corporate-company-detail (5 tables), admin-actions, calendar (FullCalendar), corp-dashboard, corp-company-spending, corp-company-employees, corp-company-drivers, corp-company-billing (2). Same data class (people, rides, payments) is a list on one page and a 1000px scroller on the next; nothing in the code decides which.

**`TableSurface`, `StandardTable`, `StandardHeadCell`** (lines 343, 363, 502)
- `StandardTable` default `min-w-[980px]` (line 365); pages go to 1100-1780px (`promotions-page.tsx:1583` 1780, `riders-page.tsx:461` 1320, `corporate-admin-finance-page.tsx:150` 1080). `table-fixed` + `overflow-wrap:anywhere` (`index.css:293-310`) wraps names letter by letter when a column is narrow.
- The scroller is `overflow-x-auto` on the surface with a sticky actions column (`index.css:1439-1466`, 84px) that covers the last column; users get no scroll hint.
- Sort header buttons are 20px high (line 555) and arrow glyphs are 14px (line 561).

**`ScrollableTabNav`** (`scrollable-tab-nav.tsx`)
- Hidden scrollbar, no fade or peek: `Compliance Documents` is cut at the screen edge and reads as a truncated label (pending-approvals). Buttons `h-8` (32px) lifted to 44px by `index.css:1605-1622`; count pills `text-[10px]` (line 114).
- Wrapper per `AGENTS.md` rule 2 uses `-mx-5` and `px-5` (4px overflow on every page that has tabs).

**`AdminSidePanel`** (`admin-side-panel.tsx`): 100% wide up to `maxWidth` on phones, 100dvh, correct. Problems are inside the content: padding differs per panel (`p-6`, `px-5 -mx-5`), headers do not wrap (rider details close button at x=441, off screen; register modal `Close` clipped), and page-level `-mx-5` forms overflow 4px (wallet allocation).

**`DataSelector`, `SelectorMenu`** (`selector-menu.tsx`): trigger 44px on touch, 12px text. Menu is `absolute min-w-full w-max max-w-[calc(100vw-2rem)]` (line 239): opens under the trigger, can clip at the right edge, no bottom sheet; long option lists scroll inside a 20rem box. `date-range-summary` fixed `w-[180px]` (`date-range-tabs.tsx:91`).

**`InputControl`, `TextInputField`, form controls** (`form-controls.tsx`, `index.css:217-1100`)
- `.input` is `h-9` (36px) `text-xs`; the touch rule `index.css:753-780` forces 16px on every input (92 of 92 measured) and `line-height:1.3`, so inputs are visibly larger than the 12px labels and buttons; the 44px min-height rule (`index.css:1605`) does not list `.input*`, so inputs stay 36px. Inputs: 16px text in a 36px box.
- Native date inputs (`yyyy/mm/dd`) 16px; checkboxes 16x16 with no enlarged hit area.
- Two-column field pairs (First/Last name, Email/Phone) are unconditional in several forms; at 390 each input is 175px wide.

**`DataPagination`** (line 578): `py-0.5.5` is not a Tailwind class (lines 643, 690, 698): buttons get no vertical padding and rely on `admin-touch-target` (44px min). `Showing x to y of z entries` plus `Rows per page` plus Previous/Next wrap into 3 rows. Most list pages do not paginate for phones (finances-transactions 50 rows = 13031px, referrals 8104px, sessions 6301px, relations 5740px).

**`RowActionsMenu`** (`row-actions-menu.tsx`): trigger `btn-secondary-round` 36 -> 44px; portal menu fixed 160px, items `py-2 text-xs` + `admin-touch-target` (44px); clamps to the viewport (good). In tables the trigger sits in the sticky 84px column and is the only phone-reachable action.

**`StatusPill`** (`status-pill.tsx`, `index.css:1194-1230`): 12px, correct size. `.badge-*` (10-12px) and tab count pills (10px) are inconsistent with it.

**Period and date controls**: `ClickableSelectorTab` (`clickable-selector-tabs.tsx:93-94`) `rounded-[20px] px-2 py-0.5` = 20px high on 16 pages (Today / This week / This month / All time / Custom); `date-range-tab` (`index.css:1351`) 26.4px high on 6 pages; neither is in the 44px rule.

**Toasts and dialogs**
- `ActionSnackbar` (`action-snackbar.tsx:46-52`): rounded 12px bordered box, `w-[calc(100%-2rem)]`, safe-area aware: fits, violates the no-rounded-box rule.
- SignalR toast (`signal-r-context.tsx:647`): `fixed bottom-4 right-4 max-w-sm` (384px + 16px) is wider than a 390px screen; not rendered (needs an event).
- `AdminDialogProvider` confirm/prompt (`admin-dialog-context.tsx:99-152`): side panel, `p-6`, buttons wrap; fine.
- `GlobalSearchModal`: only reachable on desktop (trigger hidden below lg).

## 3. Per page (390 phone; 360 overflow in the second number)

Columns: overflow = `main.scrollWidth - main.clientWidth` (shell clips it); table or list = what is visible at 390 (table px = table width); taps = interactive elements under 40px; clipped = elements whose text is cut or ellipsized. Image names `<slug>__<state>__<width>.png` in `QA/before/`.

| Route | Page file | Overflow 390 / 360 | Table or list | Taps <40px | Clipped | Oversize / other (culprit) | Renders |
| --- | --- | --- | --- | --- | --- | --- | --- |
| login | root/login-page.tsx | 0px / 0px | - | 4 | 0 | Inputs 16px/36px high, show-password 40x36, title 24px (auth layout, own scale). No overflow. | login__{page,full}__{390,360,1440}.png |
| forgot-password | root/forgot-password-page.tsx | 0px / 0px | - | 0 | 0 | Title 24px, body 20-24px spans; 2 rounded boxed panels. Own scale, not the sidebar scale. | forgot-password__{page,full}__{390,360,1440}.png |
| reset-credentials | root/admin-credential-reset-page.tsx | 0px / 0px | - | 2 | 0 | Needs `#resetId&token` in the URL (harness supplies it). Title 20px; rounded-xl bordered card (admin-credential-reset-page.tsx:69). | reset-credentials__{page,full}__{390,360,1440}.png |
| dashboard | root/dashboard-page.tsx | 5px / 35px | - | 41 | 1 | Overflow 5 / 35: MetricsGrid -mx-5 (data-page-primitives.tsx:231) on a 16px gutter; at 360 a `btn-secondary` (View ...) ends at 394px. Metric values 20-30px, clock 30px. Period tabs 20px high. 36px driver markers on the map. Map + KPI blocks before any list. | dashboard__{page,full,menu}__{390,360,1440}.png |
| analytics | analytics/analytics-page.tsx | 4px / 4px | - | 7 | 0 | Overflow 4 (tab wrapper -mx-5). Period tabs 20px. `Configure analytics` opens the editor panel. Table inside StandardColumnTable (preview) scrolls. | analytics__{page,full,menu}__{390,360,1440}.png; analytics__panel-report-editor__{390,360,1440} |
| calendar | rides/calendar-page.tsx | 162px / 192px | table 502px/499px/499px (3) | 8 | 9 | Overflow 162 / 192: `grid xl:grid-cols-[minmax(0,1fr)_320px]` child has no `min-w-0` (calendar-page.tsx:731), FullCalendar table is 499px. 3 tables (fc grids), 9 ellipsized event titles, rounded bordered card (line 732). Toolbar buttons 32px. | calendar__{page,full,menu}__{390,360,1440}.png |
| account | settings/account-settings-page.tsx | 4px / 4px | - | 5 | 0 | Overflow 4. `Back` button above the header (rule 4). Inputs 16px. Avatar block is a rounded box. 20px spans (initials). | account__{page,full,menu}__{390,360,1440}.png |
| pending-approvals | user-centre/pending-drivers-page.tsx | 4px / 4px | list | 16 | 0 | Overflow 4. Tab strip scrolls (841px) so `Compliance Documents` is cut off. Card list (ResponsiveDataSurface in pending-drivers-page.tsx), mono 14px label/value stacks. Filters stack one per row (first screen). Checkboxes 16px, name links 16px high. | pending-approvals__{page,full,menu}__{390,360,1440}.png |
| pending-approvals-vehicles | user-centre/vehicle-approvals-page.tsx (tab of pending-drivers-page) | 4px / 4px | - | 16 | 0 | Same shell as above, vehicle request cards. Overflow 4. Filters + date inputs (native 16px) before the list. | pending-approvals-vehicles__{page,full,menu}__{390,360,1440}.png |
| drivers | user-centre/drivers-page.tsx | 4px / 4px | table 1088px (2) | 63 | 20 | Overflow 4. Live map + leaderboard open first. Main list is a 10-column table, 1088px in a scroller, no list variant. 17 ellipsized names/emails, checkboxes 16px, name links 16px, markers 36px. Chips and `City:` filters wrap to 3 rows. | drivers__{page,full,menu}__{390,360,1440}.png |
| riders | user-centre/riders-page.tsx | 4px / 4px | table 1320px | 39 | 19 | Overflow 4. Table 1320px, 10 columns, no list variant (`LongPressTableRow` is the only touch affordance). 5 KPI tiles. Search + 2 selects + period tabs stacked. | riders__{page,full,menu}__{390,360,1440}.png; riders__panel-book-ride__{390,360,1440}, riders__panel-rider-details__{390,360,1440} |
| relations | user-centre/relations-page.tsx | 4px / 4px | list | 41 | 1 | Overflow 4. List with 15px link rows; 5740px tall, page size 20 with no phone-sized paging. | relations__{page,full,menu}__{390,360,1440}.png |
| sessions | user-centre/sessions-page.tsx | 4px / 4px | list | 23 | 0 | Overflow 4. List (label/value stack). Row opens panel with a `min-w-[640px]` table (sessions-page.tsx:408). 6301px tall. | sessions__{page,full,menu}__{390,360,1440}.png; sessions__panel-row-panel__{390,360,1440} |
| drivers-deactivated | user-centre/deactivated-drivers-page.tsx -> drivers-page.tsx | 4px / 4px | table 1088px (2) | 35 | 6 | Redirects to /drivers?view=deactivated; same as drivers. | drivers-deactivated__{page,full,menu}__{390,360,1440}.png |
| drivers-new | user-centre/register-driver-page.tsx | 4px / 4px | - | 25 | 0 | Overflow 4. 2-column field pairs (First/Last name 175px inputs, 16px text), `About ...` help buttons 26x28. Header buttons wrap to 2 rows. Register/Drafts tab strip. | drivers-new__{page,full,menu}__{390,360,1440}.png; drivers-new__panel-register-modal__{390,360,1440} |
| driver-detail | user-centre/driver-detail-page.tsx | 374px / 404px | - | 4 | 4 | Overflow 374 / 404: header row `flex items-center gap-2` (avatar + title + badges + actions) does not wrap (593px, driver-detail-page.tsx ~1247). Title wraps per word in a 150px column. Badges stack in a narrow column. 6 rounded boxed cards. KPI values 20-30px. | driver-detail__{page,full,menu}__{390,360,1440}.png; driver-detail__panel-suspend__{390,360,1440}, driver-detail__panel-revoke-block__{390,360,1440} |
| driver-live-tracking | user-centre/driver-live-tracking-page.tsx | 0px / 0px | - | 8 | 1 | No overflow. Info card (rounded) sits on top of the map; Leaflet controls 30px, markers 36px. Title 18px. | driver-live-tracking__{page,full,menu}__{390,360,1440}.png |
| promotions | services/promotions-page.tsx | 4px / 6px | list | 8 | 10 | Overflow 4 / 6. List of 9, 10 ellipsized titles. Period tabs 20px. Create panel uses AdminSidePanel (not rendered here). | promotions__{page,full,menu}__{390,360,1440}.png |
| rewards | services/rewards-page.tsx + components/special-rewards.tsx | 4px / 6px | list | 3 | 5 | Overflow 4 / 6. List of 7 (special-rewards.tsx). 5 ellipsized titles. | rewards__{page,full,menu}__{390,360,1440}.png |
| referrals | services/referrals-page.tsx | 4px / 4px | list | 3 | 0 | Overflow 4. List of 26 rows, 8104px tall. | referrals__{page,full,menu}__{390,360,1440}.png |
| marketing-showcases | services/marketing-showcases-page.tsx | 4px / 4px | list | 6 | 0 | Overflow 4. List; 6 rounded preview cards (rule 1). | marketing-showcases__{page,full,menu}__{390,360,1440}.png |
| finances | finances/finances-page.tsx | 4px / 6px | list | 7 | 0 | Overflow 4 / 6. 8 KPI tiles with 20-24px values, chart, ledger list. `w-[335px]` / `w-[390px]` blocks (finances-page.tsx:1138, 1316). | finances__{page,full,menu}__{390,360,1440}.png |
| rides-activity | rides/rides-activity-page.tsx | 4px / 4px | table 1324px | 58 | 0 | Overflow 4. Table 1324px, 11 columns, no list variant. 5 stacked selects before the table. Rider links 32px, sort buttons 20px. 58 small taps. | rides-activity__{page,full,menu}__{390,360,1440}.png; rides-activity__panel-pending-booking__{390,360,1440} |
| rides-activity-pending-bookings | rides-activity-page.tsx + components/pending-ride-bookings-section.tsx | 4px / 4px | table 1100px | 7 | 6 | Table 1100px (pending-ride-bookings-section.tsx:30 `min-w-[1100px]`), 7 columns. | rides-activity-pending-bookings__{page,full,menu}__{390,360,1440}.png |
| finances-transactions | finances/all-transactions-page.tsx | 4px / 4px | table 1180px | 14 | 0 | Overflow 4. Table 1180px, 9 columns, 50 rows in one page (13031px tall). No list variant. | finances-transactions__{page,full,menu}__{390,360,1440}.png |
| finances-disbursements | finances/disbursements-page.tsx + components/driver-disbursement-operations.tsx | 4px / 4px | list | 27 | 2 | Overflow 4. List/feed (driver-disbursement-operations.tsx), tab strip scrolls (723px), 23 list items, `min-w-[1160px]` desktop table hidden. | finances-disbursements__{page,full,menu}__{390,360,1440}.png |
| criticality | services/criticality-centre-page.tsx | 4px / 4px | table 1080px | 8 | 0 | Overflow 4. Table 1080px, 7 columns, no list variant. Case panel (AdminSidePanel) not rendered here. | criticality__{page,full,menu}__{390,360,1440}.png |
| fare-disputes | services/fare-disputes-page.tsx | 4px / 4px | table 1280px | 11 | 36 | Overflow 4. Table 1280px, 11 columns; 36 ellipsized cells; tab strip scrolls. | fare-disputes__{page,full,menu}__{390,360,1440}.png |
| fare-disputes-guide | services/fare-dispute-guide-page.tsx | 4px / 4px | - | 0 | 0 | Overflow 4 (`ol.-mx-5`). Step list reads well; no table. | fare-disputes-guide__{page,full,menu}__{390,360,1440}.png |
| fare-dispute-detail | services/fare-dispute-detail-page.tsx | 4px / 4px | table 760px | 4 | 0 | Overflow 4 (`section.-mx-5`). Payout table 760px. Case actions in sections with -mx-5. | fare-dispute-detail__{page,full,menu}__{390,360,1440}.png |
| admin-wallets | finances/admin-wallet-audit-page.tsx | 4px / 17px | list | 26 | 1 | Overflow 4. List; wallet panel (`Allocate User Wallet Funds`) overflows 4px. | admin-wallets__{page,full,menu}__{390,360,1440}.png; admin-wallets__panel-wallet-allocation__{390,360,1440} |
| fleets | services/fleets-page.tsx | 0px / 0px | list | 2 | 1 | No overflow. List. | fleets__{page,full,menu}__{390,360,1440}.png |
| corporate | corporate/corporate-page.tsx | 0px / 0px | list | 2 | 2 | No overflow. List with 13 items. | corporate__{page,full,menu}__{390,360,1440}.png |
| corporate-company-detail | corporate/corporate-company-detail-page.tsx | 4px / 4px | table 680px/660px/460px/620px/980px (5) | 45 | 1 | Overflow 4. 5 tables 460-980px wide, 45 small taps, 7 rounded boxed blocks, `min-w-[980px]`/`[920px]` (corporate-company-detail-page.tsx:467-469). Account health h3 18px. | corporate-company-detail__{page,full,menu}__{390,360,1440}.png |
| grant-admin | user-centre/grant-admin-page.tsx | 4px / 4px | - | 5 | 0 | Overflow 4 (`border-b px-5 -mx-5` header). Form, inputs 16px. | grant-admin__{page,full,menu}__{390,360,1440}.png |
| super-admin | user-centre/super-admin-page.tsx | 4px / 4px | list | 1 | 0 | Overflow 4. List of admin users. | super-admin__{page,full,menu}__{390,360,1440}.png |
| system-configs | settings/system-configs-page.tsx | 4px / 4px | list | 1 | 2 | Overflow 4. Config rows list; values 24px; pricing table `min-w-[720px]` (system-configs-page.tsx:2549); `w-[350px]` (2093). | system-configs__{page,full,menu}__{390,360,1440}.png |
| external-balances | settings/external-balances-page.tsx | 4px / 4px | list | 0 | 0 | Overflow 4. Tiles + quota list; h2/h3 14px. | external-balances__{page,full,menu}__{390,360,1440}.png |
| admin-actions | settings/admin-actions-page.tsx | 0px / 0px | table 980px | 30 | 30 | No overflow. Table 980px with the page's own scroller; 30 ellipsized cells; mono timestamps wrap to 2 lines. | admin-actions__{page,full,menu}__{390,360,1440}.png |
| dashboard-fleet-manager | services/fleet-manager-dashboard-page.tsx | 0px / 0px | list | 6 | 0 | List cards (ResponsiveDataSurface), no overflow. KPI values 24px, h3 18px. Own icon tiles. | dashboard-fleet-manager__{page,full,menu}__{390,360,1440}.png |
| corp-dashboard | corporate/corporate-admin-dashboard-page.tsx | 4px / 4px | table 760px | 25 | 12 | Overflow 4. Table 760px (corporate-admin-dashboard-page.tsx:471), attention list, 12 clipped. | corp-dashboard__{page,full,menu}__{390,360,1440}.png |
| corp-company-detail | corporate/corporate-company-detail-page.tsx | 4px / 4px | - | 0 | 1 | Overflow 4. Company profile blocks; hub artwork preview 2:1 image. | corp-company-detail__{page,full,menu}__{390,360,1440}.png |
| corp-company-profile | corporate/corporate-company-detail-page.tsx | 4px / 4px | - | 0 | 1 | Same component as corp-company-detail. | corp-company-profile__{page,full,menu}__{390,360,1440}.png |
| corp-company-rides | corporate/corporate-admin-rides-page.tsx | 4px / 4px | list | 7 | 5 | Overflow 4. List (ResponsiveDataSurface) of rides; date range tabs 26px; export buttons. | corp-company-rides__{page,full,menu}__{390,360,1440}.png |
| corp-company-spending | corporate/corporate-admin-department-spending-page.tsx | 4px / 4px | table 900px | 14 | 0 | Overflow 4. Table 900px (corporate-admin-department-spending-page.tsx:182); chart. | corp-company-spending__{page,full,menu}__{390,360,1440}.png |
| corp-company-employees | corporate/corporate-admin-employees-page.tsx | 4px / 4px | table 1060px | 30 | 0 | Overflow 4. Table 1060px (corporate-admin-employees-page.tsx:527); 30 small taps; filter selects stacked. | corp-company-employees__{page,full,menu}__{390,360,1440}.png |
| corp-company-drivers | corporate/corporate-admin-drivers-page.tsx | 4px / 4px | table 860px | 13 | 0 | Overflow 4. Table 860px (corporate-admin-drivers-page.tsx:97). | corp-company-drivers__{page,full,menu}__{390,360,1440}.png |
| corp-company-policies | corporate/corporate-admin-controls-page.tsx | 4px / 4px | - | 44 | 1 | Overflow 4. 2-column field pairs, 44 small taps (checkboxes, inputs 36px), 5 rounded boxes. | corp-company-policies__{page,full,menu}__{390,360,1440}.png |
| corp-company-billing | corporate/corporate-admin-finance-page.tsx | 4px / 4px | table 1080px/760px (2) | 21 | 0 | Overflow 4. Two tables 1080px + 760px (corporate-admin-finance-page.tsx:150, 267). | corp-company-billing__{page,full,menu}__{390,360,1440}.png |
| corp-messages | services/admin-messages-page.tsx | 4px / 4px | - | 4 | 0 | Overflow 4. Corporate admin has no admin message API: empty inbox state. | corp-messages__{page,full,menu}__{390,360,1440}.png |
| corp-account | settings/account-settings-page.tsx | 4px / 4px | - | 5 | 0 | Same as account. | corp-account__{page,full,menu}__{390,360,1440}.png |
| corp-grant-admin | user-centre/grant-admin-page.tsx | 4px / 4px | - | 7 | 0 | Same as grant-admin (corporate variant). | corp-grant-admin__{page,full,menu}__{390,360,1440}.png |
| messages | services/admin-messages-page.tsx | 4px / 4px | - | 7 | 8 | Overflow 4. Messages are rounded bordered articles with inline expansion (admin-messages-page.tsx:1060). Filter chips 20px. | messages__{page,full,menu}__{390,360,1440}.png; messages__panel-message-detail__{390,360,1440}, messages__panel-compose__{390,360,1440} |
| fare-disputes-new | services/fare-dispute-new-page.tsx | 4px / 4px | - | 3 | 0 | Needs `?rideId=` (harness supplies it). Simple form, no overflow, textarea/select 16px. | fare-disputes-new__{page,full,menu}__{390,360,1440}.png |

### Panels and dialogs (390; `<slug>__panel-<name>__<width>.png`)

| Panel | Opened from | Fit at 390 / 360 | Problems |
| --- | --- | --- | --- |
| book-ride (riders) | row menu `Book a ride` | full width, no overflow | `grid grid-cols-3 gap-4 divide-x` unconditional (`admin-ride-booking-dialog.tsx:1278`): three 120px columns, inputs 70px wide, labels wrap per word, `Change rider` button overlaps the divider. Selects/inputs 16px. |
| rider-details (riders) | row menu `View Details` | full width | Header `flex-row` is 400px wide (`rider-details-dialog.tsx:123`): the `Close rider details` button sits at x=441, off screen at both widths. Embedded 720px table (`rider-activity-tabs.tsx:161`) scrolls inside its own box. 23 small taps. |
| pending-booking (rides-activity) | `?view=pending-bookings&bookingId=` | full width | Long single column; map image block (placeholder in the harness); 14px body. No overflow. |
| wallet-allocation (admin-wallets) | `Allocate User Wallet Funds` | 4px overflow | `form.px-5 -mx-5` (4px), recipient radio list 16px controls, 22 small taps (radio/checkbox 16px). |
| revoke-block, suspend (driver-detail) | `Destructive Actions` menu | fits | Clean. Close 44px, textarea 16px, header h2 18px. |
| register-modal (drivers-new `?modal=1`) | modal variant of Register Driver | fits | Header action row (Refresh / Save / Clear / Close) overflows its container and `Close` is cut (`register-driver-page.tsx:1470`); 25 small taps; 2-column field pairs. |
| report-editor (analytics) | `Configure analytics` | fits | 3 tabs, 16px selects, very long single column; 7 small taps. |
| compose (messages) | `Compose Message` | fits | Drivers/Riders toggle, recipient list, 11 small taps (checkboxes 16px). |
| row-panel (sessions) | tap a session | fits | 640px table inside the panel (`sessions-page.tsx:408`) in a scroller. |
| message-detail (messages) | tap a message | inline | Not a panel: inline rounded bordered box under the row; 8 clipped. |

## 4. Grouping proposal

One foundation package first, then 8 packages that touch disjoint files. A page package edits only its own page files, the page-local components listed for it and the shared dialogs it owns; it only imports foundation components. Files that two packages would both need are listed under "Conflicts" with the single owner.

Sizes are lines of code of owned files (about).

### F0 Foundation (do first; blocks the others)
Files: `src/index.css`, `tailwind.config.js`, `components/layout.tsx`, `layout.css`, `auth-layout.tsx`, `components/index.ts`, `data-page-primitives.tsx` (PageHeader, MetricsGrid*, MetricCard, DataCard*, TableSurface, StandardTable*, DataPagination), `responsive-data-surface.tsx`, `standard-column-table.tsx`, `scrollable-tab-nav.tsx`, `clickable-selector-tabs.tsx`, `date-range-tabs.tsx`, `date-controls.tsx`, `admin-period-selector.tsx`, `selector-menu.tsx`, `data-selector.tsx`, `form-controls.tsx`, `phone-input-control.tsx`, `field-help-button.tsx`, `otp-code-input.tsx`, `contact-cell.tsx`, `detail-item.tsx`, `coordinate-link.tsx`, `route-snapshot-image.tsx`, `profile-picture-portal.tsx`, `row-actions-menu.tsx`, `long-press-table-row.tsx`, `status-pill.tsx`, `action-snackbar.tsx`, `shared-classes-2.tsx`, `finance-headline-card.tsx`, `global-search-modal.tsx`, `creation-drafts.tsx`, `admin-side-panel.tsx`, `context/admin-dialog-context.tsx`, toast block of `context/signal-r-context.tsx`, `hooks/use-dropdown-menu.ts`, plus one new shared row primitive (`components/mobile-list.tsx`, exported from the barrel).
Deliver: the type and spacing scale of section 1 as tokens (`--page-gutter`, text roles), 44px touch rules including `.input*`, `.date-range-tab`, `ClickableSelectorTab`, checkbox hit areas, header 56px with search and refresh reachable on phones, a visible hamburger, a `min-w-0`-safe MetricsGrid with one column below 360, `StandardTable` without the 980px default on phones, `ResponsiveDataSurface` that renders one child, the new list primitive, tab strip fade, `ActionSnackbar` and toast without boxed rounding, gutter-safe replacements for `-mx-5` in the shared constants. Preserve `data-tour` attributes (page tours depend on them).

### A Access, settings and driver payments (~13.6k)
Pages: `root/login-page`, `forgot-password-page`, `admin-credential-reset-page`, `settings/account-settings-page`, `user-centre/grant-admin-page`, `user-centre/super-admin-page`, `settings/admin-actions-page`, `settings/system-configs-page`, `settings/external-balances-page`, `settings/google-maps-limits-settings`, `finances/disbursements-page`.
Page-local components: `admin-user-details-dialog`, `admin-document-portal`, `driver-disbursement-operations`, `platform-funding-panel`, `driver-owing-forgiveness-dialog`, `payout-account-number`, `root-page-primitives`.

### B Dashboard, analytics, calendar, fleet manager (~10.7k)
Pages: `root/dashboard-page`, `analytics/analytics-page`, `rides/calendar-page` (+ `calendar-page.css`), `services/fleet-manager-dashboard-page`, `services/fleets-page`.
Page-local components: `malawi-clock`, `hotspot-heatmap`, `admin-live-map`, `maps/*`, `analytics-graph`, `analytics-controls`, `analytics-report-editor`, `calendar-task-drawer`, `scheduling-panel`.

### C Driver registry and detail (~13k)
Pages: `user-centre/drivers-page`, `deactivated-drivers-page`, `driver-detail-page`, `driver-live-tracking-page`.
Page-local components: `driver-leaderboard`, `driver-performance-cards`, `driver-activity-drawer`, `vehicle-detail-dialog`, `suspend-driver-dialog`, `restrict-driver-access-dialog`, `revoke-and-block-driver-dialog`, `send-driver-update-sms-dialog`, `targeted-disbursement-dialog`, `document-preview-portal`.

### D Driver onboarding, approvals, sessions, relations (~10.3k)
Pages: `user-centre/pending-drivers-page`, `vehicle-approvals-page`, `register-driver-page`, `sessions-page`, `relations-page`.
Page-local components: `assign-actor-panel`, `driver-document-crop-dialog`.

### E Riders, rides and bookings (~11k)
Pages: `user-centre/riders-page`, `rides/rides-activity-page`, `corporate/corporate-admin-rides-page`, `services/referrals-page`.
Page-local components: `admin-ride-booking-dialog`, `pending-ride-booking-dialog`, `pending-ride-bookings-section`, `ride-funnel-section`, `ride-live-status-cell`, `ride-deletion-dialog`, `ride-completion-dialog`, `ride-cancellation-dialog`, `ride-cancellation-rating-dialog`, `ride-reassignment-dialog`, `ride-audit-timeline`, `ride-fare-evidence`, `ride-cash-correction-dialog`, `actual-dropoff-details`, `rating-forgiveness-dialog`, `rider-details-dialog`, `rider-activity-tabs`, `favorite-drivers-panel`.

### F Finances, wallets and rewards (~14k)
Pages: `finances/finances-page`, `all-transactions-page`, `admin-wallet-audit-page`, `services/rewards-page`.
Page-local components: `special-rewards`, `wallet-allocation-panel`, `wallet-deallocation-panel`, `wallet-audit-drawer`, `reward-recipients-panel`, `wallet-recipient-selector`, `wallet-audience-ranges`, `rider-import-preview`, `payment-investigation-panel`.

### G Cases, disputes, messages and promotions (~10.7k)
Pages: `services/criticality-centre-page`, `fare-disputes-page`, `fare-dispute-new-page`, `fare-dispute-guide-page`, `fare-dispute-detail-page`, `admin-messages-page`, `promotions-page`.
Page-local components: `case-review-controls`, `fare-dispute-evidence`, `fare-dispute-actors`, `fare-dispute-driver-payouts`, `fare-dispute-guide`, `step-selector`, `send-custom-message-dialog`, `admin-message-widget-editor`, `rider-widget-dialog-preview`, `campaign-audit-log`.

### H Corporate and marketing showcases (~11.6k)
Pages: `corporate/corporate-page`, `corporate-company-detail-page`, `corporate-admin-dashboard-page`, `corporate-admin-department-spending-page`, `corporate-admin-employees-page`, `corporate-admin-drivers-page`, `corporate-admin-controls-page`, `corporate-admin-finance-page`, `corporate-admin-workforce-page` (route commented out in `app.tsx`), `services/marketing-showcases-page`.
Page-local components: `corporate-account-health-section`, `corporate-driver-assignments-card`, `corporate-billing-settings`, `corporate-period-controls`, `corporate-help-portal`, `department-selector`, `email-list-field`, `marketing-showcase-image-crop-dialog`, `marketing-showcase-impressions-panel`, `marketing-showcase-delete-dialog`.

### Conflicts (a file two packages would both need; one owner, the others only consume)
| File | Used by | Owner |
| --- | --- | --- |
| `hotspot-heatmap.tsx`, `maps/admin-basemap-layer.tsx` | B (dashboard), C (drivers-page, tracking map) | B |
| `scheduling-panel.tsx` | B (calendar), D (pending-drivers, vehicle-approvals) | B |
| `admin-user-details-dialog.tsx` | A, E (rides-activity), campaign-audit-log, fare-dispute-evidence, ride-audit-timeline | A |
| `rider-details-dialog.tsx` | E, F (drawer, reward recipients), G (messages) | E |
| `payment-investigation-panel.tsx` | F, E (rides-activity), G (criticality) | F |
| `ride-reassignment-dialog.tsx` | E, B (dashboard) | E |
| `campaign-audit-log.tsx` | G (promotions), F (special-rewards) | G |
| `marketing-showcase-image-crop-dialog.tsx` | H, G (message widget editor), H (corporate detail) | H |
| `corporate-billing-settings.tsx` | H, A (system-configs) | H |
| `wallet-audit-drawer.tsx`, `wallet-allocation-panel.tsx` | F, E (rider details), A | F |
| `creation-drafts.tsx` | B (analytics), D (register-driver), F (special-rewards), G (promotions) | F0 |
| `components/index.ts`, `src/types.ts`, `src/api.ts`, `src/utils/formatters.ts` | everyone | F0 / nobody (do not edit `types.ts`, `api.ts`, formatters) |

Rules for all packages: reuse only F0 classes and primitives, no new global CSS, keep `data-tour` attributes and the page-primitives checks (`npm run qa:page-primitives`, `qa:page-tours`) green, rerun `node harness/render.mjs <worktree> after --only <slugs>` and compare with `before/`.

## 5. Top cross-cutting problems (by pages affected)

1. Gutter mismatch: `main p-4` (layout.tsx:1153) vs `-mx-5 px-5` in MetricsGrid and the mandated tab wrapper (31 files, 65 places): 45 of 51 pages overflow 4px and clip their right border.
2. Tables only on 17 pages, 460-1324px wide, from the 980px `StandardTable` default and page `min-w-[...]`; the same data is a list on 17 other pages with no shared rule.
3. No shared mobile row primitive: `ResponsiveDataSurface` doubles the DOM, breaks at 640px and each page invents its list; the stat label (11px, `#9ca3af`) and value (13px) are off scale.
4. Type scale: inputs forced to 16px on touch (`index.css:753`) next to 12px text and 10-14px buttons; metric values 20-30px; section headings 12-20px.
5. Touch targets: 791 of 1644 interactive elements under 40px (period tabs 20px, date-range tabs 26px, inputs 36px, checkboxes 16px, table links 15-20px, nav items 34px, map controls 30px).
6. Header 85px (10% of the screen), 20px padding, and search and refresh hidden below `lg`; menu opened from the avatar (hamburger commented out).
7. Panels designed for desktop: `grid-cols-3` booking panel, off-screen close button in rider details, clipped header in the register modal, 2-column field pairs in many forms.
8. Non-wrapping flex rows and missing `min-w-0`: driver detail header 374px over, calendar grid 162px over, dashboard button 35px over at 360.
9. Rounded bordered boxes survive on 23 pages (50 blocks), `ActionSnackbar`, SignalR toast and the credential-reset card: against the product layout rules and they waste 16-24px per side.
10. Long, unpaginated or filter-heavy first screens: 5 stacked selects before data (rides activity), map before list (drivers, dashboard), 13031px transactions, 8104px referrals; 185 clipped or ellipsized values.

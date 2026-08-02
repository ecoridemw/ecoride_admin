# Ecoride Admin Portal CHANGELOG

All notable changes to the **driver-admin** portal will be documented in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## Contents

- [Ecoride Admin Portal CHANGELOG](#ecoride-admin-portal-changelog)
  - [Contents](#contents)
  - [\[0.9.9.5\] - 2026-08-02](#0995---2026-08-02)
    - [Authenticated Page Guides](#authenticated-page-guides)
    - [Corporate Guide Migration](#corporate-guide-migration)
    - [Release And Quality Controls](#release-and-quality-controls)
  - [\[0.9.5.0\] - 2026-06-16](#0950---2026-06-16)
    - [Calendar And Operations Scheduling Refinement](#calendar-and-operations-scheduling-refinement)
    - [Admin Shell And Shared Component Polish](#admin-shell-and-shared-component-polish)
    - [Cross-Page Design Normalization](#cross-page-design-normalization)
    - [Dependency Changes](#dependency-changes)
    - [Code Files Touched](#code-files-touched)
    - [Diff Summary](#diff-summary)
    - [Breaking Changes](#breaking-changes)
    - [Testing Recommendations](#testing-recommendations)
  - [\[0.9.4.6\] - 2026-05-27](#0946---2026-05-27)
    - [Riders Became A First-Class Admin Surface With Searchable Directory, Aggregates, And Enriched Ride Drilldown](#riders-became-a-first-class-admin-surface-with-searchable-directory-aggregates-and-enriched-ride-drilldown)
    - [Router And Persistent Navigation Were Extended So Rider Operations Are Stable Product Surface, Not A Temporary Tool](#router-and-persistent-navigation-were-extended-so-rider-operations-are-stable-product-surface-not-a-temporary-tool)
    - [Grant-Admin Access Now Has A Preview/Linked-Consumer Preflight Instead Of Blind Submission](#grant-admin-access-now-has-a-previewlinked-consumer-preflight-instead-of-blind-submission)
    - [Admin Messages Now Merge Persisted Backend Messages With Live SignalR Notifications Instead Of Showing Only One Or The Other](#admin-messages-now-merge-persisted-backend-messages-with-live-signalr-notifications-instead-of-showing-only-one-or-the-other)
    - [SignalR Notification Identity Was Hardened Around Backend-Supplied `notificationId`](#signalr-notification-identity-was-hardened-around-backend-supplied-notificationid)
    - [Driver Finance Review Was Reframed Around Due/Owing By Default And Much Richer Ride Context](#driver-finance-review-was-reframed-around-dueowing-by-default-and-much-richer-ride-context)
    - [Code Files Touched (Principal Runtime Scope)](#code-files-touched-principal-runtime-scope)
    - [Diff Summary](#diff-summary-1)
    - [Breaking Changes](#breaking-changes-1)
    - [Testing Recommendations](#testing-recommendations-1)
  - [\[0.9.4.5\] - 2026-05-26](#0945---2026-05-26)
    - [Riders Became A First-Class Admin Surface With Searchable Directory And Enriched Detail Drilldown](#riders-became-a-first-class-admin-surface-with-searchable-directory-and-enriched-detail-drilldown)
    - [Router And Left Navigation Were Extended To Treat Rider Operations As A Stable Product Surface](#router-and-left-navigation-were-extended-to-treat-rider-operations-as-a-stable-product-surface)
    - [Driver Finance Review Was Reframed Around Due/Owing As The Default And Richer Ride-Level Context](#driver-finance-review-was-reframed-around-dueowing-as-the-default-and-richer-ride-level-context)
    - [Code Files Touched (Scoped To This Release)](#code-files-touched-scoped-to-this-release)
    - [Diff Summary](#diff-summary-2)
    - [Breaking Changes](#breaking-changes-2)
    - [Testing Recommendations](#testing-recommendations-2)
  - [\[0.9.4.4\] - 2026-05-25](#0944---2026-05-25)
    - [Driver Approval Surfaces Now Treat Registration Fee State As First-Class Review Data](#driver-approval-surfaces-now-treat-registration-fee-state-as-first-class-review-data)
    - [Driver Detail View Now Exposes Full Registration-Fee Audit Context](#driver-detail-view-now-exposes-full-registration-fee-audit-context)
    - [Approval Action No Longer Auto-Captures Registration Fee During Approval](#approval-action-no-longer-auto-captures-registration-fee-during-approval)
    - [Left Sidebar Navigation Now Carries Live Weekly Calendar And Message Badges](#left-sidebar-navigation-now-carries-live-weekly-calendar-and-message-badges)
    - [Local Vehicle Catalog Data Was Refreshed For Premium-Make Workflows](#local-vehicle-catalog-data-was-refreshed-for-premium-make-workflows)
    - [Code Files Touched (Scoped To This Release)](#code-files-touched-scoped-to-this-release-1)
    - [Diff Summary](#diff-summary-3)
    - [Breaking Changes](#breaking-changes-3)
    - [Testing Recommendations](#testing-recommendations-3)
  - [\[0.9.4.3\] - 2026-05-21](#0943---2026-05-21)
    - [Admin Messages Were Promoted Into A First-Class Read Model And Navigation Surface](#admin-messages-were-promoted-into-a-first-class-read-model-and-navigation-surface)
    - [SignalR Reconnect Behavior Was Tightened Around Admin-Room Rejoin And Cache Invalidation](#signalr-reconnect-behavior-was-tightened-around-admin-room-rejoin-and-cache-invalidation)
    - [Finance Oversight Was Expanded For Bank Deposits And Corporate-Earnings Visibility](#finance-oversight-was-expanded-for-bank-deposits-and-corporate-earnings-visibility)
    - [Promotions And System Configuration Screens Now Surface More Actionable Operations Data](#promotions-and-system-configuration-screens-now-surface-more-actionable-operations-data)
    - [Code Files Touched (Scoped To This Release)](#code-files-touched-scoped-to-this-release-2)
    - [Diff Summary](#diff-summary-4)
    - [Breaking Changes](#breaking-changes-4)
    - [Testing Recommendations](#testing-recommendations-4)
  - [\[0.9.4.2\] - 2026-05-16](#0942---2026-05-16)
    - [Dashboard Overview Was Rebalanced Around Compact KPI Cards And Breakdown Charts](#dashboard-overview-was-rebalanced-around-compact-kpi-cards-and-breakdown-charts)
    - [Calendar Day View Now Supports Inline Status Updates And Denser Scheduling Controls](#calendar-day-view-now-supports-inline-status-updates-and-denser-scheduling-controls)
    - [Operational Admin Pages Were Refined For Compact, Scannable Layouts](#operational-admin-pages-were-refined-for-compact-scannable-layouts)
    - [Driver Management Filters Were Tightened To Match The Active View State](#driver-management-filters-were-tightened-to-match-the-active-view-state)
    - [Shared Navigation Styling Was Updated For The New Theme Rhythm](#shared-navigation-styling-was-updated-for-the-new-theme-rhythm)
    - [Code Files Touched (Scoped To This Release)](#code-files-touched-scoped-to-this-release-3)
    - [Diff Summary](#diff-summary-5)
    - [Breaking Changes](#breaking-changes-5)
    - [Migration Notes](#migration-notes)
    - [Testing Recommendations](#testing-recommendations-5)
  - [\[0.9.4.1\] - 2026-05-13](#0941---2026-05-13)
    - [Scheduling Panel Was Completely Rewritten From Leaflet To Google Maps](#scheduling-panel-was-completely-rewritten-from-leaflet-to-google-maps)
    - [Verification Meeting Creation And Mutation APIs](#verification-meeting-creation-and-mutation-apis)
    - [Pending Driver Options Integration](#pending-driver-options-integration)
    - [Date/Time Formatting With dayjs](#datetime-formatting-with-dayjs)
    - [SignalR Context Extended With Notification Store And Persistence](#signalr-context-extended-with-notification-store-and-persistence)
    - [Layout Shell Expanded With Notification Bell And Panel](#layout-shell-expanded-with-notification-bell-and-panel)
    - [System Configs Page Enhanced With AdminHub Outcome Display](#system-configs-page-enhanced-with-adminhub-outcome-display)
    - [Admin Calendar Query Keys Expanded](#admin-calendar-query-keys-expanded)
    - [Calendar-Related Component Adjustments](#calendar-related-component-adjustments)
    - [API Contracts Extended](#api-contracts-extended)
    - [Frontend Type Definitions](#frontend-type-definitions)
    - [Styling And CSS](#styling-and-css)
    - [Package Dependencies](#package-dependencies)
    - [Code Files Touched (Scoped To This Release)](#code-files-touched-scoped-to-this-release-4)
    - [Diff Summary](#diff-summary-6)
    - [Breaking Changes](#breaking-changes-6)
    - [Dependencies Added](#dependencies-added)
    - [Migration Notes](#migration-notes-1)
    - [Testing Recommendations](#testing-recommendations-6)
  - [\[0.9.4.0\] - 2026-05-11](#0940---2026-05-11)
    - [Promotion Authoring Now Carries Rider Push Audience Thresholds End-To-End](#promotion-authoring-now-carries-rider-push-audience-thresholds-end-to-end)
    - [Promotion Activation Flow Now Separates State Change From Push Side Effects](#promotion-activation-flow-now-separates-state-change-from-push-side-effects)
    - [Promotions Modal Surfaces Were Expanded To Make Push Targeting Auditable](#promotions-modal-surfaces-were-expanded-to-make-push-targeting-auditable)
    - [Frontend Promotion Contracts Were Expanded To Match The Backend Release](#frontend-promotion-contracts-were-expanded-to-match-the-backend-release)
    - [Code Files Touched (Scoped To This Release)](#code-files-touched-scoped-to-this-release-5)
    - [Breaking Changes](#breaking-changes-7)
    - [Migration Notes](#migration-notes-2)
    - [Testing Recommendations](#testing-recommendations-7)
  - [\[0.9.3.0\] - 2026-05-10](#0930---2026-05-10)
    - [Vehicle Request Approval Workflow Extended With Comprehensive Filtering, Search, And Pre-Approval Inspection Scheduling](#vehicle-request-approval-workflow-extended-with-comprehensive-filtering-search-and-pre-approval-inspection-scheduling)
    - [Compliance Document Capture And Visual Inspection For Certificate Of Fitness And Insurance Policies](#compliance-document-capture-and-visual-inspection-for-certificate-of-fitness-and-insurance-policies)
    - [Request Rejection Modal Refactored For Explicit Reason Capture And Validation](#request-rejection-modal-refactored-for-explicit-reason-capture-and-validation)
    - [Layout Navigation Badge And Query Infrastructure Refactored For Consistency](#layout-navigation-badge-and-query-infrastructure-refactored-for-consistency)
    - [API Client Surface Expanded For Compliance Document Fields And Query Parameter Routing](#api-client-surface-expanded-for-compliance-document-fields-and-query-parameter-routing)
    - [Infrastructure Updates For SignalR And Theme Context](#infrastructure-updates-for-signalr-and-theme-context)
    - [Code Files Touched (Scoped To This Release)](#code-files-touched-scoped-to-this-release-6)
    - [Breaking Changes](#breaking-changes-8)
    - [Migration Notes](#migration-notes-3)
    - [Testing Recommendations](#testing-recommendations-8)
  - [\[0.9.2.1\] - 2026-05-08](#0921---2026-05-08)
    - [Pending Driver Operations Were Upgraded From Single-Record Actions To Full Batch Decision Workflows](#pending-driver-operations-were-upgraded-from-single-record-actions-to-full-batch-decision-workflows)
    - [Verification Scheduling Drawer Was Added With Date/Time/Map Capture And Backend Meeting Creation](#verification-scheduling-drawer-was-added-with-datetimemap-capture-and-backend-meeting-creation)
    - [Driver Detail View Now Supports Sequential Multi-Driver Review And Batch Handoff](#driver-detail-view-now-supports-sequential-multi-driver-review-and-batch-handoff)
    - [API Client Surface Was Expanded For Batch Approval, Batch Reports, and Verification Meeting Lifecycle](#api-client-surface-was-expanded-for-batch-approval-batch-reports-and-verification-meeting-lifecycle)
    - [Additional API Typing Growth In Same Delivery Window (Same File Surface)](#additional-api-typing-growth-in-same-delivery-window-same-file-surface)
    - [Code Files Touched (Scoped To This Release)](#code-files-touched-scoped-to-this-release-7)
    - [Diff Summary (Scoped)](#diff-summary-scoped)
  - [\[0.9.2.0\] - 2026-05-07](#0920---2026-05-07)
    - [Hotspot API Contract Was Upgraded To Match Backend Weighted-Demand Semantics](#hotspot-api-contract-was-upgraded-to-match-backend-weighted-demand-semantics)
    - [Hotspot Map Rendering Was Hardened To Prefer Backend Truth And Avoid Synthetic Geometry](#hotspot-map-rendering-was-hardened-to-prefer-backend-truth-and-avoid-synthetic-geometry)
    - [Date/Time Input Typography Was Normalized Against Selector Menu Typography](#datetime-input-typography-was-normalized-against-selector-menu-typography)
    - [Account Settings Added In-Session OTP Password Recovery Flow](#account-settings-added-in-session-otp-password-recovery-flow)
    - [System Configs Screen Switched From Free-Text Keying To Typed Catalogue-Driven Editing](#system-configs-screen-switched-from-free-text-keying-to-typed-catalogue-driven-editing)
    - [Modal Overlay Infrastructure Was Standardized Across High-Traffic Pages](#modal-overlay-infrastructure-was-standardized-across-high-traffic-pages)
    - [Layout And Dashboard Defaults Were Tuned](#layout-and-dashboard-defaults-were-tuned)
    - [API / Realtime Host Targets Migrated To New Production Domain](#api--realtime-host-targets-migrated-to-new-production-domain)
    - [UI Polishing And Minor Structural Cleanup](#ui-polishing-and-minor-structural-cleanup)
    - [Tooling And Asset Delta](#tooling-and-asset-delta)
    - [Code Files Touched (Tracked)](#code-files-touched-tracked)
    - [Diff Summary (Against Previous Commit Baseline)](#diff-summary-against-previous-commit-baseline)
  - [\[0.9.1.2\] - 2026-04-18](#0912---2026-04-18)
    - [Dark Theme Compliance Rollout](#dark-theme-compliance-rollout)
    - [Selector, Tabs, And Border Polish](#selector-tabs-and-border-polish)
    - [Auth Flow And Page Transition Improvements](#auth-flow-and-page-transition-improvements)
    - [Finance And Approval Pill Styling](#finance-and-approval-pill-styling)
    - [Dark Map Support](#dark-map-support)
    - [Validation](#validation)
  - [\[0.9.1.1\] - 2026-04-18](#0911---2026-04-18)
    - [Responsive Admin Data Surface Rollout](#responsive-admin-data-surface-rollout)
    - [Mobile Density And Action Polish](#mobile-density-and-action-polish)
    - [Pending Approval Experience Improvements](#pending-approval-experience-improvements)
    - [Typography And Global Visual Consistency](#typography-and-global-visual-consistency)
    - [Mobile Input Zoom Fixes](#mobile-input-zoom-fixes)
    - [Validation](#validation-1)
  - [\[0.9.1.0\] - 2026-04-18](#0910---2026-04-18)
    - [Linked Identity Admin Session Rollout](#linked-identity-admin-session-rollout)
    - [Tier-Aware UI Guards](#tier-aware-ui-guards)
    - [Mobile UX Polish](#mobile-ux-polish)
  - [\[0.9.0.11\] - 2026-04-18](#09011---2026-04-18)
    - [Super Admin Directory](#super-admin-directory)
    - [Admin Forgot Password Flow](#admin-forgot-password-flow)
  - [\[0.9.0.10\] - 2026-04-17](#09010---2026-04-17)
    - [No New Features, Just Polishing](#no-new-features-just-polishing)
    - [Augmenting Admin Account Settings](#augmenting-admin-account-settings)
    - [UX Polish and Bug Fixes](#ux-polish-and-bug-fixes)
  - [\[0.9.0.9\] - 2026-04-16](#0909---2026-04-16)
    - [Unified finances destination](#unified-finances-destination)
    - [Finance API client and type-surface overhaul](#finance-api-client-and-type-surface-overhaul)
    - [Mobile money settings relocation](#mobile-money-settings-relocation)
    - [Route consolidation and dead-surface cleanup](#route-consolidation-and-dead-surface-cleanup)
    - [Finance window and chart correctness](#finance-window-and-chart-correctness)
    - [Verification](#verification)
  - [\[0.9.0.8\] - 2026-04-16](#0908---2026-04-16)
    - [Changes to Cached Files after Naming Overhaul](#changes-to-cached-files-after-naming-overhaul)
  - [\[0.9.0.7\] - 2026-04-16](#0907---2026-04-16)
    - [Overhaul of the Admin Dashboard UI and Theming](#overhaul-of-the-admin-dashboard-ui-and-theming)
  - [\[0.9.0.6\] - 2026-04-16](#0906---2026-04-16)
    - [Secure Admin Sign-In and Session Recovery](#secure-admin-sign-in-and-session-recovery)
    - [Pending Approvals and Corporate Rides Review](#pending-approvals-and-corporate-rides-review)
    - [Verification](#verification-1)
    - [Future](#future)
  - [\[0.9.0.5\] - 2026-04-16](#0905---2026-04-16)
    - [Secure Admin Sign-In and Session Recovery](#secure-admin-sign-in-and-session-recovery-1)
    - [Pending Approvals and Corporate Rides Review](#pending-approvals-and-corporate-rides-review-1)
    - [Verification](#verification-2)
    - [Future](#future-1)
  - [\[0.9.0.4\] - 2026-04-15](#0904---2026-04-15)
    - [Secure admin sign-in](#secure-admin-sign-in)
    - [Verification](#verification-3)
    - [Future](#future-2)
  - [\[0.9.0.3\] - 2026-04-15](#0903---2026-04-15)
    - [Secure admin sign-in](#secure-admin-sign-in-1)
    - [Verification](#verification-4)
    - [Future](#future-3)
  - [\[0.9.0.2\] - 2026-04-15](#0902---2026-04-15)
    - [Dashboard polish](#dashboard-polish)
    - [Styling foundation](#styling-foundation)
    - [Cleanup and reuse](#cleanup-and-reuse)
    - [Secure admin sign-in](#secure-admin-sign-in-2)
    - [Verification](#verification-5)
    - [Future](#future-4)
  - [\[0.9.0.1\] - 2026-04-08](#0901---2026-04-08)
    - [Fixes](#fixes)
  - [Corresponding Versions](#corresponding-versions)
  - [\[0.9.0-alpha\] - 2026-02-15](#090-alpha---2026-02-15)
    - [Multi-Role System Support](#multi-role-system-support)
  - [\[0.8.5-alpha\] - 2026-01-31](#085-alpha---2026-01-31)
    - [Changes and Additions](#changes-and-additions)
    - [Fixes](#fixes-1)

---

## [0.9.9.5] - 2026-08-02

### Authenticated Page Guides

- Added `@tour-kit/react` as the headless guide engine and implemented an Ecoride-styled, keyboard-accessible tour card, spotlight, focus handling, progress display, skip flow, and manual **Page guide** replay action.
- Added page-specific guide definitions for all 30 canonical authenticated page keys, covering 36 active authenticated route entries across the operations and corporate portals. Login and password-recovery routes remain outside the guide provider.
- Added reusable guide anchors to the shared page header, metric, tab, filter, data, table, navigation, shell-action, and page-content primitives so guides remain resilient as page content changes.
- Guide steps targeting tables or other regions at least half the viewport height now pin the guide card to the centre of the visible portal content, preventing the card from overflowing above the viewport while preserving the full target spotlight.
- Driver licence documents now open in an in-portal preview dialog instead of a separate browser tab, with a dedicated bottom-right download action.
- Guide state is stored in browser `localStorage` per portal, authenticated user, and canonical page using the key contract `<portal-prefix>:tour:<encoded-user-id>:<encoded-page-id>`. Records include revision, first/last shown timestamps, outcome, and app version, and are written when a guide starts so refreshes do not repeatedly interrupt the user.

### Corporate Guide Migration

- Removed the corporate sticky video-guide footer, YouTube modal, and obsolete `VITE_CORPORATE_VIDEO_*` configuration.
- Corporate dashboard, company profile, rides, spending, employees, drivers, policies, billing, account, messages, and permitted grant-administration surfaces now use the same role-aware Tour Kit system as operations pages.

### Release And Quality Controls

- Advanced the admin package and lockfile release version from `0.9.9.4` to `0.9.9.5`.
- Added `npm run qa:page-tours`, a TypeScript-AST route audit that fails when an authenticated route is missing from the guide manifest, a manifest path is stale, a page definition is absent, or a guide has fewer than three steps.
- Extended the Puppeteer visual-QA route inventory and added opt-in guide capture checks with `ECORIDE_QA_TOURS=1`.

---

## [0.9.5.0] - 2026-06-16

Diff Baseline

- Compared against tag `0.9.4.6` using `git diff 0.9.4.6 -- . ':(exclude).commits/*'`.
- Runtime diff size: 29 files changed, 493 insertions, 235 deletions.
- `package.json` still reports package version `0.9.4`; this release note records the repository release stream as `0.9.5.0`.

### Calendar And Operations Scheduling Refinement

- Updated `src/pages/calendar-page.tsx` with a focused scheduling page refactor. The page now computes visible, scheduled, inspection, and task summary counters from the active calendar event set.
- Added status/event tone helpers in `calendar-page.tsx` so completed, cancelled, in-progress, scheduled, task, inspection, and color-token states render through deterministic class mappings.
- Reworked the FullCalendar event renderer to include compact time rows, status-aware opacity/saturation, event type chips, inline completion controls, and clearer location/context rows.
- Reframed the right rail into a structured queue/date navigator, with tab styling passed through the `ScrollableTabNav` API and a more compact day-picker section.
- Reworked selected-event details so admin tasks and verification meetings expose status, scheduled-by, attendance, and context information in the same dense admin visual language.
- Updated `src/pages/calendar-page.css` to move the calendar away from blurred/high-radius cards toward standard bordered admin panels, cleaner grid cells, status-background consistency, and compact day-picker dimensions.

### Admin Shell And Shared Component Polish

- Updated `src/components/layout.tsx` to simplify the sidebar shell background and remove extra borders from the desktop and mobile header structures.
- Updated `src/components/data-page-primitives.tsx`, `selector-menu.tsx`, `scheduling-panel.tsx`, and `calendar-task-drawer.tsx` to keep the revised calendar controls and shared page primitives visually aligned.
- Updated `src/components/admin-live-map.tsx` and `src/components/hotspot-heatmap.tsx` for small layout/visual consistency fixes.
- Updated `src/context/signal-r-context.tsx` with a small real-time context adjustment so the admin app's notification/live update behavior remains compatible with the current UI shell.

### Cross-Page Design Normalization

- Updated dashboard and operational pages including `dashboard-page.tsx`, `drivers-page.tsx`, `driver-detail-page.tsx`, `pending-drivers-page.tsx`, `vehicle-approvals-page.tsx`, `finances-page.tsx`, `promotions-page.tsx`, `register-driver-page.tsx`, `super-admin-page.tsx`, and system/account settings pages.
- These changes are mostly targeted text, spacing, tone, border, and control adjustments so pages remain consistent after the calendar and shell polish.
- Updated `src/index.css` and `tailwind.config.js`; Tailwind now exposes design-token color keys for `border`, `background`, `foreground`, `card`, `card-foreground`, `muted`, and `muted-foreground`.

### Dependency Changes

- Added the `fallow` package in `package.json` and `package-lock.json`.
- The dependency graph changed only at the npm layer; no backend contract or controller interface changes are implied by this admin release note.

### Code Files Touched

- Shell/shared components: `src/components/layout.tsx`, `data-page-primitives.tsx`, `selector-menu.tsx`, `scheduling-panel.tsx`, `calendar-task-drawer.tsx`, `admin-live-map.tsx`, `hotspot-heatmap.tsx`.
- Calendar: `src/pages/calendar-page.tsx`, `src/pages/calendar-page.css`.
- Admin pages: account settings, corporate admin dashboard/rides, corporate page, dashboard, driver detail, drivers, finances, fleet manager dashboard, pending drivers, promotions, register driver, super admin, system configs, vehicle approvals.
- Styling/config: `src/index.css`, `tailwind.config.js`, `package.json`, `package-lock.json`.

### Diff Summary

- 29 runtime files changed.
- The largest change is the calendar page refactor, followed by shell styling cleanup and design-token alignment.
- No route removals, controller changes, or intentional API payload changes are represented in this release.

### Breaking Changes

- No intentional interfacial/data changes to API controllers.
- NPM installs will resolve the added `fallow` dependency, so CI/deploy caches should be refreshed from `package-lock.json`.

### Testing Recommendations

- Run `npm install` or equivalent lockfile-respecting install, `npm run build`, and the admin app's lint/typecheck pipeline.
- Regression-test the verification calendar, admin task creation/editing, event completion/cancellation, right-rail filtering, sidebar collapse/expand, notifications panel, dashboard, driver detail, and vehicle approval screens

---

## [0.9.4.6] - 2026-05-27

Diff Baseline

- The requested previous tag `0.9.4.6` does not exist in this checkout, so this note uses `0.9.4.4` as the last coherent previous tag and compares the current state with `git diff 0.9.4.4 -- .`.
- Scope reflects tracked changes only and intentionally excludes `.commits/0.9.4.5.txt` from the release accounting.
- `package.json` still reports `version: 0.9.4`, so this note documents the intended `0.9.4.5` admin snapshot rather than an already-bumped package version.

### Riders Became A First-Class Admin Surface With Searchable Directory, Aggregates, And Enriched Ride Drilldown

- `src/pages/riders-page.tsx` is now a full rider-operations surface rather than a hidden utility: it adds rider search by name/email/phone, active/inactive filtering, explicit sort modes (`created_at`, `name`, `rides`, `spent`), 12-rider pagination, and page-level KPI cards for total riders, rides on page, and spend on page.
- The same page also introduces a rider-detail drawer that renders enriched ride history including route snapshot imagery, ride/payment status badges, driver name, started/completed timeline, duration, distance, pickup/dropoff labels, and gross-vs-actual fare.
- `src/api.ts` now formalizes that surface through `getRiders(query)` and `getRider(id)`, so the page is backed by explicit API helpers rather than ad hoc fetch logic.
- `src/types.ts` widens the transport contract with `ListRidersQuery`, `RiderSummary`, `RidersListResponse`, `RiderRideSummary`, and `RiderDetails`, while `src/utils/admin-query.ts` adds `adminQueryKeys.riders` so rider list/detail caching sits inside the existing React Query topology.
- This is not just a new page: the admin frontend now has a proper rider directory with enough operational context to investigate consumer activity without detouring through finance-only or driver-only screens.

### Router And Persistent Navigation Were Extended So Rider Operations Are Stable Product Surface, Not A Temporary Tool

- `src/app.tsx` now mounts `RidersPage` at `/riders`, which moves rider lookup into the authenticated route tree as a durable feature.
- `src/components/layout.tsx` adds `ridersNavActive` and a dedicated `View Riders` nav entry, so route highlighting and side-nav placement treat rider operations as part of the persistent information architecture rather than a hidden side path.

### Grant-Admin Access Now Has A Preview/Linked-Consumer Preflight Instead Of Blind Submission

- `src/api.ts` now exposes `previewGrantAdminAccess(...)` in addition to the final grant call, and `src/types.ts` adds `GrantAdminAccessPreviewResponse` plus richer linked-consumer metadata on the final `GrantAdminAccessResponse`.
- The new preview contract includes whether an admin account already exists, whether a linked consumer identity was found by email/phone, whether admin email must stay distinct, whether identity fields should be locked, and what first-name/last-name/phone suggestions should be prefilled.
- `src/pages/grant-admin-page.tsx` was widened around that contract so the page can preflight admin grants, react to linked consumer matches, and treat admin provisioning as identity-aware onboarding rather than a blind account-create form.
- This is a meaningful hardening step because it aligns admin provisioning with the newer linked-account model already being pushed through the backend instead of letting the frontend submit ambiguous or conflicting identity payloads.

### Admin Messages Now Merge Persisted Backend Messages With Live SignalR Notifications Instead Of Showing Only One Or The Other

- `src/pages/admin-messages-page.tsx` now introduces `mergeMessages(...)` to combine API-loaded message history with fallback/live SignalR notifications into one deduplicated list sorted by `createdAt`.
- `Mark All Read` behavior is now split correctly: live-session notifications can still be locally cleared when no API messages exist, while persisted backend messages still use the mutation path when present.
- Message rows also now render `Live session notification` when the message source is SignalR-local instead of pretending those ephemeral items have the same persisted read-count metadata as backend-stored messages.

### SignalR Notification Identity Was Hardened Around Backend-Supplied `notificationId`

- `src/context/signal-r-context.tsx` now threads `notificationId` through `DriverEvent` and `AdminNotificationEvent`, and prefers it over transient generated IDs when building local notification records.
- Driver registration/approval/rejection, corporate-request, and vehicle-request notifications now all preserve backend-provided notification identity when available, which is the frontend half of the backend admin-activity-feed work.
- This matters because the admin message center can now merge live and persisted notifications far more reliably instead of generating duplicate local records for the same underlying admin event.

### Driver Finance Review Was Reframed Around Due/Owing By Default And Much Richer Ride Context

- `src/pages/finances-page.tsx` renames the `drivers` ledger category from `Driver Finances` to `Overall Driver Finances`, which more accurately describes the fact that the view now covers due, owing, and disbursement states rather than a generic payout history.
- The driver ledger filter ordering now puts `due_owing` first, turning due/owing review into the default operational posture instead of a secondary filter choice.
- The detail drawer gained `formatDurationSeconds(...)` and `formatDistanceMeters(...)`, and its ride rows were widened from a simple date/type presentation into explicit `Ride`, `Timeline`, and `Route` columns.
- Each ride row can now show route snapshot image, rider identity, started/completed timestamps, duration, distance, pickup label, and dropoff label alongside gross fare, actual fare, net entitled, corporate earnings estimate, cash collected, and balance.
- This shifts finance review from abstract totals toward operationally explainable trip context, which is much more useful for due/owing reconciliation and dispute review.

### Code Files Touched (Principal Runtime Scope)

- `src/api.ts`
- `src/app.tsx`
- `src/components/layout.tsx`
- `src/context/signal-r-context.tsx`
- `src/pages/admin-messages-page.tsx`
- `src/pages/finances-page.tsx`
- `src/pages/grant-admin-page.tsx`
- `src/pages/riders-page.tsx`
- `src/types.ts`
- `src/utils/admin-query.ts`

### Diff Summary

- Tag diff (`0.9.4.4` -> current tracked state): 11 tracked files changed
- 885 tracked insertions, 55 tracked deletions
- Highest-churn product files: `riders-page.tsx`, `types.ts`, `grant-admin-page.tsx`, `finances-page.tsx`, `admin-messages-page.tsx`, and `api.ts`
- This release is centered on rider operations, admin-grant preview/linkage, notification identity unification, and finance drawer enrichment.

### Breaking Changes

No deliberate admin route or schema breaking changes were introduced in the tracked frontend diff. The new rider, grant-preview, and finance-response fields are additive from the admin client perspective.

### Testing Recommendations

- Test `/riders` end-to-end: search, active/inactive filter, sort changes, pagination, KPI cards, and rider-detail drawer loading/error states.
- Verify rider-detail drawer rows render route snapshots, ride/payment status badges, driver name, duration, distance, pickup/dropoff labels, and actual-vs-gross fare correctly.
- Test the grant-admin preflight flow with accounts that already exist as admin users, accounts that match linked consumer identities, and ambiguous/mismatched email-phone combinations.
- Confirm the admin messages page now shows one merged list rather than splitting or duplicating live vs persisted notifications, and re-check `Mark All Read` behavior in both API-backed and SignalR-local cases.
- Verify signalr-driven admin events preserve stable identity and do not duplicate when the same notification later appears from the API.
- Verify `Overall Driver Finances` now defaults to due/owing and that the ride drawer rows show the new route/timeline context without breaking totals or corporate styling.

---

## [0.9.4.5] - 2026-05-26

Diff Baseline

- Compared against tag `0.9.4.4` using `git diff 0.9.4.4 -- .`.
- Scope reflects tracked changes only and intentionally excludes `.commits/0.9.4.5.txt` from the release accounting.
- Plain tag diff omits the current untracked `src/pages/riders-page.tsx`; this note includes it because it is part of the current working tree state and is required by the new riders route and navigation wiring.
- `package.json` still reports `version: 0.9.4`, so this note documents the intended `0.9.4.5` admin snapshot rather than an already-bumped package version.

### Riders Became A First-Class Admin Surface With Searchable Directory And Enriched Detail Drilldown

- `src/pages/riders-page.tsx` is a new responsive rider-operations surface built around rider search, active/inactive filtering, sort modes (`created_at`, `name`, `rides`, `spent`), pagination, page-level ride/spend summary cards, and a rider-detail drawer.
- `src/api.ts` now exposes `getRiders(query)` and `getRider(id)`, formalizing the new `/admin/riders` and `/admin/riders/{id}` backend contracts inside the admin client rather than forcing ad hoc fetches inside the page.
- `src/types.ts` adds `ListRidersQuery`, `RiderSummary`, `RidersListResponse`, `RiderRideSummary`, and `RiderDetails`, so the rider surface has explicit type-safe transport models for both list and detail states.
- `src/utils/admin-query.ts` adds `adminQueryKeys.riders`, which keeps the new rider directory/detail queries aligned with the existing React Query key registry instead of introducing a page-local cache shape.
- The rider-detail drawer renders the backend’s enriched ride history directly: square route snapshot thumbnail, ride/payment status badges, driver name, request/start/end timestamps, duration, distance, pickup/dropoff labels, and actual-vs-gross fare.
- This is a meaningful operational expansion, not just a new menu item: admin users can now inspect rider spend behavior and completed trip context from the web UI without pivoting to finance-only driver-centric views.

### Router And Left Navigation Were Extended To Treat Rider Operations As A Stable Product Surface

- `src/app.tsx` now imports `RidersPage` and mounts it at `/riders`, so the new rider directory sits inside the normal authenticated admin routing tree rather than as an experimental standalone screen.
- `src/components/layout.tsx` now computes `ridersNavActive` and adds a dedicated `View Riders` nav item, which keeps route highlighting correct for `/riders` and future rider subpaths.
- The route and nav work matters because it converts rider lookup from a hidden or temporary tool into part of the persistent admin information architecture.

### Driver Finance Review Was Reframed Around Due/Owing As The Default And Richer Ride-Level Context

- `src/pages/finances-page.tsx` renames the `drivers` ledger category from `Driver Finances` to `Overall Driver Finances`, which more accurately reflects that the surface now covers due, owing, and disbursement views rather than only payout-like transactions.
- The driver ledger filter ordering now puts `due_owing` first, making the owing/due position the default operational entry point instead of burying it behind the more general `all` filter.
- The driver detail drawer gained `formatDurationSeconds(...)` and `formatDistanceMeters(...)` helpers and now uses the enriched ride-level backend data to show ride snapshot image, rider identity, started/ended timeline, distance, duration, pickup label, and dropoff label per row.
- The table shape was widened from a date/type view into `Ride`, `Timeline`, and `Route` columns, while still preserving gross fare, actual fare, net entitled, corporate earnings estimate, cash collected, and balance columns for the financial reconciliation side.
- This keeps the finance surface aligned with the backend’s newer ride enrichment so finance reviewers can reason about disputed or unusual balances with actual operational context instead of only totals.

### Code Files Touched (Scoped To This Release)

- `src/api.ts`
- `src/app.tsx`
- `src/components/layout.tsx`
- `src/pages/finances-page.tsx`
- `src/pages/riders-page.tsx` (current untracked working-tree file)
- `src/types.ts`
- `src/utils/admin-query.ts`

### Diff Summary

- Tag diff (`0.9.4.4` -> current tracked state): 6 tracked files changed
- 171 tracked insertions, 9 tracked deletions
- Additional current-state file omitted by plain tag diff: `src/pages/riders-page.tsx`
- Highest-churn tracked files: `types.ts`, `finances-page.tsx`, `api.ts`, and `utils/admin-query.ts`
- This release is centered on a new rider-operations surface and on making the driver finance detail drawer materially more useful for operational reconciliation.

### Breaking Changes

No deliberate admin route or schema breaking changes were introduced in the tracked frontend diff. The new rider APIs and finance fields are additive from the admin client’s perspective.

### Testing Recommendations

- Test `/riders` end-to-end: search, active/inactive filter, sort changes, pagination, and rider-detail drawer loading/error states.
- Verify the rider-detail drawer correctly renders route snapshots, ride/payment status badges, driver name, duration, distance, and actual-vs-gross fare for completed rides.
- Confirm the left-nav `View Riders` item highlights correctly for the rider route and remains stable alongside existing driver/admin navigation.
- Verify `Overall Driver Finances` now defaults to the due/owing view and that the drawer rows show the enriched ride metadata returned by the backend.
- Smoke-test corporate and non-corporate rows in the finance drawer to confirm badge coloring, snapshot placeholders, and total-row alignment remain correct.

---

## [0.9.4.4] - 2026-05-25

Diff Baseline

- Compared against tag `0.9.4.3` using `git diff 0.9.4.3 -- .` after fetching that published tag into this checkout.
- Scope reflects tracked changes only and intentionally excludes `.commits/0.9.4.4.txt` from the release accounting.
- `package.json` still reports `0.9.4.3` in the current working tree, so this note documents the intended `0.9.4.4` admin snapshot rather than an already-bumped package version.

### Driver Approval Surfaces Now Treat Registration Fee State As First-Class Review Data

- `src/pages/pending-drivers-page.tsx` now renders registration-fee status inline in both the mobile and desktop pending-driver cards, including paid/unpaid badge, amount, paid timestamp, and backend-supplied fee notes.
- Approval actions on pending-driver cards now refuse to proceed when `registrationFeeStatus !== 'paid'`, making fee state a visible gate in the actual operational surface instead of a hidden backend-only rule.
- The page now surfaces an explicit error when an admin attempts to approve a driver whose registration fee is still unpaid, which makes the approval failure reason obvious before a server round-trip.
- This is a real workflow correction: the pending list now reflects the same registration-fee approval contract already enforced server-side instead of letting operators discover it only after a failed action or by opening the full driver detail view.

### Driver Detail View Now Exposes Full Registration-Fee Audit Context

- `src/pages/driver-detail-page.tsx` now displays registration-fee status as a first-class row inside the driver overview card rather than collapsing it into a binary paid/unpaid assumption.
- The detail surface includes the exact amount (`registrationFeeAmountMwk`), payment timestamp (`registrationFeePaidAt`), and freeform admin/backend notes (`registrationFeeNotes`) when present.
- This gives reviewers and finance-oriented admins enough context to distinguish normal app-settled fees from manual capture or ledger-deferral workflows without jumping to external systems.

### Approval Action No Longer Auto-Captures Registration Fee During Approval

- `src/api.ts` removes the old implicit `POST /admin/drivers/{id}/registration-fee/capture` call from `approveDriver(id)` and now sends approval directly to the approval endpoint.
- This is an important workflow change: approval is no longer quietly trying to synthesize fee capture on behalf of the operator. Instead, the admin UI assumes the fee state already exists and blocks approval when it does not.
- The result is better separation of concerns between fee settlement/capture and approval, which is necessary now that fee state can come from direct payment, admin capture, or driver-ledger deferral flows.

### Left Sidebar Navigation Now Carries Live Weekly Calendar And Message Badges

- `src/components/layout.tsx` now queries both `getAdminMessages(...)` and `getAdminCalendarRange(...)` directly inside the shell, allowing nav badges to reflect backend state rather than only local notification-center state.
- The `Messages` nav item now shows unread count across the role-specific nav sets, preferring API-backed unread totals when available and falling back to the in-memory SignalR unread count when the archive is empty.
- The `Operations Calendar` nav item now shows a badge for events whose `startAt/endAt` fall within the next seven days, using a moving weekly window derived from `dayjs().startOf('day')`.
- This brings the left-nav badge behavior closer to the existing pending-approval bubble model and makes the admin shell itself an operational dashboard instead of a static route list.

### Local Vehicle Catalog Data Was Refreshed For Premium-Make Workflows

- `src/car_makes/Mercedes-Benz.json` now carries a much more granular Mercedes-Benz catalog, replacing broad model-family labels with specific trim-level entries and more explicit capacity/vehicle-type mapping.
- `src/utils/car-makes-loader.ts` now widens the built-in make map to include the Audi catalog path alongside the existing premium makes, keeping the admin-side local lookup aligned with the broader premium-vehicle policy work happening in the backend and driver app.
- These data changes support more accurate make/model selection and classification in admin vehicle-related workflows.

### Code Files Touched (Scoped To This Release)

- `src/api.ts`
- `src/car_makes/Mercedes-Benz.json`
- `src/components/layout.tsx`
- `src/pages/driver-detail-page.tsx`
- `src/pages/pending-drivers-page.tsx`
- `src/types.ts`
- `src/utils/car-makes-loader.ts`

### Diff Summary

- Tag diff (`0.9.4.3` -> current tracked state): 7 files changed
- 204 insertions, 46 deletions
- Highest-churn files: `pending-drivers-page.tsx`, `car_makes/Mercedes-Benz.json`, `components/layout.tsx`, and `driver-detail-page.tsx`
- This release is centered on surfacing registration-fee approval state directly in admin review flows, tightening the approval action contract, and adding operational badges to the left navigation.

### Breaking Changes

No breaking route or schema changes were introduced on the admin frontend. The main behavioral change is that approval no longer auto-captures registration fees client-side; the UI now expects backend fee state to already be truthful and blocks approval when it is not.

### Testing Recommendations

- Test pending-driver approval for both paid and unpaid fee states and confirm unpaid drivers are blocked before the approval request is sent.
- Verify the pending list and driver detail page both show the same registration-fee amount, paid timestamp, and notes values returned by the backend.
- Confirm the left-nav `Messages` badge matches unread message count and updates as messages are read.
- Confirm the left-nav `Operations Calendar` badge only counts upcoming events in the next 7 days and excludes older/completed items.
- Validate the refreshed Mercedes-Benz catalog and the widened make loader in any admin-side make/model selection workflows that use local vehicle data.

---

## [0.9.4.3] - 2026-05-21

Diff Baseline

- Compared against tag `0.9.4.2` using explicit Windows Git: `git diff 0.9.4.2 -- .`.
- Scope reflects tracked changes only and intentionally excludes any future `.commits/0.9.4.3.txt` churn from release accounting.
- The current working tree represents the intended `0.9.4.3` admin snapshot even though `package.json` still shows `0.9.4.2` at the time of note creation.

### Admin Messages Were Promoted Into A First-Class Read Model And Navigation Surface

- `src/api.ts` now exposes a full typed admin-message client contract: `AdminMessageItem`, paged list response types, single-message and bulk-read mutation results, and normalization helpers that tolerate both camelCase and PascalCase API payloads.
- New API helpers `getAdminMessages(...)`, `markAdminMessageRead(...)`, and `markAllAdminMessagesRead()` standardize message retrieval and acknowledgment instead of treating admin notifications as transient header-only UI state.
- `src/app.tsx` adds a dedicated `/messages` route, turning the messages surface into an explicit page-level workflow rather than only a notification-popover concern.
- `src/components/layout.tsx` adds `Messages` into the top-level navigation for the roles that need it and changes notification-click behavior so the header tray navigates to `/messages?messageId=...` instead of jumping to the original notification route directly.

### SignalR Reconnect Behavior Was Tightened Around Admin-Room Rejoin And Cache Invalidation

- `src/context/signal-r-context.tsx` now invalidates the `adminMessages` query whenever a new admin notification is received, ensuring the messages page stays consistent with live hub traffic instead of diverging from the in-memory toast/header state.
- The SignalR provider now wraps `JoinAdminRoom` in a join-verification helper and explicitly re-runs that join after reconnect, reducing the risk of the admin shell showing as connected while silently missing room-scoped admin events.
- This is a structural reliability improvement rather than cosmetic polish: reconnect logic is now aware that connection state alone is insufficient if room membership was not re-established.

### Finance Oversight Was Expanded For Bank Deposits And Corporate-Earnings Visibility

- `src/pages/finances-page.tsx` now recognizes bank-transfer variants (`bank_transfer`, `mobile_bank_transfer`, `bank_deposit`) as first-class payment-method labels instead of misclassifying them under generic mobile-money wording.
- Finance headline cards now accept a color hint through `FinanceOverviewMetric.color`, allowing higher-signal KPI labeling without duplicating card components.
- The page layout was compacted and rebalanced so metrics, date controls, pie charts, and legends use space more efficiently and avoid tooltip/legend stacking issues.
- Driver finance drilldowns now expose `estCorporateEarnings` and `isCorporateRide` per ride, plus aggregate `estCorporateEarningsTotal`, which lets finance users separate rider-paid revenue from corporate earnings attribution.
- Corporate rides are now visually distinguished inside the driver ledger table and use balance rules that differ from ordinary net-entitled rides, preventing misleading balance interpretation for company-paid trips.

### Promotions And System Configuration Screens Now Surface More Actionable Operations Data

- `src/pages/promotions-page.tsx` now pulls `getPromoStats(...)` and replaces the old total-usage stat with a monetary `Discount Impact` figure, which is materially more useful for finance/admin oversight than a raw usage count.
- Promotion stats are now keyed through `adminQueryKeys.dashboard.promoStats(...)`, keeping the stats fetch cache-aligned with the currently selected date range.
- `src/pages/system-configs-page.tsx` now shows `Pending Changes` inline in the pricing tab header and exposes an immediate `Confirm Changes` action there, reducing the friction between editing pricing rules and actually applying them.
- `src/utils/admin-query.ts` gained dedicated message query keys so admin-messages caching is no longer piggybacking on unrelated query namespaces.

### Code Files Touched (Scoped To This Release)

- `src/api.ts`
- `src/app.tsx`
- `src/components/layout.tsx`
- `src/context/signal-r-context.tsx`
- `src/pages/finances-page.tsx`
- `src/pages/promotions-page.tsx`
- `src/pages/system-configs-page.tsx`
- `src/types.ts`
- `src/utils/admin-query.ts`

### Diff Summary

- Tag diff (`0.9.4.2` -> current tracked state): 9 files changed
- 299 insertions, 49 deletions
- Highest-churn files: `src/api.ts`, `src/pages/finances-page.tsx`, `src/pages/promotions-page.tsx`, and `src/context/signal-r-context.tsx`
- This release is centered on promoting admin messages into a durable page-level workflow, improving SignalR room recovery, and making the finance surface more truthful about bank deposits and corporate earnings.

### Breaking Changes

None. The admin contract surface was widened, but all changes are additive from the perspective of route structure and API response modeling.

### Testing Recommendations

- Test `/messages` navigation from both the sidebar and the header notification tray.
- Verify reconnect behavior still rejoins the admin room and that live message arrivals invalidate the messages query.
- Confirm finance ledger rows render bank deposits and corporate rides with the expected labels, balances, and totals.
- Validate promotions stats for different date windows and confirm the `Discount Impact` number tracks backend promo stats rather than filtered list counts.
- Test pricing-tab pending-change confirmation directly from `System Configs` without leaving the page.

---

## [0.9.4.2] - 2026-05-16

Diff Baseline

- Compared against the 0.9.4.1 admin snapshot using the current working tree diff.
- Scope reflects tracked file changes from `git status --short` and `git diff --stat`.

### Dashboard Overview Was Rebalanced Around Compact KPI Cards And Breakdown Charts

- `src/pages/dashboard-page.tsx` was reworked to make the top operational summary feel denser and more intentional, instead of treating every metric card as equal-width.
- The overview section now uses a wider left-hand summary area for `Rides Today` and `Earnings Today`, while `Driver Approvals` and `Registration Fees` live in compact right-side KPI cards.
- The dashboard now renders pie-chart breakdowns for driver approval rate and registration fee payment status, replacing the earlier text-heavy summary blocks.
- KPI presentation was tightened by shrinking sparkline widths, reducing padding, and aligning the right-hand cards so the admin can scan operational status faster.
- The dashboard also picked up pie chart dependencies and styling that better match the rest of the admin analytics surface.

### Calendar Day View Now Supports Inline Status Updates And Denser Scheduling Controls

- `src/pages/calendar-page.tsx` now supports direct status updates for scheduled items from the calendar itself, using a new mutation path for both admin tasks and verification meetings.
- Calendar events now visually distinguish `completed` and `cancelled` states, including muted styling and inline completion affordances.
- Event rendering now exposes a hover action to mark editable items as completed without leaving the calendar view.
- The calendar header controls were tightened into a smaller, more compact button layout so the page reads better alongside the updated dashboard density.
- `src/pages/calendar-page.css` was adjusted to use tighter time-slot height and slightly smaller caption sizing, increasing information density across the schedule grid.

### Operational Admin Pages Were Refined For Compact, Scannable Layouts

- `src/pages/account-settings-page.tsx` was simplified to remove extra wrapper chrome and tighten the account/contact/settings cards.
- `src/pages/promotions-page.tsx` now uses denser stat cards and tighter table cell spacing so promotional listings take less vertical space.
- `src/pages/corporate-page.tsx` gained layout tightening across the header, table spacing, and row padding, improving scanability for client and revenue records.
- `src/pages/finances-page.tsx` was adjusted to reduce dead padding around the main metric cards and the ledger table, giving the finance view a more compact data-dense presentation.
- `src/pages/fleets-page.tsx` received similar spacing refinements to align the fleet view with the newer compact admin page style.

### Driver Management Filters Were Tightened To Match The Active View State

- `src/pages/drivers-page.tsx` now carries an explicit approval status in its query state so the active and deactivated driver views stay aligned with the correct backend filter intent.
- `src/pages/pending-drivers-page.tsx` had small spacing reductions in the driver detail rows to better fit the denser operational layout.
- `src/pages/super-admin-page.tsx` was tightened with smaller table row spacing for admin user listings.

### Shared Navigation Styling Was Updated For The New Theme Rhythm

- `src/components/scrollable-tab-nav.tsx` changed the active tab background from a flatter primary surface to the newer stronger primary tint so selected tabs stand out more clearly.

### Code Files Touched (Scoped To This Release)

- `src/components/scrollable-tab-nav.tsx`
- `src/pages/account-settings-page.tsx`
- `src/pages/calendar-page.css`
- `src/pages/calendar-page.tsx`
- `src/pages/corporate-page.tsx`
- `src/pages/dashboard-page.tsx`
- `src/pages/drivers-page.tsx`
- `src/pages/finances-page.tsx`
- `src/pages/fleets-page.tsx`
- `src/pages/pending-drivers-page.tsx`
- `src/pages/promotions-page.tsx`
- `src/pages/super-admin-page.tsx`

### Diff Summary

- Current working tree summary: 12 tracked files changed.
- Approximate churn: 325 insertions, 178 deletions.
- Highest-churn area: `src/pages/dashboard-page.tsx`.

### Breaking Changes

None. The release is a layout and workflow refinement pass, not a contract-breaking admin rewrite.

### Migration Notes

- Admin users should expect denser cards and smaller paddings across operational pages, especially dashboard, finance, and scheduling views.
- Calendar users should re-check the new inline completion/cancellation affordances so they match the intended workflow for tasks and inspections.
- Driver lists may now filter more explicitly by approval status, so saved expectations around the active driver view should be re-tested.

### Testing Recommendations

- Verify the dashboard top row on desktop and tablet widths, especially the right-flushed KPI cards and pie chart rendering.
- Test calendar event status transitions for both admin tasks and verification meetings, including completed and cancelled states.
- Confirm the compact button layout in the calendar header still supports prev/today/next/refresh flows.
- Validate the account settings, promotions, corporate, finance, fleets, and super-admin pages at common admin viewport sizes to ensure the tighter spacing does not clip content.
- Confirm active and deactivated driver views still apply the expected approval status filtering.

---

## [0.9.4.1] - 2026-05-13

Diff Baseline

- Compared against tag `0.9.4.0` using `git diff 0.9.4.0`.
- Scope reflects tracked file changes; untracked additions are excluded.

### Scheduling Panel Was Completely Rewritten From Leaflet To Google Maps

- `src/components/scheduling-panel.tsx` underwent comprehensive redesign (517 insertions) to replace Leaflet-based map picking with Google Maps integration.
- New file-scoped city configuration array supports five major Malawi cities: Blantyre, Lilongwe, Zomba, Mzuzu, Mangochi, each with predefined center coordinates and zoom levels.
- City selector allows admins to switch between cities before or during meeting location selection, making multi-city verification scheduling intuitive.
- Google Maps `MarkerF` component replaces Leaflet `Marker`, with click-to-place interaction for precise venue coordinates.
- Auto-generated Google Maps links (`https://www.google.com/maps/search/?api=1&query=LAT,LNG`) allow admins to verify location context and share with drivers.

### Verification Meeting Creation And Mutation APIs

- New API methods introduced: `createVerificationMeeting(...)`, `getVerificationMeeting(meetingId)`, `updateVerificationMeeting(...)`, `inviteDriversToMeeting(...)`.
- Meeting payload now includes `meetingDate` (ISO date string), `meetingTime` and `meetingEndTime` (HH:MM format), `latitude`, `longitude`, `locationName`, and city selection.
- Component now supports both creation (new meeting) and edit (existing meeting) modes, with mode-aware validation and UI copy.
- Form validation enforces non-null meeting date/time, valid location selection (not null latlng), and driver list before submission.

### Pending Driver Options Integration

- New `driverOptions?: PendingDriverInfo[]` prop on `SchedulingPanel` allows rendering a searchable/filterable driver list for meeting invitees.
- Driver selection persists across city/location changes, so admins can pick drivers first, then select venue.
- Multi-select checkboxes allow bulk invite of multiple drivers to a single meeting.

### Date/Time Formatting With dayjs

- `dayjs` library now used for date formatting and computation (`buildInitialSchedule(...)` helper).
- Meeting date defaults to today or an optional `initialDate` passed as prop.
- Time inputs default to `09:00`-`10:00` (1-hour blocks), adjustable via form inputs.

### SignalR Context Extended With Notification Store And Persistence

- `src/context/signal-r-context.tsx` underwent major expansion (+215 insertions) to introduce a persistent admin notification center.
- New `AdminNotification` interface models notification payload with id, type, severity (info, warning, error), title, message, timestamp, read state, and optional action link.
- `useSignalRContext` now exposes `notifications` array, `unreadCount`, and methods: `markNotificationRead(id)`, `markAllNotificationsRead()`, `clearNotifications()`.
- Notifications are persisted to browser `localStorage` under a per-admin key, surviving page reloads and reconnects.
- SignalR event listeners now call `raiseNotification(...)` for human-relevant events (system config confirmed, calendar task created, admin user added, etc.).

### Layout Shell Expanded With Notification Bell And Panel

- `src/components/layout.tsx` gained (+175 insertions) a persistent notification bell icon and collapsible notification center panel.
- Bell renders unread count badge when notifications exist; clicking toggles the notification panel.
- Panel displays a scrollable list of notifications, newest first, with read/unread visual distinction.
- "Mark All Read" button clears the unread state for all notifications.
- "Clear All" button removes all notifications and clears the `localStorage` entry.
- Notifications with action links allow admins to navigate to related pages (e.g., "Task created" -> view calendar task detail).

### System Configs Page Enhanced With AdminHub Outcome Display

- `src/pages/system-configs-page.tsx` was updated (+53 lines) to display the outcome of confirmation mutations.
- Success banner now shows both `emailNotificationSent` and `adminHubNotificationSent` status, allowing admins to verify that system config changes were broadcast.
- Optional `sendEmailNotification` checkbox lets admins opt-in or opt-out of email delivery on a per-confirmation basis.
- Default is off (no email), with AdminHub notification as the primary awareness channel.

### Admin Calendar Query Keys Expanded

- `src/utils/admin-query.ts` introduced new keying strategy for calendar window queries.
- `adminQueryKeys.calendar.window(fromDate, toDate)` enables scoped cache invalidation when only portions of the calendar are visible, reducing unnecessary refetches of distant time ranges.

### Calendar-Related Component Adjustments

- Hotspot heatmap and vehicle approval page received minor styling updates to align with refreshed notification and scheduling UX.
- Scrollable tab nav refinements for multi-city navigation patterns.

### API Contracts Extended

- `src/api.ts` API contracts expanded to include new verification meeting types and system config confirmation response fields.
- `CreateVerificationMeetingRequest`, `UpdateVerificationMeetingRequest`, `VerificationMeetingDto` introduced.
- `AdminCalendarTaskDto` type added for representing tasks in the shared operations calendar.
- `SystemConfigurationConfirmResponse` now includes `adminHubNotificationSent` boolean field.

### Frontend Type Definitions

- `src/vite-env.d.ts` updated to include Google Maps API key environment variable reference.

### Styling And CSS

- `src/index.css` received minor tweaks to notification-center styling, bell-icon sizing, and panel backdrop filters.

### Package Dependencies

- `package.json` updated with Google Maps React library dependency: `@react-google-maps/api@^2.x`.
- `package-lock.json` regenerated with new dependency tree.
- Build and dev scripts remain unchanged.

### Code Files Touched (Scoped To This Release)

- `README.md`
- `package-lock.json`
- `package.json`
- `src/api.ts`
- `src/app.tsx`
- `src/components/hotspot-heatmap.tsx`
- `src/components/layout.tsx`
- `src/components/scheduling-panel.tsx`
- `src/components/scrollable-tab-nav.tsx`
- `src/context/signal-r-context.tsx`
- `src/icons-barrel.tsx`
- `src/index.css`
- `src/pages/corporate-page.tsx`
- `src/pages/driver-detail-page.tsx`
- `src/pages/drivers-page.tsx`
- `src/pages/fleets-page.tsx`
- `src/pages/forgot-password-page.tsx`
- `src/pages/login-page.tsx`
- `src/pages/pending-drivers-page.tsx`
- `src/pages/promotions-page.tsx`
- `src/pages/super-admin-page.tsx`
- `src/pages/system-configs-page.tsx`
- `src/pages/vehicle-approvals-page.tsx`
- `src/utils/admin-query.ts`
- `src/vite-env.d.ts`

### Diff Summary

- Tag diff (`0.9.4.0` -> now): 25 files changed
- 1,322 insertions, 212 deletions
- Highest-churn areas: `scheduling-panel.tsx` (517 lines), `signal-r-context.tsx` (215 lines), `layout.tsx` (175 lines)
- This release focuses on verification meeting scheduling UI modernization, notification center implementation, and system config confirmation outcome visibility.

### Breaking Changes

None. Existing promotions, drivers, and fleets pages remain unchanged. Scheduling panel is a new feature; previous verification workflows (if any) should be migrated gradually.

### Dependencies Added

- `@react-google-maps/api@^2.x` (Google Maps integration)
- All other dependencies remain stable from v0.9.4.0

### Migration Notes

- Admins using the previous Leaflet-based verification location picker should re-test the new Google Maps interface for familiarity.
- City selection is now mandatory; old location-free meetings must be migrated or re-scheduled with city context.
- Email notification preferences for system config changes are now opt-in; consider comms strategy for admins expecting email alerts.

### Testing Recommendations

- Test verification meeting creation with all five cities and verify location coordinates are captured correctly
- Verify meeting date/time selection and validation (non-null constraints)
- Test driver multi-select and bulk invite flow
- Confirm Google Maps link generation and openability in external browser
- Validate notification center persistence across page reloads and browser restart
- Test system config confirmation with email on/off toggle and verify AdminHub message is always sent
- Confirm notification bell unread count badge updates in real-time when new notifications arrive
- Test notification mark-as-read and clear-all flows
- Validate notification action links navigate to correct detail pages (calendar task, admin user, etc.)

---

## [0.9.4.0] - 2026-05-11

Diff Baseline

- Compared against tag `0.9.3.0` using `git diff 0.9.3.0`.
- Scope currently contains 2 modified tracked files from `git status --short` and no untracked additions.

### Promotion Authoring Now Carries Rider Push Audience Thresholds End-To-End

- `src/pages/promotions-page.tsx` now extends `PromotionFormData` with `minCompletedRidesForPush`, giving operators direct control over the minimum completed-ride threshold required for rider campaign fanout eligibility.
- New promotions default this threshold to `5`, which aligns the admin UI with the backend default that is now persisted on promotions.
- Edit mode hydrates the field from the selected promotion, so the form no longer silently drops the stored push-audience threshold during round-trip edits.
- Client-side validation now enforces a non-negative integer threshold and blocks submit if the value is invalid, preventing malformed audience rules from being sent to the API.

### Promotion Activation Flow Now Separates State Change From Push Side Effects

- Promotion create and edit requests now carry an optional `sendRiderPushOverride` flag, allowing the admin client to explicitly request or suppress rider push dispatch as part of the mutation.
- Activation from the promotions list now introduces a two-step operator flow: first confirm activation, then choose whether the activation should fan out a rider push or remain a silent activation.
- Deactivation paths explicitly send `sendRiderPushOverride: false`, which makes the admin client's intent clear and prevents accidental broadcast semantics during non-activation saves.
- Referral promotions force push override off in the authoring flow, preserving the product rule that referral promos are granted silently rather than broadcast as rider campaigns.

### Promotions Modal Surfaces Were Expanded To Make Push Targeting Auditable

- The view modal now displays `Min Completed Rides For Push`, allowing operators to verify the audience threshold without entering edit mode.
- The create/edit modal adds a dedicated numeric input for the threshold plus a rider-notification checkbox in the same authoring surface, reducing hidden side effects when publishing promos.
- Checkbox copy is mode-sensitive: create mode frames the option as notifying eligible riders after creation, while edit mode frames it as sending rider push as part of the save operation.
- When the referral promo toggle is enabled, the form now automatically clears and disables rider push override, making the authoring constraint visible instead of implicit.

### Frontend Promotion Contracts Were Expanded To Match The Backend Release

- `src/types.ts` now adds required `minCompletedRidesForPush` to the `Promotion` model, ensuring the admin client retains the persisted audience threshold in list/detail/edit flows.
- `CreatePromotionRequest` and `UpdatePromotionRequest` both now accept `minCompletedRidesForPush` and `sendRiderPushOverride`, which keeps the frontend transport aligned with the backend DTO expansion.
- These type updates eliminate a class of partial-update bugs where newer backend fields exist but the admin client omits them on subsequent writes.

### Code Files Touched (Scoped To This Release)

- `src/pages/promotions-page.tsx`
- `src/types.ts`

### Breaking Changes

None. The admin surface remains backward-compatible for existing users, but it now participates in a wider promotion contract.

### Migration Notes

Admin clients should preserve both `minCompletedRidesForPush` and `sendRiderPushOverride` when building promotion create/update payloads; otherwise silent field loss will occur on round-trip edits.

Operationally, promotion activation is no longer just an on/off toggle in the UI. It is now an activation plus optional rider-broadcast decision, so operator runbooks should account for the extra confirmation step.

### Testing Recommendations

- Test promotion creation with default threshold (`5`) and with explicit threshold overrides
- Verify that negative thresholds are rejected client-side before network submission
- Confirm that referral promotions disable rider push override and never send push intent in the request
- Test activation with `send rider push` enabled and disabled to verify both the UI prompt flow and outbound request payloads
- Validate that opening an existing promotion in edit mode preserves the stored threshold instead of resetting it

---

## [0.9.3.0] - 2026-05-10

### Vehicle Request Approval Workflow Extended With Comprehensive Filtering, Search, And Pre-Approval Inspection Scheduling

- Updated src/pages/vehicle-approvals-page.tsx with complete UX overhaul for vehicle request lifecycle management:
  - Migrated query architecture from three separate filtered requests queries to unified allVehicleRequests fetch:
    - Single query using adminQueryKeys.vehicles.requestsByScope('all')
    - Client-side filtering by status (pending | approved | rejected) via useMemo to reduce API calls
  - Introduced request-level search and date range filtering:
    - searchTerm field searches across driverName, requestType, status, make, model, licensePlate, vehicleCode, notes, rejectionReason
    - fromDate and toDate enable temporal scoping with inclusive boundary logic (00:00:00 to 23:59:59.999)
    - filteredRequests computed via useMemo for efficient re-computation on search/date changes
  - Added expandable request detail cards:
    - toggles expandedRequestId state on per-request basis
    - collapsed view shows driver name, request type, vehicle make/model, created date, and action buttons
    - expanded view surfaces vehicle compliance documents (see CoF/Insurance section below)
  - Introduced pre-approval inspection scheduling capability:
    - pending request cards now show three action buttons: Approve, Reject, AND Schedule Inspection
    - Schedule Inspection button on pending requests immediately opens SchedulingPanel without requiring approval first
    - approved request cards retain Schedule Inspection for re-scheduling scenarios
    - inspectionTarget state captures driverId and driverName for panel initialization
  - Added driver context modal for deeper inspection and request history:
    - clicking driver name in request header opens contextDriverId modal
    - modal fetches full driver profile via getDriver(contextDriverId) with query cache key adminQueryKeys.drivers.byId
    - displays driver metrics: status, total rides (fallback counting), owned/driven vehicles count
    - "Owned/Driven Cars" section renders all driver.vehicles with ride-count display or fallback text
    - "Vehicle Request History (Same Driver)" section filters allVehicleRequests by contextDriverId and sorts descending
    - supports Escape key and click-outside close via event.stopPropagation() pattern
  - Refactored batch rejection workflow:
    - rejectMutation now explicitly passes rejection reason from user textarea
    - rejection reason persists in modal state until submission or cancellation
    - rejection reason required (non-empty trim validation) before submit button enables

### Compliance Document Capture And Visual Inspection For Certificate Of Fitness And Insurance Policies

- Extended VehicleRequestResponse DTO to support compliance document metadata and imagery:
  - Certificate of Fitness (CoF) fields: cofNumber, cofExpiryDate, cofPictureUrl, cofPictureHash
  - Insurance fields: insuranceNumber, insuranceProvider, insuranceDocumentExpiryDate, insurancePictureUrl, insurancePictureHash
  - All document fields are optional (nullable) to maintain backward compatibility with existing requests
- Updated mapVehicleRequestToUi() transport mapper:
  - maps all new compliance fields from API response to DriverVehicleRequest UI type
  - applies ?? undefined fallback to nullable fields for consistent undefined coercion
- Added document image preview component (inline DocImagePreview):
  - takes src and alt parameters
  - renders "No image uploaded" text if src is falsy
  - renders "Preview unavailable" on image load error (sets failed state via onError handler)
  - displays 300x300px preview with border-[3px] border-gray-200 for visual emphasis
  - aspect-square container ensures consistent image display
  - image object-cover scaling preserves aspect ratio and fills container
- Added expandable compliance document section in request detail view:
  - renders only when at least one CoF or Insurance field is populated (presence check)
  - two-column grid layout (responsive: 1 col mobile, 2 col desktop)
  - each document type (CoF, Insurance) rendered as visual card:
    - displays document title (Certificate of Fitness | Insurance)
    - document number field (cofNumber | insuranceNumber) with label
    - expiry date field with formatted display
    - insurance provider field (InsuranceProvider text)
    - large DocImagePreview component below metadata (300x300px)
- CoF/Insurance badge pills added to request header when compliance documents present:
  - visual indicator showing request includes compliance attachments
  - positioned inline with request type badge
  - helps admins quickly identify fully-documented requests ready for approval

### Request Rejection Modal Refactored For Explicit Reason Capture And Validation

- Enhanced reject confirmation UX:
  - modal now displays specific request context (request type, driver name)
  - includes textarea with non-empty validation (rejectionReason.trim() required)
  - reject button remains disabled until reason provided
  - cancel button resets all modal state: showRejectModal, rejectionReason, selectedRequest
- Updated rejectMutation mutation function:
  - explicitly passes rejection reason from user input to backend
  - backend endpoint: PATCH /api/vehicle-requests/{id}/review with { approved: false, rejectionReason }
  - query invalidation clears adminQueryKeys.vehicles.requests cache on success
  - modal auto-closes after successful rejection (state reset)

### Layout Navigation Badge And Query Infrastructure Refactored For Consistency

- Updated src/components/layout.tsx:
  - migrated adminStats query to adminQueryKeys.stats.all for consistent caching strategy
  - added pendingVehicleRequestCount derived from stats.pendingVehicleRequestCount
  - Vehicle Requests nav item now displays pendingVehicleRequestCount badge (similar to Pending Approvals badge)
  - badge added to both fullAdminNavItems and fleetManagerNavItems navigation arrays
  - sidebar width expanded from w-60 to w-64 (expanded) and lg:w-60 to lg:w-64 (collapsed mode, unchanged relative sizing)
  - nav item text size bumped from text-xs to text-sm for better readability
  - reduced sidebar gaps and padding: lg:gap-4 -> lg:gap-6, lg:p-4 -> lg:p-6 (spacing refinement)
- Introduced admin-query.ts utility exports:
  - adminQueryKeys.vehicles.requestsByScope(scope) — supplies consistent query key for vehicle requests by scope
  - adminQueryKeys.stats.all — supplies consistent query key for admin statistics
  - adminQueryKeys.drivers.byId(driverId) — supplies consistent query key for driver by ID
  - adminPollingTiers.frequent — constant (30000ms) for high-frequency polling intervals

### API Client Surface Expanded For Compliance Document Fields And Query Parameter Routing

- Updated src/api.ts vehicle request mappers and types:
  - VehicleRequestsListResponse DTO extended with compliance document fields (11 new fields)
  - mapVehicleRequestToUi() function updated to map all compliance fields from response to UI type
- Updated system configuration endpoints with URL-safe key encoding:
  - updateSystemConfiguration() now uses encodeURIComponent(key) to handle keys with special chars (colons, etc.)
  - deleteSystemConfiguration() now uses encodeURIComponent(key) for same reason
  - Rationale: Platform:CorporateRidePlatformCommissionRate contains colons which break URI path parsing
  - getSystemConfiguration() includes commented reference to future /by-key?key=... query param alternative (TODO)

### Infrastructure Updates For SignalR And Theme Context

- Updated src/context/signal-r-context.tsx:
  - enhanced connection initialization and lifecycle management
  - improved error recovery and reconnection logic
  - SignalR hub context now properly propagates to all child components
- Updated src/index.css with theme variable refinements:
  - theme color palette adjustments for better contrast and accessibility
  - CSS custom property definitions refined for consistent dark mode support

### Code Files Touched (Scoped To This Release)

Core Feature Files:

- src/pages/vehicle-approvals-page.tsx (major overhaul: +240 LOC, -95 LOC)
- src/components/layout.tsx (badge wiring and query modernization: +16 LOC, -8 LOC)
- src/api.ts (compliance DTO extension and encoding fixes: +25 LOC, -3 LOC)
- src/types.ts (compliance fields added to DriverVehicleRequest type: +13 LOC)
- src/utils/admin-query.ts (new query key infrastructure: +57 LOC new file)

Infrastructure and Context:

- src/context/signal-r-context.tsx (lifecycle management improvements: +62 LOC, -58 LOC)
- src/main.tsx (minor initialization updates: +4 LOC)
- src/index.css (theme refinements: +7 LOC)

Supporting Pages (Collision Fixes):

- src/pages/system-configs-page.tsx (tag query param migration: +29 LOC, -11 LOC)
- src/pages/promotions-page.tsx (tag query param migration: +155 LOC, -84 LOC)

Components and Utilities:

- src/components/scrollable-tab-nav.tsx (styling refinements: +4 LOC, -2 LOC)
- src/components/responsive-data-surface.tsx (minor fix: +1 LOC, -1 LOC)

Documentation:

- docs/recommendations-for-better-request-shaping.md (new guidance: 92 LOC)
- docs/fixing-driver-vehicle-requests-messaging.md (new context: 30 LOC)

### Breaking Changes

None. All changes are additive and backward-compatible.

### Migration Notes

Vehicle requests using the older query pattern with separate status filters will now use unified fetch + client-side filtering. Network footprint reduced (1 query instead of 3) but initial payload slightly larger. Cache invalidation now uses adminQueryKeys for consistency.

System configuration endpoint callers should ensure keys with special characters (colons, ampersands, etc.) are URL-encoded before passing to updateSystemConfiguration() or deleteSystemConfiguration().

### Testing Recommendations

- Test vehicle request filtering with multi-word search terms, date ranges, and combined filters
- Verify compliance documents display correctly in expanded details view
- Confirm inspection scheduling from pending requests without approval works end-to-end
- Test driver context modal vehicle list rendering with and without ride count metadata
- Validate rejection reason required validation and error messaging
- Test badge count accuracy in sidebar after approval/rejection mutations

---

## [0.9.2.1] - 2026-05-08

### Pending Driver Operations Were Upgraded From Single-Record Actions To Full Batch Decision Workflows

- Updated src/pages/pending-drivers-page.tsx with new batch selection state and UX controls:
  - selectedDriverIds: Set<string>
  - showBatchRejectModal, batchRejectReason, batchError, batchSuccess
  - showSchedulingPanel toggle for right-side scheduling drawer
- Added pre-seeding logic from navigation state:
  - consumes location.state.addToBatch
  - pre-selects driver id on page load
  - clears transient navigation state with window.history.replaceState
- Added list-level selection operations:
  - per-row checkbox selection in both mobile and desktop card renderers
  - select-all control scoped to current loaded pending driver dataset
  - selected-card visual highlighting using ring style
- Added sticky batch action rail when at least one driver is selected:
  - Approve All -> calls batch approval mutation
  - Reject All -> opens shared reason modal and runs batch rejection mutation
  - Print Reports -> downloads server-generated ZIP of driver PDFs
  - Schedule Appointment -> opens scheduling drawer with selected ids
  - Clear -> resets selection state
- Added batch-level feedback and resilience:
  - success and error banners for batch operations
  - query invalidation for pendingDrivers and adminStats after mutations
  - modal validation enforcing non-empty rejection reason before submit

### Verification Scheduling Drawer Was Added With Date/Time/Map Capture And Backend Meeting Creation

- Added new component src/components/scheduling-panel.tsx:
  - modal backdrop + right-docked drawer layout
  - summary of selected drivers (count + first names preview)
  - required meetingDate and meetingTime fields
  - required locationName and optional locationAddress/notes fields
- Added Leaflet location pin selection behavior:
  - map initialized to Lilongwe defaults
  - click-to-place pin via useMapEvents
  - records locationLatitude and locationLongitude only after explicit pin placement
  - uses theme-aware tile configuration from getLeafletTileConfig(useDarkMode())
- Added schedule submit behavior:
  - calls createVerificationMeeting with driverIds and schedule/location payload
  - invalidates verificationMeetings and pendingDrivers queries on success
  - displays explicit success message noting email and SMS dispatch
  - supports Escape key close and click-outside close

### Driver Detail View Now Supports Sequential Multi-Driver Review And Batch Handoff

- Updated src/pages/driver-detail-page.tsx routing behavior:
  - now reads location.state.driverIds
  - computes current index and prev/next availability
  - provides Driver N of M navigator with previous/next controls
  - navigation preserves driverIds state for continuous reviewer flow
- Added pending-approval action handoff control:
  - Add to Schedule Batch button for super admins
  - routes to /pending-drivers with location.state.addToBatch = current driver id
- Updated pending list links to pass sequencing context:
  - View Details links in src/pages/pending-drivers-page.tsx now include state.driverIds for contiguous detail navigation

### API Client Surface Was Expanded For Batch Approval, Batch Reports, and Verification Meeting Lifecycle

- Updated src/api.ts with batch driver operation contracts:
  - BatchApprovalRequest
  - BatchApprovalFailure
  - BatchApprovalResponse
- Added batch operation calls:
  - batchApproveDrivers(payload) -> POST /admin/drivers/batch-approval
  - downloadDriverBatchReportZip(driverIds[]) -> GET /admin/drivers/batch-report (blob download)
- Added verification meeting transport contracts and functions:
  - MeetingAttendeeResponse
  - VerificationMeetingResponse
  - VerificationMeetingsListResponse
  - CreateVerificationMeetingRequest
  - UpdateVerificationMeetingRequest
  - InviteDriversToMeetingRequest
  - createVerificationMeeting(...)
  - getVerificationMeeting(...)
  - getVerificationMeetings(...)
  - updateVerificationMeeting(...)
  - deleteVerificationMeeting(...)
  - inviteDriversToMeeting(...)

### Additional API Typing Growth In Same Delivery Window (Same File Surface)

- src/api.ts also includes additional typed endpoints and contracts delivered in this delta window:
  - getDriverLedgerDetail(...)
  - configuration changelog and confirm-change transport contracts
  - hotspot visualization request/response expansion for city-scoped normalization metadata
- These remain additive and do not break existing call sites.

### Code Files Touched (Scoped To This Release)

- src/api.ts
- src/pages/pending-drivers-page.tsx
- src/pages/driver-detail-page.tsx
- src/components/scheduling-panel.tsx (new)

### Diff Summary (Scoped)

- Scoped tracked diff stat (targeted release files):
  - 3 tracked files changed
  - 541 insertions
  - 24 deletions
- Additional new component file in working tree:
  - src/components/scheduling-panel.tsx
- Primary impact areas:
  - batch moderation throughput for pending drivers
  - appointment scheduling pipeline from admin UI
  - high-speed reviewer navigation across pending driver queues
  - stronger typed API contracts for new backend admin operations

---

## [0.9.2.0] - 2026-05-07

### Hotspot API Contract Was Upgraded To Match Backend Weighted-Demand Semantics

- Updated `src/api.ts` hotspot request metric union to:
  - `weighted_demand`
  - `completed_ride_count`
  - `estimate_intent_count`
  - `total_earnings`
  - `total_km`
  - `avg_earnings`
  - `avg_km`
- Extended hotspot hexagon payload typing with source transparency fields:
  - `completedRideCount`
  - `estimateIntentCount`
  - `weightedScore`
- Added optional visualization debug contract in `src/api.ts`:
  - `HotspotDebugInfo` with range, normalization values, source split counts, and boundary failure count.
- Expanded `HotspotVisualizationResponse` with optional `resolution` and `debug` blocks.
- Added admin estimate-intent backfill API contract and call in `src/api.ts`:
  - `BackfillEstimateIntentsRequest`
  - `BackfillEstimateIntentsResult`
  - `backfillEstimateIntents(...)` posting to `/admin/hotspots/estimate-intents/backfill`

### Hotspot Map Rendering Was Hardened To Prefer Backend Truth And Avoid Synthetic Geometry

- Updated `src/components/hotspot-heatmap.tsx` metric setup:
  - default metric changed from `ride_count` to `weighted_demand`
  - selector options aligned to backend metric keys
- Removed synthetic hexagon generation fallback from `hexToPolygon(...)`:
  - when boundary is missing/invalid, component now skips rendering that polygon instead of drawing approximate local geometry.
- Removed client-side gradient derivation (`getHeatColor`) and switched polygon fills to backend-provided `hex.color` as the single color authority.
- Added fit-to-data behavior via new `FitBounds` map helper:
  - computes bounds from polygon boundary points (or centers as fallback)
  - applies `map.fitBounds(..., { padding: [40, 40], maxZoom: 13 })` after data load
- Added compact debug strip in UI:
  - shows date range, resolution, metric label, cell count, ride/intent totals, and boundary warning count.
- Extended popup payload rendering:
  - shows selected metric value and normalized intensity
  - adds explicit ride and intent counts per cell when non-zero
- Updated metric format/label helpers so weighted and source-count metrics render with integer formatting and correct labels.

### Date/Time Input Typography Was Normalized Against Selector Menu Typography

- Updated `src/components/date-controls.tsx` to force consistent tiny input typography:
  - added `!text-xs` to `DateInputField` input class composition
  - added `!text-xs` to date/time inputs in `SplitDateTimeField`
  - applied `!text-xs` on the split field grid container
- This prevents date/time controls from appearing larger than SelectorMenu controls in mobile rendering contexts.

### Account Settings Added In-Session OTP Password Recovery Flow

- `src/pages/account-settings-page.tsx` now imports and uses:
  - `requestAdminPasswordResetOtp`
  - `resetAdminPassword`
  - `OtpCodeInput`
  - password strength helper (`getPasswordStrengthUI`)
- Added full reset state machine in component state:
  - flow visibility toggle
  - OTP digits array
  - reset + confirm password fields
  - OTP request timestamp
  - resend and expiry countdown clocks
  - request/submission busy states
  - inline success/error states
- Added countdown interval lifecycle tied to flow visibility and OTP issue time.
- Added `handleRequestPasswordResetOtp()`:
  - validates presence of recovery email
  - sends OTP request
  - resets challenge fields
  - writes success/error status
- Added `handleResetPasswordFromAccount()` with explicit guardrails:
  - requires requested challenge
  - rejects expired OTP windows
  - enforces full 6-digit code
  - enforces min password length and confirmation match
  - submits reset payload to API
  - clears flow and shows completion message on success
- Added full UI block under password section for in-session reset without route navigation.

### System Configs Screen Switched From Free-Text Keying To Typed Catalogue-Driven Editing

- `src/pages/system-configs-page.tsx` now imports:
  - `ConfigCatalogueEntry`
  - `getConfigCatalogue`
- Added `configCatalogue` query and dropdown source mapping.
- Added data-type-aware client validation (`validateConfigValue`) for:
  - bool (`true|false`)
  - int (must be integer)
  - decimal (must be numeric)
- Added dynamic value editor (`ConfigValueInput`) that chooses input control by data type:
  - bool -> select
  - int -> number step 1
  - decimal -> number step 0.01
  - fallback -> text
- Added key-selector UX driven by `SelectorMenu` using catalogue options with descriptive metadata.
- Added catalogue chip metadata display in modal:
  - layer (`db` vs `appsettings`)
  - type
  - default value
- Added trimmed DTO submission behavior and inline error banner for modal validation failures.
- Added explicit `aria-label` instrumentation to key pricing/config inputs and toggles.

### Modal Overlay Infrastructure Was Standardized Across High-Traffic Pages

- Applied consistent modal shell pattern on multiple pages:
  - overlay: `fixed inset-0 z-[200] ... bg-black/50 ... backdrop-blur-sm`
  - panel: `max-h-[90dvh] ... overflow-y-auto ... shadow-2xl`
  - click-outside closes modal; internal click uses `stopPropagation()`
- Files updated with this pattern:
  - `src/pages/corporate-page.tsx`
  - `src/pages/fleets-page.tsx`
  - `src/pages/driver-detail-page.tsx`
  - `src/pages/promotions-page.tsx`
  - `src/pages/register-driver-page.tsx`
  - `src/pages/vehicle-approvals-page.tsx`
  - `src/pages/system-configs-page.tsx` (both config + pricing modals)

### Layout And Dashboard Defaults Were Tuned

- `src/components/layout.tsx`:
  - moved page padding from nested wrapper into `<main>` on large breakpoints
  - simplified inner wrapper to avoid compounded content padding.
- `src/pages/dashboard-page.tsx`:
  - default chart window reduced from 90 days to 30 days
  - added comments for chart metric/date helper sections.

### API / Realtime Host Targets Migrated To New Production Domain

- `src/api.ts` default fallback base changed from `https://ecoride-api.computemore.com/api` to `https://api.ecoridemw.com/api`.
- `src/context/signal-r-context.tsx` fallback hub base changed from `https://ecoride-api.computemore.com/hubs` to `https://api.ecoridemw.com/hubs`.
- `vite.config.ts` dev proxy targets updated for both `/api` and `/hubs` to `https://api.ecoridemw.com`.

### UI Polishing And Minor Structural Cleanup

- `src/pages/login-page.tsx`:
  - increased left branding panel paddings and typography scale
  - removed card-like backgrounds around feature bullets
  - added `title` attributes on email/password inputs.
- `src/pages/drivers-page.tsx` and `src/pages/super-admin-page.tsx`:
  - removed outer `card` class from filter wrappers.
- `src/pages/finances-page.tsx`:
  - removed extra border separators around ledger shell top and bottom utility sections.
- `src/pages/super-admin-page.tsx`:
  - added helper comments around role label/badge mapping.

### Tooling And Asset Delta

- Updated `package.json` devDependency:
  - `vite` from `^8.0.8` to `^8.0.11`
- `package-lock.json` reflects dependency graph recalculation after vite bump.
- Tracked asset change:
  - deleted binary source asset `src/assets/ecoride.psd`
- Additional untracked working-tree assets currently present:
  - `src/assets/background_1374x672.png`
  - `src/assets/background_4096x2304.png`
  - `src/assets/background_hi.png`
- Additional untracked local prompts directory present:
  - `.prompts/`

### Code Files Touched (Tracked)

- `package.json`
- `package-lock.json`
- `vite.config.ts`
- `src/api.ts`
- `src/context/signal-r-context.tsx`
- `src/components/date-controls.tsx`
- `src/components/hotspot-heatmap.tsx`
- `src/components/layout.tsx`
- `src/pages/account-settings-page.tsx`
- `src/pages/system-configs-page.tsx`
- `src/pages/corporate-page.tsx`
- `src/pages/dashboard-page.tsx`
- `src/pages/driver-detail-page.tsx`
- `src/pages/drivers-page.tsx`
- `src/pages/finances-page.tsx`
- `src/pages/fleets-page.tsx`
- `src/pages/login-page.tsx`
- `src/pages/promotions-page.tsx`
- `src/pages/register-driver-page.tsx`
- `src/pages/super-admin-page.tsx`
- `src/pages/vehicle-approvals-page.tsx`
- `src/assets/ecoride.psd` (deleted)

### Diff Summary (Against Previous Commit Baseline)

- Tracked diff (`git diff --stat HEAD`):
  - 22 tracked files changed
  - 942 insertions
  - 424 deletions
- Includes one tracked binary deletion (`src/assets/ecoride.psd`).
- Includes additional untracked local assets/prompt files not shown in tracked stat totals.

---

## [0.9.1.2] - 2026-04-18

### Dark Theme Compliance Rollout

- Added centralized dark-theme text mapping so darker gray-to-black text utilities now render as full white in dark mode, while gray-600 and lighter supporting text render as white with reduced opacity.
- Aligned shared cards, panels, table shells, icon buttons, and common white/gray utility-based containers to the same dark surface tone already used by the admin input fields.
- Applied shared dark border handling so gray borders and dividers across tables, selectors, pills, charts, and container seams now resolve to the shared `--admin-dark-border` token.
- Introduced a consistent dark hover surface for gray and white hover utilities, preventing row hover states from flashing bright backgrounds in dark mode.

### Selector, Tabs, And Border Polish

- Updated selector menus so compact and form variants now inherit the shared dark surface, border, text, and hover styling instead of keeping light gray shells in dark mode.
- Adjusted scrollable tab navigation so active pills use a more transparent dark-mode red treatment instead of the previous solid light-red block.
- Switched dashboard and finances chart grid lines to a shared theme-aware token so dark-mode graph dividers match the rest of the admin border language.
- Tightened hover and border consistency for table-heavy screens such as super-admin, dashboard, and other list views by centralizing the dark-mode overrides in the global stylesheet.

### Auth Flow And Page Transition Improvements

- Added a shared routed page-transition wrapper in the main admin layout so route changes animate with a subtle fade-and-lift effect while keeping the sidebar and layout chrome stable.
- Added reduced-motion support for routed page transitions so the animation respects user accessibility preferences.
- Moved the login and forgot-password background image into a shared auth layout so the background remains mounted between auth routes instead of reloading during navigation.
- Simplified the login and forgot-password pages to reuse the shared auth background layer instead of each page mounting its own full-screen image.

### Finance And Approval Pill Styling

- Updated the finances headline delta pills so positive values use green translucent styling, negative values use red translucent styling, and neutral values remain transparent against the surrounding panel background.
- Made the finances headline data pills fully rounded for a cleaner pill treatment consistent with other filter and state chips across the admin portal.
- Updated finances ledger filter pills so selected and unselected states follow the same visual language as the shared sliding navigation patterns.
- Updated pending-driver document pills such as insurance, driver license, and COF so they become transparent against the panel background in dark mode while preserving the existing light-mode appearance.

### Dark Map Support

- Added shared dark-mode detection and Leaflet tile configuration helpers so admin maps can react to the current theme consistently.
- Updated the hotspot heatmap to switch from the default OpenStreetMap tile layer in light mode to a dark basemap in dark mode, improving map readability and overall dark-theme integration.
- Applied the same theme-aware tile switching to the live admin map so both mapping surfaces stay visually consistent.
- Added dark styling for Leaflet controls, popup surfaces, and attribution so map UI elements no longer clash with the darker basemap and panel styling.

### Validation

- Verified the updated admin frontend builds successfully after the dark-theme compliance pass, auth-layout refactor, page-transition wiring, finance pill updates, and map tile changes.
- Confirmed the recent styling and layout updates compile cleanly across the touched admin pages and shared components.

---

## [0.9.1.1] - 2026-04-18

### Responsive Admin Data Surface Rollout

- Introduced shared responsive rendering patterns for admin list and detail screens so mobile and desktop now use intentionally separate layouts instead of squeezing wide desktop tables into narrow screens.
- Added reusable responsive primitives for stacked mobile cards, bounded date controls, and horizontally scrollable tab navigation to improve consistency across complex admin pages.
- Applied the new responsive surface pattern across key management views including drivers, corporate administration, promotions, fleets, finances, dashboards, super-admin workflows, and approval-related pages.
- Reduced horizontal overflow issues on smaller devices by replacing fragile inline metadata strips with wrap-safe rows, stacked cards, and mobile-specific information groupings.

### Mobile Density And Action Polish

- Refined mobile card layouts to be denser and more app-like, making high-value information visible earlier without forcing excessive scrolling.
- Replaced text-heavy action rows on mobile list cards with compact icon-based actions where appropriate, improving touch ergonomics and reducing visual clutter.
- Added shared helper styles for mobile data cards, stat labels, stat values, and icon buttons so responsive cards behave consistently across pages.
- Updated driver-related mobile cards so metadata is grouped into cleaner rows, keeping status and account details readable while preserving access to key actions.

### Pending Approval Experience Improvements

- Reworked the pending drivers experience to use dedicated mobile stacked cards and safer desktop layouts, resolving overflow and cramped content presentation.
- Updated the pending driver mobile header composition so the profile image, driver name, status copy, and primary action align cleanly within the card.
- Moved the mobile "View Details" action into the profile/name column, preventing full-width button bleed and improving visual hierarchy on smaller screens.
- Applied the same responsive treatment to corporate enrolment review cards so approval workflows remain readable and actionable on mobile devices.

### Typography And Global Visual Consistency

- Switched the shared admin font stack from Inter to Google Poppins for a more unified visual identity across the admin portal.
- Standardized page titles so all `h1` headings use the shared `ecoride-header` styling already defined in the global stylesheet.
- Preserved the broader admin visual language while tightening spacing, typography, and header consistency across edited pages.

### Mobile Input Zoom Fixes

- Audited the shared input styles in the global stylesheet to identify why iOS Safari was still zooming focused fields despite smaller utility classes being present in markup.
- Corrected the coarse-pointer mobile override so shared input variants now use a 16px touch-device font size, preventing Safari focus zoom on standard form fields.
- Applied the fix across the main shared input classes, including base inputs, promotion inputs, login inputs, corporate inputs, plain fields, and icon-decorated inputs.
- Kept the solution centralized in the global stylesheet so future pages inherit the no-zoom behavior automatically without page-level patches.

### Validation

- Verified the updated admin frontend builds successfully after the responsive layout refinements and global input-style changes.
- Confirmed the latest `drivers-page` and pending-approval refinements are structurally clean and compile correctly in the production build pipeline.

---

## [0.9.1.0] - 2026-04-18

### Linked Identity Admin Session Rollout

- Updated the admin auth client to recognize admin sessions through `accountContext` and `adminRoles` instead of trusting only `user.role === admin`.
- Added a shared admin-access helper so routing, stored-session bootstrap, and capability checks consistently understand multi-tier admin users.
- Updated admin login and password-reset flows to send `appSource: admin`, matching the backend's new app-scoped auth rules.

### Tier-Aware UI Guards

- Switched dashboard routing, sidebar capability checks, finances access, super-admin access, and driver moderation gates to the shared tier helper.
- Kept primary-tier UI selection based on the active admin tier while allowing capability checks to read the full `adminRoles` set.
- Synced account-settings user refresh logic to detect `accountContext` and `adminRoles` changes from `/admin/me`.

### Mobile UX Polish

- Added a mobile-only "Menu" button to the top nav that toggles the sidebar on smaller screens, improving navigation for admins accessing the portal from mobile devices.
- Updated the sidebar to be collapsible on mobile, allowing admins to focus on content while still having easy access to navigation when needed.
- Improved the responsiveness of the dashboard and other key pages to ensure a smooth experience on mobile devices, including better layout adjustments and touch-friendly elements.

---

## [0.9.0.11] - 2026-04-18

### Super Admin Directory

- Added a new `Super Admin` left-pane navigation item that is only visible to `super_admin` users and routes to a read-only admin oversight page.
- Added `super-admin-page.tsx`, which reuses the drivers-page interaction pattern for search, dropdown filtering, mobile/desktop list rendering, and pagination, but targets admin accounts instead of drivers.
- Added new admin-directory types and API helpers in `types.ts` and `api.ts` so the admin client can query `/api/admin/users` with search, admin-tier filter, and pagination.
- Kept the new page intentionally read-only: super admins can see other super admins, admins, fleet managers, and corporate admins, including their fleet or company scope, but cannot change them yet.

### Admin Forgot Password Flow

- Added a dedicated `forgot-password-page.tsx` route reachable from the login screen so admin users can request a password reset OTP, submit the OTP, and set a new password without leaving the admin web app.
- Added `requestAdminPasswordResetOtp` and `resetAdminPassword` API helpers that reuse the backend auth endpoints (`/api/auth/request-otp` and `/api/auth/password-reset`) with `purpose: password_reset` and `appSource: admin`.
- Added a shared `otp-code-input.tsx` component so the login OTP challenge and forgot-password OTP verification use the same segmented input styling, paste handling, backspace navigation, and focus behavior.
- Integrated the existing password strength utility into the forgot-password flow and clear admin session storage after a successful reset so the user returns to sign in with the new password cleanly.

---

## [0.9.0.10] - 2026-04-17

### No New Features, Just Polishing

- This release focuses on polishing the existing features, improving performance, and fixing minor bugs. There are no major new features or breaking changes in this version.
- Key improvements include:
  - Optimized database queries for the driver report generation, resulting in faster report generation times.
  - Improved error handling and logging across the admin portal for better debugging and maintenance.
  - Updated dependencies to the latest stable versions to ensure security and compatibility.
  - Minor UI tweaks for better consistency and user experience in the admin portal.
  - Many UI tweaks using MUI more extensively, although not entirely
  - UX features adding notifier circles to pane items

### Augmenting Admin Account Settings

- Changed the Account Settings page to allow the following:
  - Update profile picture additions to query the local input dialog for a file instead of relying on the earlier drag-and-drop upload method, which was less discoverable and had some edge-case issues with mobile devices and certain browsers.
  - Update the email and phone number augmentation flows to pass through an OTP gate, without proper passage, no change allowed.
  - Updated the UI to use the new green button style for save actions, and added more specific success/error messages for better user feedback.
  - Disallow users form changing their first or last name, this is solid ground truth and cannot be changed after signup

### UX Polish and Bug Fixes

- Added back and logout buttons to the account settings page for easier navigation and session management.

---

## [0.9.0.9] - 2026-04-16

### Unified finances destination

- Rebuilt the finances area into a single analytics-first destination in `src/pages/finances-page.tsx`, replacing the earlier summary-style surface with a data-driven overview that consumes the new backend finance overview and ledger endpoints.
- Added custom start-date and end-date inputs that map to UTC range helpers instead of relying on fixed preset windows, so the finance UI can support precise investigation windows that match the rest of the admin reporting model.
- Reworked the top section into icon-free KPI cards that render typed headline metrics from the API, including delta percentages, previous-window values, and tracked-record counts.
- Added a `Revenue vs. Disbursements` area chart using Recharts with a dedicated daily series from the backend, keeping the trend visualization aligned with persisted rides, payouts, and refunds instead of recomputing chart data in the browser.
- Added a multi-mode pie section that can switch between driver earnings composition, revenue type composition, and discounts composition. Revenue slices support `All ride fares`, `Normal`, `Luxury`, and `Corporate` views, while the discounts view can toggle between amount mode and count mode directly from the chart interaction.
- Added a segmented `Recent Financial Transactions` section backed by the new unified ledger endpoint. The page now supports top-level categories for `Rides`, `Riders`, and `Drivers`, category-specific filters, and paginated table browsing without sending the user to separate finance subpages.
- Added lightweight custom selector menus for chart mode and ledger category with outside-click and `Escape` dismissal behavior so the new finance controls match the portal's existing interaction model without bringing in another UI dependency.

### Finance API client and type-surface overhaul

- Extended `src/types.ts` with `FinanceOverviewResponse`, typed finance metrics, trend points, breakdown slices, and the unified `AdminFinanceLedgerResponse` contract so the page can consume the expanded backend payloads without `any`-style fallback typing.
- Added `getFinanceOverview(...)`, `getPaymentProviders()`, and `getAdminFinanceLedger(...)` in `src/api.ts` to represent the new finance API shape directly in the admin client.
- Kept the older `getFinanceSummary(...)` surface intact for compatibility where needed, but moved the new finances page itself to the dedicated overview and ledger endpoints.

### Mobile money settings relocation

- Moved mobile money provider activation controls out of the finances page and into a new `Mobile Money Settings` tab on `src/pages/system-configs-page.tsx`.
- The new tab loads provider inventory from `getPaymentProviders()` and uses `setPaymentProviderActive(...)` mutations with query invalidation so provider state updates refresh immediately inside the system-config context where they now belong.

### Route consolidation and dead-surface cleanup

- Consolidated `/finances` as the single finance destination in `src/app.tsx`, and changed `/finances/payments` plus `/finances/disbursements` to redirect back to `/finances` instead of rendering separate page implementations.
- Removed the now-dormant `src/pages/payments-history-page.tsx` and `src/pages/disbursements-page.tsx` files after confirming they were no longer imported by the route tree.
- Removed the unused admin payment/disbursement client helpers and response types from `src/api.ts` and `src/types.ts` so the admin repo no longer carries dead finance-specific page infrastructure that the new unified ledger has replaced.

### Finance window and chart correctness

- Fixed the finance window label so it displays the actual user-selected inclusive date range instead of echoing the exclusive `toUtc` query boundary.
- Fixed the finance trend rendering path so the chart no longer shows an extra zero-value day when the end date is passed to the backend as the start of the next UTC day.

### Verification

- Admin portal production build verified successfully with `npm run build` on April 16, 2026.
- Cleanup of the legacy finance pages, API helpers, and type definitions completed without leaving unresolved imports or diagnostics in the touched finance files.
- The build still reports the existing Vite chunk-size warning for the main bundle, but no new TypeScript or build regressions were introduced by the finance consolidation work.

---

## [0.9.0.8] - 2026-04-16

### Changes to Cached Files after Naming Overhaul

- After the aggressive renaming of files to kebab-case and the introduction of the icons-barrel file, all cached files in the admin portal that reference component imports or icon imports needed to be updated to reflect the new file paths and naming conventions. This included updating import statements across all components, pages, and icons to ensure they point to the correct kebab-case filenames and utilize the new icons-barrel for icon imports. The cache was cleared and rebuilt to ensure all references were correctly updated and there are no broken imports due to the renaming changes.

---

## [0.9.0.7] - 2026-04-16

### Overhaul of the Admin Dashboard UI and Theming

- Overhauled file naming aggressively to kebab-case for all components, pages, and icons to improve consistency and readability across the codebase.
- Introduced a icons-barrel file to centralize and simplify imports of Material-UI (MUI) icon components, reducing import path complexity and improving maintainability.

---

## [0.9.0.6] - 2026-04-16

### Secure Admin Sign-In and Session Recovery

- Added dedicated storage helpers for `admin_token`, `admin_refresh_token`, expiry, and cached admin user so the portal now persists a full authenticated session instead of only a bearer token.
- Admin password login and OTP challenge completion now submit browser-derived `deviceInfo`, allowing backend session records and audit logs to capture browser, platform, and OS metadata consistently with the mobile clients.
- Axios interceptors now implement a single refresh-in-flight path: authenticated `401` responses call `/auth/refresh`, replay the failed request once on success, and clear state plus emit `admin-auth-expired` on failure.
- `AuthContext` bootstrap now validates stored admin state, refreshes near-expired sessions on load, revalidates live admin user data with `/admin/me`, and synchronizes logout or expiry across browser tabs.

### Pending Approvals and Corporate Rides Review

- Expanded the pending approvals surface from two tabs to three by adding a dedicated `Corporate Rides` queue beside driver registrations and compliance documents.
- Introduced corporate-request API types and client helpers so the portal can list pending post-registration corporate-driver requests and submit admin approve or reject decisions with optional rejection reasons.
- Corporate review cards now show driver linkage, contact details, submitted timestamp, license number, current corporate-flag state, and any driver note while keeping quick access to the full driver profile.
- Added inline corporate rejection forms and real-time queue refresh via SignalR events `CorporateDriverRequestSubmitted` and `CorporateDriverRequestReviewed`, with query invalidation for corporate requests, driver detail, and admin stats.

### Verification

- Production build verified successfully with `npm run build` on April 16, 2026.

### Future

- Dashboard layout and data views still need major work in the Finances and Dashboard tabs.

---

## [0.9.0.5] - 2026-04-16

### Secure Admin Sign-In and Session Recovery

- Added dedicated storage helpers for `admin_token`, `admin_refresh_token`, expiry, and cached admin user so the portal now persists a full authenticated session instead of only a bearer token.
- Admin password login and OTP challenge completion now submit browser-derived `deviceInfo`, allowing backend session records and audit logs to capture browser, platform, and OS metadata consistently with the mobile clients.
- Axios interceptors now implement a single refresh-in-flight path: authenticated `401` responses call `/auth/refresh`, replay the failed request once on success, and clear state plus emit `admin-auth-expired` on failure.
- `AuthContext` bootstrap now validates stored admin state, refreshes near-expired sessions on load, revalidates live admin user data with `/admin/me`, and synchronizes logout or expiry across browser tabs.

### Pending Approvals and Corporate Rides Review

- Expanded the pending approvals surface from two tabs to three by adding a dedicated `Corporate Rides` queue beside driver registrations and compliance documents.
- Introduced corporate-request API types and client helpers so the portal can list pending post-registration corporate-driver requests and submit admin approve or reject decisions with optional rejection reasons.
- Corporate review cards now show driver linkage, contact details, submitted timestamp, license number, current corporate-flag state, and any driver note while keeping quick access to the full driver profile.
- Added inline corporate rejection forms and real-time queue refresh via SignalR events `CorporateDriverRequestSubmitted` and `CorporateDriverRequestReviewed`, with query invalidation for corporate requests, driver detail, and admin stats.

### Verification

- Production build verified successfully with `npm run build` on April 16, 2026.

### Future

- Dashboard layout and data views still need major work in the Finances and Dashboard tabs.

---

## [0.9.0.4] - 2026-04-15

### Secure admin sign-in

- Tweaked sign-page layouts again

### Verification

- Production build verified successfully with `npm run build` on April 15, 2026.

### Future

- Dashboard layout (dat views) need major work in the Finaces and Dashboard tabs

---

## [0.9.0.3] - 2026-04-15

### Secure admin sign-in

- Tweaked the 6-digit otp pin field to not overflow laterally
- Tweked Sign-In button styling

### Verification

- Production build verified successfully with `npm run build` on April 15, 2026.

### Future

- Dashboard layout (dat views) need major work in the Finaces and Dashboard tabs

---

## [0.9.0.2] - 2026-04-15

### Dashboard polish

- Replaced the old square-corner admin look with a shared ~20px rounded system across cards, panels, filters, buttons, inputs, alerts, modals, and table shells.
- Refreshed the admin shell with rounded sidebar/navigation surfaces, softer panel layering, and a cleaner desktop dashboard frame.
- Updated the login experience to match the new visual language with rounded feature tiles, a refined sign-in card, and stronger glass/overlay treatment.

### Styling foundation

- Removed the global square-corner override from the admin stylesheet and introduced shared surface helpers, radius tokens, and spinner rounding.
- Normalized common rounded Tailwind utilities so existing rounded controls now resolve to the new admin radius consistently.
- Updated dashboard chart tooltip styling and rounded data bars to better match the new UI system.

### Cleanup and reuse

- Consolidated repeated money/date/status formatting logic into shared helpers in `src/utils/formatters.ts`.
- Reconciled duplicated formatter logic across dashboard, finance, promotions, corporate, fleets, and vehicle approval flows.

### Secure admin sign-in

- Converted admin email/password sign-in into a two-step flow that keeps the user on the same page until OTP verification succeeds.
- Added a 6-digit OTP entry interface with a 5-minute expiry window, a 60-second resend cooldown, and a recovery path to restart with another email.
- Updated the admin auth client and context to use the backend login challenge contract so tokens are only persisted after successful OTP verification.

### Verification

- Production build verified successfully with `npm run build` on April 15, 2026.

### Future

- Dashboard layout (dat views) need major work in the Finaces and Dashboard tabs

---

## [0.9.0.1] - 2026-04-08

### Fixes

- Mostly security fixes due to vite vulnerabilities (simple-git, react, axios)
- Updated vite and all other subpackages to latest versions, and fixed all resulting type errors and breaking changes (e.g. react-refresh plugin is now built-in to vite, so removed the old one)
- Updated all other dependencies to latest versions, and fixed all resulting type errors and breaking changes
- Regressed version numbering, will start with 0.6.4.2 and develop frm there, the driver-admin is far behind the other apps

## Corresponding Versions

- Driver App: v1.0.11 (in development, not released yet, latest dev is v1.0.10.14)
- Rider App: v1.0.13 (in development, not released yet, latest dev is v1.0.12.10)
- Ecoride API + Backend: v0.9.8-alpha (released April 4, 2026)

---

## [0.9.0-alpha] - 2026-02-15

### Multi-Role System Support

- Backend now supports multi-role system — admin users can also hold rider/driver roles simultaneously.
- JWT tokens include multiple role claims, enabling seamless role-based authorization across the admin portal.
- API responses now include a `roles` array in the user object with role details (`role`, `adminRole`, `roleOrder`, `grantedAt`).
- Future: admin portal will be able to grant/revoke roles for users.

---

## [0.8.5-alpha] - 2026-01-31

### Changes and Additions

- *Role-Based Navigation (Admin Tiers)*
  - Added role-aware sidebar navigation for the following `adminRole` values:
    - `super_admin`, `admin` (full admin navigation)
    - `corporate_admin` (company-scoped navigation)
    - `fleet_manager` (fleet-scoped navigation)
  - Updated navigation behavior:
    - Ensures "View Drivers" remains active for nested `/drivers/*` routes (excluding `/drivers/new`).
    - Supports nav badges (e.g. pending approvals) where applicable.

- *Corporate Admin UX*
  - Added corporate admin dashboard and company ride history views.
  - Integrated corporate admin routing and role-based dashboard selection.

- *Fleet Manager UX*
  - Added fleet manager dashboard view (fleet stats, vehicle request counts, and recent rides).
  - Integrated fleet manager routing and role-based dashboard selection.

- *Grant Admin Improvements*
  - Updated the "Grant Admin" flow to support scoped roles:
    - `corporate_admin` now prompts for `companyId`.
    - `fleet_manager` now prompts for `fleetId`.

- *API Client and Types*
  - Added API client methods and TypeScript types to support new dashboards and admin scopes.

### Fixes

- *TypeScript typing hardening*
  - Added a consistent nav-item type to prevent TS build errors when mixing nav item shapes.

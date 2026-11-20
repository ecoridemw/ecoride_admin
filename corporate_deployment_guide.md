# Ecoride Corporate Portal and Deployment Guide

## Contents

- [Ecoride Corporate Portal and Deployment Guide](#ecoride-corporate-portal-and-deployment-guide)
  - [Contents](#contents)
  - [Purpose](#purpose)
  - [Recommended deployment topology](#recommended-deployment-topology)
  - [Environment contract](#environment-contract)
    - [Required corporate variables](#required-corporate-variables)
    - [Implemented portal-scope utility](#implemented-portal-scope-utility)
    - [Environment variables are not authorization](#environment-variables-are-not-authorization)
  - [Route and role scoping](#route-and-role-scoping)
  - [Corporate feature roadmap](#corporate-feature-roadmap)
    - [Tier 1: policies and cost control](#tier-1-policies-and-cost-control)
    - [Tier 2: rider and workforce experience](#tier-2-rider-and-workforce-experience)
    - [Tier 3: driver, dispatch, and safety](#tier-3-driver-dispatch-and-safety)
    - [Tier 4: finance and enterprise integration](#tier-4-finance-and-enterprise-integration)
  - [Cross-application transplant map](#cross-application-transplant-map)
  - [Suggested shared API/data contracts](#suggested-shared-apidata-contracts)
  - [Keeping `main` and `corporate` maintainable](#keeping-main-and-corporate-maintainable)
  - [Vercel setup procedure](#vercel-setup-procedure)
    - [1. Create the corporate branch](#1-create-the-corporate-branch)
    - [2. Import the repository a second time](#2-import-the-repository-a-second-time)
    - [3. Add corporate environment variables](#3-add-corporate-environment-variables)
    - [4. Assign the domain](#4-assign-the-domain)
    - [5. Configure API origins](#5-configure-api-origins)
    - [6. Protect previews](#6-protect-previews)
  - [Local development](#local-development)
  - [Tests required before launch](#tests-required-before-launch)
    - [Portal scope](#portal-scope)
    - [Tenant isolation](#tenant-isolation)
    - [Corporate ride lifecycle](#corporate-ride-lifecycle)
    - [Deployment](#deployment)
  - [Implemented release scope and next application work](#implemented-release-scope-and-next-application-work)
  - [Recommended implementation order](#recommended-implementation-order)

---

## Purpose

This guide describes how to turn the existing corporate-admin functionality into a dedicated portal at:

```text
https://corporate.ecoridemw.com
```

The recommended result is not a separate rewrite. It is a corporate-scoped build of `ecoride_admin`, backed by the same shared API contracts and reusable components, with corporate policy and identity carried into `ecoride_rider` and `ecoride_driver`.

The repository now contains the main corporate foundation:

- Corporate dashboard and reporting periods.
- Company ride history and exports.
- Departmental spending.
- Employee management, manual upsert, CSV/XLSX imports, templates, and import history.
- Drivers who served a company.
- Corporate ride SignalR invalidation.
- Corporate-admin role and company-scoped API routes.
- Corporate messaging and responsive reporting primitives.
- Fail-closed portal/hostname guards and portal-specific browser sessions.
- Travel policies, cost centres, budgets, approvals, billing, accounting export,
  sustainability estimates, and anomaly-review surfaces.

The first deployment should package and secure these features. New features can then be introduced incrementally.

## Recommended deployment topology

Use two Vercel projects connected to the same GitHub repository.

| Vercel project | Production branch | Domain | Portal scope |
| --- | --- | --- | --- |
| `ecoride-admin` | `main` | Existing operations-admin domain | `operations` |
| `ecoride-corporate` | `corporate` | `corporate.ecoridemw.com` | `corporate` |

This is clearer than assigning a permanent corporate domain to an ordinary preview deployment. A Vercel project has a configurable production branch, so the second project can use `corporate` even when the repository's default branch is `main`. Vercel documents this under [non-default production branches](https://vercel.com/kb/guide/can-i-use-a-non-default-branch-for-production) and [Git deployments](https://vercel.com/docs/git).

Keep the current SPA rewrite in `vercel.json`; it is required for direct navigation to React Router routes.

## Environment contract

### Required corporate variables

Use this variable as the authoritative build scope:

```dotenv
VITE_PORTAL_SCOPE=corporate
```

Use this variable as the expected runtime hostname:

```dotenv
VITE_CORPORATE_PORTAL_HOST=corporate.ecoridemw.com
```

The corporate Vercel project should contain:

```dotenv
VITE_PORTAL_SCOPE=corporate
VITE_CORPORATE_PORTAL_HOST=corporate.ecoridemw.com
VITE_API_URL=https://api.ecoridemw.com
VITE_HUB_URL=https://api.ecoridemw.com
```

The operations-admin project should contain:

```dotenv
VITE_PORTAL_SCOPE=operations
VITE_API_URL=https://api.ecoridemw.com
VITE_HUB_URL=https://api.ecoridemw.com
```

`VITE_PORTAL_SCOPE` controls which routes and navigation are built or exposed. `VITE_CORPORATE_PORTAL_HOST` prevents an accidentally misassigned corporate build from presenting itself on another hostname.

These are public Vite build variables, not secrets. Never put database credentials, signing keys, service-account material, or privileged API tokens in a `VITE_*` variable. Vite embeds them into browser assets.

Vercel supports environment variables per environment and branch-specific overrides for preview branches. See [Vercel environment variables](https://vercel.com/docs/environment-variables) and [managing variables across environments](https://vercel.com/docs/environment-variables/manage-across-environments).

### Implemented portal-scope utility

`src/config/portal-scope.ts` is the single source consumed by routing, navigation,
authentication, and storage namespacing:

```ts
export type PortalScope = 'operations' | 'corporate';

const configuredScope = import.meta.env.VITE_PORTAL_SCOPE?.trim().toLowerCase();

export const portalScope: PortalScope =
  configuredScope === 'corporate' ? 'corporate' : 'operations';

export const isCorporatePortal = portalScope === 'corporate';

export function isExpectedCorporateHost(hostname = window.location.hostname): boolean {
  if (!isCorporatePortal) return false;

  const expectedHost = import.meta.env.VITE_CORPORATE_PORTAL_HOST
    ?.trim()
    .toLowerCase();

  if (import.meta.env.DEV && hostname === 'localhost') return true;
  return Boolean(expectedHost) && hostname.toLowerCase() === expectedHost;
}
```

Add the variables to `src/vite-env.d.ts` when implementing them:

```ts
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_HUB_URL?: string;
  readonly VITE_HUB_API_URL?: string;
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
  readonly VITE_PORTAL_SCOPE?: 'operations' | 'corporate';
  readonly VITE_CORPORATE_PORTAL_HOST?: string;
}
```

Fail closed in the corporate build. If `VITE_PORTAL_SCOPE=corporate` but the hostname does not match, render a deployment-configuration error instead of falling back to operations-admin routes.

### Environment variables are not authorization

Hostname and build-scope checks only control browser presentation. They do not secure company data.

The API must enforce all of the following independently:

- The access token has an allowed admin account context.
- A corporate portal user has the `corporate_admin` role.
- The token contains an authoritative `companyId` or tenant claim.
- Every corporate query is filtered by that server-side company ID.
- Client-supplied `companyId` values cannot broaden access.
- Exports, SignalR groups, messages, file imports, and download URLs use the same tenant rule.
- Cross-company access attempts return `403`, are audited, and do not reveal whether another company's entity exists.

The safest endpoint shape for corporate admins is the existing `/corporate/admin/...` pattern, where the API obtains the company from the authenticated principal. Avoid endpoints where a corporate admin can select an arbitrary company ID.

## Route and role scoping

The current sidebar hides most operations links for `corporate_admin`, but routes in `src/app.tsx` are still registered globally. A user can therefore attempt direct navigation even when a link is hidden.

Introduce explicit guards:

- `CorporatePortalRoute`: requires corporate build, expected hostname, `corporate_admin`, and a company claim.
- `OperationsPortalRoute`: requires operations build and an operations role.
- `SharedAdminRoute`: account settings, logout, and carefully scoped messaging.

Recommended corporate route catalogue:

```text
/
/company-rides
/company-spending
/company-employees
/company-drivers
/company-policies
/company-budgets
/company-approvals
/company-billing
/company-safety
/messages
/account
```

In the corporate build, unknown or operations-only routes should redirect to `/`, not render a hidden operations page. In the operations build, `/corporate` may remain available to platform admins for company provisioning and oversight.

Also validate portal compatibility after login:

- Corporate portal: accept `corporate_admin` for the user's company.
- Operations portal: accept `admin`, `super_admin`, and permitted operational roles.
- A valid token for the wrong portal should receive a clear message and be signed out from that portal session.

Use different local-storage prefixes for the two portals, such as `ecoride_admin_*` and `ecoride_corporate_*`, so sessions do not overwrite each other when a staff member uses both domains.

## Corporate feature roadmap

### Tier 1: policies and cost control

1. **Travel policy engine**
   - Allowed ride types, pickup zones, destinations, days, and time windows.
   - Maximum fare, distance, and surge limits.
   - Airport, intercity, after-hours, and weekend rules.
   - Policy exceptions with approval and reason capture.

2. **Departments, cost centres, and project codes**
   - Require a cost centre or project before requesting a corporate ride.
   - Department owners and monthly budgets.
   - Split reporting by department, project, branch, or client engagement.

3. **Approval workflows**
   - Pre-trip approval above a threshold.
   - Manager approval for after-hours or out-of-zone travel.
   - Delegated approvers and out-of-office replacements.
   - Expiring approval requests and escalation reminders.

4. **Budgets and controls**
   - Company, department, employee, and project budgets.
   - Soft warnings versus hard stops.
   - Threshold notifications at 50%, 75%, 90%, and 100%.
   - Forecasted month-end spend based on current usage.

### Tier 2: rider and workforce experience

1. **Corporate rider profile and entitlement card**
   - Company, department, employee number, policy, and remaining allowance.
   - Personal/corporate payment toggle when both are allowed.
   - Clear explanation when a ride is outside policy.

2. **Ride purpose and receipt workflow**
   - Required business purpose, project, and optional notes.
   - Receipt/tax document attached automatically after completion.
   - Missing-purpose reminders and manager review queue.

3. **Guest and visitor rides**
   - Book a ride for a visitor without requiring a permanent employee account.
   - Time-limited SMS link, pickup instructions, host contact, and spend cap.

4. **Scheduled commute and shift transport**
   - Repeating staff pickup schedules.
   - Shift manifests and grouped pickup windows.
   - Admin cancellation cutoffs and no-show reporting.

5. **Employee lifecycle automation**
   - Invitations restricted to approved company email domains.
   - Start/end dates and automatic access revocation.
   - Bulk suspension and department transfer.
   - Later: SSO/SCIM for larger clients.

### Tier 3: driver, dispatch, and safety

 1. **Preferred corporate driver pool**
    - Company-approved drivers or fleets.
    - Driver compliance requirements and document-expiry alerts.
    - Priority matching without preventing fallback when supply is low.

 2. **Corporate dispatch card for drivers**
    - Corporate badge, company display name, pickup contact rules, and payment guarantee.
    - Show only the minimum rider/company information needed for the trip.
    - Display special access, gate, parking, or reception instructions.

 3. **Shift/manifest workflow for drivers**
    - Ordered employee stops.
    - Attendance/no-show confirmation.
    - Manifest changes pushed in real time.
    - Route progress visible to authorised company dispatchers.

 4. **Duty-of-care centre**
    - Live map of active company rides.
    - Overdue arrival and unusual-stop alerts.
    - Driver/rider contact escalation with audit history.
    - Company safety contacts and incident workflow.

### Tier 4: finance and enterprise integration

 1. **Credit account and invoices**
    - Credit limit, available balance, billing cycle, and payment terms.
    - Monthly statements, invoice status, adjustments, and credit notes.
    - Reconciliation against completed/cancelled rides.

 2. **Accounting exports and webhooks**
    - CSV/XLSX exports by cost centre and project.
    - Webhooks for ride completion, invoice issuance, and employee changes.
    - Later integrations with common accounting/ERP tools.

 3. **Sustainability reporting**
    - Distance, estimated emissions, vehicle category, and avoided-emission methodology.
    - Monthly company and department reports with clearly documented assumptions.

 4. **Anomaly and misuse review**
    - Repeated out-of-policy attempts.
    - Unusual destinations, duplicate bookings, high cancellation/no-show rates, and spend spikes.
    - Human review queue rather than automatic fraud accusations.

## Cross-application transplant map

| Capability | `ecoride_admin` corporate portal | `ecoride_rider` | `ecoride_driver` |
| --- | --- | --- | --- |
| Corporate identity | Manage employee and entitlement | Show company/department and payment toggle | Show corporate trip badge only |
| Travel policy | Configure rules and exceptions | Validate before confirmation; explain rejection | Receive only dispatch-relevant constraints |
| Cost centre/project | Configure and report | Select/enter before requesting | No financial details required |
| Approval | Manager queue and audit trail | Request approval and show pending state | Offer ride only after approval |
| Budget | Dashboard and threshold alerts | Show allowance where appropriate | Do not expose company budget |
| Guest ride | Host creates and monitors | Guest receives limited trip view | Driver sees guest pickup/contact rules |
| Scheduled shifts | Create manifests | Employee confirms seat/pickup | Driver follows ordered manifest |
| Preferred drivers | Configure pool and compliance | Show normal matching status | Driver receives eligible corporate offers |
| Safety | Live duty-of-care view | SOS and company safety contact | SOS, incident, and dispatcher contact |
| Billing | Invoices and reconciliation | Corporate payment receipt | Guaranteed corporate payment indicator |
| Sustainability | Company reports | Optional trip impact summary | No extra workflow required |

Keep shared rules server-authoritative. The mobile apps should render policy decisions returned by the API rather than independently recreating corporate eligibility logic.

## Suggested shared API/data contracts

Prefer stable shared entities over app-specific booleans:

- `Company`
- `CompanyMembership`
- `CorporateTravelPolicy`
- `CorporateEntitlement`
- `Department`
- `CostCentre`
- `ProjectCode`
- `CorporateBudget`
- `CorporateApprovalRequest`
- `CorporateRidePurpose`
- `CorporateRidePolicySnapshot`
- `CorporateInvoice`
- `CorporateGuestTrip`
- `CorporateShiftManifest`
- `CorporateAuditEvent`

Persist a policy snapshot on the ride when it is requested. If company policy changes later, completed rides must retain the rule, approval, cost-centre, and billing context that applied at booking time.

Every tenant-owned record should have an indexed `companyId`. Composite indexes should match actual company-scoped queries, for example `(companyId, createdAt)`, `(companyId, departmentId, createdAt)`, and `(companyId, status)`.

## Keeping `main` and `corporate` maintainable

The least painful strategy is to keep almost all shared and corporate modules on `main`, protected by portal scope and authorization, while the `corporate` branch remains a thin deployment branch. This avoids maintaining two implementations of API clients, layouts, types, and design primitives.

Suggested source boundaries:

```text
src/config/portal-scope.ts
src/routes/operations-routes.tsx
src/routes/corporate-routes.tsx
src/modules/corporate/
src/modules/operations/
src/components/                 # genuinely shared UI
src/api/                        # shared transport plus scoped clients
```

Rules for reducing merge conflicts:

- Put corporate-only pages under one module rather than mixing them into large operations pages.
- Keep route catalogues separate and compose them in `app.tsx`.
- Keep one shared type definition for each API response.
- Do not copy `api.ts`, auth context, or layout into a corporate variant.
- Merge `main` into `corporate` through a PR after every shared release.
- Make corporate changes on feature branches based on `main` when they are useful to all portals.
- Reserve corporate-only commits for portal composition, branding, and truly company-only UI.
- Never use branch separation as the tenant-security boundary.

Example setup:

```bash
git switch main
git pull --ff-only origin main
git switch -c corporate
git push -u origin corporate
```

For normal shared development:

```text
feature branch -> PR into main -> validation -> PR from main into corporate
```

For a corporate-only feature:

```text
corporate feature branch -> PR into corporate
```

If the underlying API types or shared primitives are also needed on `main`, split those into a shared PR first instead of cherry-picking a mixed commit later. The existing `.commits/manage-repo.ps1` already accepts a `-Branch` argument, so release pushes can explicitly target `main` or `corporate`.

## Vercel setup procedure

### 1. Create the corporate branch

Create and push the long-lived `corporate` branch after the portal-scope guards exist.

### 2. Import the repository a second time

Create a new Vercel project named `ecoride-corporate` from the same GitHub repository. Configure:

- Framework preset: Vite.
- Build command: `npm run build`.
- Output directory: `dist`.
- Install command: `npm ci`.
- Production branch: `corporate`.

Vercel creates deployments for connected Git branches and allows a non-default production branch. Its [deployment overview](https://vercel.com/docs/deployments/overview) also documents redeploy, rollback, domain assignment, and promotion controls.

### 3. Add corporate environment variables

Add the corporate values in the Vercel project's Production environment. Add equivalent preview values only where corporate preview deployments are intended.

For a branch-specific preview variable, the current Vercel CLI form is:

```bash
vercel env add VITE_PORTAL_SCOPE preview corporate
vercel env add VITE_CORPORATE_PORTAL_HOST preview corporate
```

Do not pipe secrets through shell history. These particular values are public build configuration, but secret API material should not be present in a browser project at all.

### 4. Assign the domain

Add `corporate.ecoridemw.com` to the `ecoride-corporate` Vercel project. Configure the DNS record exactly as Vercel instructs for the domain. Confirm that the domain is assigned only to the corporate project and resolves to its production deployment.

### 5. Configure API origins

Allow `https://corporate.ecoridemw.com` in API CORS and SignalR origin configuration. Do not use a wildcard origin with credentialed requests.

If cookies are introduced later, review cookie `Domain`, `SameSite`, `Secure`, and CSRF behaviour. The current bearer-token pattern should still use strict origin configuration and careful browser storage handling.

### 6. Protect previews

Corporate preview deployments may expose realistic company UI. Enable appropriate Vercel deployment protection and use test tenants/test data for previews. Do not point arbitrary feature previews at unrestricted production corporate data.

## Local development

Create an ignored `.env.local` configuration:

```dotenv
VITE_PORTAL_SCOPE=corporate
VITE_CORPORATE_PORTAL_HOST=corporate.ecoridemw.com
VITE_API_URL=https://api.ecoridemw.com
VITE_HUB_URL=https://api.ecoridemw.com
```

The proposed host utility permits `localhost` only when `import.meta.env.DEV` is true.

Run:

```bash
npm ci
npm run dev
```

Validate the production bundle:

```bash
npm run lint
npm run build
npm run preview
```

## Tests required before launch

### Portal scope

- Corporate build on the expected host renders only corporate/shared routes.
- Corporate build on an unexpected host fails closed.
- Operations build does not expose corporate-admin-only navigation accidentally.
- Direct navigation cannot bypass route guards.
- Corporate and operations sessions use independent storage keys.

### Tenant isolation

- Corporate admin A cannot read, export, update, message, or subscribe to company B.
- Manipulating query parameters or request bodies cannot change the effective company.
- SignalR events are delivered only to the authenticated company group.
- Import history and generated downloads are tenant-scoped.
- Platform admins retain only their explicitly authorised cross-company capabilities.

### Corporate ride lifecycle

- Rider eligibility and policy are evaluated before dispatch.
- Approval-required rides do not reach drivers prematurely.
- The driver sees the correct corporate payment guarantee and pickup instructions.
- Cancellation, no-show, fare adjustment, and completion update budgets and reports once.
- Duplicate SignalR/FCM events do not create duplicate approvals, rides, or ledger entries.

### Deployment

- `main` deploys only the operations project production environment.
- `corporate` deploys the corporate project production environment.
- Preview branch variables do not leak into production.
- DNS, TLS, SPA deep links, API calls, and SignalR reconnection work on the custom domain.
- Rollback to the prior corporate deployment is rehearsed.

## Implemented release scope and next application work

Admin release `0.9.8.0` and API release `0.97.3-alpha` implement steps 1–4 and 7
below, including the tenant-derived `/corporate/admin/...` endpoints and API
migration `122_CorporateEnterpriseControls.sql`.

Migration `123_CorporateWorkforceAndPreferredDrivers.sql` and the corresponding
portal/mobile/API changes now add the Tier 2/3 workforce foundation:

- Rider entitlement and policy presentation, business-purpose capture, protected
  completion receipts, and missing-purpose review.
- Expiring SMS guest links with hashed server-side tokens, pickup/host instructions,
  and spend caps.
- Company shift manifests with pickup windows, cutoffs, driver assignment,
  ordered stops, and driver attendance/no-show updates.
- Employment-period enforcement, approved email domains, allowances, suspension,
  department transfer, and bulk lifecycle actions.
- Server-synced rider favourites and company driver pools with live availability,
  privacy-preserving distance, compliance gating, and soft-priority dispatch fallback.
- Corporate dispatch context, guaranteed-payment presentation, live duty-of-care
  data, overdue detection, and audited incident creation.

The corporate portal exposes these under **Workforce & Safety**. The rider
Corporate Activity page is the employee-facing hub, and approved drivers receive
corporate offer context plus assigned shift manifests in the driver app.

## Recommended implementation order

1. [Done] Add typed portal environment variables and the portal-scope utility.
2. [Done] Split corporate, operations, and shared route guards.
3. [Done] Enforce portal-compatible login and separate session-storage prefixes.
4. [Done] Enforce server-derived company scoping and denied-access auditing on the new enterprise endpoints.
5. Create the `corporate` branch and second Vercel project.
6. Deploy the existing dashboard, rides, spending, employees, drivers, and messages as the first corporate release.
7. [Done] Add travel policies, cost centres, budgets, approvals, billing/reporting, and human anomaly review.
8. [Done] Transplant corporate identity, booking-purpose, preferred-driver, and dispatch presentation into rider and driver apps.
9. [Done] Add the guest-link, scheduled transport, receipt, lifecycle, and duty-of-care service foundations.
10. Add production SSO/SCIM, recurring-manifest materialisation, accounting integrations, and configurable unusual-stop geofences in later releases.

This sequence produces a useful dedicated portal early while keeping authorization and tenant isolation ahead of new surface area.

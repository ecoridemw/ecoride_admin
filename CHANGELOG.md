# Ecoride Driver Admin Portal Changelog

All notable changes to the **driver-admin** portal will be documented in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## Contents

- [Ecoride Driver Admin Portal Changelog](#ecoride-driver-admin-portal-changelog)
  - [Contents](#contents)
  - [\[0.9.0.1\] - 2026-04-08](#0901---2026-04-08)
    - [Fixes](#fixes)
  - [Corresponding Versions](#corresponding-versions)
  - [\[0.9.0-alpha\] - 2026-02-15](#090-alpha---2026-02-15)
    - [Multi-Role System Support](#multi-role-system-support)
  - [\[0.8.5-alpha\] - 2026-01-31](#085-alpha---2026-01-31)
    - [Changes and Additions](#changes-and-additions)
    - [Fixes](#fixes-1)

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

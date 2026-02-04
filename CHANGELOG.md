# Ecoride Driver Admin Portal Changelog

All notable changes to the **driver-admin** portal will be documented in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/).

## Contents

- [Ecoride Driver Admin Portal Changelog](#ecoride-driver-admin-portal-changelog)
  - [Contents](#contents)
  - [\[0.8.5-alpha\] - 2026-01-31](#085-alpha---2026-01-31)
    - [Changes and Additions](#changes-and-additions)
    - [Fixes](#fixes)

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

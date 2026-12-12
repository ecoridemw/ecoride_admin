# Ecoride Admin Portal README

[![Version](https://img.shields.io/badge/version-1.05.031-blue)](.commits/1.05.031.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-blue)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19.3-blue)](https://reactjs.org/)
[![Vite](https://img.shields.io/badge/Vite-8.3-blue)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-3.3-blue)](https://tailwindcss.com/)
[![React Router](https://img.shields.io/badge/React%20Router-7.18-blue)](https://reactrouter.com/)
[![TanStack React Query](https://img.shields.io/badge/TanStack%20React%20Query-5.103-blue)](https://tanstack.com/query/v4)
[![Axios](https://img.shields.io/badge/Axios-1.4-blue)](https://axios-http.com/)
<!-- [![Google Sign-In](https://img.shields.io/badge/Google%20Sign--In-OAuth%202.0-red)](https://developers.google.com/identity)
[![Microsoft Identity](https://img.shields.io/badge/Microsoft-OIDC-blue)](https://learn.microsoft.com/en-us/entra/identity-platform/) -->

> **A React-based administration dashboard for managing drivers in the Ecoride platform.**

## Overview

This portal allows administrators to:

- View dashboard statistics (total drivers, active drivers, pending approvals)
- Register new drivers with user accounts and vehicles
- View and manage existing drivers
- Update driver information and status
- Add and manage vehicles for drivers
- Activate/deactivate drivers
- Overlay bounded five-minute driver snapshots on the hotspot heatmap and open selected-driver live tracking
- Manage rides and the entire ride pipeline
- Book rides for riders

## Contents

- [Ecoride Admin Portal README](#ecoride-admin-portal-readme)
  - [Overview](#overview)
  - [Contents](#contents)
  - [Tech Stack](#tech-stack)
  - [Getting Started](#getting-started)
    - [Prerequisites](#prerequisites)
    - [Development](#development)
    - [Production Build](#production-build)
  - [Docker](#docker)
  - [Default Admin Credentials](#default-admin-credentials)
  - [Project Structure](#project-structure)
  - [API Endpoints Used](#api-endpoints-used)
  - [Role-Based Access](#role-based-access)
  - [Version](#version)
  - [Rider favorite drivers](#rider-favorite-drivers)
  - [Admin credential management](#admin-credential-management)
  - [Marketing push advanced destinations (#345/#346)](#marketing-push-advanced-destinations-345346)

---

## Tech Stack

- **React 18** with TypeScript
- **Vite** for build tooling
- **TailwindCSS** for styling
- **React Router v6** for navigation
- **TanStack React Query** for data fetching/caching
- **Axios** for API requests

## Getting Started

### Prerequisites

- Node.js 18+
- The Ecoride API running on `http://localhost:5000`

### Development

```bash
# always remove first npm and isntall latest version even if they break the app, as the world is evolving quickly
npm install -D vite@latest typescript@latest
rm -rv "node_modules" "package-lock.json"
npm install
npm audit fix --force

# then run the dev server
npm run dev
# App runs at http://localhost:3000
```

```pwsh
# always remove first npm and isntall latest version even if they break the app, as the world is evolving quickly
npm install -D vite@latest
Remove-Item -Path "node_modules", "package-lock.json" -Force -Recurse
npm install
npm audit fix --force

# then run the dev server
npm run dev
# App runs at http://localhost:3000
```

The dev server runs on `http://localhost:3002`.

### Production Build

```bash
npm run build
```

Output is in the `dist/` folder.

## Docker

The portal is included in the main `docker-compose.yml`:

```bash
# From the project root
docker-compose up driver-admin
```

Or build and run standalone:

```bash
docker build -t ecoride-driver-admin .
docker run -p 3002:80 ecoride-driver-admin
```

## Default Admin Credentials

An admin user has been created for testing:

- **Email**: `admin@ecoride.co.za`
- **Password**: `Admin123!`

> **Note**: In production, change this password immediately after first login.

## Project Structure

```
src/
├── api.ts              # API client with axios
├── types.ts            # TypeScript interfaces
├── App.tsx             # Router configuration
├── context/
│   └── AuthContext.tsx # Authentication state
├── components/
│   └── Layout.tsx      # Sidebar navigation
└── pages/
    ├── LoginPage.tsx           # Admin login
    ├── DashboardPage.tsx       # Stats overview
    ├── DriversPage.tsx         # Driver listing
    ├── RegisterDriverPage.tsx  # Multi-step driver registration
    └── DriverDetailPage.tsx    # Driver detail/edit view
```

## API Endpoints Used

| Endpoint                                       | Method | Description                                |
| ---------------------------------------------- | ------ | ------------------------------------------ |
| `/api/auth/login`                              | POST   | Admin authentication                       |
| `/api/admin/stats`                             | GET    | Dashboard statistics                       |
| `/api/admin/drivers`                           | GET    | List drivers (paginated)                   |
| `/api/admin/drivers`                           | POST   | Register new driver                        |
| `/api/admin/drivers/{id}`                      | GET    | Get driver details                         |
| `/api/admin/drivers/{id}`                      | PUT    | Update driver                              |
| `/api/admin/drivers/{id}`                      | DELETE | Deactivate driver                          |
| `/api/admin/drivers/{id}/activate`             | POST   | Activate driver                            |
| `/api/admin/drivers/{id}/vehicles`             | POST   | Add vehicle                                |
| `/api/admin/drivers/{id}/vehicles/{vehicleId}` | DELETE | Remove vehicle                             |
| `/api/admin/drivers/map-locations`             | GET    | Load the bounded hotspot driver layer      |
| `/api/admin/drivers/{id}/tracking-snapshot`    | GET    | Bootstrap the selected-driver tracking hub |

## Role-Based Access

Only authorised portal roles can access admin API endpoints. Exact live-driver location and tracking routes are further restricted to `admin` and `super_admin`; corporate-admin access does not grant fleet-wide tracking. The server re-checks this boundary for both HTTP snapshots and selected-driver SignalR subscriptions.

## Version

Check the [Version documentation logs](./.commits/) for the latest updates and release notes per version. Current version is pinned at the [top](#ecoride-admin-portal-readme) of this doc.

## Rider favorite drivers

Riders' row actions include **See Favorite Drivers**. The drawer uses `AdminSidePanel`, matching the Allocation drawer, and the requested full-width red `MetricCard` variant. It shows active favorites, the six rider/driver metrics, and pending/declined requests. The `GET /api/admin/riders/{id}/favorite-drivers` endpoint retains the server's `AdminOnly` policy.

Companion API migration `209_FavoriteDriverConsent.sql` introduces the request/delivery tables and the three System Config feature flags. Deploy it and the API before the admin UI. Configuring phone hiding off also clears stored hiding preferences; enabling Favorites or consent is independent of that flag.

Run `node scripts/render-favorite-drivers.mjs` for the [offline state gallery](docs/ux-reviews/favorite-drivers/index.html). It renders production drawer/content with synthetic data, checks retry, Escape dismissal and viewport overflow, and captures loading, empty, error, active, offline, unrated, pending and declined states at desktop/mobile widths in light/dark. It does not contact the API or require credentials. The design detector's side-border advisory is deliberately retained: the user explicitly requested the existing MetricCard composition with a red variant.

## Admin credential management

The Super Admin user details panel has a **Credentials** menu for reset, resend, and direct password setting. Each action requires a fresh email verification code sent to the acting super admin. Reset emails the target a single-use setup link; resend rotates the temporary password and emails a new welcome message; set applies the password entered by the super admin and emails a notification without the password.

Deploy the companion API and `235_AdminCredentialManagement.sql` migration before this portal update. The API requires HTTPS `PublicUrls:AdminPortalBaseUrl` and `PublicUrls:CorporatePortalBaseUrl` origins for reset links. See the backend `docs/api/AdminReference.md` for request bodies and security behaviour.

The public `/login/reset-credentials` page retains its in-memory link token when an old stored session expires or has been revoked. Expiry still clears the stored credentials; protected pages continue to redirect to login. API `1.00.086-beta` fixes action routing, invalidates pending logins on credential changes and invalidates setup links after other password recovery flows.

For the mocked browser regression, run `npm run build`, start `npm run preview -- --host 127.0.0.1 --port 4309 --strictPort`, then run `node scripts/admin-credential-reset-regression.mjs`. Set `PUPPETEER_EXECUTABLE_PATH` if using an installed Chrome instead of Puppeteer's downloaded browser. The check only accepts a loopback `ECORIDE_QA_URL` and intercepts API calls; it tests revoked/expired/absent sessions, rejected links, a trailing-slash recovery URL, and protected-route expiry navigation.

## Marketing push advanced destinations (#345/#346)

`VITE_ADMIN_MESSAGES_ADVANCED_DESTINATIONS_ENABLED` is a build-time, default-off release gate covering **Rate app** push actions (rider and driver) and **driver URL / driver widget** push actions. When unset or not `'true'`, those actions are blocked in review and send while preserving saved draft intent and keeping legacy rider URL/widget, app routes, and SMS/email/push available.

1. **Before opting in (`VITE_ADMIN_MESSAGES_ADVANCED_DESTINATIONS_ENABLED=true`):** verify that **every** API replica serves the #345/#346 contract (`GET /api/admin/messages/routes` with boolean `driverWidgetEnabled`, `POST /api/admin/messages/rate-app/preview`, and `POST /api/admin/messages/campaigns`) and that **every** campaign dispatch worker processing the queue supports `rate_app`, `driverActionType`, `driverExternalUrl`, and `driverWidget`. Do not enable the portal gate from a single catalog probe during a rolling deployment.
2. **Mixed-version negative verification (gate disabled):** with `VITE_ADMIN_MESSAGES_ADVANCED_DESTINATIONS_ENABLED` unset/false against a mixed or upgraded API, confirm Rate app (rider/driver), driver URL, and driver widget remain blocked at review and send (even if a catalog response includes `driverWidgetEnabled`), saved drafts retain their selected destination without downgrading, and legacy rider URL/widget, routes, and SMS/email/push still send.
3. **Rollback order:** unset or set `VITE_ADMIN_MESSAGES_ADVANCED_DESTINATIONS_ENABLED=false` and redeploy the admin portal **before** rolling back any API replica or dispatch worker.

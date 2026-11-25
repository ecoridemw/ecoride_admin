# Admin chat research: auth, deployment, UI

Date: 2026-11-25. Read-only investigation. No source file was changed.
Paths: `admin/` = `ecoride_admin/`, `api/` = `ecoride/services/api/`.
Target design: admin-to-admin live chat, storage in Cloudflare D1 behind a Cloudflare Worker, plus browser Web Push.

## 1. Admin authentication

### Login flow (portal)

- Email + password to `POST /auth/login`; if `requiresTwoFactorVerification`, OTP step via `POST /auth/admin/verify-login-otp` and `/auth/admin/resend-login-otp`. `admin/src/context/auth-context.tsx:158-202`, `admin/src/api.ts:547-590`.
- After login the portal calls `GET /admin/me` and stores that user. `admin/src/context/auth-context.tsx:183-185`, `admin/src/api.ts:634`.
- `AuthResponse` = `accessToken`, `refreshToken`, `expiresAt`, `user`. `admin/src/types.ts:47-56`.

### Token type and storage

- Bearer JWT access token plus opaque refresh token (64 random bytes, base64). `api/Services/Auth/AuthService.cs:4291-4296`.
- All four values live in `localStorage`: `${storagePrefix}_token`, `_refresh_token`, `_expires_at`, `_user`. `admin/src/api.ts:179-182, 351-387`.
- `storagePrefix` is `ecoride_admin` (operations) or `ecoride_corporate`. `admin/src/config/portal-scope.ts:12-14`.
- Axios request interceptor adds `Authorization: Bearer`. On 401 it refreshes once through `POST /auth/refresh` and retries. `admin/src/api.ts:491-534, 389-423`.
- `getValidAdminAccessToken(forceRefresh)` is the shared "give me a fresh token" helper (refreshes when under 60 s left). SignalR already uses it. A Worker client should use it too. `admin/src/api.ts:425-452`.
- Session expiry is broadcast as the window event `admin-auth-expired`; other tabs sync through the `storage` event. `admin/src/context/auth-context.tsx:131-132`.

### JWT signing (API)

- Algorithm: **HS256** (`SecurityAlgorithms.HmacSha256`), symmetric key = UTF-8 bytes of `Jwt:Secret`. `api/Services/Auth/AuthService.cs:4201-4204`.
- Validation: issuer, audience, lifetime and signing key all checked, `ClockSkew = 0`. `api/Program.cs:814-834`.
- Config section `Jwt`: `Secret`, `Issuer`, `Audience`, `AccessTokenExpiryMinutes`, `RefreshTokenExpiryDays`, `SessionExpiryDays`, `AdminRefreshTokenExpiryDays`, `AdminSessionExpiryDays`. `api/appsettings.json:98-107`.
- Defaults in the repository: issuer `ecoride-api`, audience `ecoride-app`, access token 10080 minutes (7 days), admin refresh/session 7 days. `api/appsettings.json:100-106`, `api/.env.example:36-45`.
- Production source: env vars `JWT_SECRET`, `JWT_ISSUER`, `JWT_AUDIENCE` (`api/appsettings.Production.json:36-39`), mapped as `Jwt__Secret` etc. in `ecoride/docker-compose.yml:93-99` and `ecoride/render.yaml:24-29`.
- Access-token lifetime is one setting for all apps; there is no shorter admin access token. `api/Services/Auth/AuthService.cs:4307-4312`.
- **No JWKS endpoint.** The only `/.well-known/*` routes are app-link files. `api/Program.cs:2881, 2918`. No asymmetric key exists for first-party tokens.
- The same `Jwt:Secret` is also a fallback key for driver financial data protection. `api/Services/Payments/DriverFinancialDataProtector.cs:27-28`. Sharing this secret with a Worker widens the blast radius of a Worker leak.

### Claims in the access token

Source: `api/Services/Auth/AuthService.cs:4206-4279`.

| Claim (as written in code) | Value | Line |
| --- | --- | --- |
| `ClaimTypes.NameIdentifier` | user id (GUID) | 4208 |
| `ClaimTypes.Email` | email | 4209 |
| `ClaimTypes.Name` | `"{FirstName} {LastName}"` | 4210 |
| `phone` | phone | 4211 |
| `role` | primary role: `rider` / `driver` / `admin` | 4212 |
| `app_source`, `account_context` | app and context (`admin` for portal) | 4213-4214 |
| `auth_time` | unix seconds | 4215 |
| `jti` | new GUID | 4216 |
| `roles` (repeated) | active multi-role entries | 4220-4226 |
| `admin_role` (repeated) | admin tiers: `admin`, `super_admin`, `fleet_manager`, `corporate_admin` | 4236-4240 |
| `active_admin_role` | tier chosen for this session | 4242-4245 |
| `company_id` | corporate tenant | 4247-4250 |
| `ClaimTypes.Role` | `Admin` / `Driver` / `User` | 4254-4259 |

Not verified against a real token: `JwtSecurityTokenHandler` normally shortens `ClaimTypes.*` on write (`nameid`, `email`, `unique_name`, `role`), and no code here changes that mapping. The API reads the id as `NameIdentifier` or `sub` (`api/Program.cs:852-853`). Decode one real admin token before fixing the Worker's claim names. Expect `role` to be an array (`admin` and `Admin`).

No profile picture claim. Name in the token is fixed at issue time (up to 7 days stale).

### Can an external Worker verify the token without the API?

Signature: yes, technically. HS256 with the shared `Jwt:Secret`, plus `iss`/`aud`/`exp` checks, works in a Worker with Web Crypto.

Full validity: **no.** The API also requires every access token to match an active row in `Sessions` (SHA hash of the raw token, not expired, not past absolute expiry). `api/Program.cs:849-892`. A Worker that only checks the signature would keep accepting a logged-out, revoked or deactivated admin for up to 7 days.

Options, in order of fit with existing code:

1. **API mints a short-lived chat token** (recommended). Exact precedent: `POST /api/admin/routing/session` issues a 15-minute HS256 JWT with its own issuer/audience/key for the external routing service. `api/Controllers/Admin/RoutingPortalSessionController.cs:10-14`, `api/Services/Auth/RoutingPortalTokenService.cs:69-105`, env `ROUTING_JWT_*` at `api/.env.example:220-223`. A chat equivalent gives the Worker its own secret (not `Jwt:Secret`), a short expiry that bounds revocation lag, and claims the API controls (`sub`, name, `admin_role`, `token_use`). Needs one new API endpoint.
2. Worker introspects by calling `GET /api/admin/me` with the admin's token (cache a few minutes). No shared secret, no API change, honours session revocation. Costs one API round trip per cache miss; the WebSocket handshake depends on API uptime.
3. Share `Jwt:Secret` with the Worker. No API change, but no revocation and the main signing secret leaves the API. Not recommended.

## 2. Admin directory and permission model

### Endpoints that list admins

| Endpoint | Policy | Returns | Fit for a chat directory |
| --- | --- | --- | --- |
| `GET /api/admin/users` | `SuperAdminOnly` | Paged `AdminUserSummary`: id, email, phone, names, `profilePictureUrl`, `adminRole(s)`, `isActive`, fleet/company, `lastSessionAt`. Query: page, pageSize, search, adminRole, sort. | Rich, but **super admin only**; plain admins get 403. Also returns phone/email, more than a directory needs. |
| `GET /api/admin/approval-assignments/actors?kind=` | `AdminOnly` | `{ id, fullName, adminRole }` for admins eligible for one approval kind. | Callable by all admins, but filtered by approval eligibility (`IsEligible(kind, ...)`), so it is not a full directory. |
| `GET /api/admin/me` | `PortalAdmin` | Current admin profile. | Self only. |

Citations: `api/Controllers/Admin/AdminController.cs:24-27, 1329-1349`; `admin/src/api.ts:729-745`; `admin/src/types.ts:187-227`; `api/Controllers/Admin/PendingApprovalAssignmentsController.cs:15-28`; `api/Services/Admin/PendingApprovalAssignmentService.cs:53-56`; `admin/src/api.ts:6424-6428, 6447-6452`; `api/Controllers/Admin/AdminAccessController.cs:33`.

Gap: no endpoint gives every operations admin a list of other admins. Either add a small `AdminOnly` directory endpoint (id, name, role, picture) or have the Worker build its directory from the identities it sees in chat tokens. Display helpers exist: `getAdminRoleLabel`, `getScopeLabel` in `admin/src/utils/admin-user-display.ts:3-16`.

### API policies

`api/Program.cs:1996-2017`, names in `api/Security/AuthorizationConstants.cs:3-11`. All are `admin_role` claim checks.

- `AdminOnly` / `AdminTier`: `admin` or `super_admin`.
- `SuperAdminOnly`: `super_admin`.
- `CorporateAdminOnly`: `corporate_admin` plus `company_id`.
- `PortalAdmin`: `admin`, `super_admin` or `corporate_admin`.

### Portal access utilities and route guards

- Tiers: `admin`, `super_admin`, `fleet_manager`, `corporate_admin`. Helpers `getAdminRoles`, `getPrimaryAdminRole`, `hasAdminTier`, `hasAnyAdminTier`, `isAdminPortalUser`. `admin/src/utils/admin-access.ts:3-88`.
- Portal scope: build-time `VITE_PORTAL_SCOPE`; `isCorporatePortal`, `isPortalCompatibleUser` (operations = `admin`/`super_admin`; corporate = `corporate_admin` with `companyId`). `admin/src/config/portal-scope.ts:6-36`.
- Guards in `admin/src/app.tsx`: `CorporatePortalRoute` 158, `OperationsPortalRoute` 172, `AdminTierRoute` 184, `SuperAdminRoute` 197, `GrantAdminRoute` 209, `ProtectedRoute` 227 (also mounts `SignalRProvider`, line 248).
- A chat for operations admins should sit behind `OperationsPortalRoute` or `AdminTierRoute`. Decide explicitly whether `corporate_admin` (separate portal build and host) is in or out.

### Naming collision

`/messages` already exists: `AdminMessagesPage` (`admin/src/pages/services/admin-messages-page.tsx`, route `admin/src/app.tsx:431-432`), backed by `api/admin/messages` (system inbox, SMS campaigns, provider balance; `api/Controllers/Admin/AdminMessagesController.cs:19-372`). Query keys `adminQueryKeys.messages.*` (`admin/src/utils/admin-query.ts:140-150`) and the sidebar unread badge (`admin/src/components/layout.tsx:221-243`) belong to it. The chat needs a different route, query-key namespace and badge name (for example `chat`).

## 3. Deployment and runtime

### Hosting

- Vercel: `admin/vercel.json:1-8` holds only the SPA rewrite. Two Vercel projects (operations on `main`, corporate on `corporate` branch) per `admin/corporate_deployment_guide.md:68-77, 404-437`.
- `admin/public/_headers` (`/` no-store, `/assets/*` immutable) and `admin/public/_redirects` are Netlify/Cloudflare-Pages style files; Vercel ignores them.
- Docker path: `admin/Dockerfile` builds with node 20 and serves through nginx with `/api/` proxied to `${API_URL}` (lines 37-72). `admin/nginx.conf:13-23` is the compose variant (`http://api:5000`). Neither proxies `/hubs` explicitly.

### CSP and headers

- **No Content-Security-Policy anywhere**: none in `vercel.json`, `index.html` (`admin/index.html:1-19`), `nginx.conf`, `Dockerfile` or `_headers`. The API sets only HSTS (`api/Program.cs:2651`).
- So nothing blocks `https://<worker>` or `wss://<worker>` today. If a CSP is added later, `connect-src` needs the API origin, the hub origin (`wss:`), map tile hosts and the Worker origin (`https:` and `wss:`); `worker-src 'self'` for the service worker.
- Static asset regex in nginx caches `*.js` for one year (`admin/nginx.conf:26-29`, `admin/Dockerfile:67-70`). A service worker file at `/sw.js` would be cached for a year there and must be excluded (`Cache-Control: no-cache`). On Vercel add a `headers` rule for it too.

### CORS (relevant to the Worker, not the API)

API CORS allow-list is `Cors:AllowedOrigins` + `CORS_ALLOWED_ORIGINS`, credentials allowed. Known admin origins: `https://admin.ecoridemw.com`, `https://corporate.ecoridemw.com`, `https://devs.ecoridemw.com`; localhost 3000-3002, 3030, 5173 in development. `api/Program.cs:2157-2205`, `api/appsettings.json:211-216`. The Worker needs the same origin allow-list of its own.

### Environment variable conventions

- Typed in `admin/src/vite-env.d.ts:3-13`: `VITE_API_URL`, `VITE_HUB_URL`, `VITE_HUB_API_URL`, `VITE_GOOGLE_MAPS_API_KEY`, `VITE_MAP_TILE_PROVIDER`, `VITE_GOOGLE_MAPS_TILES_API_KEY`, `VITE_CARTO_BASEMAPS_API_KEY`, `VITE_PORTAL_SCOPE`, `VITE_CORPORATE_PORTAL_HOST`.
- Documented in `admin/.env.example:1-21`. Pattern: optional URL, unset in development (same-origin Vite proxy), hard default in production. See `resolveApiBase` (`admin/src/api.ts:222-234`) and `resolveHubBaseUrl` (`admin/src/context/signal-r-context.tsx:94-107`).
- A new `VITE_CHAT_WORKER_URL` and `VITE_WEB_PUSH_PUBLIC_KEY` (VAPID public key; safe to expose) should follow that pattern: add to `vite-env.d.ts` and `.env.example`. AGENTS rule: Vite values are public; never put the VAPID private key or Worker secret there.
- `admin/system-config-readme.md` documents runtime System Configurations and pricing rules (API-side key/values), not Vite build variables. It is not the place for chat env vars.
- Dev proxy: `/api` and `/hubs` go to `https://api.ecoridemw.com` (`admin/vite.config.ts:32-44`). A `/chat` proxy to `wrangler dev` could be added the same way.

### Service worker, manifest, Notification API

- **None exist.** No `serviceWorker`, `PushManager`, `Notification` API or web manifest in `admin/src`, `admin/index.html` or `admin/public` (public holds icons, `_headers`, `_redirects`, `help/`).
- No Web Push or VAPID code in the API either.
- Web Push therefore needs, from scratch: `public/sw.js` (or a Vite-built one), registration code, a permission prompt, a VAPID key pair, subscription storage (D1) and a sender (Worker). iOS Safari only delivers Web Push to an installed home-screen web app, which needs a manifest.
- Icons available for notifications: `admin/public/ecoride-128.png`, `ecoride-180.png`, `ecoride-256.png`.

### Existing realtime (SignalR)

- Client `@microsoft/signalr` 10; provider `admin/src/context/signal-r-context.tsx`, mounted inside `ProtectedRoute`.
- Connects to `${hubBase}/admin` with `accessTokenFactory: () => getValidAdminAccessToken()` (lines 250-257). Token goes in the query string for WebSockets (`api/Program.cs:838-848`).
- Hub: `api/Hubs/AdminHub.cs:17-18`, policy `PortalAdmin`. `JoinAdminRoom` puts operations admins in group `admins` and corporate admins in `company_{id}` (lines 40-54).
- Events: `AdminDataChanged` with a `domain` mapped to React Query invalidations (lines 302-341), plus `DriverRegistered`, `DriverApproved`, `DriverRejected`, `VehicleRequestSubmitted`, `VehicleRequestReviewed`, `DriverStatusChanged`, `CorporateRideChanged`, `CalendarChanged` (lines 343-573).
- Recovery helpers worth reusing for a Worker WebSocket: `createAdminRealtimeRecovery` (`admin/src/utils/admin-realtime-recovery.ts`), `createAdminInvalidationQueue` (`admin/src/utils/admin-invalidation-queue.ts`), reconnect on `online` and `visibilitychange` (lines 608-613).
- Context also owns the in-app notification list (max 100, `localStorage` key `ecoride_admin_notifications:{userId}`, lines 109-111, 187-209) and the global toast (lines 644-694). The bell and notification centre are in `admin/src/components/layout.tsx:1098-1154, 1210-1230`.
- AGENTS rule: "Use existing auth and SignalR contexts for identity and real-time updates". A second realtime channel (Worker WebSocket) is a deliberate deviation and needs owner approval; give it its own context, not ad hoc sockets in pages.

## 4. UI primitives for a two-pane chat page

All exported from `admin/src/components/index.ts`.

| Need | Component / class | Location |
| --- | --- | --- |
| Page title | `PageHeader` (`title`, `subtitle`, `right`, `align`) | `data-page-primitives.tsx:173-183` |
| Bordered full-bleed section | `BorderedPageSection` (`title`, `right`, `dividers`, `padding`, `divideCells`), `BorderedPageSectionHeader` | `bordered-page-section.tsx:32, 77-97` |
| Page tabs | `ScrollableTabNav` (items with `count`, `icon`) inside `PAGE_TAB_WRAPPER` / `PAGE_TAB_NAV` | `scrollable-tab-nav.tsx:8-37`; `shared-classes-2.tsx:29-31` |
| Segmented control ("Today / This week", so also "All / Unread") | `ClickableSelectorTab` (items with `count`) | `clickable-selector-tabs.tsx:8-34`; used at `driver-leaderboard.tsx:53-63` |
| Period tabs with calendar | `DateRangeTabs`, `AdminPeriodSelector` | `date-range-tabs.tsx:24`; `admin-period-selector.tsx:45` |
| Pills / badges | `StatusPill` (tones success, warning, danger, info, neutral, brand; `rounded-full px-2 py-0.5 text-xs font-medium`) | `status-pill.tsx:4-5, 119-135` |
| Count badge (sidebar) | inline in `SidebarNavLink`; text role `.admin-text-badge` | `layout.tsx:1313-1365`; `index.css:319` |
| Empty / loading / error | `DataState` (`kind`: `empty`, `loading`, `error`; `py-8 text-center text-xs text-muted-foreground`, no box) | `data-state.tsx:9-60` |
| Inline notice | `InlineNotice` (plain semantic-colour text, `role="alert"`/`status`) | `inline-notice.tsx:9-60` |
| Toast / operation feedback | `ActionSnackbar` (`tone`, `title`, `description`, 6 s, portal to body) with `useQueryErrorNotice` | `action-snackbar.tsx:10-27`; `hooks/use-query-error-notice.ts:5-22`; call site `pages/user-centre/relations-page.tsx:410` |
| Realtime toast | global toast owned by `SignalRProvider` (not reusable from pages) | `signal-r-context.tsx:644-694` |
| Inputs | `TextInputField`, `TextAreaField`, `TextAreaControl`, `SearchInputControl`; CSS `.input` | `form-controls.tsx:119, 166, 333, 451`; `index.css:848-854` |
| Buttons | `.btn-primary`, `.btn-secondary`, `.btn-clear` (round icon button), `.btn-danger`, `.btn-green` | `index.css:913-976` |
| Side panel (new conversation, details) | `AdminSidePanel` | `admin-side-panel.tsx:14` |
| Tables / phone rows | `TableSurface`, `StandardTable`, `ResponsiveDataSurface`, `.admin-mobile-data-card` | `data-page-primitives.tsx:365, 427`; `responsive-data-surface.tsx:11` |
| Text roles | `.admin-text-section`, `.admin-text-caption`, `.admin-text-badge` | `index.css:291, 313, 319` |

### Design tokens

- Tailwind colours map to CSS variables: `border`, `background`, `foreground`, `card`, `card-foreground`, `muted`, `muted-foreground`, `muted-fg-bg-color`, `destructive`; `primary` = red scale (brand `#ef4444`), `accent` = cyan scale; spacing `gutter` = `var(--page-gutter)`; dark mode by `class`. `admin/tailwind.config.js:3, 10-56`.
- Variables in `admin/src/index.css:5-87`: `--brand`, `--brand-hover`, status pairs `--status-{success,warning,danger,info,neutral,brand}-{bg,fg}` (28-47), radii `--admin-radius` 8px / `--admin-radius-round` 99px (66-69), `--page-gutter` 1.25rem (1rem on phones, line 92), `--touch-target` 2.75rem, text scale `--text-{title,metric,section,body,badge}-*` (78-87). Dark values at 114-140. Corporate scope swaps brand to `#2196f3` (102-107).
- Active sidebar item uses teal (`bg-teal-600/25 text-teal-600 border-teal-600`), `admin/src/components/layout.tsx:1359-1361`.
- Fonts: Plus Jakarta Sans (body), Poppins, Chakra Petch. `admin/index.html:12`.
- Design sources named by AGENTS: `admin/private/docs/ideas/design_system.md`, `design_system_v2.md`.

### Layout rules that shape a chat UI (admin `AGENTS.md`, "Core product layout rules")

- No rounded cards or boxed panels. Separate panes with `border-r border-border` / `divide-y divide-border`. Rounding only on controls (buttons, inputs, pills, segmented controls, menus, `AdminSidePanel`). Rounded message bubbles are not covered by the allowed list: get owner approval or use divided rows.
- Lists of same-kind records must be a standard table with `ResponsiveDataSurface` phone rows. A conversation list and a message thread are arguably lists of records; confirm with the owner whether the table rule applies before building a free-form list.
- `ScrollableTabNav` is never full width; wrap exactly with `PAGE_TAB_WRAPPER` / `PAGE_TAB_NAV`.
- No back link, breadcrumb or eyebrow above `PageHeader`.
- Dates as `DD-MM-YYYY` via `formatDate` (`admin/src/utils/formatters.ts`).
- Forms and detail entry in `AdminSidePanel` from the right.
- Mechanical check: `npm run qa:page-primitives` forbids native `input`, `select`, `textarea`, `table` in pages and components outside the primitive files. `admin/scripts/check-page-primitives.mjs:5-11`. A chat composer must use `TextAreaControl`/`TextAreaField`.
- New pages are expected in the page-tour registry (`npm run qa:page-tours`, `admin/src/tours/page-tour-registry.ts`) and in the global search registry (`admin/src/utils/search-registry.ts`).

### Comparable split list + detail layouts

1. **Drivers page live overview**: `BorderedPageSection padding="none"` wrapping `-mx-gutter grid lg:grid-cols-[minmax(0,68fr)_minmax(0,32fr)]`; left cell `border-b border-border lg:border-b-0 lg:border-r`; right pane `DriverLeaderboard` (`section` with `px-gutter py-3 sm:px-5`, `admin-text-section` heading, `ClickableSelectorTab`, `TableSurface`, `DataState`). `admin/src/pages/user-centre/drivers-page.tsx:215-238`; `admin/src/components/driver-leaderboard.tsx:30-110`. Closest match for conversation list + thread.
2. **Calendar page**: `BorderedPageSection padding="y"` with `grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]`, main pane plus fixed 320px side pane. `admin/src/pages/rides/calendar-page.tsx:733-745`.

Others: finances `BorderedPageSection className="grid grid-cols-1 xl:grid-cols-[minmax(0,2.2fr)_minmax(300px,0.9fr)]"` (`admin/src/pages/finances/finances-page.tsx:697`); corporate workforce `xl:grid-cols-[380px_minmax(0,1fr)]` (`admin/src/pages/corporate/corporate-admin-workforce-page.tsx:214`).

## 5. Test and QA infrastructure

- **No vitest, jest or playwright.** No `test` or `typecheck` script. `admin/package.json:6-19`. Completion check is `npm run build` (`tsc && vite build`). Agents must not run lint (admin `AGENTS.md`, "Testing and validation").
- Puppeteer 25 is the only browser tool (devDependency).
- Scripts in `admin/scripts/`: about 60 `check-*.mjs` / `test-*.mjs` node scripts (static source checks and logic checks, run with `node`). Named npm scripts: `qa:all-transactions`, `qa:page-primitives`, `qa:page-tours`, `qa:visual`.
- `scripts/visual-qa.mjs`: Puppeteer screenshots of a route list against a running dev server (operations `http://localhost:3030`, corporate `http://localhost:3031`), real login, output `artifacts/visual-qa`; env `ECORIDE_QA_*`. Lines 1-60. A new chat route should be added to its route list.
- `scripts/render-dashboard.mjs`, `render-fare-disputes.mjs`, `render-favorite-drivers.mjs`: Vite `createServer` + Puppeteer with an inline mock API adapter (synthetic fixtures, no backend), light/dark/mobile captures. This is the pattern for a chat render with a fake Worker. Note `render-dashboard.mjs:10` hard-codes another session's scratch path as output; copy the pattern, not the path.
- `scripts/admin-credential-reset-regression.mjs`: mocked browser regression against `npm run preview` on port 4309 (`admin/README.md:188`).
- Mobile render harness from `tasks/mobile-audit.md:3-8`: lives in a local `QA/` folder outside the repository (`QA/harness/README.md`, `QA/before/`, `metrics.json`); phone 390x844 @2x and 360x780, desktop 1440x900, all API calls stubbed. Not committed; not found inside `admin/`.
- Dev server: `npm run dev` = `vite --port 3030 --host`; corporate `npm run dev:corporate` on 3031. `admin/package.json:7-8`. README still says 3002 (`admin/README.md:91`), which is only the config default (`admin/vite.config.ts:33`).
- Logs: no logging tool; SignalR logs at `Warning` to the console. Screenshots land in `admin/artifacts/` (`visual-qa`, `visual-qa-corporate`, `impeccable-qa`).
- API side: .NET tests in `ecoride/services/api.Tests` (see workspace `AGENTS.md` for the Postgres test paths) if a chat-token or directory endpoint is added.

## Open decisions for the design

1. Worker auth: API-minted chat token (new endpoint, routing-portal precedent) or `/admin/me` introspection. Do not share `Jwt:Secret`.
2. Directory source: new `AdminOnly` directory endpoint, or Worker-side directory from token identities. `GET /admin/users` is super-admin only.
3. Scope: operations admins only, or corporate admins too (separate build, host and storage prefix).
4. Naming: route, query keys and badge must not reuse `messages`.
5. Second realtime channel beside SignalR needs explicit owner approval (AGENTS rule).
6. Chat visuals against the no-rounded-cards and standard-table rules: confirm bubbles/rows with the owner.
7. Service worker: new to the repository; needs cache-header exclusions on nginx and Vercel, and a manifest if iOS push is wanted.

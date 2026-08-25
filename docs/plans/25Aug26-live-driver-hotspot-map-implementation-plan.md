# Live Driver Hotspot Map and Driver Tracking Hub

## Implementation Plan

| Field | Value |
| --- | --- |
| Date | 25-08-2026 |
| Status | Implemented; deployment and staging verification pending |
| Governing specification | `docs/specifications/25Aug26-live-driver-hotspot-map-srs.md` |
| Primary principle | Extend and compose existing Ecoride capabilities before adding new ones |

## 1. Outcome

Deliver one integrated admin mapping experience:

- The existing hotspot heatmap keeps its current H3 polygon construction and gains a separate driver marker layer populated by a compact admin API snapshot every five minutes.
- Selecting a marker opens `/drivers/:driverId/live-tracking`, a full-viewport admin tracking page for that driver.
- The page bootstraps from an API snapshot and receives only that driver's new events through the existing admin SignalR connection.
- Active rides use the existing RideHub live stream and ride snapshot store. Off-ride accepted REST writes use the existing driver location endpoint.
- Existing mobile contracts remain compatible and no driver/rider app release is required.

This plan intentionally does not activate `src/components/admin-live-map.tsx` unchanged. That component is a useful visual reference, but it currently has no REST location bootstrap, subscribes to a fleet event, and expects a payload that does not match the ride tracking contract.

## 2. Reuse map

| Need | Reuse | Planned extension |
| --- | --- | --- |
| Hotspot base map | `HotspotHeatmap`, Leaflet `MapContainer`, `map-tiles.ts`, existing city centres | Add driver marker layer without changing H3 queries or polygons |
| Five-minute polling | React Query and `adminPollingTiers.slow` | Add one dedicated location query and manual invalidation |
| Map styling | `src/index.css`, admin map classes, shared badges/buttons/cards, MUI icons | Add only tracking-specific layout/marker states that existing primitives cannot express |
| Navigation | React Router structure and admin route guards in `src/app.tsx` | Add one deep-linkable tracking route |
| Driver context | Existing `Driver`/`DriverSummary` concepts and driver detail page | Add compact location/tracking DTOs rather than location fields on general lists |
| Ride context | Admin live-rides query/status normalization and ride activity page | Reuse server ride truth and link to existing ride operations views |
| Realtime connection | `SignalRProvider` and `/hubs/admin` | Add selected-driver subscribe/unsubscribe helpers and one typed event |
| On-ride updates | `RideHub.UpdateDriverLocation` and its 1 Hz maximum broadcast throttle | Bridge accepted updates to a dedicated admin publisher/group |
| Recovery snapshot | `IRideLiveTrackingSnapshotStore` | Compose it into the selected-driver admin snapshot |
| Off-ride updates | `PUT /api/drivers/location` | Publish after successful persistence only when no active ride stream is authoritative |
| Scale-out | Existing SignalR Redis backplane | Use normal SignalR groups; no new broker or in-memory subscription authority |
| Audit | Existing `AuditLog` entity/service conventions | Add tracking access/subscription actions without coordinates |
| Spatial persistence | Existing `Driver.CurrentLocation` PostGIS point and spatial index | Add a location-specific UTC timestamp |

## 3. Delivery sequence

The dependency order is backend contract first, admin client second, then controlled rollout. Each phase has a completion gate; do not start high-frequency UI work against an unverified hub contract.

```text
Contract decisions
      |
      v
Location timestamp + snapshot APIs
      |
      v
Admin event publisher + secured subscription
      |
      +------------------+
      v                  v
Heatmap marker layer   Tracking page
      +------------------+
              |
              v
Cross-client regression, load/security checks, rollout
```

## 4. Phase 0 — Contract and UX alignment

### Tasks

1. Approve the additive contracts in SRS sections 9 and 10:
   - `GET /api/admin/drivers/map-locations`;
   - `GET /api/admin/drivers/{driverId}/tracking-snapshot`;
   - `AdminDriverLocationUpdated`;
   - `SubscribeDriverTracking(driverId)` / `UnsubscribeDriverTracking(driverId)`.
2. Confirm version 1 defaults:
   - overview polling: 300,000 ms using `adminPollingTiers.slow`;
   - overview result cap: 1,000 with `truncated` metadata;
   - driver layer default states: `online`, `busy`, and `on_trip`; offline available through filter;
   - client breadcrumb cap: 1,000 points / 30 minutes;
   - operations admin and super-admin only;
   - no durable GPS-point history.
3. Produce a lightweight route/page wireframe using current dashboard, driver detail, and rides activity patterns:
   - viewport map;
   - compact top status bar;
   - collapsible ride/driver context panel;
   - back, follow, resync, and existing-view links;
   - loading, no-location, idle, active-ride, delayed, disconnected, forbidden, and not-found states.
4. Confirm whether rider display name is required. Default to ride ID/status only unless operations can demonstrate a need for rider PII.

### Gate

- DTO/event field meanings, access boundary, default filters, and privacy-minimised side panel are approved.
- No decision changes the current hotspot tiling or mobile send cadence.

## 5. Phase 1 — Reliable location data and snapshot APIs

### 5.1 Backend data change

Modify the companion `ecoride` API:

| File/area | Change |
| --- | --- |
| `services/api/Entities/Driver.cs` | Add nullable `DateTime? CurrentLocationUpdatedAt`. |
| `services/api/Data/EcorideDbContext.cs` or existing driver mapping location | Map `current_location_updated_at` consistently with current UTC conventions. |
| `services/api/Migrations/<next>_AddDriverCurrentLocationUpdatedAt.sql` | Add the nullable column. Use the next migration number at implementation time; do not assume a number while parallel backend work may continue. |
| `services/api/Migrations/EcorideDbContextModelSnapshot.cs` | Update through the repository's established migration/model workflow, not by changing generated output arbitrarily. |
| `services/api/Controllers/Drivers/DriversController.cs` | Set `CurrentLocation` and `CurrentLocationUpdatedAt = DateTime.UtcNow` in the same successful location update operation. Keep general `UpdatedAt` semantics for compatibility. |

Migration policy:

- Prefer leaving legacy timestamps null until the next driver update instead of presenting `UpdatedAt` as true GPS freshness.
- If product requires legacy points on day one, use a documented approximate backfill and include a quality/source flag in the response. Do not silently claim accuracy.
- Retain the existing spatial index. Add another index only after an `EXPLAIN ANALYZE` against representative city/status queries demonstrates value.

### 5.2 DTOs and application service

Add a cohesive admin tracking feature boundary:

| Proposed file | Responsibility |
| --- | --- |
| `services/api/DTOs/Admin/AdminDriverTrackingDtos.cs` | Typed map response, driver point, tracking snapshot, ride context, and real-time event contracts. |
| `services/api/Services/Admin/IAdminDriverTrackingService.cs` | Query boundary for bounded map locations and one-driver snapshot. |
| `services/api/Services/Admin/AdminDriverTrackingService.cs` | Compose driver, active ride, and live snapshot data; validate filters/bounds; project compact DTOs. |
| `services/api/Program.cs` | Register the scoped tracking service. |

Service rules:

- Project in the database; do not load complete driver/ride graphs for the overview.
- Allow-list driver and ride states.
- Filter to valid, non-null points and approved operational drivers.
- Use server-derived active ride and status. Never accept a browser-supplied active ride ID.
- Compose the one-driver snapshot from persisted driver location, the active ride query, and `IRideLiveTrackingSnapshotStore`.
- While an active ride exists, choose the freshest valid ride snapshot location; otherwise use persisted current location.
- Return UTC ISO timestamps and a server `generatedAtUtc`.

### 5.3 Endpoints

Prefer focused actions at the existing admin boundary. If `AdminController.cs` becomes harder to navigate, add an admin-area controller using the exact same route prefix, policy, response/error, logging, and audit conventions; do not introduce a parallel API style.

Implement:

1. `GET /api/admin/drivers/map-locations`
   - operations admin/super-admin policy;
   - validated city or bounds and optional status filters;
   - bounded response and truncation signal;
   - `Cache-Control: no-store`.
2. `GET /api/admin/drivers/{driverId}/tracking-snapshot`
   - operations admin/super-admin policy;
   - driver not-found handling consistent with current admin APIs;
   - active ride/snapshot composition;
   - durable “tracking snapshot viewed” audit without coordinates;
   - `Cache-Control: no-store`.

Do not reuse:

- anonymous/rider-oriented `GET /api/drivers/nearby`, because it is radius/availability scoped and is not an admin audit boundary;
- `GET /api/admin/rides/map-positions`, because it returns ride origins rather than current driver positions;
- the heavyweight general admin driver list, because exact location is sensitive and the payload is not map-optimised.

### 5.4 Tests

Add API tests alongside current admin controller/service and ride snapshot tests:

- `services/api.Tests/Unit/Services/AdminDriverTrackingServiceTests.cs`;
- `services/api.Tests/Unit/Controllers/AdminDriverTrackingControllerTests.cs` or the matching current controller test location;
- an integration test for migration/query projection if the current fixture supports PostGIS.

Cover:

- valid city/bounds/status filters and result limit/truncation;
- invalid/non-finite/inverted/excessive bounds;
- null location and nullable timestamp;
- online/offline/busy/on-trip state mapping;
- active ride snapshot preferred over older persisted point;
- fallback to persisted point when ride snapshot is unavailable;
- admin/super-admin success and corporate/driver/anonymous denial;
- audit record has actor/driver/ride metadata but no coordinate or polyline;
- `no-store` response header.

### Gate

- Migration applies and rolls forward in a representative environment.
- Endpoint contract tests pass.
- Query plan and payload size meet the SRS bounds before the overview is connected.

## 6. Phase 2 — Selected-driver real-time bridge

### 6.1 Normalised publisher

Add:

| Proposed file | Responsibility |
| --- | --- |
| `services/api/Services/Admin/IAdminDriverTrackingPublisher.cs` | Accept validated server-side location/ride context; no browser DTOs. |
| `services/api/Services/Admin/AdminDriverTrackingPublisher.cs` | Build `AdminDriverLocationUpdated`, send to the dedicated AdminHub group, and emit safe metrics/errors. |
| `services/api/Program.cs` | Register the publisher at the lifetime required by its dependencies. |

Publisher rules:

- Group name is generated server-side: `admin_driver_tracking_{driverId:D}`.
- Payload uses `driverId`, nullable `rideId`, driver/ride status, operational state, nested location, optional route fields, `source`, and observation timestamp.
- No exact coordinates in logs or metric labels.
- Publication exceptions are contained and observed. They cannot unwind the primary ride broadcast or successful REST persistence.

### 6.2 Harden AdminHub subscription

Modify `services/api/Hubs/AdminHub.cs`:

- Add `SubscribeDriverTracking(string driverId)` and `UnsubscribeDriverTracking(string driverId)`.
- Validate GUID parsing and driver existence.
- Enforce the existing admin/super-admin claim/policy at method level even though the hub admits broader portal admins.
- Reject corporate admins.
- Cap subscriptions per connection; version 1 UI needs one.
- Add only the connection to the server-generated driver group.
- Audit successful subscription once. Do not audit every event.
- Keep disconnect/unsubscribe cleanup best-effort; durable access audit occurs on snapshot/subscription open.
- Remove, deprecate, or redirect the current unchecked `JoinDriverRoom`/`LeaveDriverRoom` only after searching all consumers. Do not leave an alternate bypass method.

If method-level policy attributes cannot express the current custom admin-tier claims cleanly, inject `IAuthorizationService` and evaluate the existing admin-only policy explicitly. Do not duplicate role strings across the hub.

### 6.3 Bridge active-ride events

Modify `services/api/Hubs/RideHub.cs` at the existing accepted/throttled driver-location broadcast boundary:

1. Preserve the current participant and guest `DriverLocationUpdated` payload and ordering.
2. After the primary path is accepted, invoke the admin publisher with the same validated coordinate, route phase, route data, ride status, driver ID, and timestamp.
3. Use `ride_signalr` as source.
4. Do not let admin publication failure affect rider/guest delivery or snapshot queuing.
5. Preserve the existing maximum one event/second ride+driver throttle. Do not add a second client-driven cadence.

### 6.4 Bridge off-ride accepted REST writes

Modify `services/api/Controllers/Drivers/DriversController.cs` after a successful location save:

1. Determine server-side whether an active ride stream is authoritative.
2. If no active ride exists, publish `driver_rest` using the persisted point and `CurrentLocationUpdatedAt`.
3. If an active ride exists, do not publish the REST copy. The RideHub stream remains authoritative.
4. If publication fails, return the existing successful location-write response and emit safe telemetry.

Avoid adding a mobile-app flag such as `isOnRide`; it would be untrusted and would create mixed-version behavior.

### 6.5 Realtime tests

Add tests following `RideHubTrackingContractTests` patterns:

- normalised payload and nested location contract;
- exact event name and group name;
- admin/super-admin subscription succeeds;
- corporate admin and non-admin subscription denied despite hub connection eligibility;
- malformed/missing driver denied without group membership;
- per-connection limit;
- audit record excludes coordinates;
- ride event published once at the accepted throttle point;
- off-ride persisted REST update published once;
- active-ride REST copy suppressed;
- admin publisher exception does not fail ride broadcast, snapshot update, or REST response;
- Redis/backplane-compatible group use (no process-local delivery assumption).

### Gate

- A test admin can subscribe to one driver and receive both state-appropriate sources.
- Current rider contract snapshots/tests remain byte/shape compatible for existing fields.
- Negative access and failure-isolation tests pass.

## 7. Phase 3 — Admin API/query types and reusable map layer

Modify `ecoride_admin` only after the backend contract is stable.

### 7.1 Types and API boundary

| File | Change |
| --- | --- |
| `src/types.ts` | Add `AdminDriverMapLocation`, map response, tracking snapshot, ride context, event source, and `AdminDriverLocationUpdated` types. Reuse existing driver/ride status unions where compatible. |
| `src/api.ts` | Add typed `getAdminDriverMapLocations(params)` and `getAdminDriverTrackingSnapshot(driverId)`. Keep Axios/auth/error conventions. |
| `src/utils/admin-query.ts` | Add stable query key factories for map locations and tracking snapshot. Reuse `adminPollingTiers.slow`; do not add a duplicate five-minute constant. |

Treat API/event input as untrusted:

- validate required identifiers, timestamps, finite coordinates, and coordinate ranges at the boundary used by the map;
- model nullable optional route fields accurately;
- render unknown future status values safely;
- avoid `any`, non-null assertions, and duplicated response shapes.

### 7.2 Extract a driver marker layer

Do not copy an entire second map into the heatmap component. Add a focused presentation layer, for example:

- `src/components/maps/admin-driver-marker-layer.tsx`;
- `src/components/maps/admin-driver-marker.tsx` only if marker composition remains too complex for one file.

Responsibilities:

- receive already-validated locations and selection callbacks;
- render stable-keyed markers above polygons;
- status icon/shape plus text-accessible popup;
- no API access, authorisation policy, timer, or SignalR infrastructure;
- use a marker icon approach already compatible with Leaflet/Vite and current MUI/icon conventions;
- expose keyboard/touch selection where Leaflet permits and a parallel accessible driver list/control if marker keyboard semantics are insufficient.

Use `src/components/admin-live-map.tsx` only as a source for established Leaflet icon sizing, map CSS, and status colour concepts. Remove it later only if a repository-wide search confirms it has no consumer and cleanup is included in approved scope; otherwise leave it untouched.

### Gate

- Typed API functions can render fixture data through the marker layer without the dashboard.
- Invalid coordinates cannot reach Leaflet.

## 8. Phase 4 — Heatmap integration

Modify `src/components/hotspot-heatmap.tsx` with the smallest composition change:

1. Keep the current hotspot query, filters, polygon building, popup, city centres, and tile layer.
2. Add the driver map query with:
   - immediate fetch when the layer is enabled;
   - `refetchInterval: adminPollingTiers.slow`;
   - `refetchIntervalInBackground: false`;
   - current city or validated visible bounds;
   - independent loading/error/last-success state.
3. Render `AdminDriverMarkerLayer` after polygons so it is visually and interactively above them.
4. Add independent layer visibility and driver-state filters using existing control primitives.
5. Add “driver data as of” and manual refresh. Do not trigger hotspot rebuild/refresh from this action.
6. Navigate marker selection with React Router to `/drivers/${driverId}/live-tracking`.
7. Preserve heatmap usability when the driver endpoint is forbidden, disabled, empty, stale, or failing.

Do not place a raw `setInterval` in the component. React Query owns the cadence and lifecycle.

### Verification

- No driver query faster than five minutes during an active steady-state page.
- No polling while the page is backgrounded.
- Manual driver refresh is one request and does not call hotspot build.
- Existing hotspot metric/resolution/date/city controls return unchanged query parameters and rendering.
- Driver endpoint failure leaves hotspot polygons visible.
- Marker popup provides state, last-reported time, and accessible tracking action.

### Gate

- Overview requirements MAP-001 through MAP-012 pass in light/dark desktop and tablet checks.

## 9. Phase 5 — Selected-driver tracking page

### 9.1 Route and access

| File | Change |
| --- | --- |
| `src/app.tsx` | Add `drivers/:driverId/live-tracking` inside the existing authenticated layout and operations/admin-tier guards. Place it before/alongside the existing driver detail route without changing public route contracts. |
| `src/pages/user-centre/driver-live-tracking-page.tsx` | New orchestration page for snapshot, selected-driver subscription, live reducer/state, and responsive composition. |

The page uses the available admin content viewport. Do not bypass the authenticated shell. Browser Fullscreen API support may be a later enhancement.

### 9.2 SignalR boundary

Modify `src/context/signal-r-context.tsx` only to expose reusable, typed connection operations consistent with its current API:

- subscribe/unsubscribe selected driver;
- add/remove the `AdminDriverLocationUpdated` handler;
- observe reconnect state/callback required for resubscribe;
- never store all live location server state in the global context;
- remove handlers with the exact same callback reference;
- avoid duplicate registration across React Strict Mode and reconnect.

If the context already exposes the raw connection safely, implement a feature hook such as `src/hooks/use-admin-driver-tracking.ts` for subscription lifecycle and keep the context change minimal.

Recommended hook responsibilities:

1. Validate route driver ID before API/hub calls.
2. Fetch tracking snapshot with React Query.
3. Subscribe only while the page is authorised/mounted and the hub is connected.
4. On reconnect, resubscribe then invalidate/refetch the selected snapshot.
5. Reject events for another driver, invalid coordinates, and timestamps not newer than the accepted state.
6. Expose a discriminated state: `loading`, `ready_idle`, `ready_on_ride`, `degraded`, `forbidden`, `not_found`, `error`.
7. Maintain a bounded session-only breadcrumb list; reset/segment on ride change.
8. Unsubscribe and detach all handlers on cleanup.

### 9.3 Page composition

Prefer focused presentation components if needed:

- `src/components/maps/driver-tracking-map.tsx` — map, driver marker, pickup/dropoff, route, breadcrumb, follow behavior;
- `src/components/maps/driver-tracking-status-panel.tsx` — driver, ride, source, age, connection and links;
- existing shared status badges, buttons, loading/error surfaces, cards, and formatters.

Display:

- driver name and explicit status;
- active ride badge/ID/status/phase only when server context confirms it;
- location source and last reported age/exact `DD-MM-YYYY, HH:mm:ss` time;
- connection state (`live`, `reconnecting`, `snapshot only`, `disconnected`);
- speed/heading and route/ETA/distance only when present;
- pickup, destination, remaining route, and session breadcrumb where available;
- back to hotspot/dashboard, driver detail, and existing ride activity link;
- follow toggle and manual resync.

Interaction rules:

- Initial fit includes the driver and active route endpoints.
- Subsequent valid points recenter only while follow is enabled.
- Manual pan/zoom turns follow off without fighting the user.
- Reduced-motion preference disables animated marker/pan transitions.
- Do not announce every coordinate to assistive technology; announce connection and ride-state transitions.
- A stationary online driver is labelled with its last-reported age, not automatically “disconnected.”

### Gate

- TRK-001 through TRK-014 and UX-001 through UX-007 pass manual/component verification.
- Network inspection confirms one hub connection and one selected-driver subscription.
- Navigating away leaves no handler, group subscription, timer, or breadcrumb persistence.

## 10. Phase 6 — End-to-end, security, and performance verification

### 10.1 Required commands

Run commands defined by each repository rather than inventing scripts.

For `ecoride_admin`:

```bash
npm install
npm run lint
npm run build
```

Use `npm ci` instead of `npm install` when the lockfile is unchanged and a clean reproducible install is appropriate. There is currently no `test` or standalone `typecheck` script; `npm run build` performs `tsc && vite build`.

For the backend, inspect its current solution/test commands at implementation time and run the focused tracking tests plus the complete configured API test suite.

For driver/rider apps, run their existing static analysis and relevant tracking tests without changing the mobile contracts.

### 10.2 End-to-end scenarios

1. **Available driver:** online, no active ride, last persisted point shown; next accepted movement-gated REST write updates selected tracking.
2. **Ride starts:** state transitions to on-ride, ride context appears, stream switches to authoritative ride events without duplicate REST points.
3. **Ride in progress:** marker receives up-to-1-Hz accepted events, route context updates, overview remains on five-minute snapshots.
4. **Ride ends:** active context clears, breadcrumb starts a new segment/stops, status reconciles to server truth.
5. **Stationary online:** no forced fake point; last-reported age is explicit and does not change driver status.
6. **Offline/no location:** clear last-known or no-location state; no false “live” label.
7. **Network loss/reconnect:** page degrades, reconnects, resubscribes once, refetches snapshot, and rejects older buffered events.
8. **Permission boundary:** corporate admin cannot call either endpoint or join a tracking group even if connected to `/hubs/admin`.
9. **Publisher failure:** rider still sees ride updates and driver REST write still succeeds.
10. **Partial overview failure:** hotspot polygons remain usable when driver snapshot fails.

### 10.3 Load and privacy checks

- Simulate expected concurrent overview clients at one request per five minutes.
- Simulate selected tracking at the current RideHub 1-Hz maximum; confirm no fleet broadcast.
- Inspect SQL query plan and allocations for the 1,000-marker cap.
- Confirm breadcrumb memory stays bounded during a 30-minute session.
- Search application/audit logs and telemetry payloads for accidental latitude, longitude, route polyline, tokens, or raw events.
- Verify `Cache-Control: no-store` and absence of browser persistence.
- Verify corporate-admin tokens cannot infer driver existence through the hub method.

### Gate

- All applicable automated checks pass.
- Manual evidence exists for behavior not covered by the current admin test infrastructure.
- Security, privacy, and failure-isolation scenarios pass before production enablement.

## 11. Phase 7 — Deployment and rollout

### Deployment order

1. Apply the additive nullable location timestamp migration.
2. Deploy backend snapshot endpoints, service, publisher, hardened hub methods, and metrics with UI exposure disabled if a current server feature mechanism exists.
3. Smoke test with current production-compatible driver/rider builds.
4. Deploy admin typed clients, marker layer, heatmap integration, and tracking route.
5. Enable for super admins/internal operations first, then the full operations-admin cohort.

Do not introduce a Vite secret or client-only permission flag. A frontend affordance may be hidden when the backend capability is disabled, but the backend remains the authority.

### Monitor during rollout

- location snapshot p50/p95/p99, result count and truncation;
- tracking snapshot failures/source fallback;
- active selected-driver subscriptions;
- denied and rate-limited hub calls;
- admin event publish success/failure by source;
- SignalR reconnect/resubscribe rate;
- event observation age at delivery;
- browser error rate and invalid/out-of-order rejection count;
- rider live-tracking regression signals.

### Rollback

- Disable/hide the admin driver layer and tracking route through the established server capability/feature mechanism if available.
- Stop admin publisher calls while preserving participant RideHub delivery and driver persistence.
- Leave the additive nullable timestamp column in place unless a separately reviewed migration removes it.
- Do not roll back or alter mobile event contracts.

## 12. File impact summary

### `ecoride_admin` planned changes

| Existing/new | File | Purpose |
| --- | --- | --- |
| Existing | `src/types.ts` | Typed map, snapshot, and live event contracts |
| Existing | `src/api.ts` | Two admin snapshot API methods |
| Existing | `src/utils/admin-query.ts` | Query keys and reuse of five-minute tier |
| Existing | `src/components/hotspot-heatmap.tsx` | Compose driver query/layer and navigation |
| Existing | `src/context/signal-r-context.tsx` | Minimal typed selected-subscription/reconnect support if required |
| Existing | `src/app.tsx` | Operations-only tracking route |
| New | `src/hooks/use-admin-driver-tracking.ts` | Selected-driver snapshot/event lifecycle |
| New | `src/components/maps/admin-driver-marker-layer.tsx` | Reusable, presentation-only overview markers |
| New | `src/components/maps/driver-tracking-map.tsx` | Selected-driver map presentation |
| New | `src/components/maps/driver-tracking-status-panel.tsx` | Driver/ride/connection audit context |
| New | `src/pages/user-centre/driver-live-tracking-page.tsx` | Route orchestration |
| Existing, only as needed | `src/index.css` or colocated established CSS | Token-based map layout/states; no new styling system |

Final component boundaries may be collapsed if the resulting files remain focused. Do not create abstractions merely to match this list.

### `ecoride` planned changes

| Existing/new | File/area | Purpose |
| --- | --- | --- |
| Existing | `services/api/Entities/Driver.cs` | Location-specific timestamp |
| Existing | `services/api/Data/EcorideDbContext.cs` | Timestamp mapping |
| New | `services/api/Migrations/<next>_AddDriverCurrentLocationUpdatedAt.sql` | Additive schema change |
| Existing/generated workflow | `services/api/Migrations/EcorideDbContextModelSnapshot.cs` | Model consistency |
| New | `services/api/DTOs/Admin/AdminDriverTrackingDtos.cs` | Stable API/event contracts |
| New | `services/api/Services/Admin/IAdminDriverTrackingService.cs` | Query boundary |
| New | `services/api/Services/Admin/AdminDriverTrackingService.cs` | Bounded overview and snapshot composition |
| New | `services/api/Services/Admin/IAdminDriverTrackingPublisher.cs` | Event publication boundary |
| New | `services/api/Services/Admin/AdminDriverTrackingPublisher.cs` | Normalised admin group publishing |
| Existing | `services/api/Controllers/Admin/AdminController.cs` or focused admin controller | Operations endpoints |
| Existing | `services/api/Controllers/Drivers/DriversController.cs` | Timestamp and off-ride event after save |
| Existing | `services/api/Hubs/AdminHub.cs` | Secured selected-driver methods |
| Existing | `services/api/Hubs/RideHub.cs` | On-ride admin bridge after primary flow |
| Existing | `services/api/Program.cs` | DI registrations |
| New | matching API test files | Contract, access, isolation, audit and query verification |

### Mobile repositories

No planned production-code changes. Verify current behavior and contract compatibility only. If implementation uncovers a defect requiring mobile changes, stop and document it as a separate cross-repository scope decision rather than silently expanding this work.

## 13. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Fleet-wide SignalR load | Poll only a bounded overview; subscribe live to one selected driver. |
| Duplicate on-ride REST/SignalR positions | Make ride stream authoritative and suppress/dedupe REST publication during active ride. |
| Old point presented as fresh | Add `CurrentLocationUpdatedAt`; never use general `UpdatedAt` as final freshness truth. |
| Corporate admin gains fleet visibility | Enforce admin-tier policy on endpoints and hub methods, not only route/hub connection. |
| Admin bridge breaks rider tracking | Publish after primary participant path and contain failures. |
| High-frequency audit/database writes | Audit access/subscription only; keep breadcrumbs bounded and in memory. |
| Out-of-order/replayed events | Compare selected driver and observation timestamp before state mutation; resync after reconnect. |
| Map becomes visually overloaded | Separate layer toggle/status filters, compact markers, server result cap, city/bounds query. |
| Stationary driver appears disconnected | Show source and last-reported age; keep freshness separate from server presence/status. |
| Sensitive GPS appears in logs/cache | No-store headers, no browser persistence, safe structured metrics, explicit log/audit tests. |
| Legacy `AdminLiveMap` causes duplicate architecture | Reuse only fit presentation ideas; do not mount or extend its incompatible fleet stream. |

## 14. Definition of done

- SRS requirements MAP-001–MAP-012, TRK-001–TRK-014, API-001–API-009, RT-001–RT-008, AUD-001–AUD-005, UX-001–UX-007, SEC-001–SEC-010, and NFR-001–NFR-014 are implemented or explicitly dispositioned.
- Existing hotspot tiling behavior is unchanged.
- Overview initial load and five-minute API cadence are verified.
- Selected-driver tracking follows state-appropriate event frequency and clearly distinguishes on-ride, idle, offline, stale, and disconnected states.
- Exact-location access is server-authorised and audited without storing coordinates in audit/log payloads.
- Rider and driver contracts remain compatible.
- Backend tests and the configured admin `npm run lint` and `npm run build` pass.
- Relevant manual accessibility, responsive, reconnect, failure, and privacy checks are recorded.
- `git diff` and `git status` are reviewed in every changed repository; unrelated files, generated output, secrets, and debug code are excluded.
- Deployment, monitoring, rollback, and any companion-repository changes are documented in the implementation handoff.

## 15. Implementation completion record

### Delivered architecture

- Preserved the existing hotspot H3 request, tiling, and polygon rendering, then composed a separate React Query driver snapshot and marker layer above it.
- Added the bounded admin map-location and selected-driver snapshot endpoints under the existing `AdminOnly` policy and `maps` rate limiter, with `no-store` responses and coordinate-free access audits.
- Reused `Driver.CurrentLocation`, the active-ride database projection, `IRideLiveTrackingSnapshotStore`, the existing driver REST location write, `RideHub`, `AdminHub`, and the configured SignalR Redis backplane. A nullable location-specific UTC timestamp and one forward-only SQL migration were the only persistence additions.
- Added a dedicated, one-driver-per-connection SignalR group. On-ride updates bridge from accepted `RideHub` points; off-ride updates publish only after a successful REST persistence. Terminal ride transitions send a coordinate-free state signal so the admin immediately refetches authoritative state even when GPS updates stop.
- Added `/drivers/:driverId/live-tracking` inside the current admin shell with snapshot recovery, reconnect resubscription, bounded in-memory breadcrumbs, route context, follow/resync controls, and links into existing driver and ride audit views.

### Deliberate implementation adjustments

- Used a focused `AdminDriverTrackingController` instead of adding unrelated responsibilities to the existing broad admin controller.
- Kept tracking status/context inside the route page rather than creating a separate `driver-tracking-status-panel.tsx`; the resulting component remains focused and avoids an abstraction with only one consumer.
- Extracted shared Malawi operational-city bounds so the tracking endpoint and existing hotspot service use one definition without changing H3 behaviour.
- Added `AdminDriverTrackingStateChanged` beyond the initial location-only event plan. It contains no coordinates and exists solely to close the terminal-transition gap through snapshot invalidation.

### Validation completed on 25-08-2026

- API and API test projects: build passed with zero warnings and zero errors.
- Tracking-focused backend tests: 27 passed, 0 failed.
- Admin: `npm install`, `npm run lint`, and `npm run build` passed; the Vite build reports only the existing large-chunk advisory.
- Changed tracking files pass targeted formatting and diff hygiene checks except where a legacy file carries pre-existing repository formatting debt; the whole backend formatter remains blocked by that broader baseline.
- The configured non-integration backend suite executes but has 24 unrelated baseline failures out of 608 tests (584 pass), primarily stale ride/controller/payment/share-link/route-artifact expectations. No tracking-focused test fails.
- Browser-based visual QA was attempted after starting the local Vite server, but the in-app browser runtime had no connected browser. Responsive, visual, real-network reconnect, multi-instance, and production-volume checks therefore remain staging gates.

### Deployment gates

1. Apply `services/api/Migrations/145_AddDriverCurrentLocationUpdatedAt.sql` before treating persisted off-ride timestamps as authoritative.
2. Deploy the API before the admin so the additive endpoints and hub methods exist when the UI becomes reachable.
3. Smoke test with current rider and driver builds, including an on-ride update, an off-ride REST update, cancellation/completion convergence, reconnect, and forbidden corporate-admin access.
4. Measure snapshot latency/truncation and SignalR delivery/reconnect behaviour under expected fleet load; adjust only the documented server cap/rollout controls if evidence requires it.

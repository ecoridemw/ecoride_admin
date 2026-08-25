# Live Driver Hotspot Map and Driver Tracking Hub

## System Requirements Specification

| Field | Value |
| --- | --- |
| Document status | Implemented specification; deployment verification pending |
| Version | 1.0 |
| Date | 25-08-2026 |
| Owning product | Ecoride Administration Portal |
| Primary repository | `ecoride_admin` |
| Companion repository | `ecoride` API |
| Affected clients | `ecoride_admin`; compatibility verification for `ecoride_driver` and `ecoride_rider` |
| Intended audience | Product, operations, engineering, security, QA, and support |

> Implementation record: the API and admin changes described by this specification were completed on 25-08-2026. The additive database migration and staging/runtime checks remain deployment activities; section 21 records the source and validation disposition.

## 1. Purpose

This specification defines an operations-only live-driver layer for the existing admin hotspot heatmap and a selected-driver tracking hub for ride auditing.

The feature has two deliberately different data modes:

1. **Fleet overview:** the hotspot heatmap obtains a compact, server-authoritative driver-location snapshot from the API on initial load and every five minutes. It does not subscribe the dashboard to fleet-wide location events.
2. **Selected-driver tracking:** clicking a driver marker opens a full-viewport tracking page within the admin portal. That page bootstraps from an API snapshot and then subscribes only to the selected driver's location events at the rate accepted by the existing driver and ride pipelines.

The core product principle is reuse. The implementation shall preserve the existing H3 hotspot tiling procedure, Leaflet map stack, React Query server-state conventions, admin SignalR connection, ride live-tracking snapshot store, authorization policies, audit log, driver location write path, and current mobile event contracts wherever they are fit for purpose.

## 2. Scope

### 2.1 In scope

- Show current or last-known driver markers above the existing H3 hotspot polygons.
- Refresh the overview marker snapshot through the admin API every five minutes.
- Distinguish `online`, `offline`, `busy`, and `on_trip` drivers without relying only on colour.
- Navigate from a driver marker to an operations-only driver tracking route.
- Display a full-viewport map and operational context for one selected driver.
- Show whether the driver is on an active ride and, when available, the active ride status, route phase, pickup, destination, remaining route, ETA, distance, speed, heading, and last-update age.
- Receive on-ride updates through the existing live ride pipeline and off-ride accepted updates through the existing driver REST location pipeline.
- Bootstrap and resynchronise tracking with a REST snapshot on page open, reconnect, and explicit refresh.
- Record security-relevant tracking access without storing coordinates in audit records.
- Introduce a dedicated, reliable driver-location timestamp.
- Preserve mixed-deployment compatibility with current driver and rider apps.

### 2.2 Out of scope for version 1

- Changing hotspot H3 aggregation, colour calculation, tile boundaries, city definitions, or the daily hotspot builder.
- Replacing Leaflet, OpenStreetMap tiles, React Query, React Router, Axios, SignalR, or existing styling systems.
- Dispatch, matching, surge pricing, geofences, automated driver sanctions, or location-based alerts.
- A durable, high-frequency GPS breadcrumb archive or historical replay of every location event.
- Corporate-admin access to exact fleet-wide driver locations. Existing tenant-scoped duty-of-care functionality is not broadened.
- Public or rider-facing tracking links.
- Changing the mobile apps' location upload frequencies.
- Inferring driver misconduct from missing or stale GPS data.

## 3. Users and access boundary

| Actor | Overview markers | Selected-driver tracking | Notes |
| --- | --- | --- | --- |
| Super admin | Allowed | Allowed | Server-authorised by the existing admin-tier policy |
| Operations admin | Allowed | Allowed | Server-authorised by the existing admin-tier policy |
| Corporate admin | Denied | Denied | `PortalAdmin` alone is insufficient for exact fleet-wide location access |
| Driver | Not applicable | Not applicable | Continues sending location through existing authenticated driver channels |
| Rider | Not applicable | Not applicable | Existing ride-room tracking remains unchanged |
| Unauthenticated user | Denied | Denied | No data or hub group access |

UI route guards are a usability measure only. Every snapshot endpoint and SignalR subscription method shall independently enforce the operations admin/super-admin boundary.

## 4. Source baseline and evidence

### 4.1 Audited baselines

| Repository | Branch | Commit | Relevance |
| --- | --- | --- | --- |
| `ecoride_admin` | `main` | `e26c2cb` | Admin UI, queries, routes, access control, map components, design system |
| `ecoride` | `dev/paulnamalomba` | `824687e` | API, driver persistence, hubs, ride snapshots, policies, audit storage |
| `ecoride_driver` | `main` | `3dd1335` | Off-ride/on-ride location send cadence and payload production |
| `ecoride_rider` | `main` | `965b69e` | Current nested `DriverLocationUpdated` consumer contract |

The rider repository contained an unrelated local modification in `lib/src/widgets/ride_rating_prompt_overlay.dart`. This specification does not rely on or change that file.

### 4.2 Primary implementation evidence

| Area | Existing source | Finding |
| --- | --- | --- |
| Hotspot UI | `src/components/hotspot-heatmap.tsx` | Leaflet map already renders backend-supplied H3 polygon boundaries and colours. The layer is historical and REST-backed. |
| Legacy live map | `src/components/admin-live-map.tsx` | Contains useful marker/heat-layer ideas but is not mounted and does not bootstrap stored locations. Its expected SignalR payload is incompatible with the live ride payload. |
| Dashboard | `src/pages/root/dashboard-page.tsx` | `HotspotHeatmap` is active; the separate `AdminLiveMap` block is commented out. |
| Tiles | `src/utils/map-tiles.ts` | Central map tile URL/attribution resolution already exists. |
| Server-state cadence | `src/utils/admin-query.ts` | `adminPollingTiers.slow` is already `5 * 60_000` and is the required overview cadence. |
| Admin SignalR | `src/context/signal-r-context.tsx` | One authenticated `/hubs/admin` connection already exists and provides lifecycle handling. |
| Routing and access | `src/app.tsx`, `src/utils/admin-access.ts` | Existing operations/admin-tier route guards can protect the new route. |
| Driver list/detail | `src/pages/user-centre/drivers-page.tsx`, `src/pages/user-centre/driver-detail-page.tsx` | Existing driver identity, status, detail-navigation, loading, and error conventions should be reused. |
| Ride operations | `src/pages/rides/rides-activity-page.tsx` | Existing active-ride terminology and navigation context should be reused. |
| Driver entity | `services/api/Entities/Driver.cs` | `CurrentLocation` exists as a PostGIS point; status values are `offline`, `online`, `busy`, and `on_trip`. No location-specific updated timestamp exists. |
| Driver REST write | `services/api/Controllers/Drivers/DriversController.cs` | Authenticated `PUT /api/drivers/location` persists `CurrentLocation` and the general `UpdatedAt`; it does not notify the admin hub. |
| Admin API | `services/api/Controllers/Admin/AdminController.cs` | Existing admin-only API boundary, ride map/live endpoints, and `IHubContext<AdminHub>` usage are reusable. General driver DTOs do not expose location. |
| Admin hub | `services/api/Hubs/AdminHub.cs` | `/hubs/admin` exists and has driver-room methods, but the broad `PortalAdmin` hub policy includes corporate admins and no current producer publishes driver GPS events to these groups. |
| Ride hub | `services/api/Hubs/RideHub.cs` | Produces nested `DriverLocationUpdated` events for authorised ride participants and throttles them to at most one event per second per ride/driver. Admins cannot and should not join participant ride rooms. |
| Live snapshot store | `services/api/Services/Rides/RideLiveTrackingSnapshotStore.cs` | Existing Redis-backed and bounded local-fallback snapshot contains current on-ride location, route, route phase, ETA, and distance. It is suitable for admin tracking bootstrap. |
| Audit model | `services/api/Entities/AuditLog.cs` | Existing audit storage can record tracking access without introducing a parallel audit subsystem. |
| Driver app cadence | `ecoride_driver` location provider and constants | Accepted off-ride REST writes are nominally evaluated every 60 seconds and movement-gated at 1 km. On-ride REST writes use a 5-second interval and the active ride SignalR path can send each GPS tick. |
| Rider contract | `ecoride_rider` live ride consumer | Confirms the current ride event is nested under `location` and includes route data, phase, and timestamp. |

## 5. Current-state assessment

### 5.1 Capabilities that are already implemented

- Historical hotspot polygons, metric/resolution filters, city selection, manual build, and tile rendering.
- Driver current-location persistence in PostGIS.
- Rich on-ride location events for ride participants.
- A short-lived active-ride live-tracking snapshot store.
- Admin API authentication, operations-tier authorisation utilities, and audit log persistence.
- An authenticated admin SignalR connection with reconnect lifecycle.
- Driver details and ride activity pages suitable for contextual links.

### 5.2 Gaps that prevent the requested feature

| Gap ID | Gap | Consequence |
| --- | --- | --- |
| GAP-001 | No compact operations endpoint exposes driver map locations. | The hotspot map cannot initialise markers from authoritative stored positions. |
| GAP-002 | `Driver.UpdatedAt` is not a location timestamp. | A profile, status, compliance, or other update can make an old location appear fresh. |
| GAP-003 | Admin hub driver rooms have no location publisher. | The current admin listener cannot receive live GPS events. |
| GAP-004 | Admin hub uses a policy that also admits corporate admins. | Existing room methods are too broad for unrestricted exact driver tracking. |
| GAP-005 | Admin live-map code expects a flat event while ride tracking sends a nested event. | Payload handling is incompatible and discards route/ride context. |
| GAP-006 | No selected-driver tracking route or screen exists. | Marker selection cannot open an audit-focused live view. |
| GAP-007 | No common admin tracking event contract distinguishes ride and idle sources. | Duplicate/out-of-order updates and misleading cadence are likely. |
| GAP-008 | No explicit audit event exists for viewing or subscribing to exact location. | Sensitive operational access is not traceable. |

## 6. Target architecture

```text
                         five-minute snapshot
Admin hotspot page  ------------------------------+
      |                                             |
      | click driver                                v
      +--> /drivers/:id/live-tracking      Admin tracking API
                     |                      - map locations
                     | bootstrap/resync     - driver snapshot
                     +--------------------> - active ride context
                     |                             |
                     | selected driver only        | reads
                     v                             v
              existing /hubs/admin       PostgreSQL + ride snapshot store
                     ^
                     | AdminDriverLocationUpdated
             admin tracking publisher
                  ^            ^
                  |            |
    accepted off-ride REST     authoritative on-ride events
      PUT /drivers/location      existing RideHub pipeline
```

### 6.1 Architectural rules

1. H3 polygons and driver markers shall remain separate Leaflet layers in one `MapContainer`.
2. The overview shall use React Query polling, not a fleet-wide SignalR subscription.
3. The tracking page shall subscribe only to the selected driver.
4. Admin tracking shall use the existing admin hub. Admins shall not be added to rider/driver ride rooms.
5. A shared backend publisher shall normalise events from the ride and REST paths before sending them to a dedicated admin driver group.
6. The ride stream is authoritative while a driver has an active ride. Off-ride REST events shall not create a duplicate active-ride stream.
7. Live event publication is secondary to the driver/rider production path. Failure to publish to admins shall be observable but shall not fail or delay location persistence or rider tracking.
8. The API snapshot is authoritative for recovery after page load, reconnect, event loss, and server failover.
9. Exact location shall not be added to the general driver list/detail DTO simply for UI convenience.

## 7. Driver state and cadence model

“Real time” is state-dependent. The UI shall display when an update was actually received and shall not claim a fixed rate that the mobile client or network cannot guarantee.

| State | Overview source/cadence | Tracking source/cadence | Required presentation |
| --- | --- | --- | --- |
| `on_trip` with active ride | API snapshot every 5 minutes | Existing ride SignalR events, accepted at up to the existing server limit of 1 per second | “On ride”, ride status/phase, live connection state, last update age, route data when available |
| `busy` or ride transition | API snapshot every 5 minutes | Selected-driver admin events plus snapshot reconciliation | Explicit busy/transition state; avoid assuming a ride unless an active ride ID is present |
| `online`, not on ride | API snapshot every 5 minutes | Events after accepted REST location writes; nominal mobile evaluation is 60 seconds and movement-gated | “Available”; explain that a stationary driver may report no new point |
| `offline` | API snapshot every 5 minutes if included by filter | Snapshot and any final accepted event; normally no stream | “Offline”, last-known marker/time; never label the point as current |
| Disconnected/stale | Last successful snapshot retained | No event until reconnect; snapshot resync after reconnect | Prominent delayed/stale state and manual retry; do not infer misconduct |

Default freshness presentation shall use exact age plus configurable state-sensitive warning thresholds. Freshness shall not overwrite the driver's server status. A stationary online driver may legitimately have an old movement-gated point.

## 8. Functional requirements

### 8.1 Hotspot driver overview

| ID | Requirement | Status | Acceptance criteria |
| --- | --- | --- | --- |
| MAP-001 | The existing hotspot polygon request, backend boundary calculation, metric selection, and resolution controls shall remain unchanged. | Existing foundation | Existing hotspot requests and polygons produce the same results before and after the feature. |
| MAP-002 | The hotspot map shall request a compact driver map-location snapshot immediately after the map feature is enabled. | Planned | A successful page load renders eligible location-bearing drivers without waiting for a SignalR event. |
| MAP-003 | The driver snapshot shall automatically refetch every 300,000 ms by reusing `adminPollingTiers.slow`. | Planned | With the page active, network inspection shows no fleet request more frequently than five minutes except manual refresh, invalidation, or recovery retry. |
| MAP-004 | Background-tab polling shall be disabled. Returning to a stale active tab shall refetch according to React Query focus/refetch policy. | Planned | A hidden tab does not generate continuous five-minute traffic; a stale foreground view recovers. |
| MAP-005 | Driver markers shall render above hotspot polygons and shall not alter heatmap polygon opacity, click handling, or bounds. | Planned | Both layers remain independently visible and selectable. |
| MAP-006 | Each marker shall expose driver name, operational state, ride state, last reported time/age, and a tracking action. | Planned | Mouse, touch, and keyboard users can identify and open the same driver. Status is conveyed with text/icon as well as colour. |
| MAP-007 | Marker state shall be derived from server-provided status and active ride context; the client shall not invent ride assignment from colour or location recency. | Planned | `rideId = null` never displays an active ride merely because status is `busy`; inconsistent data displays a reconciliation warning. |
| MAP-008 | Marker selection shall navigate to `/drivers/:driverId/live-tracking` through React Router. | Planned | The URL is deep-linkable, preserves browser back behavior, and invalid IDs produce the established not-found/error state. |
| MAP-009 | A layer visibility control and state filters shall allow operators to reduce visual density without changing hotspot filters. | Planned | Hiding drivers leaves the hotspot layer and its query state unchanged. |
| MAP-010 | Loading, empty, partial/stale, disabled, and API-error states shall use existing data-page conventions and shall not remove successfully loaded hotspot polygons. | Planned | A driver endpoint failure presents a retryable layer error while the heatmap remains usable. |
| MAP-011 | Driver queries shall be bounded by a supported city or validated map bounds and by server-side limits. | Planned | The client cannot request an unbounded global exact-location export; invalid bounds/city values return a safe validation response. |
| MAP-012 | Manual layer refresh shall be available and shall report the snapshot generation time. | Planned | Activation triggers one query refetch and updates “data as of” without rebuilding hotspots. |

### 8.2 Selected-driver tracking hub

| ID | Requirement | Status | Acceptance criteria |
| --- | --- | --- | --- |
| TRK-001 | The portal shall provide an admin-shell, full-viewport selected-driver tracking page. | Planned | The map uses the available viewport below the established admin navigation, with responsive controls and no nested document scrolling that obscures the map. |
| TRK-002 | Opening the page shall fetch a tracking snapshot before or in parallel with subscribing to live updates. | Planned | The last-known marker and state render even when no new event arrives. |
| TRK-003 | The page shall subscribe to exactly one driver group after authorisation and unsubscribe on driver change/unmount. | Planned | Hub group membership does not accumulate when navigating among drivers; cleanup and reconnect tests pass. |
| TRK-004 | The page shall display driver identity, server status, operational state, location timestamp/age, stream connection state, and source. | Planned | An operator can distinguish a live ride event, off-ride REST update, reconnect snapshot, and old last-known location. |
| TRK-005 | When an active ride exists, the page shall display ride ID/status, route phase, rider/ride context permitted by the admin API, pickup and destination, and links to existing ride and driver views. | Planned | Context matches the active ride returned by the server and uses existing status normalization. |
| TRK-006 | When supplied by the existing ride snapshot/event, the page shall display heading, speed, ETA, distance, route polyline, pickup, and destination. | Planned | Optional fields are omitted gracefully; zero is not treated as absent. |
| TRK-007 | Off-ride mode shall remove ride-only controls and clearly explain that updates may be sparse or movement-gated. | Planned | A stationary online driver does not show a false disconnect solely because no coordinate changed. |
| TRK-008 | The map shall offer “follow driver” on/off behavior. User pan/zoom shall suspend automatic recentering until follow is restored. | Planned | Operators can inspect surrounding geography without the next point stealing map position. |
| TRK-009 | The client may display a bounded, session-only breadcrumb trail and shall discard oldest points when the limit is reached. | Planned | Browser memory remains bounded; route/ride changes do not connect unrelated journeys. |
| TRK-010 | Events with invalid coordinates, a different driver ID, or an older/equal timestamp shall be ignored and counted through safe telemetry. | Planned | Out-of-order or duplicate events do not move the marker backward and do not leak coordinates to logs. |
| TRK-011 | Hub reconnect shall resubscribe to the selected driver and refetch the tracking snapshot. | Planned | After reconnection the view converges to server state without requiring a page reload. |
| TRK-012 | The operator shall be able to manually resynchronise the snapshot. | Planned | One action refetches state without creating another hub connection or subscription. |
| TRK-013 | Leaving the route shall stop selected-driver updates and clear session-only breadcrumbs. | Planned | No selected-driver handler continues updating React state after unmount. |
| TRK-014 | The page shall expose a back action to the hotspot map and a link to the existing driver detail page. | Planned | Navigation preserves standard browser and admin-shell behavior. |

### 8.3 API snapshot requirements

| ID | Requirement | Status | Acceptance criteria |
| --- | --- | --- | --- |
| API-001 | Add `GET /api/admin/drivers/map-locations` under the existing operations-admin API policy. | Planned | Admin/super-admin receives a bounded response; corporate admin and unauthorised callers receive the established forbidden/unauthorised response. |
| API-002 | The overview response shall be compact and shall not reuse the heavyweight driver-list DTO. | Planned | Response contains only map identity, state, active ride summary, coordinate, location timestamp, and snapshot metadata. |
| API-003 | The overview endpoint shall support validated city or bounds filtering and optional state filtering using allow-listed status values. | Planned | Parameter validation rejects malformed coordinates, inverted bounds, excessive spans, and unknown statuses. |
| API-004 | The overview endpoint shall return `generatedAtUtc`, `total`, any applied limit, and a `truncated` indicator. | Planned | The UI can disclose snapshot age and incomplete result sets. |
| API-005 | Add `GET /api/admin/drivers/{driverId}/tracking-snapshot` under the operations-admin policy. | Planned | A valid driver returns last-known location plus active ride/snapshot context; missing drivers return the established 404 shape. |
| API-006 | Tracking snapshot composition shall reuse the active-ride query/service and `IRideLiveTrackingSnapshotStore` rather than duplicating ride truth. | Planned | An active snapshot provides the same route phase/location semantics as the rider live flow. |
| API-007 | Exact-location responses shall include `Cache-Control: no-store` and shall not be cacheable by shared intermediaries. | Planned | Response headers and integration tests confirm no-store behavior. |
| API-008 | All API timestamps shall be UTC ISO-8601 values; frontend display shall use the repository's `DD-MM-YYYY` formatting standard. | Planned | Timestamp parsing is unambiguous and displayed date parts follow `DD-MM-YYYY`. |
| API-009 | Latitude shall be constrained to `[-90, 90]` and longitude to `[-180, 180]`; non-finite values shall be rejected. | Existing foundation / planned enforcement | Invalid driver writes and query bounds cannot enter the event or response contract. |

### 8.4 Real-time transport requirements

| ID | Requirement | Status | Acceptance criteria |
| --- | --- | --- | --- |
| RT-001 | Add a dedicated `AdminDriverLocationUpdated` event to `/hubs/admin`; do not overload the participant-facing `DriverLocationUpdated` event. | Planned | Existing rider/driver clients remain compatible and the admin receives the documented contract. |
| RT-002 | Replace or harden admin driver-room methods with `SubscribeDriverTracking(driverId)` and `UnsubscribeDriverTracking(driverId)`. | Planned | Methods validate ID, caller tier, driver existence, and per-connection subscription limits before group membership. |
| RT-003 | A shared `IAdminDriverTrackingPublisher` shall publish a normalised event to `admin_driver_tracking_{driverId}`. | Planned | Ride and REST producers emit the same DTO shape, source, timestamp, and state fields. |
| RT-004 | The existing on-ride RideHub update path shall publish to admins only after its primary ride/guest fan-out decision. | Planned | An admin publication failure does not suppress or fail rider tracking and is safely observed. |
| RT-005 | An accepted off-ride `PUT /api/drivers/location` write shall publish an admin event after persistence succeeds. | Planned | The admin never sees a position that failed to persist. |
| RT-006 | While an active ride stream is authoritative, REST writes shall not generate duplicate competing admin points. | Planned | A driver on a ride produces one ordered admin stream; source or timestamp deduplication is covered by tests. |
| RT-007 | The admin hub shall use the configured SignalR scale-out/backplane and shall not maintain process-local subscription truth as the source of authorisation. | Existing foundation / planned usage | Multi-instance delivery works without sticky sessions; each subscription is authorised from server identity/state. |
| RT-008 | Server event timestamps shall represent the accepted location observation/update time, not the later admin delivery time. | Planned | Client ordering and age remain stable across network delay and reconnect. |

### 8.5 Audit and privacy requirements

| ID | Requirement | Status | Acceptance criteria |
| --- | --- | --- | --- |
| AUD-001 | Tracking snapshot access and successful live subscription shall create audit records using the existing `AuditLog` infrastructure. | Planned | Audit records identify actor, driver, active ride if any, action, time, IP/user agent under existing conventions. |
| AUD-002 | Audit changes and application logs shall not contain latitude, longitude, polylines, tokens, or unnecessary driver/rider PII. | Planned | Automated assertions and log review find no exact coordinates in access audit payloads. |
| AUD-003 | Failed or forbidden subscription attempts shall be security-observable without echoing sensitive state to the caller. | Planned | Security telemetry distinguishes denial reasons internally while responses remain stable. |
| AUD-004 | Page closure/unsubscribe may be recorded best-effort; durable access/open audit must not depend on browser disconnect reliability. | Planned | Loss of a SignalR disconnect callback cannot erase the required access record. |
| AUD-005 | The feature shall not persist every live GPS event to `AuditLog`, `RideEvent`, or a new history table in version 1. | Planned constraint | Load testing confirms the live stream does not create a per-point database write. |

### 8.6 UX and accessibility requirements

| ID | Requirement | Status | Acceptance criteria |
| --- | --- | --- | --- |
| UX-001 | Map controls, cards, badges, buttons, icons, spacing, and colours shall reuse current admin design tokens and shared primitives. | Existing foundation / planned usage | No third styling or icon system is introduced. |
| UX-002 | Driver/ride states shall use text or icon labels in addition to colour. | Planned | Colour-vision-independent review can identify all states. |
| UX-003 | Marker actions and page controls shall be keyboard reachable with visible focus and accessible names. | Planned | Keyboard-only navigation can open a driver and use follow/refresh/back controls. |
| UX-004 | Status changes and connection failures shall be announced through an appropriate live region without announcing every GPS point. | Planned | Screen readers receive meaningful state changes without high-frequency noise. |
| UX-005 | Animation and marker movement shall respect reduced-motion preferences. | Planned | Reduced-motion mode updates location without animated travel. |
| UX-006 | Touch targets shall follow the established minimum sizing, and map controls shall not overlap at supported breakpoints. | Planned | Desktop and tablet responsive checks pass. |
| UX-007 | “Last reported” shall be shown as relative age with an exact `DD-MM-YYYY, HH:mm:ss` value available. | Planned | The label does not imply presence or misconduct and meets the repository date standard. |

## 9. Proposed API contracts

The examples are normative for meaning and casing. Final DTO names shall follow existing API naming conventions and generated JSON casing.

### 9.1 Driver map locations

`GET /api/admin/drivers/map-locations?city=Blantyre&status=online&status=on_trip`

```json
{
  "generatedAtUtc": "2026-08-25T12:00:00.000Z",
  "total": 2,
  "limit": 1000,
  "truncated": false,
  "drivers": [
    {
      "driverId": "00000000-0000-0000-0000-000000000001",
      "displayName": "Driver name",
      "status": "on_trip",
      "operationalState": "engaged",
      "activeRideId": "00000000-0000-0000-0000-000000000002",
      "rideStatus": "in_progress",
      "location": {
        "latitude": -15.7861,
        "longitude": 35.0058
      },
      "locationUpdatedAtUtc": "2026-08-25T11:59:58.000Z"
    }
  ]
}
```

Rules:

- `activeRideId` and `rideStatus` are nullable.
- Only drivers with a non-null, valid location are returned.
- Default inclusion is approved operational drivers. Requested status filters are allow-listed.
- Offline/old points, when requested or included, remain explicitly labelled last known.
- The server computes `operationalState`; the client does not reinterpret status enums.
- The response does not include phone numbers, email addresses, earnings, compliance records, or full ride history.

### 9.2 Selected-driver snapshot

`GET /api/admin/drivers/{driverId}/tracking-snapshot`

```json
{
  "generatedAtUtc": "2026-08-25T12:00:00.000Z",
  "driver": {
    "driverId": "00000000-0000-0000-0000-000000000001",
    "displayName": "Driver name",
    "status": "on_trip",
    "operationalState": "engaged",
    "vehicleSummary": "Registration and type already allowed to admins"
  },
  "location": {
    "latitude": -15.7861,
    "longitude": 35.0058,
    "heading": 172.4,
    "speed": 11.8,
    "timestamp": "2026-08-25T11:59:58.000Z",
    "source": "ride_snapshot"
  },
  "activeRide": {
    "rideId": "00000000-0000-0000-0000-000000000002",
    "status": "in_progress",
    "routePhase": "to_dropoff",
    "pickup": { "latitude": -15.79, "longitude": 35.01 },
    "destination": { "latitude": -15.75, "longitude": 35.03 },
    "routePolyline": "optional-existing-encoded-polyline",
    "etaSeconds": 420,
    "distanceMeters": 3100
  }
}
```

If there is no active ride, `activeRide` is `null` and ride-only location fields may be absent. Snapshot composition shall prefer the fresher valid ride snapshot while an active ride exists and fall back to `Driver.CurrentLocation` plus `CurrentLocationUpdatedAt` when needed.

### 9.3 Admin real-time event

Event: `AdminDriverLocationUpdated`

```json
{
  "driverId": "00000000-0000-0000-0000-000000000001",
  "rideId": "00000000-0000-0000-0000-000000000002",
  "driverStatus": "on_trip",
  "rideStatus": "in_progress",
  "operationalState": "engaged",
  "location": {
    "latitude": -15.7861,
    "longitude": 35.0058,
    "heading": 172.4,
    "speed": 11.8
  },
  "routePolyline": "optional-existing-encoded-polyline",
  "routePhase": "to_dropoff",
  "etaSeconds": 420,
  "distanceMeters": 3100,
  "source": "ride_signalr",
  "timestamp": "2026-08-25T11:59:58.000Z"
}
```

Allowed `source` values for version 1:

- `ride_signalr`: authoritative active-ride stream.
- `driver_rest`: accepted off-ride stored-location update.
- Snapshot-specific sources may appear only in REST snapshot DTOs, not as hub events.

Unknown future fields shall be ignored by the frontend. Unknown enum values shall render a safe “Unknown” state rather than failing the page.

## 10. Data requirements

### 10.1 Driver location timestamp

Add nullable `CurrentLocationUpdatedAt` to the `Driver` entity and map it to `drivers.current_location_updated_at`.

Requirements:

- Every successful driver location persistence shall set the point and timestamp in the same transaction/save operation.
- General `Driver.UpdatedAt` shall remain unchanged in meaning and shall not be used for location freshness after migration.
- Existing rows may be left null until their next accepted location update. If a one-time approximate backfill from `UpdatedAt` is chosen for map availability, responses shall identify it as approximate and the decision shall be documented in the migration. The preferred default is no misleading backfill.
- The existing spatial index on current location remains in use. Query-plan review shall determine whether a bounded composite/status-time index is justified; it shall not be added speculatively.
- No per-event history table is introduced in version 1.

### 10.2 Session breadcrumb

The admin page may retain a client-memory trail for the current session only:

- Default cap: 1,000 accepted points and no more than 30 minutes.
- Reset when the selected driver changes.
- Begin a new segment when the active ride ID changes or becomes null.
- Never write the trail to local storage, browser logs, analytics payloads, or the admin API.
- Use the existing completed-route/snapshot representation for durable ride route context where available.

## 11. Security requirements

| ID | Requirement |
| --- | --- |
| SEC-001 | API endpoints shall use the existing server-side admin-only policy restricted to `admin` and `super_admin`. |
| SEC-002 | Hub subscription methods shall re-check the admin-tier claim/authorisation; hub connection-level `PortalAdmin` access is not sufficient. |
| SEC-003 | Driver IDs, roles, active ride IDs, and status values supplied by the browser shall be treated as untrusted and verified from server state. |
| SEC-004 | A connection shall have a small server-enforced subscription limit; the version 1 UI uses one selected driver. |
| SEC-005 | Subscription attempts and snapshot calls shall be rate limited using existing API/hub protection patterns. |
| SEC-006 | Exact coordinates and routes shall not be logged, audited, placed in URLs, stored in browser persistence, or sent to unrelated telemetry. |
| SEC-007 | Error responses shall not disclose whether a forbidden corporate user guessed a valid driver or ride ID beyond established API semantics. |
| SEC-008 | SignalR groups shall use a dedicated server-generated prefix such as `admin_driver_tracking_{driverId}`. The client shall never provide the raw group name. |
| SEC-009 | Existing TLS, token transport, and authentication mechanisms shall remain intact. No Vite-exposed secret or unrestricted map credential shall be added. |
| SEC-010 | Corporate duty-of-care access shall remain tenant-scoped and separate; this feature shall not reuse its permissions to grant fleet-wide tracking. |

## 12. Non-functional requirements

| ID | Category | Requirement / measurable target |
| --- | --- | --- |
| NFR-001 | Performance | The map-location endpoint p95 server duration should be under 500 ms for the bounded production result set, excluding client network latency. |
| NFR-002 | Payload | The overview shall use a compact projection and enforce a default maximum of 1,000 drivers per response; the server shall disclose truncation. |
| NFR-003 | Dashboard load | Fleet overview generates at most one automatic request per active client per five minutes, excluding standard retries/focus recovery. |
| NFR-004 | Live latency | On-ride admin events should be emitted after the accepted ride event with less than 500 ms additional server-side processing at p95. This does not guarantee mobile/network delivery. |
| NFR-005 | Isolation | Admin publication failure shall not fail driver location persistence or participant-facing ride tracking. |
| NFR-006 | Scalability | Only explicit selected-driver subscriptions receive high-frequency events; the dashboard never joins every driver group. |
| NFR-007 | Memory | Frontend breadcrumbs and backend fallback snapshots remain bounded. Event handlers and subscriptions are released on navigation. |
| NFR-008 | Availability | Tracking shall bootstrap from the API when SignalR is unavailable and show degraded status rather than a blank or falsely live map. |
| NFR-009 | Consistency | Snapshot plus timestamp ordering shall converge the page after reconnect, duplicate delivery, or out-of-order delivery. |
| NFR-010 | Compatibility | Current rider and driver event contracts remain backward compatible; no mobile release is required for version 1. |
| NFR-011 | Accessibility | Controls meet current keyboard, focus, label, contrast, reduced-motion, and touch-target standards. |
| NFR-012 | Observability | Metrics shall cover snapshot traffic/latency/result count, subscriptions/denials, live publish failures, reconnect/resync, invalid events, and event age without coordinate labels. |
| NFR-013 | Privacy | Exact location is visible only while needed in the privileged UI and is not cached or persisted client-side. |
| NFR-014 | Maintainability | New API access remains in `src/api.ts`; server state remains in React Query; live lifecycle remains at the established SignalR boundary; presentation does not access infrastructure directly. |

## 13. Failure and recovery behavior

| Failure | Required behavior |
| --- | --- |
| Hotspot polygons succeed; drivers fail | Keep polygons visible, show driver-layer error and retry. |
| Drivers succeed; hotspot request fails | Preserve existing hotspot error behavior; do not misrepresent markers as hotspot results. |
| Tracking snapshot succeeds; hub fails | Show last-known snapshot, disconnected status, retry/resubscribe controls, and increasing update age. |
| Hub connects; snapshot fails | Do not call the view fully initialised. Accept valid selected-driver events but keep retrying the bounded snapshot according to standard query rules. |
| SignalR reconnects | Reauthorise/resubscribe, refetch snapshot, reject older events, and converge to the newest timestamp. |
| Driver app stops reporting | Keep last-known marker, show exact age and state-sensitive warning. Do not infer reason. |
| Driver changes ride state | Update badge/context atomically from server event or resync; start a new breadcrumb segment. |
| Admin permission is revoked | Subsequent API/hub authorisation fails; terminate subscription and return to the established forbidden flow. |
| Invalid coordinate/event | Ignore it, preserve last valid state, increment safe telemetry, and do not expose raw payload. |
| Admin publish bridge fails | Participant tracking/location persistence continues; log safe structured error and increment failure metric. |

## 14. Observability and operations

The backend shall expose or log safe structured measurements for:

- map snapshot request count, duration, result count, and truncation count;
- tracking snapshot count, duration, source selected, and active-ride presence;
- active selected-driver subscriptions and denied/limited subscriptions;
- admin event publication count/failure by source (`ride_signalr` or `driver_rest`);
- event-to-publication delay buckets without driver IDs or coordinates as metric labels;
- reconnect/resubscribe and snapshot-resync outcomes;
- rejected invalid/out-of-order frontend event counts through the existing error-reporting approach, without raw payloads.

Operational dashboards and alerts shall avoid high-cardinality driver/ride identifiers as metric dimensions. Audit records, rather than metrics, provide actor-to-driver traceability.

## 15. Verification requirements

### 15.1 Backend automated verification

- Admin and super-admin endpoint success.
- Corporate admin, driver, rider, and anonymous denial.
- Hub method-level denial even when the caller can connect under the broader portal policy.
- Map query status/city/bounds validation, paging/limit, and truncation.
- Null and invalid location exclusion.
- `CurrentLocationUpdatedAt` set only on successful persistence.
- Snapshot selection between active ride store and driver persisted point.
- No-store response headers.
- Ride event normalisation and off-ride REST publication.
- No duplicate REST event while the active ride stream is authoritative.
- Admin publish failure cannot fail rider event delivery or REST persistence.
- Audit record content and explicit absence of coordinates/polyline.
- Subscription limit, driver existence validation, cleanup, and reconnect behavior.

### 15.2 Admin verification

- Heatmap behavior remains unchanged with layer enabled/disabled.
- Initial and five-minute React Query request behavior.
- Partial failure does not blank the other map layer.
- Marker accessible name, status text, popup/action, and route navigation.
- Tracking loading, no-location, off-ride, on-ride, stale, error, forbidden, and not-found states.
- Out-of-order/duplicate event rejection.
- Follow mode, manual pan, reduced motion, route transition, reconnect/resync, and unmount cleanup.
- Desktop and tablet layout; dark and light theme map/control visibility.
- Date display uses `DD-MM-YYYY`.

The admin repository currently has no configured automated test script. Implementation shall run the configured `npm run lint` and `npm run build`. A frontend test harness shall be added only if separately approved or included in implementation scope; otherwise the gap and manual verification evidence shall be reported.

### 15.3 Cross-client regression

- Existing rider receives the unchanged nested `DriverLocationUpdated` ride event.
- Existing driver can use its current REST and SignalR calls without a mobile update.
- Redis-backed multi-instance SignalR behavior continues to deliver participant and admin events.

## 16. Rollout and compatibility

1. Deploy the additive backend migration, DTOs, endpoints, publisher, and hardened hub methods first.
2. Verify endpoint policy, live publication isolation, and mobile compatibility in a non-production environment.
3. Deploy the admin overview layer and tracking route after backend readiness.
4. Start with operations-admin access and a bounded city/driver cohort if a server feature flag is available.
5. Monitor snapshot p95, result truncation, admin publish failure, hub connection count, and event age.
6. Roll back the UI exposure/server feature flag if necessary. The nullable timestamp column is additive and may safely remain during rollback.

The rollout shall not require driver or rider clients to update. The new admin event uses a distinct name, so old clients ignore it.

## 17. Traceability matrix

| Product goal | Requirements |
| --- | --- |
| Bring known driver locations into the hotspot heatmap | MAP-002 through MAP-012, API-001 through API-004 |
| Refresh overview every five minutes through the API | MAP-003, MAP-004, NFR-003 |
| Click a driver and open full-screen tracking | MAP-008, TRK-001 through TRK-003, TRK-014 |
| Track as often as locations are sent | RT-001 through RT-008, TRK-004, TRK-010, cadence model |
| Be aware of on-ride versus off-ride behavior | TRK-005 through TRK-007, API-006, cadence model |
| Improve ride auditability | TRK-004 through TRK-006, AUD-001 through AUD-005 |
| Reuse what exists | MAP-001, API-006, RT-004, RT-007, NFR-010, NFR-014 |
| Protect privileged location data | Access matrix, AUD requirements, SEC-001 through SEC-010 |

## 18. Decisions adopted for version 1

| Decision | Rationale |
| --- | --- |
| “Full screen” means full available admin content viewport, with optional browser fullscreen as a later enhancement. | Preserves the authenticated shell, navigation, and audit context. |
| Five-minute refresh applies to the fleet overview, not the selected-driver hub. | Prevents fleet-wide real-time fan-out while meeting the requested API cadence. |
| Selected tracking is event-driven plus snapshot recovery. | Matches the varying mobile send behavior and existing architecture. |
| No durable per-point GPS archive. | Avoids a new privacy/retention subsystem and high write amplification; current need is live audit context. |
| A dedicated location timestamp is required. | General entity updates cannot safely represent GPS freshness. |
| The admin gets a dedicated event and group. | Preserves rider compatibility and enforces a separate privileged boundary. |
| Operations admins only. | Exact fleet-wide driver location exceeds current corporate-admin scope. |
| Existing legacy `AdminLiveMap` is mined for reusable presentation details but not activated as-is. | It has no snapshot bootstrap, expects the wrong payload, and mixes a fleet SignalR stream with dashboard state. |

## 19. Open product questions that do not block version 1 design

- Whether offline drivers are hidden by default or shown for a configurable last-known window.
- The final production driver result cap after measuring expected city fleet sizes; 1,000 is the proposed starting maximum.
- Whether rider name is necessary in the tracking side panel or ride ID/status is sufficient for least-privilege auditing.
- Whether a future, separately governed location-history retention feature is required for retrospective investigations.

## 20. Glossary

| Term | Meaning |
| --- | --- |
| Active ride | A ride not in a terminal completed/cancelled state and assigned to the selected driver. |
| Admin tracking publisher | Planned backend service that normalises accepted ride and REST location updates for an admin-only SignalR group. |
| Driver map snapshot | Bounded API response containing compact last-known driver positions and operational state for the overview. |
| Freshness | Age of the last accepted location observation; it is not the same as online presence. |
| H3 hotspot | Existing backend-generated hexagonal aggregate used to visualise historical demand/performance. |
| Last known | Most recent persisted or snapshotted valid coordinate; not necessarily current. |
| Live snapshot | Existing short-lived active-ride state used to bootstrap/recover real-time tracking. |
| Operational state | Server-derived presentation state such as available, engaged, offline, or inconsistent/unknown. |
| Selected-driver subscription | Admin hub group membership for one explicitly tracked driver. |
| Source of truth | Server-side driver, ride, and snapshot state, not client-provided role/status/ride fields. |

## 21. Implementation and verification disposition

| Requirement area | Disposition | Evidence |
| --- | --- | --- |
| MAP-001–MAP-012 | Implemented | `HotspotHeatmap` retains the existing H3 request/polygon path and composes a separately queried, filterable driver-marker layer at the five-minute slow polling tier. |
| TRK-001–TRK-014 | Implemented | The admin-tier `/drivers/:driverId/live-tracking` route bootstraps a selected-driver snapshot, renders ride/driver/freshness context, bounds breadcrumbs, supports follow/resync, and links to existing driver and ride audit views. |
| API-001–API-009 | Implemented | Bounded map and selected snapshot endpoints, strict filters, no-store responses, server-derived state, current-location timestamp, and active-ride snapshot reuse are present in the API. |
| RT-001–RT-008 | Implemented | Existing on-ride and off-ride ingestion paths publish to a dedicated selected-driver group. Reconnect resubscription, timestamp ordering, invalid-payload rejection, terminal-state resync, and publisher failure isolation are implemented. |
| AUD-001–AUD-005 and SEC-001–SEC-010 | Implemented | Admin-only endpoint/hub authorization, bounded subscriptions, rate controls, coordinate-free access audits, no-store HTTP policy, and safe logging are enforced server-side. |
| UX-001–UX-007 | Implemented in code | The page uses the current admin shell, map stack, controls, semantic colour tokens, keyboard-operable marker navigation, accessible labels/live state, and DD-MM-YYYY formatting. Visual browser QA could not run because no in-app browser runtime was connected. |
| NFR-001–NFR-014 | Code controls implemented; runtime measurements pending | Query caps, spatial bounds, bounded client history, single-driver fan-out, Redis-compatible SignalR groups, and unchanged mobile contracts are implemented. Snapshot latency, production fleet truncation, scale-out behaviour, and responsive visual checks remain staging/rollout measurements. |

The focused backend tracking suite passes 27 of 27 tests. Both backend projects build with zero warnings/errors. The admin lint, TypeScript/Vite production build, and dependency installation checks pass. Applying migration `145_AddDriverCurrentLocationUpdatedAt.sql`, staging smoke tests with current mobile builds, and rollout telemetry verification remain release gates rather than missing implementation work.

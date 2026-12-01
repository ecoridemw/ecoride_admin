# Implementation Plan: Ride Stops in Admin Ride Audit & Route Map

## Overview

Wire booked intermediate ride stops (`Ride.Stops`), driver stop completion progress (`Ride.CompletedStopCount`, `Ride.StopProgressUpdatedAt`), and stop fare surcharges (`Ride.StopsSurcharge`) through `ecoride` and `ecoride_admin` so operations admins see stops in Admin Ride Details (Route + Payment & Fare) and numbered stop markers (`1`..`3`) on the interactive Route Snapshot map.

Tasks are tracked on GitHub Project #1 (`ecoridemw ecoride project`) across two repository stacks.

## Architecture Decisions

- **No database migrations:** `Ride.Stops` (`jsonb`), `Ride.CompletedStopCount`, `Ride.StopProgressUpdatedAt`, and `Ride.StopsSurcharge` already exist on `Ride`.
- **Single tolerant stop JSON parser (`RideStopJsonParser`):** `services/api/Utils/RideStopJsonParser.cs` parses `Ride.Stops` safely via `JsonDocument`, accepts camelCase, PascalCase, and legacy `lat`/`lng` keys, validates finite coordinates (`-90..90`, `-180..180`), caps at 3 stops, clamps `CompletedStopCount` to `0..stops.Count`, and never throws on null/empty/malformed JSON.
- **Additive, backward-compatible wire contracts:**
  - `AdminLiveRideResponse` adds `Stops` (`AdminRideStopDto[]`), `CompletedStopCount` (`int`), `StopProgressUpdatedAt` (`DateTime?`), and `StopsSurcharge` (`decimal?`, preserving `null` vs `0`).
  - `AdminRouteSnapshotPoisDto` adds `IReadOnlyList<AdminRouteStopPoiDto> Stops { get; init; } = [];` so positional constructors remain source- and wire-compatible.
  - Frontend types treat all new fields as optional for safe mixed deployment.
- **Scope confirmed by owner:** Static route-map PNGs (`route-map.png` / `cancelled-route-map.png`) and Corporate Admin Rides text fields remain out of this pass (`CorporateRideDetailsPanel` still gains stop map markers automatically via `/route-snapshot`).
- **UI & map rules:** Amber `.admin-route-endpoint--stop` (`#d97706`) numbered markers (`1`, `2`, `3`), stop coordinates seeded into both `defaultBounds` and `maxBounds`, zero rounded cards (`DetailItem`, `DetailSection`, `CoordinateLink`, `formatMoney`, `formatDate` `DD-MM-YYYY`).

## Task List & Stacks

### Stack 1: `ride-stops-api` (`ecoridemw/ecoride`)

1. **Layer 1 (Size S):** [ecoridemw/ecoride#313](https://github.com/ecoridemw/ecoride/issues/313) — Shared `RideStopJsonParser` + expose `Stops`, `CompletedStopCount`, `StopProgressUpdatedAt`, `StopsSurcharge` on `AdminLiveRideResponse` via `AdminLiveRideMapper`. Branch: `kabwe/ride-stops-dto` (base: `main`).
2. **Layer 2 (Size M):** [ecoridemw/ecoride#314](https://github.com/ecoridemw/ecoride/issues/314) — Expose `Stops` POIs on `AdminRouteSnapshotPoisDto` and `AdminRideRouteSnapshotService` (`defaultBounds`, `maxBounds`, `DriverSegments`). Branch: `kabwe/ride-stops-snapshot` (base: `kabwe/ride-stops-dto`).
3. **Checkpoint C1 (Project #1 draft item `PVTI_lADOE8qLY84BrSWZzhLysFo`):** Backend build + focused `dotnet test` + independent review MERGE on `#313` and `#314`.

### Stack 2: `ride-stops-admin` (`ecoridemw/ecoride_admin`)

1. **Layer 1 (Size M):** [ecoridemw/ecoride_admin#335](https://github.com/ecoridemw/ecoride_admin/issues/335) — `AdminLiveRide` / `AdminRideRouteSnapshot` TS types, `ride-route-snapshot.ts` fallback/merge/bounds + Vitest tests, numbered stop markers & CSS on `RideRouteSnapshotMap`. Branch: `kabwe/ride-stops-map` (base: `main`).
2. **Layer 2 (Size M):** [ecoridemw/ecoride_admin#336](https://github.com/ecoridemw/ecoride_admin/issues/336) — Ride Details Route stops (`rides-activity-page.tsx`), `Stops Surcharge` (`ride-fare-evidence.tsx`), and browser/SSR verification (`scripts/check-ride-route-snapshot.mjs`, `scripts/check-rides-activity-live.mjs`). Branch: `kabwe/ride-stops-details` (base: `kabwe/ride-stops-map`).
3. **Checkpoint C2 (Project #1 draft item `PVTI_lADOE8qLY84BrSWZzhLysNI`):** Vitest + `npm run build` + browser/SSR checks + light/dark/mobile visual check + independent review MERGE on `#335` and `#336`.

## Risks and Mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| Malformed/legacy `Ride.Stops` JSON crashes admin ride endpoints | High | `RideStopJsonParser` catches parse errors, validates finite bounds, handles camelCase/PascalCase/`lat`+`lng`, returns empty list safely. |
| Breaking positional `AdminRouteSnapshotPoisDto` callers | Medium | `Stops` added as `init`-only property defaulting to `[]`. |
| Mixed deployment order | Medium | All frontend stop fields optional; deploy `ecoride` before `ecoride_admin`. |

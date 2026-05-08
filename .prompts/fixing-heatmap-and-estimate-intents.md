# Task - Fixing Estimate Intent Heatmap and Estimate Intents in Driver-Admin

This is is two-layer problem, similar to the previous one regarding the heatmap and estimate intents in the driver-admin platform. The first layer is to fix the heatmap and estimate intents themselves in the driuver-admin, and the second layer includes the serices/api where the estimate intents ar stored and disperesed. 

Act as a principal software engineer and provide a good prompts for fixing a few issues we are having in our ecoride driver-admin estimate intent and heatmap implementation. These issues include:

- We have now pushed an api-worker to our azure vm. We need desperately to enhance the estimate intents properly in the worker - we had started implementing something but did not finish it
- In order to pre-fill the database with estimate intents, we will create a ps1 script and admin controller endpoint that can pre-fill random estimates for 40 locations around Blantyre, then collate these into our estimate intents db context. This admin controller endpoint must require a bearer token jwt.
- We will then test if the estimate intents are popping up in the openstreetmap heatmap in the driver-admin, and if they are being stored properly in the database.
- We must properly wire in the visualisation in the heatmap in the driver-admin, and ensure that the estimate intents are being shown appropriately on the map with the correct radius and color based on the estimated demand.
- If they are not, we can then debug the UX visualisations.
- The estimate intents should be painted in a zoom aware fashion - i.e. mus tbe same size relative to the map objectieve lat lngs not blow up when we zoom i or out liek a map marker does

## To do

- No toy implementations, we want to solve real-problems with real solutions that can be implemented in the codebase and deployed to production.
- If changes require architectural changes, first let me review them and then we push them into the exisitng architecture
- Read the current architecture then spit out a prompt which encapsulates all the issues outlined above, I will then use this prompt to make a detaield plan and then we can execute on it together
- Context
  - api: ecoride/services/api (.net 8 C# backend, pgsql database, REST API, servicebus message queue, singalr realtime adminhub and ridehub)
  - admin: ecoride/driver-admin (typescript with vite, react, tailwind etc., pure dashboard style app for internal use by the ecoride team to manage drivers, rides, and platform configs)
- If you believe using google maps instead of openstreetmap will solve the problem better, then we can also explore that as an option, we are open to alternatives and improvements

## To not do

- No hallucination, if unclear please ask for clarification.

---
## Engineering Prompt

Act as a principal software engineer working inside the Ecoride monolith and admin dashboard. Read the existing implementation first and then produce a detailed execution plan to harden, complete, and validate the estimate-intent and hotspot heatmap pipeline end to end.

### System context:

- Backend: ecoride/services/api, .NET 8 ASP.NET Core monolith, PostgreSQL, EF Core, Hangfire workers, Service Bus capable deployment, REST API, SignalR hubs.
- Admin frontend: ecoride/driver-admin, React + TypeScript + Vite + Tailwind + Leaflet/OpenStreetMap.
- Rider producer: estimate intents are emitted from the rider app and posted into the backend.
- Existing architecture already includes:
  - raw estimate-intent ingestion endpoint
  - estimate_intents table
  - daily hotspot aggregation service
  - daily hotspot worker
  - admin hotspot visualization endpoints
  - Leaflet heatmap rendering using H3 polygon boundaries

Your job is not to invent a new greenfield design. Your job is to inspect what exists, identify what is incomplete or incorrect, and propose production-grade fixes with minimal architectural churn unless a clear architectural change is justified.

### Objectives:

1. Audit the full estimate-intent pipeline:
   - rider/app event emission
   - API ingestion and validation
   - database persistence in estimate_intents
   - worker or batch aggregation into daily_hotspots
   - admin API visualization payloads
   - driver-admin heatmap rendering and UX behavior
2. Determine what the Azure VM worker is currently doing versus what it should be doing for estimate intents and hotspot aggregation.
3. Propose how to finish the worker-side implementation without duplicating responsibilities between real-time ingestion and daily/batch aggregation.
4. Design a secure admin-only backfill flow that can prefill realistic estimate intents for roughly 40 locations around Blantyre.
5. Ensure the heatmap visualizes demand correctly with appropriate color, intensity, aggregation semantics, and zoom-aware geometry.
6. Define a verification plan to prove that:
   - intents are being recorded
   - intents are being aggregated
   - hotspot visualization payloads are correct
   - the admin UI renders them correctly
   - the data survives real deployment conditions on the Azure VM

### Hard requirements:

- No toy implementations.
- No fake abstractions.
- No rewriting working systems just because they are imperfect.
- Reuse the existing Recommendations, Hotspot, Admin, Hangfire, and driver-admin map architecture where reasonable.
- If a meaningful architecture change is required, identify it explicitly and separate it from the default low-risk implementation path so it can be reviewed before coding.
- The admin backfill endpoint must require bearer JWT auth and be restricted to admin users.
- The backfill solution must include an operational script, likely PowerShell, that can call the endpoint safely in real environments.
- Preserve OpenStreetMap/Leaflet unless you can make a concrete technical case that Google Maps solves a real problem that Leaflet cannot solve in this implementation.
- The heatmap must be zoom aware in geographic terms: demand areas should remain map-space polygons or area overlays, not behave like markers that visually blow up or shrink incorrectly with zoom.

### Specific things to inspect in the existing code:

- How estimate intents are currently recorded and whether the payload is sufficient
- Whether estimate intents are treated as raw events, weighted aggregates, or mixed with completed rides
- Whether the batch builder uses the right date windows, H3 resolution, weighting, and upsert behavior
- Whether the visualization endpoint exposes enough information to debug empty or misleading maps
- Whether the current admin heatmap is actually using polygon boundaries from H3 or falling back to approximations
- Whether the current color mapping and normalization produce misleading visuals
- Whether there is any mismatch between raw estimate_intents and daily_hotspots that would cause “data exists but map looks empty”
- Whether Blantyre-specific seeding needs place presets, bounding boxes, named landmarks, or clustered synthetic demand curves
- Whether the worker on Azure VM should actively build daily hotspots, on-demand hotspots, or just process queue messages while Hangfire handles aggregation
- Whether observability is sufficient to diagnose failures in production

### Deliverables:

1. A concise architecture audit of the current implementation:
   - what already exists
   - what is partially implemented
   - what is missing
   - what is incorrect
   - what should not be changed
2. A phased implementation plan with concrete files, endpoints, services, UI components, scripts, and tests to modify.
3. A clear recommendation for worker responsibilities:
   - what should remain request-time
   - what should remain batch/Hangfire
   - what, if anything, should move into the Azure worker
4. A design for an admin-only backfill endpoint:
   - request contract
   - auth/authorization rules
   - data generation strategy for about 40 Blantyre locations
   - idempotency or repeat-run behavior
   - safeguards to prevent accidental misuse in production
5. A PowerShell script plan that:
   - authenticates
   - calls the admin endpoint
   - supports environment-specific base URLs and bearer token input
   - prints useful success/failure output
6. A frontend validation plan for the driver-admin heatmap:
   - what API call it uses
   - what map layer type it should render
   - how color and radius/intensity should be computed
   - how to verify zoom behavior
   - how to debug “data exists but nothing visible”
7. A database validation plan with SQL queries for:
   - raw estimate intents
   - aggregated daily hotspots
   - date range sanity checks
   - top Blantyre cells by score
8. A test plan covering:
   - backend unit/integration tests
   - admin endpoint auth tests
   - manual API verification
   - frontend verification steps
   - deployment verification on Azure VM
9. A risk section describing:
   - data skew from synthetic seed data
   - duplicate aggregation
   - bad normalization making the heatmap misleading
   - H3 resolution mismatch
   - empty-map false negatives caused by date filters, bounds, or normalization
10. A final implementation recommendation with:
   - default low-risk path
   - optional architecture-improvement path
   - explicit tradeoffs

### Output format:

- Start with “Current state observed”
- Then “Gaps and likely root causes”
- Then “Recommended implementation plan”
- Then “Validation plan”
- Then “Architectural changes requiring approval”
- Then “Open questions”
- Be concrete, file-aware, and implementation-aware.
- Do not hallucinate missing systems. If something is unclear, say so and identify the exact file or runtime check needed to resolve it.

---

**Current State Observed**

- Raw estimate intents already exist end to end. The rider app records a destination-view event from the confirm-ride page and posts it to the recommendations API in confirm_ride_page.dart and api_service.dart. The backend accepts that event in RecommendationsController.cs and persists it through HotspotRecommendationsService.cs into the `estimate_intents` table created by 054_EstimateIntents.sql.

- Daily hotspot aggregation already exists. The service in HotspotRecommendationsService.cs combines completed rides and estimate intents into H3 buckets and stores results in `daily_hotspots`. The recurring Hangfire job is DailyHotspotsBuilder.cs, registered in Program.cs.

- Admin visualization already exists. The admin controller exposes build and visualization endpoints in AdminController.cs, and the dashboard renders polygonal hotspot layers in hotspot-heatmap.tsx. The dashboard default city is already Blantyre in dashboard-page.tsx, so this is not starting from the wrong map center.

- The zoom-aware geometry choice is already correct and should not be changed. The current admin map uses H3 polygon boundaries rather than marker-like circles, which is the right model for stable area overlays on Leaflet/OpenStreetMap. There is no current technical reason to switch to Google Maps.

- What is partially implemented: the current system records intents and aggregates them, but it does not expose enough separation, observability, or admin tooling to prove that estimate intents specifically are contributing correctly. The aggregate model currently blends rides and intents into one score, the visualization contract is thin for debugging, and there is no admin seed/backfill flow.

- What appears incorrect or risky:
  - The metric named `ride_count` in HotspotVisualizationService.cs is not a pure ride count once estimate intents are weighted into `Score`. It is effectively a blended demand score.
  - The frontend ignores backend-provided color and recomputes its own color scale in hotspot-heatmap.tsx, which creates drift between backend semantics and frontend rendering.
  - The frontend has a fallback approximate hexagon in hotspot-heatmap.tsx. If boundary computation fails, the UI can still render something misleading instead of surfacing a data problem.
  - Aggregation and scheduling are UTC-based in HotspotRecommendationsService.cs and Program.cs. If operators think in Malawi local time, day-boundary expectations will drift by 2 hours.
  - There is no code evidence that the Azure worker currently owns estimate-intent processing. The code shows Hangfire-based hotspot building in the API app, not a dedicated Service Bus consumer for intents.

- What should not be changed by default:
  - Keep request-time raw intent persistence.
  - Keep H3-based aggregation.
  - Keep Leaflet/OpenStreetMap polygon rendering.
  - Keep admin visualization under `AdminOnly`.
  - Keep Hangfire/manual rebuild as the primary aggregation model unless there is a clear need for near-real-time hotspot materialization.

**Gaps And Likely Root Causes**

- The biggest product gap is observability, not missing plumbing. You already have the path from rider to DB to aggregate to admin map. What you do not have is a clean way to answer “are estimate intents contributing correctly?” because `daily_hotspots` currently stores one blended `Score` rather than separate `completed_ride_count`, `estimate_intent_count`, and `weighted_score`.

- The biggest semantic bug is naming. `ride_count` is misleading once it includes weighted estimate intents. That will confuse debugging, API consumers, and admin users. The map may be “correct” while still appearing wrong because the metric label promises something more specific than the data actually is.

- The likely UX/debugging root causes for “data exists but map looks empty” are:
  - date-window mismatch from UTC aggregation versus Malawi operator expectations
  - filtered/normalized values being visually muted because backend normalization is computed before frontend-specific filtering behavior
  - boundary fallback rendering approximate cells instead of failing loudly
  - no fit-to-data behavior on the map, so valid cells can still be off-screen if the selected city or date range drifts

- The worker question is unresolved in deployment, not in code. Static code shows hotspot aggregation is Hangfire-driven in the API application. It does not show an estimate-intent queue consumer. To confirm what the Azure VM worker is doing, inspect the deployed `SERVICE_ROLE`, Hangfire server enablement, and actual process list for the VM. The relevant configuration anchor is Program.cs.

- The current raw intent payload is sufficient for basic demand mapping, but weak for operational diagnostics. The schema in EstimateIntent.cs only stores `user_id`, coordinates, label, and timestamp. That is enough to aggregate demand hotspots, but not enough to distinguish seeded data, app source, ride type, or batch provenance without additional metadata.

- The current heatmap implementation is geographically correct in principle, but the rendering contract is split across backend and frontend. The backend computes normalized values and color in HotspotVisualizationService.cs, while the frontend ignores the backend color and applies a separate scale in hotspot-heatmap.tsx. That is unnecessary divergence.

**Recommended Implementation Plan**

1. Phase 1: Harden the data model and semantics without changing the overall architecture.
- Add additive aggregate fields to `daily_hotspots` so the system can distinguish real rides from estimate-intent demand:
  - `completed_ride_count`
  - `estimate_intent_count`
  - `weighted_score`
- Keep the existing `Score` temporarily for backward compatibility, but treat it as deprecated once `weighted_score` is available.
- Files to modify:
  - DailyHotspot.cs
  - EcorideDbContext.cs
  - new SQL migration under Migrations
  - HotspotRecommendationsService.cs
  - HotspotVisualizationDto.cs
  - HotspotVisualizationService.cs
- Rename or supplement the current `ride_count` metric with something honest:
  - `weighted_demand`
  - `completed_ride_count`
  - `estimate_intent_count`
  - keep earnings and km metrics

1. Phase 2: Tighten ingestion and add observability.
- Keep raw intent writes request-time in RecommendationsController.cs and HotspotRecommendationsService.cs.
- Add structured logging around:
  - accepted estimate intent count
  - invalid coordinate rejects
  - per-day build summary: rides counted, intents counted, cells emitted
- Add low-cost validation to the ingestion path:
  - label trim and max length
  - reject zero/NaN/invalid coordinates
  - log duplicate bursts if the same user posts the same rounded lat/lng repeatedly in a short window
- If you want reliable seed/backfill traceability, add additive raw-event metadata:
  - `source`
  - `seed_batch_id`
  - `seeded_by_admin_id`
- This is the cleanest way to support idempotency and later cleanup. It is additive, not a redesign.

1. Phase 3: Make hotspot visualization debuggable and consistent.
- Extend the admin visualization response to include:
  - `completedRideCount`
  - `estimateIntentCount`
  - `weightedScore`
  - optional `label`
  - optional `debug` block with date range, resolution, normalization min/max, and source counts
- Use the backend-provided color or normalized value as the single source of truth. Do not keep independent color math in the frontend.
- Remove the approximate boundary fallback as the normal path. If `boundary` is missing, surface a visible warning and log it rather than drawing synthetic geometry.
- Files to modify:
  - HotspotVisualizationService.cs
  - hotspot-heatmap.tsx
  - api.ts

1. Phase 4: Add a secure admin-only backfill flow for Blantyre.
- Add a dedicated endpoint, preferably under the existing admin hotspot surface:
  - `POST /api/admin/hotspots/estimate-intents/backfill`
- Request contract:
  - `profile`: `"blantyre-core"`
  - `siteCount`: default `40`
  - `intentsPerSiteMin`
  - `intentsPerSiteMax`
  - `startUtc`
  - `endUtc`
  - `jitterRadiusMeters`
  - `seed`
  - `dryRun`
  - `replaceExistingSeedBatch`
  - `reason`
- Auth and authorization:
  - keep it under AdminController.cs or a dedicated admin hotspots controller with `[Authorize(Policy = "AdminOnly")]`
  - bearer JWT required
  - log `adminId`, request parameters, and resulting batch ID
- Data generation strategy:
  - use a curated Blantyre preset catalog of approximately 40 known high-traffic nodes and zones
  - examples: Limbe, Ginnery Corner, Blantyre CBD, Chichiri, Ndirande, Kanjedza, Mbayani, Soche, Chirimba, Chileka corridor
  - apply bounded geographic jitter around each anchor so points look like demand clouds, not exact duplicates
  - skew the counts so some clusters are intentionally hotter than others
  - optionally bias by commuting windows
- Repeat-run behavior:
  - preferred path: tag each generated row with `seed_batch_id` and `source='admin_backfill'`
  - endpoint can support `dryRun` and `replaceExistingSeedBatch`
  - without metadata, cleanup and idempotency will be weak
- Safeguards:
  - hard cap total generated records per call
  - explicit confirmation requirement in production
  - environment allowlist config if desired
  - audit log every invocation

1. Phase 5: Add the operational PowerShell script.
- Put it under something like:
  - scripts
- Script responsibilities:
  - accept `BaseUrl`, `BearerToken`, `Profile`, `SiteCount`, `StartUtc`, `EndUtc`, `DryRun`, `Seed`
  - build request JSON
  - call the admin endpoint
  - print HTTP status, batch ID, generated row count, and any error payload
  - support staging and production via parameters, not hardcoded URLs
- If login automation is already messy, do not make the script obtain tokens itself initially. Low-risk path is to accept an externally supplied bearer token and fail fast if missing.

1. Phase 6: Frontend heatmap hardening.
- Keep polygon rendering. Do not switch to circle markers.
- Add fit-to-data behavior after successful fetch so returned cells are always visible.
- Add a compact debug strip above the map:
  - date range
  - resolution
  - metric
  - total hexagons
  - source counts when available
- Add metric choices that reflect real semantics:
  - `weighted_demand`
  - `completed_ride_count`
  - `estimate_intent_count`
  - `total_earnings`
  - `total_km`
- Use backend normalization or backend color directly.
- Keep Blantyre as the dashboard default, which already exists in dashboard-page.tsx.

1. Phase 7: Worker responsibility decision.
- Request-time responsibilities:
  - raw estimate-intent write only
  - no queue required
- Batch/Hangfire responsibilities:
  - build daily or date-range hotspot aggregates
  - rebuilds after backfill
  - admin-triggered rebuilds
- Azure worker responsibilities by default:
  - none for estimate-intent ingestion
  - none for hotspot visualization
  - only run hotspot aggregation if that worker is intentionally hosting the Hangfire server
- Default recommendation:
  - keep hotspot building as Hangfire-owned batch work
  - do not move estimate intents into Service Bus
  - do not invent a new worker consumer unless you truly need near-real-time hotspot materialization
- Optional improvement path:
  - designate one worker node as the single Hangfire execution host for hotspot builds
  - this is an ops/deployment decision, not a code necessity

**Validation Plan**

- Backend/API verification:
  - record a real estimate intent from the rider flow and confirm it lands in `estimate_intents`
  - trigger a date-range hotspot rebuild from the admin endpoint
  - fetch `/api/admin/hotspots/visualization`
  - verify the returned hexagons and source counts match the seeded/raw event totals

- Database validation queries:
```sql
-- Raw estimate intents over the last 7 days
select
  date_trunc('hour', created_at) as hour_utc,
  count(*) as intent_count
from estimate_intents
where created_at >= now() - interval '7 days'
group by 1
order by 1 desc;

-- Basic sanity for raw intent storage
select
  count(*) as total_intents,
  min(created_at) as first_intent_utc,
  max(created_at) as last_intent_utc,
  min(latitude) as min_lat,
  max(latitude) as max_lat,
  min(longitude) as min_lng,
  max(longitude) as max_lng
from estimate_intents;

-- Yesterday raw intents versus yesterday aggregate rows
with raw as (
  select count(*) as raw_intents
  from estimate_intents
  where created_at >= date_trunc('day', now() at time zone 'utc') - interval '1 day'
    and created_at <  date_trunc('day', now() at time zone 'utc')
),
agg as (
  select
    count(*) as hotspot_rows,
    sum(score) as blended_score_sum
  from daily_hotspots
  where hotspots_date = current_date - 1
)
select * from raw cross join agg;

-- Daily hotspot coverage by day and resolution
select
  hotspots_date,
  h3_resolution,
  count(*) as hex_count,
  sum(score) as total_score,
  sum(total_earnings) as total_earnings,
  sum(total_km) as total_km
from daily_hotspots
where hotspots_date >= current_date - 14
group by hotspots_date, h3_resolution
order by hotspots_date desc, h3_resolution;

-- Top Blantyre cells by score
select
  hotspots_date,
  h3_resolution,
  hex_id,
  label,
  latitude,
  longitude,
  score,
  total_earnings,
  total_km
from daily_hotspots
where latitude between -16.10 and -15.60
  and longitude between 34.80 and 35.20
order by hotspots_date desc, score desc
limit 50;
```

- Frontend verification steps:
  - Load the dashboard and confirm the selected city is Blantyre.
  - Fetch hotspot data for the same date window used in SQL validation.
  - Verify returned hexagons are visible without manual panning if fit-to-data is implemented.
  - Switch metrics between weighted demand, estimate intents, and rides.
  - Confirm polygons keep geographic shape across zoom levels and do not behave like markers.
  - Confirm hover/popup values match API payloads exactly.

- Backend test plan:
  - Add service tests around aggregation math in a new file such as:
    - `services/api.Tests/Unit/Services/HotspotRecommendationsServiceTests.cs`
    - `services/api.Tests/Unit/Services/HotspotVisualizationServiceTests.cs`
  - Add controller auth tests for the admin backfill endpoint:
    - unauthorized
    - non-admin forbidden
    - valid admin success
  - Add integration tests for:
    - raw estimate-intent POST
    - backfill endpoint
    - build-range endpoint
    - visualization endpoint after seeded data

- Manual API verification:
  - POST one raw estimate intent
  - verify DB row
  - POST admin backfill in dry-run
  - POST admin backfill real run
  - POST build-range
  - GET visualization
  - compare with SQL

- Azure VM deployment verification:
  - confirm deployed process mode and env vars for the VM
  - confirm whether Hangfire server is enabled where hotspot jobs are expected to run
  - tail application logs during backfill and during rebuild
  - verify no duplicate job execution across nodes
  - run the PowerShell backfill script against the VM with a bearer token and confirm response plus DB effects

- Risks to watch:
  - synthetic seed data skewing operator perception if not tagged clearly
  - duplicate aggregation if multiple Hangfire hosts run the same recurring job without expected coordination
  - `ride_count`/`score` naming confusion causing false bug reports
  - H3 resolution mismatch between seeded density and chosen visualization resolution
  - UTC/CAT date-window mismatch making valid data appear absent
  - frontend normalization/color drift if backend and frontend both continue to own color semantics

**Architectural Changes Requiring Approval**

- Default low-risk path:
  - keep request-time raw intent writes
  - keep Hangfire daily/date-range builds
  - add additive metadata and additive aggregate columns
  - add admin backfill endpoint and PowerShell script
  - harden visualization contract and frontend rendering
  - no Service Bus redesign
  - no Google Maps migration

- Optional architecture-improvement path:
  - move hotspot build execution to a dedicated worker-hosted Hangfire server and make that the single operational owner of aggregation jobs
  - add richer raw-event metadata or a seed-batch table if you want formal lineage and cleanup semantics
  - add near-real-time intraday hotspot materialization only if product requirements truly demand fresher-than-batch demand maps

- Tradeoffs:
  - The low-risk path gives you observability and operational control with minimal churn.
  - The worker-owned path can clean up deployment ownership but adds operational complexity.
  - A real-time queue-driven hotspot pipeline is possible, but it is not justified by the codebase’s current structure or the stated problem.

**Open Questions**

- What exactly is running on the Azure VM today: API mode, worker mode, or both? The code shows the switch point in Program.cs, but the deployment configuration is not visible from the repo. 
  - Answer: The Vm is running both the api in web mode and api-worker in worker mode. currently the worker is used for dispatching scheduled rides and is a low load 100-1 gb ram instance. It can be extended to run the hotspot builder
  
- Is the intended business reporting day UTC or Malawi local time? Current aggregation is UTC-based. If the admin team expects Blantyre local dates, this should be made explicit or changed deliberately.
  - Answer: Malawi local time is preferred for reporting, meanning even though we can ingest and store data in utc we convert it at the client-side. We did some time optmisation for reide schedulign as well, but that did not have hard coded malawi lcoal time but timezone fed from the client. Here we hardcode CAT from admin cleint.

- Do you want synthetic seed data to remain queryable alongside production data, or must it always be removable by batch? That answer determines whether additive metadata on `estimate_intents` is required.
  - Answer: Must be removable by batch, but also queryable for verification. So additive metadata is required to support both traceability and cleanup.

- Should the admin heatmap show “overall demand score” by default, or should it default specifically to estimate-intent demand during this rollout? That is a product decision, not just an implementation detail.
  - Answer: Just estimate intent for now.

- I did not inspect the lower helper implementation that computes H3 boundaries inside HotspotVisualizationService.cs. If polygon fidelity itself is suspect, that helper is the next exact code surface to review.
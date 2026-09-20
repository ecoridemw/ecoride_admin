# Admin basemaps and external live tracking

## Build-time basemap selection

Set these in the admin build environment or your local `.env` (see `.env.example`):

```dotenv
VITE_MAP_TILE_PROVIDER=openstreetmap
VITE_CARTO_BASEMAPS_API_KEY=your_browser_basemap_key
VITE_GOOGLE_MAPS_TILES_API_KEY=your_browser_map_tiles_key
```

- `openstreetmap` (default): preserves OpenStreetMap light tiles and CARTO Dark Matter dark tiles. The CARTO key is sent only to CARTO, using its `key` query parameter. OSM light tiles do not require that key.
- `google`: uses the official Google Map Tiles API in both light and dark mode. Enable Map Tiles API and billing for this key. This is separate from the existing `VITE_GOOGLE_MAPS_API_KEY` used by booking's Maps JavaScript UI.
- Missing required keys or an invalid provider show the existing map-error treatment, not a silent provider switch. Live markers and heat overlays remain mounted. Both provider configurations may coexist; only the selected provider is requested.

Restart the Vite development server after changing environment values. Production needs a rebuild and redeploy: setting an environment variable only on an already-built Nginx container cannot change Vite assets. Supply the variables to the build environment, not only the runtime server. No real `.env` files or credentials are included in this change.

These keys are browser-visible by design. Use dedicated, origin-restricted browser keys, enable only the appropriate APIs, and configure quota alerts. Never put server or service-account credentials in a `VITE_*` variable. CARTO's key is a **Basemaps** key, not a privileged CARTO data API token. Obtain and configure it through the [CARTO basemap key service](https://www.carto.com/basemaps/apikey/).

## Live map lifecycle

Fleet, driver tracking and hotspot maps share `AdminBasemapLayer`. Data updates change markers, polylines, polygons and heat points, not the Leaflet map or basemap instance. Fleet auto-fit happens once, so incoming GPS updates no longer override manual camera positioning. Individual driver follow mode retains its existing camera behavior. Heat points update through `setLatLngs`, including clearing empty results.

Google sessions are shared by theme through React Query and renewed using the returned expiry. Attribution metadata is requested for tile-aligned viewport bounds, not every driver render. Attribution text is escaped before passing it to Leaflet; Google Maps attribution and provider copyrights remain visible in the compact attribution control. HTTP caching remains browser-controlled; there is no offline tile store or prefetch pipeline. Provider errors support explicit retry without resetting the map.

References: [Google sessions](https://developers.google.com/maps/documentation/tile/session_tokens), [viewport metadata](https://developers.google.com/maps/documentation/tile/2d-tiles-overview), [attribution requirements](https://developers.google.com/maps/documentation/tile/policies).

## Rides Activity external viewer

Operations admins and super-admins can select **Open live tracking ↗** on assigned rides in `accepted`, `driver_arriving`, `driver_arrived` or `in_progress` state. The action opens the existing rider guest-tracking experience in a separate tab. Popup blocking produces a retryable message without creating an unused link.

Deploy the API before the admin: `POST /api/admin/rides/{rideId}/tracking-link` requires the existing admin policy and verifies the active administrator's database role. The server mints a `security_share` link with the actual administrator as creator, records `admin_create_tracking_link` in the audit log in the same save, and uses the existing `RideShareLinks:ExpiryHours` and `PublicUrls:TrackingBaseUrl` settings. No token is included in audit details. Responses are `no-store`; no SMS is sent. Guest links do not disclose the rider hub pass or grant admin privileges. Existing rider/driver link creation still requires ride participation.

Treat these links as bearer access: anyone with a link can view the guest tracking information until the existing expiry/revocation rules apply. The tab has no opener, only HTTPS destinations without embedded credentials are accepted, and duplicate clicks are blocked while requesting. Completed, cancelled and unassigned rides cannot mint new admin tracking links.

## Verification

- `node scripts/check-map-providers.mjs`: isolated browser checks using mocked provider responses and dummy keys; covers both providers, missing keys, invalid configuration, escaped attribution, theme session reuse, map/tile/heat-layer identity, empty heat data, camera preservation, basemap retry, blocked popups and unsafe-link rejection.
- `npm run build` and `npm run lint`: admin production/type checks and lint.
- API focused tests: `dotnet test services/api.Tests/Ecoride.API.Tests.csproj --no-restore --filter 'FullyQualifiedName~RideServiceShareLinkTests|FullyQualifiedName~AdminRideTrackingLinkTests'`.

Real-key Google/CARTO delivery, domain restrictions and billing must be checked after configuring keys in the target deployment; mocked provider tests do not validate those settings. Existing map shells and the Rides Activity `RowActionsMenu` are retained; map errors reuse the hotspot error-panel treatment and link failures reuse the ride-completion alert treatment. No unrelated styling changes are part of this feature.

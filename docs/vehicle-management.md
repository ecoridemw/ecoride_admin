# Driver vehicle management

The driver detail page now uses a responsive vehicle grid without vertical sibling margins. Each card shows activation status, total/completed rides, document status and dates, a **Details, rides & audit** button, and an actions menu for **Edit vehicle** and **Reactivate/Deactivate vehicle**.

The detail dialog follows the SchedulingPanel modal shell and reuses `DataSelector` / `SelectorMenu`, `InputControl`, `DateInputField`, `ScrollableTabNav`, `MetricCard`, `StandardTable`, `DataPagination` and `StatusPill`. Document previews retain their full aspect instead of cropping the image. Vehicle document expiry dates use the central `DD-MM-YYYY` formatter. The vehicle type selector includes the existing catalog/backend `hatchback` value.

## Behaviour

- Editing preserves activation state and uses the existing vehicle update endpoint. Catalog rules still determine type, capacity and luxury eligibility.
- Reactivation requires valid, reviewed, unexpired COF and insurance documents. It does not activate the driver's account or put the driver online.
- Replacement COF/insurance documents can be uploaded directly from the card or detail dialog. Replacements reset old approval metadata and require review. Existing server approval privileges remain authoritative; the card retains its existing super-admin review controls.
- Activation/deactivation uses the page's existing confirmation pattern. Editing/deactivation is rejected while the vehicle has an active assigned ride.
- Mutation failures retain form values and display stable errors. Successful writes invalidate the driver, vehicle history, document queue, driver list, statistics and shell queries.
- Ride counts use the ride's stored vehicle ID, including service under previous fleet drivers. Unattributed or deleted ride records cannot be counted. Completed fare totals are gross ride fares, not driver earnings or reconciled payments.
- Rides and audit logs have independent server pagination (10 per page, API maximum 100). Audit results include persisted vehicle events and document events linked to that vehicle. They expose actor name, timestamp, action, and an allowlist of changed fields; raw audit JSON, IP addresses, user agents and document URLs are excluded.
- Audit recording covers admin vehicle creation, edits, deactivation/reactivation, document-file upload/replacement, and approval/rejection from this change onward. Older unrecorded activity is not reconstructed.

## Companion backend change and deployment

Changes are included in sibling `ecoride/services/api` and `ecoride/services/api.Tests`:

| Endpoint | Change |
| --- | --- |
| `GET /api/admin/drivers/{id}` | Add nullable `totalRides` / `completedRides` per vehicle; populate both in one grouped query. Include document reviewer names and rejection reasons. |
| `GET /api/admin/vehicles/{id}/activity?ridePage=1&auditPage=1&pageSize=10` | New vehicle metadata, totals, ride page and audit page. |
| `POST /api/admin/vehicles/{id}/activate` | New compliance-checked, audited reactivation. |
| Existing vehicle POST/PUT/DELETE routes | Preserve payloads; record the authenticated admin and changes atomically with the vehicle save. Validate metadata and guard active rides on edit/deactivation. |
| Existing compliance upload/review routes | Record admin uploads and review decisions in `audit_logs`. Return the already-defined document type/status fields and clear obsolete approval metadata on replacement. |

All vehicle endpoints keep the existing `AdminOnly` policy. No role definitions, authentication, payment state, ride transitions, schemas, migrations, dependencies or environment settings change. Existing rider/driver/website clients need no companion update. Deploy the API before the portal. An older API leaves new card counts unavailable and history/reactivation requests fail visibly; existing vehicle editing remains available.

## Validation

- `npm ci`, `npm run lint`, `npm run build`.
- `node scripts/check-vehicle-management.mjs`: real driver page and dialogs with isolated local HTTP fixtures; alignment, responsive layout, editing, failed-save recovery, confirmations, activation rejection/success, document replacement, approval visibility, pagination, history retry, keyboard focus and screenshots. The script blocks external network requests and uses no live credentials.
- Backend restore/build and focused `AdminServiceTests`: 39 passing tests, including 19 added vehicle, compliance and access-contract cases.
- Full local non-container backend suite: 18 existing failures reproduced on an isolated unchanged HEAD baseline (payment timeout, ride-service and ride/driver-controller tests).
- Repository-wide .NET format verification reports existing formatting violations. Diagnostics do not intersect newly added lines. Unrelated formatting is preserved.
- Docker-dependent integration tests and `DriverMatchingServiceTests` are excluded per backend `AGENTS.md`; live production API/R2 operations are not exercised.

No commits or deployments are performed by this change.

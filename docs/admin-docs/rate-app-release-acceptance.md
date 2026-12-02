# Rate app release acceptance

Use a dedicated acceptance environment and explicitly owned fixture accounts. Record the Admin build and flag, API and worker versions, applied migrations, fixture version, app commits, device builds, and Firebase project with the results. The local Vitest checks use synthetic recipients and a mocked network; they do not prove server delivery or native behavior.

## Deployment order

1. Keep `VITE_ADMIN_MESSAGES_ADVANCED_DESTINATIONS_ENABLED` unset or `false` in the Admin build. Verify the disabled build blocks review and sending of Rate app pushes for riders and drivers while retaining saved draft destinations.
2. Deploy API `1.02.001`, including migrations **272–276**, to the dedicated acceptance environment. Verify the running version on every serving API replica and dispatch worker, and verify all migrations are applied. A merged release is not evidence that the running environment is updated.
3. Verify the Rate app preview and campaign endpoints and the worker's `rate_app` support throughout the environment. Deploy Admin `1.05.006` with `VITE_ADMIN_MESSAGES_ADVANCED_DESTINATIONS_ENABLED=true` only after those checks pass. This is a build-time flag; changing it requires an Admin rebuild and redeployment.
4. Before any API or worker rollback, rebuild and redeploy Admin with the flag disabled. Keep the gate disabled during mixed-version rollout or rollback.

**Server and live delivery: pending provision.** Select the separate acceptance service, database, Firebase project, scoped test push credentials or captured push adapter, and network access before running server checks. API #346 isolated delivery fixtures are upcoming. Do not send acceptance messages to regular users.

## Browser and captured delivery checks

The proposed browser scenarios are `admin.rate-app.gate-off` and `admin.rate-app.gate-on`. These names describe planned acceptance runs; they are not implemented server commands. Use the paired fixture accounts and the proposed `acceptance.sh` interface only after that isolated runner and delivery fixture are provisioned. The planned server actions are `list`, `--pair "$QA_PAIR" check <scenario>`, `--pair "$QA_PAIR" apply <scenario>`, `status "$QA_RUN_ID"`, and `reset "$QA_RUN_ID"`. Do not assume the runner supports an Admin scenario until its contract is provided.

With the gate enabled, review a synthetic campaign for both audiences. Capture the selected recipients, rate-app push recipients, eligible and excluded push counts and reasons, estimated push deliveries, and SMS/email attempts separately. Exclusions apply to Rate app push; non-Rate app push audiences and non-push attempts remain distinct. Verify unavailable preview evidence blocks the initial send. Capture the queued count reported by the API separately from preview estimates and actual deliveries.

Using the isolated delivery fixture or captured push adapter when available, record each test delivery's run ID, fixture recipient, audience, action, payload, queue result, and destination without recording credentials or unnecessary personal data. Force a partial batch failure in the isolated environment and verify retry preserves the reviewed plan, resumes the remaining batch, and does not queue completed batches again. Reset only records owned by that run. Server-side capture, retry, reset, and cross-app delivery remain **pending provision**.

## Native device gates

- **Rider iOS App ID: `6764668342`.** On a configured device, verify the captured Rate app push opens the rider store listing. Verify the rider Account review row separately. Record the app build and destination.
- **Driver iOS App ID: `6765518718`.** Verify the captured Rate app push opens the driver store listing, including the configured driver override when present. Record the app build and destination.
- For iOS in-app review, record the claim and native StoreKit invocation in a development build. TestFlight does not show the review prompt; system display is not guaranteed in production. Store link opening is a separate check.
- For Android, record the local review invocation and outcome, then verify the native flow through Play internal testing or internal app sharing with a configured Play account. Verify real background and cold-start push handling with registered devices in the test Firebase project.
- Verify iOS and Android routing on the installed app builds. Simulator payload injection or a local fixture does not replace real push delivery evidence. Native device and Firebase checks remain **pending provision** until builds, devices, accounts, and the test project are available.

## Acceptance account registry

When the API pair configuration is available, a super administrator can use System Configuration to set `Qa:DummyUsersEnabled` with the existing boolean selector and enter `Qa:DummyUserPairs` as one `riderUserId:driverUserId` pair per line. An empty registry clears access. The API remains responsible for validating UUIDs, roles, distinct membership, and fixture-account ownership. Enabling the setting alone must not register acceptance endpoints on a production host.

### Settings confirmation rollout and rollback

Keep `VITE_ADMIN_SETTINGS_CONFIRMATION_ENABLED` unset or `false` until every serving API replica supports the attempt-resolution contract from [API PR #352](https://github.com/ecoridemw/ecoride/pull/352). Verify `GET /api/admin/system-configurations/confirm-changes/capability` returns `{"attemptResolution":true}` throughout the environment. Admin also checks this capability immediately before submitting, and one successful probe does not establish fleet readiness.

With the gate off, ordinary System Configuration and Pricing batches use the existing save endpoint without an attempt ID. The two QA settings require keyed confirmation. Use this legacy window only while all active settings tabs use the gate-off workflow. Before enabling keyed writes, close or reload every older Admin tab on that origin, including tabs outside Settings. Older versions can write the compatible credential keys outside the current cross-tab transaction. Finish or recover outstanding legacy saves before enabling the gate.

With the gate on, a missing or failed capability check blocks staged saves. An unresolved keyed attempt also blocks legacy saves after switching the gate off. Use **Check save outcome** to resolve it via `POST /api/admin/system-configurations/confirm-changes/resolve` with JSON `{"attemptId":"<uuid>"}`. Use **Retry Refresh** if settings or pricing could not be loaded afterward. These actions never resubmit the staged changes.

Before rolling back the API, stop new keyed submissions, reload or close keyed settings tabs, and resolve outstanding keyed attempts while all API replicas still support the contract. Redeploy Admin with the gate off before rolling back any replica.

### Recover an interrupted legacy settings save

An interrupted or ambiguous legacy save keeps a reservation in the original browser profile. Reopen Admin on the same origin in that profile. Settings and Pricing Rules are available for read-only comparison. Close or reload older Admin tabs, then use authoritative API logs, audit records and persisted state to establish that the original request finished and reconcile what it applied. Legacy saves have no server receipt. The displayed rows alone cannot establish that a request has finished.

After reconciliation, choose **Recover legacy save** and **I verified the server outcome**. Admin refuses recovery while the original browser save is active and only clears the exact reservation reviewed. Use **Retry Refresh** if reloading settings and pricing fails. Once both refresh successfully, any further edits must be staged anew. Recovery and refresh never resubmit the legacy request. Legacy saves and recovery require a secure browser context (HTTPS or local development on localhost) with `navigator.locks.request`. If Web Locks are absent, legacy edits and recovery are disabled. The settings and pricing GETs and the keyed recovery flow remain available. See [Web Locks browser compatibility](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/locks#browser_compatibility).

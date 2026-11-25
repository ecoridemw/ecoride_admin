# Ecoride Admin Live Chat Worker

Cloudflare Worker behind admin-to-admin Live Chat in the Ecoride admin portal.

- **Storage:** Cloudflare D1 (binding `DB`). Nothing about chat is stored in the Ecoride database.
- **Realtime:** one `AdminHub` Durable Object (binding `ADMIN_HUB`) that holds the admin WebSockets.
- **Auth:** the Ecoride API mints a 15-minute chat token. The Worker verifies it with `LIVE_CHAT_JWT_SECRET`. The API's main `Jwt:Secret` is never shared with the Worker.
- **Push:** Web Push with VAPID, sent by the Worker.

This is its own npm package with its own lockfile. It is not part of the admin app build and is deployed separately. Run every command below from `workers/live-chat/`.

**Status: Realtime hub and Web Push.** The WebSocket hub (`/ws`) with hibernation, fan-out, token-expiry alarms, the REST routes and Web Push are served (see [Routes](#routes) and [Web Push](#web-push)).

## Layout

| Path | Purpose |
|---|---|
| `wrangler.jsonc` | Worker config: D1 binding, `AdminHub` Durable Object. Holds no secret values. |
| `migrations/` | D1 migrations, applied in file-name order. |
| `src/index.ts` | Worker entry point: preflight, authentication, routing, CORS headers. |
| `src/auth.ts` | Chat token verification (`jose`, HS256). |
| `src/cors.ts` | Exact-origin CORS allow-list and preflight. |
| `src/routes/` | Route handlers. They parse input with `src/contract.ts`. |
| `src/store.ts` | D1 queries, including the participation checks. |
| `src/admin-hub.ts` | The `AdminHub` Durable Object. |
| `src/push.ts` | Web Push sender: VAPID signing and encryption (`@block65/webcrypto-web-push`), pruning of gone subscriptions. |
| `src/contract.ts` | Request, response and realtime event types, plus runtime parsers. No imports, so the admin app can import it. |
| `src/env.d.ts` | Types for the bindings and variables on `env`. |
| `test/` | Vitest tests. They run inside the Workers runtime (`workerd`) with a local D1. |
| `scripts/generate-vapid-keys.mjs` | Prints a new VAPID key pair. |

## Variables

All five are read from `env`. None is stored in `wrangler.jsonc`.

| Name | Secret | Meaning |
|---|---|---|
| `LIVE_CHAT_JWT_SECRET` | yes | HS256 key that verifies chat tokens. Must equal the API's `LiveChat:TokenSigningKey`. |
| `VAPID_PUBLIC_KEY` | no | VAPID public key, base64url. The admin app also needs it to subscribe. |
| `VAPID_PRIVATE_KEY` | yes | VAPID private key, base64url. |
| `VAPID_SUBJECT` | no | Contact URI sent to push services: `mailto:<address>` or an `https://` URL. Any other value counts as not configured. |
| `ALLOWED_ORIGIN` | no | Exact admin app origin, for CORS and the WebSocket `Origin` check. Several origins are separated by commas. `*` is ignored. Local: `http://localhost:3030`. |

## Routes

Every route except `GET /health` and `GET /push/vapid-public-key` needs `Authorization: Bearer <chat token>`. The request and response shapes are in `src/contract.ts`.

| Route | Purpose |
|---|---|
| `GET /health` | Liveness check. No token. |
| `GET /push/vapid-public-key` | The VAPID public key for `pushManager.subscribe`. No token: the key is not a secret. 503 when the VAPID variables are not set. |
| `GET /ws` | WebSocket upgrade for realtime events. Authenticates via `Sec-WebSocket-Protocol: ["ecoride-live-chat.v1", <chat token>]` and echoes `ecoride-live-chat.v1`. |
| `GET /conversations` | The caller's conversations, most recently active first, each with the last message and the unread count. |
| `POST /conversations/direct` | Opens the direct conversation with another admin. The same pair always gets the same conversation: 201 when created, 200 when it existed. |
| `GET /conversations/:id/messages?before=<cursor>&limit=<n>` | One page of messages, newest first. Pass `nextCursor` as `before` for the next older page. |
| `POST /conversations/:id/messages` | Posts a message. With a `clientMessageId`, a retry stores nothing and returns the first message with 200. |
| `POST /conversations/:id/read` | Moves the caller's read cursor to a message. The cursor never moves back. |
| `POST /push/subscriptions` | Stores the caller's browser subscription (`PushSubscription.toJSON()`). The endpoint must be https on a known push service (FCM, Mozilla, WNS, Apple). One row per endpoint: a repeat updates it, and another admin on the same browser takes it over. Each admin keeps at most 10 rows; the oldest go first. |
| `DELETE /push/subscriptions` | Removes the caller's subscription for `{ endpoint }`. Idempotent; another admin's row is never touched. |

- **Token.** The Worker verifies HS256, `iss` `ecoride-api`, `aud` `ecoride-live-chat`, `exp`, `token_use` `live_chat` and a `roles` array with `admin` or `super_admin`. The caller's id is the `sub` claim, never a request field. Any failure is a 401 that does not say why. The claims are defined in `docs/api/LiveChatSession.md` in ecoridemw/ecoride.
- **Participants only.** A conversation the caller is not in answers 404, the same as one that does not exist.
- **CORS.** A response carries `Access-Control-Allow-Origin` only when the request `Origin` is exactly one of the `ALLOWED_ORIGIN` values. `OPTIONS` preflights are answered without a token.
- **Not checked.** The Worker cannot see the admin directory, so `POST /conversations/direct` does not check that `adminId` is a real admin. The admin app picks ids from the API directory.

## Local setup (no Cloudflare account or login needed)

Needs Node 22.12 or newer.

1. Install dependencies. Versions are pinned exactly; `npm ci` installs what the lockfile says.

   ```bash
   npm ci
   ```

2. Create the local variables file. `.dev.vars` is git-ignored: never commit it.

   ```bash
   cp .dev.vars.example .dev.vars
   ```

3. Fill in `.dev.vars`.
   - `LIVE_CHAT_JWT_SECRET`: the same value as the local API's `LiveChat:TokenSigningKey`. To make a new one:

     ```bash
     openssl rand -base64 32
     ```

     The API and the Worker both use the UTF-8 bytes of this text as the HMAC key. Neither side base64-decodes it, so in the Worker use `new TextEncoder().encode(env.LIVE_CHAT_JWT_SECRET)`. Never reuse the API's `Jwt:Secret`; the API refuses a chat key equal to it.

   - `VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY`: see [VAPID keys](#vapid-keys).
   - `VAPID_SUBJECT`: for example `mailto:you@example.com`.
   - `ALLOWED_ORIGIN`: `http://localhost:3030` (the admin `npm run dev` port).

4. Create the local D1 database and apply the migrations. The database is a SQLite file under `.wrangler/` (git-ignored).

   ```bash
   npm run db:migrate:local
   ```

5. Start the Worker.

   ```bash
   npm run dev
   ```

6. Check it. Use the port that `wrangler dev` prints (8787 by default).

   ```bash
   curl http://localhost:8787/health
   # {"status":"ok"}
   ```

To reset local data, stop the Worker, delete `.wrangler/` and repeat step 4.

## Web Push

On every new message (not a retry that stored nothing), the Worker sends a Web Push to each subscription of every participant except the sender.

- **After the response.** Sending runs in `ctx.waitUntil`. A push failure is logged and never fails or delays the post.
- **Payload.** Only `type`, `conversationId`, `messageId`, `senderName` and a preview of at most 100 characters (`PushMessagePayload` in `src/contract.ts`). The full body is never sent: push services must only accept 4096 bytes, and the preview may show on a lock screen.
- **Headers.** `TTL: 86400` (one day), `Urgency: high`, `aes128gcm` encryption and a VAPID `Authorization` header.
- **Pruning.** A 404 or 410 from the push service deletes that row. Other failures, such as 429 or 5xx, leave it in place. Expired rows (`expirationTime` in the past) are skipped.
- **Cap.** At most 20 subscriptions per message, most recently updated first, to stay under the Free plan's 50 subrequests per request.
- **Not configured.** Without all three VAPID variables, or with a `VAPID_SUBJECT` that is not `mailto:` or `https://`, nothing is sent and `GET /push/vapid-public-key` answers 503.
- **Logs.** Endpoints are capability URLs, so logs carry only the row id and status.

## Tests

```bash
npm test            # vitest, inside workerd, with the migrations applied to a local D1
npx tsc --noEmit    # type-check
```

`vitest.config.ts` reads `migrations/` and `test/apply-migrations.ts` applies them before each test file. Each test file gets its own isolated storage. The tests use fixed test-only values for the variables, plus a VAPID key pair generated for each run, and never read `.dev.vars`. Push tests stub the global `fetch`, so nothing reaches a real push service.

## VAPID keys

Generate one key pair per environment (one for local, one for production):

```bash
node scripts/generate-vapid-keys.mjs
```

It prints `VAPID_PUBLIC_KEY=...` and `VAPID_PRIVATE_KEY=...`. The script uses Node's built-in Web Crypto and downloads nothing.

- The public key is not secret. The admin app passes it to `pushManager.subscribe`.
- The private key is a secret. Put it in `.dev.vars` (local) or `wrangler secret put` (remote) and nowhere else.
- Replacing the key pair invalidates every stored push subscription. Admins must opt in again.

## Remote setup (owner approval needed for each step)

**Agents: do not run any command in this section unless the owner has approved that exact step.** The owner runs `npx wrangler login` once, on their own machine.

1. Log in (owner only).

   ```bash
   npx wrangler login
   ```

2. Create the D1 database.

   ```bash
   npx wrangler d1 create ecoride-admin-live-chat
   ```

   Copy the printed `database_id` into `wrangler.jsonc`, replacing the all-zero placeholder, and commit that change. A database id is not a secret.

3. Apply the migrations to the remote database.

   ```bash
   npx wrangler d1 migrations apply ecoride-admin-live-chat --remote
   ```

4. Deploy. The first deploy creates the Worker and the `AdminHub` Durable Object class (`new_sqlite_classes`, the only Durable Object type on the Workers Free plan).

   ```bash
   npm run deploy
   ```

5. Set the variables. Each command prompts for the value, so it stays out of shell history. Setting a secret deploys a new Worker version at once.

   ```bash
   npx wrangler secret put LIVE_CHAT_JWT_SECRET
   npx wrangler secret put VAPID_PUBLIC_KEY
   npx wrangler secret put VAPID_PRIVATE_KEY
   npx wrangler secret put VAPID_SUBJECT
   npx wrangler secret put ALLOWED_ORIGIN
   ```

   `LIVE_CHAT_JWT_SECRET` must equal `LiveChat:TokenSigningKey` in the production API configuration. `ALLOWED_ORIGIN` is the production admin origin, with scheme and without a trailing slash.

6. Check it.

   ```bash
   curl https://<worker-host>/health
   ```

7. Give the admin app the Worker URL: set `VITE_LIVE_CHAT_URL` in the admin deployment.

### Later releases

1. If `migrations/` has new files: `npx wrangler d1 migrations apply ecoride-admin-live-chat --remote`. Apply migrations before the code that needs them.
2. `npm run deploy`.

Never edit a migration that has been applied remotely. Add a new numbered file. A new Durable Object class, or a rename, needs a new entry under `migrations` in `wrangler.jsonc` with a new `tag`.

## Free-tier usage to track

The Worker is sized for the Workers Free plan. Daily limits reset at 00:00 UTC. When one is hit, requests fail until the reset.

| Limit (per day) | Free plan | What uses it |
|---|---|---|
| D1 rows written | 100,000 | Each message costs a few row writes (message, conversation, indexes); a read marker costs one or two. |
| D1 rows read | 5,000,000 | Listing conversations and paging messages. |
| Worker requests | 100,000 | Every REST call and WebSocket upgrade. |
| Durable Object requests | 100,000 | Upgrades, plus incoming WebSocket messages at 20 to 1. |

Admin chat volume is small, so these are not expected to bind. Check them anyway:

- Monthly, and after any change that adds writes per message: Cloudflare dashboard, **Storage & Databases > D1 > ecoride-admin-live-chat > Metrics** (rows read and written), and **Workers & Pages > ecoride-admin-live-chat > Metrics**.
- If rows written pass about 50,000 on any day, find the cause before it reaches the limit. An index on a hot table multiplies writes.

The current limits are in the Cloudflare docs: [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) and [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/).

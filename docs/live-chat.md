# Admin Live Chat Architecture

Admin-to-admin Live Chat is an isolated messaging subsystem serving Ecoride operations administrators (`admin` and `super_admin` in the main admin portal; corporate and fleet-manager-only roles are excluded).

No chat conversations, messages, read cursors, or browser push subscriptions are stored in the Ecoride PostgreSQL database. All chat persistence, realtime fan-out, and Web Push delivery run on a standalone Cloudflare Worker (`workers/live-chat/`) backed by Cloudflare D1 (SQLite) and a single `AdminHub` Durable Object.

> **SignalR exception (owner-approved, 25-11-2026):** Live Chat is the single approved exception in `ecoride_admin` to using the global SignalR context for realtime updates. Every other realtime feature remains on SignalR. The Live Chat WebSocket is still owned by a single provider (`LiveChatProvider`) behind a dedicated hook (`useLiveChatSocket`) that closes sockets and cleans up listeners on unmount.

## System Topology & Trust Boundaries

![Live Chat system topology](./diagrams/live-chat/live-chat-topology.svg)

| Tier | Location | Responsibilities | Never Holds |
| --- | --- | --- | --- |
| **Admin Portal SPA** (Vercel) | `ecoride_admin/src/live-chat/`, `src/context/live-chat-context.tsx`, `src/pages/live-chat/`, `public/sw.js` | Fetches admin directory, caches short-lived chat JWT in memory, calls Worker REST API, maintains one WebSocket via `LiveChatProvider`, registers opt-in Web Push service worker | `LIVE_CHAT_JWT_SECRET`, VAPID private key, or persisted chat JWT in `localStorage`/`sessionStorage` |
| **Ecoride API** (.NET 10) | `ecoride/services/api/Controllers/Admin/LiveChatController.cs`, `Services/Auth/LiveChatTokenService.cs`, `Services/Admin/LiveChatDirectoryService.cs` | Verifies active operations-admin eligibility against Postgres, returns active admin directory (`{ id, name, role }[]`), mints 15-minute HS256 chat JWTs signed with `LiveChat:TokenSigningKey` | Chat messages, conversations, read cursors, push subscriptions, or Cloudflare bindings |
| **Cloudflare Worker** | `ecoride_admin/workers/live-chat/` | Verifies chat JWTs with `LIVE_CHAT_JWT_SECRET`, enforces CORS and conversation membership, reads/writes D1, manages `AdminHub` Durable Object WebSockets, sends VAPID-signed Web Push payloads | Ecoride API `Jwt:Secret`, admin access tokens, or Postgres access |

`workers/live-chat/` is a standalone npm package with its own `package.json`, `package-lock.json`, `tsconfig.json`, and `wrangler.jsonc`. Do not add Worker dependencies to the root `ecoride_admin/package.json` or import Worker runtime modules into `src/`. The only shared file is `workers/live-chat/src/contract.ts` (zero imports), re-exported at `src/live-chat/contract.ts`.

## Authentication, Eligibility & WebSocket Lifecycle

![Live Chat authentication and WebSocket hibernation lifecycle](./diagrams/live-chat/live-chat-auth-websocket.svg)

### 1. Token Minting (`ecoride` API)

- **Endpoint:** `POST /api/admin/live-chat/session` (`[Authorize(Policy = AuthorizationPolicies.AdminOnly)]`).
- **Live eligibility check:** Before minting, `LiveChatController` calls `ILiveChatDirectoryService.IsEligibleAsync(userId)` against `Users` (`Role == "admin"`, `AccountContext == "admin"`, `IsActive == true`, and `AdminRole` contains `admin` or `super_admin`). A deactivated or demoted admin cannot mint a chat token even if their general admin JWT has not expired yet.
- **Directory parity:** `GET /api/admin/live-chat/directory` uses the exact same eligibility query and returns only `{ id, name, role }` — never email, phone, or other PII.
- **Key isolation:** `LiveChatTokenService` signs tokens with UTF-8 bytes of `LiveChat:TokenSigningKey` (minimum 32 bytes) and refuses to mint if `LiveChat:TokenSigningKey` equals `Jwt:Secret`.
- **Claims (15-minute lifetime, HS256):**
  - `sub`: admin user UUID (authoritative identity in the Worker)
  - `name`: display name (used in push notification titles)
  - `roles`: JSON array filtered strictly to `["admin", "super_admin"]`
  - `token_use`: `"live_chat"`
  - `iss`: `"ecoride-api"`
  - `aud`: `"ecoride-live-chat"`
  - `nbf`: `-5s`, `exp`: `+15m`, plus `iat` and `jti`

### 2. Worker Verification & CORS

- **`src/auth.ts`:** Verifies HS256 signature against `LIVE_CHAT_JWT_SECRET.trim()` and validates `iss`, `aud`, `exp`, `token_use === "live_chat"`, non-empty `sub`, and at least one allowed role (`admin` or `super_admin`). Any failure returns an opaque `401`.
- **`src/cors.ts` & `src/index.ts`:** Matches `Origin` exactly against comma-separated `ALLOWED_ORIGIN` entries (`*` is ignored). `OPTIONS` preflight is handled without auth. `/ws` is routed **before** `withCors` because a `101 Switching Protocols` response cannot be re-wrapped in Cloudflare Workers; `/ws` validates `Origin` directly.
- **Membership isolation:** Any request targeting a conversation the caller does not belong to returns `404` (never `403`) to prevent conversation ID enumeration.

### 3. In-Memory Token Cache & Overlap WebSocket Renewal (SPA)

- **`src/live-chat/session-token.ts`:** Holds the current `{ token, expiresAt }` in memory only (never in browser storage). Concurrent callers coalesce onto a single in-flight mint request. Refreshes proactively 60 seconds before expiry (with a 30-second minimum-renew floor against clock skew). A `generation` counter discards stale in-flight mint responses if `clear()` runs on logout or `admin-auth-expired`.
- **`src/live-chat/socket.ts` & `use-live-chat-socket.ts`:**
  - Sends the chat JWT via `Sec-WebSocket-Protocol: ["ecoride-live-chat.v1", "<token>"]` (never in the URL query string so tokens stay out of access logs and browser history).
  - State machine: `closed | connecting | open | reconnecting | unauthorized`.
  - **Overlap renewal:** 60 seconds before token expiry, opens a replacement WebSocket with a fresh token and closes the previous socket only after the replacement opens, avoiding missed frames during rotation.
  - **Reconnect & gap recovery:** Uses exponential backoff `[1s, 2s, 5s, 10s, 30s]` (resetting only after the socket stays open for 10 seconds or receives a frame), wakes immediately on `online` and `visibilitychange` (visible), stops retrying on `401`/`403` (`unauthorized`), and invalidates React Query conversation/message caches in `onOpen` so events missed while offline are fetched via REST.

### 4. `AdminHub` Durable Object Hibernation

- Configured with SQLite storage (`new_sqlite_classes: ["AdminHub"]`) so it runs on the Cloudflare Workers Free tier.
- Accepts sockets via the WebSocket Hibernation API (`this.ctx.acceptWebSocket(server, [identity.adminId])`) with `{ adminId, expiresAt }` attached to each socket and `setWebSocketAutoResponse('ping', 'pong')` so client keepalive pings do not wake the Durable Object.
- Schedules a Durable Object alarm (`this.ctx.storage.setAlarm`) for the earliest connected socket's `expiresAt`. When `alarm()` runs, it closes expired sockets with RFC 6455 code `1008` (`Session expired`) and reschedules for the next earliest active socket.

## Wire Contract & REST Endpoints

All request/response bodies and WebSocket frames are defined and validated by non-throwing parsers in `workers/live-chat/src/contract.ts` (re-exported at `src/live-chat/contract.ts`).

| Method & Path | Auth | Purpose & Key Semantics |
| --- | --- | --- |
| `GET /health` | Public | Runs `SELECT 1` against D1; returns `{ ok, service, db }` |
| `GET /push/vapid-public-key` | Public | Returns `{ publicKey }` (base64url VAPID public key) or `503` if push is unconfigured |
| `GET /conversations` | Bearer chat JWT | Lists caller's conversations ordered by latest activity (`COALESCE(last_message.created_at, created_at) DESC, id DESC`) with `lastMessage` and computed `unreadCount` |
| `POST /conversations/direct` | Bearer chat JWT | Idempotently finds or creates a 1:1 DM using sorted `direct_key = "idA:idB"`; returns `201` (created) or `200` (existing) |
| `GET /conversations/:id/messages` | Bearer chat JWT | Cursor-paginated history (`?before=<epochMs>_<id>&limit=1..100`) ordered by `(created_at, id)` for deterministic millisecond tie-breaking |
| `POST /conversations/:id/messages` | Bearer chat JWT | Inserts message (max 32 KiB body). Idempotent via optional `clientMessageId`: returns `201` on create, `200` on duplicate retry without re-broadcasting or re-pushing |
| `POST /conversations/:id/read` | Bearer chat JWT | Advances caller's read cursor monotonically (never moves backward) and broadcasts `conversation.read` to participants |
| `POST /push/subscriptions` | Bearer chat JWT | Validates RFC 8291 key lengths (`p256dh` = 65-byte uncompressed P-256 point starting with `0x04`; `auth` = 16 bytes) and allow-listed HTTPS push host; upserts subscription (max 10 rows per admin, oldest evicted) |
| `DELETE /push/subscriptions` | Bearer chat JWT | Idempotently removes a push subscription owned by the caller |
| `GET /ws` | WS subprotocol + Origin | Upgrades to `AdminHub` Durable Object WebSocket; echoes `ecoride-live-chat.v1` |

Realtime server events (`ServerEvent`):

- `message.created`: `{ type: "message.created", conversationId, message }`
- `conversation.read`: `{ type: "conversation.read", conversationId, adminId, lastReadMessageId, lastReadMessageAt }`

## Message Delivery & Closed-Tab Web Push

![Live Chat message delivery, realtime fan-out, and closed-tab Web Push flow](./diagrams/live-chat/live-chat-message-push-flow.svg)

- **Non-blocking fan-out:** `POST /conversations/:id/messages` commits to D1 and returns `201`/`200` immediately. Only when `created === true` does the Worker schedule `ctx.waitUntil(...)` work for:
  1. `AdminHub.broadcast(participantIds, { type: "message.created", ... })`
  2. `sendMessagePush(...)` (`workers/live-chat/src/push.ts`, using `@block65/webcrypto-web-push`)
- **Push payload & privacy:** Sends `{ type: "message.created", conversationId, messageId, senderName (<=80 chars), preview (<=100 Unicode code points + "…") }` encrypted with `aes128gcm` (`TTL: 86400`, `Urgency: high`). Full message bodies are never sent to third-party push relays.
- **Delivery bounds & hygiene:**
  - Excludes the sender's own subscriptions.
  - Queries at most **20** most recently updated subscriptions per message to stay safely within the Workers Free-tier 50 subrequest limit.
  - Skips expired subscriptions; prunes rows returning `404` or `410` from D1; leaves `429`/5xx untouched.
  - Logs only row IDs and HTTP status codes — never push endpoint capability URLs.
  - Allow-listed HTTPS push service hosts only (FCM, Mozilla, WNS, Apple).
- **Opt-in Service Worker (`src/live-chat/browser-push.ts` & `public/sw.js`):**
  - `public/sw.js` is push-only (no fetch interception or asset caching) and served with `Cache-Control: no-cache`.
  - Permission is requested and `/sw.js` is registered only from an explicit admin click (`enableBrowserPush`). Page load only runs `resyncBrowserPush` to re-sync an already-granted subscription (and replaces it automatically if the VAPID key changed).
  - On `push`: suppresses the OS notification if a focused admin tab is already open at `/live-chat?c=<conversationId>`.
  - On `notificationclick`: focuses a matching conversation tab if open; otherwise focuses an existing `/live-chat` tab and posts `{ type: "live-chat.open", path }` (handled in `LiveChatProvider` via React Router without reload); otherwise calls `clients.openWindow(path)`.

## Cloudflare D1 Data Model & Migrations

![Live Chat Cloudflare D1 schema ERD](./diagrams/live-chat/live-chat-d1-schema.svg)

Schema changes live in `workers/live-chat/migrations/` as strictly forward, numbered SQL files (never edit an applied migration):

- **`0001_init.sql`:** Creates `conversations`, `conversation_participants`, `messages`, `read_cursors`, and `push_subscriptions` plus lookup indexes (`idx_conversation_participants_admin`, `idx_messages_conversation_created` on `(conversation_id, created_at DESC, id DESC)`, `idx_push_subscriptions_admin`). All timestamps are UTC epoch milliseconds (`INTEGER`).
- **`0002_message_client_id.sql`:** Adds `messages.client_message_id` and partial unique index `idx_messages_client_message_id` on `(conversation_id, sender_id, client_message_id) WHERE client_message_id IS NOT NULL` to guarantee retry idempotency.

## Local Development, Validation & Provisioning

Full setup instructions, environment variable tables, and Cloudflare Free-tier limits are documented in [`workers/live-chat/README.md`](../workers/live-chat/README.md).

### Local Validation Commands

Run Worker checks inside `ecoride_admin/workers/live-chat/`:

```bash
npm ci
npm test            # Vitest inside workerd with local D1 migrations applied
npx tsc --noEmit
```

Run Admin SPA checks inside `ecoride_admin/` (do not run `npm run lint` in `ecoride_admin`):

```bash
npm test -- src/live-chat
npm run build
```

Run Ecoride API Live Chat tests inside `ecoride/`:

```bash
dotnet test services/api.Tests/Ecoride.API.Tests.csproj --filter "FullyQualifiedName~LiveChat"
```

### Remote Cloudflare Provisioning Policy

Local development (`wrangler dev`, `wrangler d1 migrations apply --local`, Vitest) requires no Cloudflare login or remote resources. Remote Cloudflare operations (`wrangler login`, `d1 create`, `--remote` migrations, `secret put`, `wrangler deploy`) require explicit owner approval for each step, followed by setting `VITE_LIVE_CHAT_URL` in Vercel and `LiveChat:TokenSigningKey` on the Ecoride API.

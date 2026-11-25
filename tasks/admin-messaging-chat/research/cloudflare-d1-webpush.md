# Cloudflare D1, Durable Objects, Web Push & Worker Architecture Research

> **Research scope:** Admin-to-admin live chat inside a Vite/React SPA backed by Cloudflare Workers, D1, Durable Objects, and Web Push (including closed-tab/offline delivery). All claims below cite primary sources inline (`developers.cloudflare.com`, `developer.mozilla.org`, `rfc-editor.org`, `web.dev`, `webkit.org`, `vite.dev`, `vite-pwa-org.netlify.app`, `npmjs.com`, `github.com`) as of November 2026. Items that could not be directly confirmed from primary source text are marked **`UNVERIFIED`**.

---

## 1. D1 from a Worker

### 1.1 Binding Configuration (`wrangler.toml` and `wrangler.jsonc`)

D1 bindings expose a database instance to Worker code via `env.<BINDING>` (`https://developers.cloudflare.com/d1/configuration/`). Core configuration keys (`https://developers.cloudflare.com/d1/configuration/`):

- `binding`: JavaScript property name on `env` (e.g., `env.DB`).
- `database_name`: Human-readable D1 database name in the Cloudflare account.
- `database_id`: UUID returned by `wrangler d1 create <name>`.
- `preview_database_id` (optional): Separate database UUID used by `wrangler dev --remote` so remote dev does not mutate production data (`https://developers.cloudflare.com/d1/configuration/`).
- `migrations_dir` (optional): Path to `.sql` migration files (defaults to `"migrations"`) (`https://developers.cloudflare.com/d1/configuration/`, `https://developers.cloudflare.com/d1/reference/migrations/`).
- `migrations_table` (optional): Table name inside D1 tracking applied migrations (defaults to `"d1_migrations"`) (`https://developers.cloudflare.com/d1/configuration/`, `https://developers.cloudflare.com/d1/reference/migrations/`).

#### `wrangler.toml`

```toml
name = "admin-chat-worker"
main = "src/index.ts"
compatibility_date = "2026-08-04"

[[d1_databases]]
binding = "DB"
database_name = "admin-chat-db"
database_id = "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
# preview_database_id = "yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy"
migrations_dir = "migrations"
migrations_table = "d1_migrations"
```

#### `wrangler.jsonc`

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "admin-chat-worker",
  "main": "src/index.ts",
  "compatibility_date": "2026-08-04",
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "admin-chat-db",
      "database_id": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
      // "preview_database_id": "yyyyyyyy-yyyy-yyyy-yyyy-yyyyyyyyyyyy",
      "migrations_dir": "migrations",
      "migrations_table": "d1_migrations"
    }
  ]
}
```

### 1.2 Migrations (`create`, `apply`, `--local` vs `--remote`, tracking)

- **Create migration:** `npx wrangler d1 migrations create <database_name> <migration_name>` generates a sequentially numbered SQL file under `migrations_dir` (e.g. `migrations/0001_init_chat.sql`) (`https://developers.cloudflare.com/d1/reference/migrations/`).
- **Tracking:** When `apply` runs for the first time, Wrangler creates the `d1_migrations` table (or custom `migrations_table`) inside the target SQLite database and records each applied filename so migrations are never re-executed (`https://developers.cloudflare.com/d1/reference/migrations/`).
- **Apply locally vs remotely:**
  - `npx wrangler d1 migrations apply <database_name> --local` applies unapplied SQL files to the local Miniflare SQLite file (`https://developers.cloudflare.com/d1/reference/migrations/`, `https://developers.cloudflare.com/d1/observability/local-development/`).
  - `npx wrangler d1 migrations apply <database_name> --remote` applies unapplied SQL files to the live remote D1 database on Cloudflare (`https://developers.cloudflare.com/d1/reference/migrations/`).

### 1.3 Local Development (`wrangler dev`)

- By default, `wrangler dev` runs locally against `workerd`/Miniflare and persists D1 SQLite state on disk under `.wrangler/state/v3/d1/` (e.g., `.wrangler/state/v3/d1/miniflare-D1DatabaseObject/<hash>.sqlite`), preserving data across restarts (`https://developers.cloudflare.com/d1/observability/local-development/`). Add `.wrangler` to `.gitignore` (`https://developers.cloudflare.com/d1/observability/local-development/`).
- Passing `--remote` (`wrangler dev --remote`) executes against Cloudflare's network and the remote D1 database (or `preview_database_id` if configured); queries and writes directly mutate that remote database (`https://developers.cloudflare.com/d1/observability/local-development/`, `https://developers.cloudflare.com/d1/configuration/`).

### 1.4 Limits Relevant to Chat & Pricing / Free Tier

Sources: `https://developers.cloudflare.com/d1/platform/limits/` and `https://developers.cloudflare.com/d1/platform/pricing/`.

| Metric / Limit | Workers Free | Workers Paid ($5/mo base) |
| --- | --- | --- |
| **Rows read** | 5 million / day | 25 billion / month included, then $0.001 / million |
| **Rows written** | 100,000 / day | 50 million / month included, then $1.00 / million |
| **Max database size** | 500 MB per DB | 10 GB per DB |
| **Account storage** | 5 GB total max | 5 GB included, 1 TB max ($0.75 / GB-mo overage) |
| **Databases per account** | 10 DBs | 1,000,000 max (100,000 included, then $0.10 / DB-mo) |
| **Queries per Worker invocation** | 50 queries | 1,000 queries |
| **Time Travel backups** | 7 days | 30 days |

All-plan SQL & execution limits (`https://developers.cloudflare.com/d1/platform/limits/`):

- **Max string, BLOB, or table row size:** 2,000,000 bytes (2 MB) — relevant if storing large attachments or long JSON metadata directly in D1 rows.
- **Max SQL statement length:** 100,000 bytes (100 KB).
- **Max bound parameters per query:** 100 — batching `IN (...)` or multi-row `INSERT` statements must chunk below 100 parameters.
- **Max SQL query duration:** 30 seconds; **max query result size:** 50 MB; **max columns per table / result:** 100; **max `LIKE`/`GLOB` pattern:** 50 bytes.
- **Free tier overrun behavior:** Exceeding daily row read/write limits fails queries with errors until reset at 00:00 UTC (`https://developers.cloudflare.com/d1/platform/limits/`, `https://developers.cloudflare.com/d1/platform/pricing/`).
- **Concurrency note:** D1 processes writes serially per database (single-threaded SQLite writer model), so heavy write contention or slow queries block subsequent queries on that DB (`https://developers.cloudflare.com/d1/platform/limits/`).

### 1.5 Why the Browser Must Never Call the D1 REST API Directly

The D1 REST API (`POST https://api.cloudflare.com/client/v4/accounts/{account_id}/d1/database/{database_id}/query`) requires a Cloudflare API Token (`Authorization: Bearer <API_TOKEN>`) with `D1 Read` / `D1 Write` permissions (`https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/list/`). Calling it from a browser SPA is unsafe and unworkable for three reasons:

1. **Account API token exposure:** Any token shipped to the SPA can be extracted from browser network/bundle inspection and used to run arbitrary SQL (`DROP TABLE`, exfiltrate all admin messages/push subscriptions) against the account's D1 database (`https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/list/`).
2. **No per-user authorization:** The D1 REST API authenticates the Cloudflare account token, not individual admin JWT identities or thread memberships (`https://developers.cloudflare.com/api/resources/d1/subresources/database/methods/list/`).
3. **Account-wide rate limits:** Cloudflare's REST API enforces a global limit of **1,200 requests per 5-minute period** per user/account token (and **200 requests/second** per IP); crossing it triggers a 5-minute `429 Too Many Requests` block across all API calls in the account (`https://developers.cloudflare.com/fundamentals/api/reference/limits/`). Worker D1 bindings (`env.DB`) bypass the public REST API rate limit and enforce JWT auth and parameterized queries server-side.

---

## 2. Realtime Delivery & Durable Objects

### 2.1 Durable Objects WebSocket Hibernation API

Sources: `https://developers.cloudflare.com/durable-objects/api/websockets/` and `https://developers.cloudflare.com/durable-objects/use-websockets/`.

The WebSocket Hibernation API lets Cloudflare's edge terminate and hold open WebSocket TCP connections while evicting the idle Durable Object (DO) isolate from memory after event handlers finish (typically ~10 seconds of inactivity) (`https://developers.cloudflare.com/durable-objects/api/websockets/`).

Key methods and handlers (`https://developers.cloudflare.com/durable-objects/api/websockets/`):

- **`this.ctx.acceptWebSocket(serverWs, tags?)`** *(or `state.acceptWebSocket(...)` when referencing the constructor `state` parameter)*: Registers the server end of a `WebSocketPair` with the runtime for hibernation (instead of `serverWs.accept()`, which pins the DO in memory). Optional `tags: string[]` allow grouping connections (e.g., by `admin:<id>` or `room:<id>`).
- **`webSocketMessage(ws, message)`**: Invoked when a frame arrives on a hibernated/active WebSocket; wakes the DO if hibernated.
- **`webSocketClose(ws, code, reason, wasClean)`**: Invoked when the client closes the connection.
- **`webSocketError(ws, error)`**: Invoked when a non-close error occurs on `ws`.
- **`ws.serializeAttachment(value)` / `ws.deserializeAttachment()`**: Because in-memory class properties (like `Map`s of connected users) are wiped during hibernation, serializable metadata (e.g., `{ adminId, role, joinedAt }`) is attached to the `WebSocket` object itself and survives hibernation (`https://developers.cloudflare.com/durable-objects/api/websockets/`).
- **`this.ctx.getWebSockets(tag?)`**: Returns all currently open `WebSocket` instances managed by the DO (optionally filtered by tag), automatically omitting closed sockets (`https://developers.cloudflare.com/durable-objects/api/websockets/`).
- **`this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(requestText, responseText))`**: Instructs Cloudflare's edge to reply automatically (e.g., `"ping"` -> `"pong"`) **without waking the DO**, eliminating wake-up duration and request billing for heartbeats (`https://developers.cloudflare.com/durable-objects/api/websockets/`, `https://developers.cloudflare.com/durable-objects/platform/pricing/`).

#### Minimal Hibernating ChatRoom DO Snippet

```ts
import { DurableObject } from "cloudflare:workers";

interface SocketMeta {
  adminId: string;
}

export class ChatRoom extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(
      new WebSocketRequestResponsePair("ping", "pong")
    );
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected WebSocket", { status: 426 });
    }
    const adminId = request.headers.get("X-Admin-Id") ?? "unknown";
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.ctx.acceptWebSocket(server, [`admin:${adminId}`]);
    server.serializeAttachment({ adminId } satisfies SocketMeta);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer) {
    const meta = ws.deserializeAttachment() as SocketMeta | null;
    const payload = JSON.stringify({
      from: meta?.adminId,
      body: typeof message === "string" ? message : "",
      ts: Date.now(),
    });
    for (const peer of this.ctx.getWebSockets()) {
      peer.send(payload);
    }
  }

  async webSocketClose(ws: WebSocket, code: number) {
    ws.close(code, "Closed");
  }

  async webSocketError(ws: WebSocket, error: unknown) {
    console.error("DO WebSocket error", error);
  }
}
```

#### Billing Benefit of Hibernation

- **Zero idle duration charges:** Standard (non-hibernating) WebSockets keep the DO's 128 MB memory allocation billed continuously while connected. Hibernating DOs incur zero wall-clock duration charges while asleep (`https://developers.cloudflare.com/durable-objects/platform/pricing/`, `https://developers.cloudflare.com/durable-objects/api/websockets/`).
- **20:1 WebSocket message billing ratio:** Incoming WebSocket messages count as requests at a **20:1 ratio** (100 incoming messages = 5 billable DO requests) (`https://developers.cloudflare.com/durable-objects/platform/pricing/`).
- **Auto-responses are free:** Messages matched by `setWebSocketAutoResponse()` do not wake the DO and incur neither duration nor request charges (`https://developers.cloudflare.com/durable-objects/platform/pricing/`).

### 2.2 Comparison: DO WebSocket Hibernation vs. Polling vs. Server-Sent Events (SSE)

| Approach | Direction & Latency | Hibernation / Idle Cost | Chat Trade-offs |
| --- | --- | --- | --- |
| **DO WebSocket Hibernation** | Full-duplex, sub-100ms push (`https://developers.cloudflare.com/durable-objects/use-websockets/`) | Hibernates while idle; zero idle duration cost; 20:1 incoming WS request ratio (`https://developers.cloudflare.com/durable-objects/platform/pricing/`) | Best fit for bidirectional chat + typing/presence + instant online check before triggering Web Push. |
| **HTTP Polling (Worker + D1)** | Client-initiated interval; high latency or high QPS | Stateless Worker (no DO needed) | Burns D1 daily row reads (`5M/day` free) and Worker requests linearly with online admins × poll frequency. |
| **Server-Sent Events (`ReadableStream`)** | One-way server -> client (`Content-Type: text/event-stream`); sends require separate `POST` (`https://developers.cloudflare.com/agents/runtime/routing/http-sse/`, `https://developers.cloudflare.com/durable-objects/examples/readable-stream/`) | Open HTTP stream keeps a DO pinned in memory (cannot hibernate) | Continuous DO duration billing while tab is open; Cloudflare edge/proxies may drop idle streams after ~100s without keepalive heartbeats (`UNVERIFIED` exact Cloudflare proxy timeout page; observed in Workers SSE guidance `https://developers.cloudflare.com/agents/runtime/routing/http-sse/`). |

### 2.3 Patterns: DO + D1 Together vs. DO SQLite Storage

1. **DO Fan-Out + D1 as Durable History (Recommended for Cross-Room Search & Admin Directory):**
   - Route WebSocket connections for a room/channel (or a single global admin-chat coordinator DO if admin count is small) to the DO (`env.CHAT_ROOM.idFromName(roomId)`).
   - Worker/DO writes new messages durably to D1 (`env.DB.prepare(...)`), fans out JSON frames to online sockets via `this.ctx.getWebSockets()`, and checks which recipient `admin:<id>` tags have **no** active socket so it can dispatch Web Push notifications immediately (`https://developers.cloudflare.com/durable-objects/api/websockets/`, `https://developers.cloudflare.com/d1/`).
   - Initial message history (`GET /rooms/:id/messages?before=...`), unread counts, and full-history search query D1 directly.
2. **DO Embedded SQLite (`this.ctx.storage.sql`) as Primary Room Store:**
   - Each SQLite-backed DO has its own transactional SQLite engine (8 MB max row/BLOB, 10 GB max per DO, zero network hop from DO code) (`https://developers.cloudflare.com/durable-objects/platform/limits/`).
   - Works well for per-room message timelines, while D1 still holds global tables (admin directory, room list, push subscriptions) that span across DO instances.

### 2.4 Durable Objects on Workers Free Plan & `new_sqlite_classes`

- **Free Plan Availability:** **Yes** — SQLite-backed Durable Objects are available on the **Workers Free** plan (`https://developers.cloudflare.com/durable-objects/platform/pricing/`). Legacy key-value-backed DOs are not available on Free and cannot be newly created (`https://developers.cloudflare.com/durable-objects/`).
- **Free Plan Limits (`https://developers.cloudflare.com/durable-objects/platform/limits/`, `https://developers.cloudflare.com/durable-objects/platform/pricing/`):**
  - 100 DO classes per account; unlimited DO instances.
  - 5 GB total SQLite storage per account; 10 GB max per single DO.
  - **100,000 requests / day** (HTTP, RPC, WebSocket messages at 20:1, Alarms).
  - **13,000 GB-s compute duration / day**.
  - **5,000,000 SQLite rows read / day** and **100,000 SQLite rows written / day**.
  - Exceeding any daily limit returns errors until 00:00 UTC reset (`https://developers.cloudflare.com/durable-objects/platform/pricing/`).
- **Paid Plan (`$5/mo` base):** 500 classes, unlimited account storage, 1M requests/mo (+$0.15/M), 400,000 GB-s/mo (+$12.50/M GB-s), 25B rows read/mo, 50M rows written/mo, 5 GB-month SQLite stored (+$0.20/GB-mo) (`https://developers.cloudflare.com/durable-objects/platform/pricing/`, `https://developers.cloudflare.com/durable-objects/platform/limits/`).

#### Migration Config (`new_sqlite_classes`)

#### `wrangler.toml`

```toml
[[durable_objects.bindings]]
name = "CHAT_ROOM"
class_name = "ChatRoom"

[[migrations]]
tag = "v1"
new_sqlite_classes = ["ChatRoom"]
```

#### `wrangler.jsonc`

```jsonc
{
  "durable_objects": {
    "bindings": [
      { "name": "CHAT_ROOM", "class_name": "ChatRoom" }
    ]
  },
  "migrations": [
    {
      "tag": "v1",
      "new_sqlite_classes": ["ChatRoom"]
    }
  ]
}
```

*(Note: Cloudflare also introduced a declarative `exports` config syntax documented at `https://developers.cloudflare.com/durable-objects/reference/class-exports/`, alongside legacy `migrations` documented at `https://developers.cloudflare.com/durable-objects/reference/durable-object-migrations/`.)*

---

## 3. Web Push from Cloudflare Workers

### 3.1 VAPID Key Generation (P-256)

VAPID (RFC 8292) uses an **ECDSA P-256** (`secp256r1`) key pair (`https://www.rfc-editor.org/info/rfc8292`). Browser `pushManager.subscribe({ applicationServerKey })` expects the uncompressed 65-byte raw public key (`0x04 || x || y`) encoded as URL-safe Base64 (`https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe`).

Options to generate keys:

1. **CLI (recommended for setup docs):**
   - `npx @pushforge/builder generate-vapid-keys` (`https://github.com/draphy/pushforge`)
   - or `npx web-push generate-vapid-keys` (`https://github.com/web-push-libs/web-push`, `https://developers.cloudflare.com/`)
2. **Web Crypto API (`crypto.subtle`):**

```ts
// Generates P-256 ECDSA keys; raw public key (65 bytes) for applicationServerKey, JWK for private key
const toBase64Url = (buf: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const kp = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"]
);
const publicKey = toBase64Url(await crypto.subtle.exportKey("raw", kp.publicKey));
const privateJwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
```

*(Source: WebCrypto `SubtleCrypto.generateKey` / `exportKey` `https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/exportKey`; RFC 8292 P-256 `https://www.rfc-editor.org/info/rfc8292`.)*

### 3.2 Workers-Compatible Web Push Library Evaluation

RFC 8291 (`aes128gcm` ECDH + HKDF + AES-128-GCM, `https://www.rfc-editor.org/info/rfc8291`) and RFC 8292 (VAPID ES256 JWT, `https://www.rfc-editor.org/info/rfc8292`) can be implemented purely on Web Crypto (`crypto.subtle`) without Node's `crypto` module.

| Package (exact npm name) | Latest Version | Last Publish Date | Deps & Maintenance | Cloudflare Workers Compatibility |
| --- | --- | --- | --- | --- |
| **`@block65/webcrypto-web-push`** (`https://www.npmjs.com/package/@block65/webcrypto-web-push`, `https://github.com/block65/webcrypto-web-push`) | `2.0.0` | ~September 2026 *(exact day `UNVERIFIED` directly from registry JSON; search reported ~Sept 3, 2026)* | 1 dep (`uint8array-extras`); actively maintained | **Native.** Uses Web Crypto API + `fetch`; no Node `crypto` or `nodejs_compat` needed. Pads payloads to 4096 octets per RFC 8291 best practices. |
| **`@pushforge/builder`** (`https://www.npmjs.com/package/@pushforge/builder`, `https://github.com/draphy/pushforge`) | `2.0.5` | ~April 2026 *(exact day `UNVERIFIED`; v2.0.0 Jan 29, 2026, v2.0.5 ~Apr 23, 2026)* | **0 dependencies**; actively maintained | **Native.** Built on standard Web Crypto API (`crypto.subtle`) + `fetch`; includes VAPID keygen CLI. |
| **`webpush-webcrypto`** (`https://www.npmjs.com/package/webpush-webcrypto`, `https://github.com/alastaircoote/webpush-webcrypto`) | `1.0.5` | ~4 years ago *(exact date `UNVERIFIED` directly from npm)* | 0 deps; **inactive / unmaintained** | Web Crypto based, but stale maintenance makes it undesirable for production. |
| **`web-push`** (`https://www.npmjs.com/package/web-push`, `https://github.com/web-push-libs/web-push`) | `3.6.7` | Jan 16, 2024 *(repo has 2026 dependency bumps, no newer npm release confirmed)* | 5 deps (`asn1.js`, `http_ece`, `https-proxy-agent`, `jws`, `minimist`); Node `>=16` | **Fails without `nodejs_compat`** (`TypeError: crypto.createECDH is not a function`). Requires `nodejs_compat` (default for `compatibility_date >= 2026-08-04`, or `compatibility_flags = ["nodejs_compat"]`). End-to-end runtime stability of all transitive deps (`https-proxy-agent`) under `nodejs_compat` is `UNVERIFIED` in this note. |

**Recommendation:** Use **`@block65/webcrypto-web-push` (`2.0.0`)** (or **`@pushforge/builder` (`2.0.5`)** if 0-dependency JWK input + built-in keygen CLI is preferred). Both implement RFC 8291 `aes128gcm` and RFC 8292 VAPID directly on `crypto.subtle` and return `{ method, headers, body }` / `{ endpoint, headers, body }` for standard `fetch()`.

```ts
import { buildPushPayload, type PushSubscription, type VapidKeys } from "@block65/webcrypto-web-push";

export async function sendWebPush(
  sub: PushSubscription,
  payload: { title: string; body: string; url: string; messageId: string },
  vapid: VapidKeys
): Promise<Response> {
  const { method, headers, body } = await buildPushPayload(
    {
      data: payload,
      options: { ttl: 86400, urgency: "high" }, // verify exact option casing against package types
    },
    sub,
    vapid
  );
  return fetch(sub.endpoint, { method, headers, body });
}
```
*(Note: exact `options` property names on `buildPushPayload` first argument beyond `data` — `ttl`/`urgency` — should be verified against `@block65/webcrypto-web-push` v2.0.0 TypeScript definitions: `UNVERIFIED` exact field names for `options` in v2.0.0.)*

### 3.3 Subscription Storage Schema (D1)

A browser `PushSubscription.toJSON()` yields `endpoint`, `expirationTime`, and `keys: { p256dh, auth }` (`https://developer.mozilla.org/en-US/docs/Web/API/PushSubscription`). Store one row per admin device/browser in D1:

```sql
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  admin_id TEXT NOT NULL,
  endpoint TEXT NOT NULL UNIQUE,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  expiration_time INTEGER,
  user_agent TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  last_success_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX IF NOT EXISTS idx_push_subs_admin ON push_subscriptions (admin_id);
```

### 3.4 Push Service Responses & RFC 8030 Headers

Sources: `https://www.rfc-editor.org/info/rfc8030` and `https://web.dev/articles/sending-messages-with-web-push-libraries`.

- **`404 Not Found` / `410 Gone`:** Endpoint no longer exists or subscription expired/revoked — **delete the row from `push_subscriptions`** immediately (`https://www.rfc-editor.org/info/rfc8030`, `https://web.dev/articles/sending-messages-with-web-push-libraries`).
- **`413 Payload Too Large`:** Encrypted ciphertext exceeds push service limit (RFC 8030 requires push services to accept payloads of at least **4,096 bytes**) — truncate preview text or send a minimal `{ roomId, messageId }` notification and let the client fetch details (`https://www.rfc-editor.org/info/rfc8030`).
- **`429 Too Many Requests`:** Rate-limited by push service; inspect and honor the **`Retry-After`** response header before retrying (`https://www.rfc-editor.org/info/rfc8030`).
- **`TTL` header (required):** Integer seconds the push service holds the message if the device is offline; omitting `TTL` returns `400 Bad Request`; `TTL: 0` attempts immediate delivery or discards (`https://www.rfc-editor.org/info/rfc8030`).
- **`Urgency` header (optional):** `very-low`, `low`, `normal` (default), or `high`; use `high` for direct admin chat messages so battery-saving devices deliver promptly (`https://www.rfc-editor.org/info/rfc8030`).

### 3.5 Safari / iOS Constraints & Declarative Web Push

- **iOS / iPadOS 16.4+ Home Screen Requirement:** Web Push does **not** work in a regular Safari browser tab on iOS/iPadOS. The user must use Share -> **"Add to Home Screen"** and open the app from the Home Screen icon (`https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/`).
- **Web App Manifest Requirement:** HTML must link `<link rel="manifest" href="/manifest.json">` with `"display": "standalone"` (or `"fullscreen"`) so iOS treats it as a Home Screen web app (`https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/`).
- **Declarative Web Push (iOS/iPadOS 18.4 Home Screen web apps, Safari 18.5 macOS):** Allows sending a standardized JSON push payload rendered directly by the OS without booting Service Worker JavaScript, reducing battery/CPU overhead and avoiding SW launch failures; existing Service Worker `push` handlers continue working for backwards compatibility and can optionally intercept/customize (`https://webkit.org/blog/16535/meet-declarative-web-push/`).

### 3.6 Permission UX & `userVisibleOnly: true`

- **User gesture requirement:** `Notification.requestPermission()` (and subsequent `pushManager.subscribe()`) must be invoked from a direct user gesture (e.g., button `onClick` handler), never on page load; browsers block or penalize unprompted requests, and iOS requires a user gesture inside the standalone app (`https://web.dev/articles/push-notifications-subscribing-a-user`, `https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/`).
- **`userVisibleOnly: true`:** Mandatory in `registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })`; browsers like Chrome reject subscriptions with `false` or omitted `userVisibleOnly` to guarantee every push produces a visible notification rather than silent background tracking (`https://developer.mozilla.org/en-US/docs/Web/API/PushManager/subscribe`, `https://web.dev/articles/push-notifications-subscribing-a-user`).

---

## 4. Service Worker in a Vite App

### 4.1 Hosting `sw.js` in `public/`, Registration & Scope

- Placing `sw.js` at `<root>/public/sw.js` causes Vite to serve it at `/sw.js` in dev and copy it unhashed to `dist/sw.js` in production builds (`https://vite.dev/guide/assets#the-public-directory`).
- Register from the React app:

```ts
const registration = await navigator.serviceWorker.register("/sw.js", {
  scope: "/",
});
```
*(Source: `https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register`.)*

- **Scope rules & `Service-Worker-Allowed`:** By default, a Service Worker's maximum scope is the directory containing the script (`/sw.js` controls `/`; `/assets/sw.js` only controls `/assets/`). Serving the script from a deeper path with a broader `scope` fails unless the HTTP response includes the `Service-Worker-Allowed: /` header (`https://developer.mozilla.org/en-US/docs/Web/API/ServiceWorkerContainer/register`, `https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/Service-Worker-Allowed`). Placing `sw.js` in `public/` avoids needing that header.

### 4.2 `push` and `notificationclick` Handlers

```js
// public/sw.js
self.addEventListener("push", (event) => {
  const data = event.data ? event.data.json() : {};
  const title = data.title || "New Admin Message";
  const options = {
    body: data.body || "",
    tag: data.roomId ? `chat-${data.roomId}` : "admin-chat",
    data: { url: data.url || "/chat" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = new URL(event.notification.data?.url || "/chat", self.location.origin).href;

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then(async (windowClients) => {
        for (const client of windowClients) {
          if (client.url.startsWith(self.location.origin)) {
            if ("navigate" in client && client.url !== targetUrl) {
              await client.navigate(targetUrl);
            }
            return client.focus();
          }
        }
        return self.clients.openWindow(targetUrl);
      })
  );
});
```
*(Sources: `https://developer.mozilla.org/en-US/docs/Web/API/Clients/matchAll`, `https://developer.mozilla.org/en-US/docs/Web/API/WindowClient/focus`, `https://developer.mozilla.org/en-US/docs/Web/API/WindowClient/navigate`, `https://developer.mozilla.org/en-US/docs/Web/API/Clients/openWindow`, `https://web.dev/articles/push-notifications-overview`.)*

### 4.3 `vite-plugin-pwa` `injectManifest` Option

If the SPA also uses Workbox precaching or wants TypeScript/ESM compilation for the Service Worker, `vite-plugin-pwa` supports `strategies: 'injectManifest'` (`https://vite-pwa-org.netlify.app/guide/inject-manifest`):

```ts
// vite.config.ts
import { VitePWA } from "vite-plugin-pwa";

VitePWA({
  strategies: "injectManifest",
  srcDir: "src",
  filename: "sw.ts",
  devOptions: { enabled: true, type: "module" },
});
```

Inside `src/sw.ts`, `precacheAndRoute(self.__WB_MANIFEST)` handles Workbox precaching alongside the same `push` and `notificationclick` listeners (`https://vite-pwa-org.netlify.app/guide/inject-manifest`).

---

## 5. JWT Verification (`jose`), CORS & Secrets

### 5.1 `jose` in Cloudflare Workers

- **Package:** `jose` (`https://www.npmjs.com/package/jose`, `https://github.com/panva/jose`).
- **Latest Version:** `6.2.18` (released November 18, 2026) (`https://github.com/panva/jose/releases`, `https://www.npmjs.com/package/jose`).
- **Workers Support:** Built strictly on Web-standard APIs (`crypto.subtle`, `fetch`, `TextEncoder`), so it runs natively on Cloudflare Workers without Node polyfills (`https://github.com/panva/jose`).

#### HS256 Shared Secret vs. RS256 JWKS (`createRemoteJWKSet`)

```ts
import { createRemoteJWKSet, jwtVerify } from "jose";

// Instantiate outside fetch() so warm Worker isolates cache remote JWKS keys
let cachedJwksUrl: string | undefined;
let cachedJwks: ReturnType<typeof createRemoteJWKSet> | undefined;

function getRemoteJwks(jwksUrl: string) {
  if (!cachedJwks || cachedJwksUrl !== jwksUrl) {
    cachedJwks = createRemoteJWKSet(new URL(jwksUrl));
    cachedJwksUrl = jwksUrl;
  }
  return cachedJwks;
}

export async function verifyAdminJwt(token: string, env: Env) {
  const key = env.JWKS_URL
    ? getRemoteJwks(env.JWKS_URL)
    : new TextEncoder().encode(env.JWT_SECRET); // HS256 Uint8Array secret

  const { payload } = await jwtVerify(token, key, {
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    algorithms: env.JWKS_URL ? ["RS256"] : ["HS256"],
  });
  return payload;
}
```
*(Sources: `https://github.com/panva/jose`, `https://developers.cloudflare.com/`.)*

Always pass `issuer`, `audience`, and explicit `algorithms` to prevent algorithm-confusion or cross-tenant token substitution (`https://github.com/panva/jose`).

### 5.2 CORS for the Admin SPA Origin

Handle `OPTIONS` preflight requests and attach exact-origin CORS headers (never `*` when `Authorization` + credentials or strict origin isolation are required) (`https://developers.cloudflare.com/workers/examples/cors-header-proxy/`):

```ts
function corsHeaders(request: Request, allowedOrigin: string): HeadersInit {
  const origin = request.headers.get("Origin");
  if (origin !== allowedOrigin) {
    return {};
  }
  return {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Credentials": "true",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}
```
*(Note: for WebSocket `Upgrade` requests, browsers enforce `Origin` header validation in the Worker before upgrading; verify `request.headers.get("Origin") === env.ALLOWED_ORIGIN` alongside JWT auth before forwarding to the DO.)*

### 5.3 Secrets & Setup Environment Variables Checklist

- **Production secrets:** Store with `npx wrangler secret put <SECRET_NAME>` (encrypted at rest, never in `wrangler.toml`/`wrangler.jsonc`) (`https://developers.cloudflare.com/workers/configuration/environment-variables/`).
- **Local dev secrets:** Store in `.dev.vars` at the Worker project root (same directory as `wrangler.jsonc`/`wrangler.toml`); `wrangler dev` loads `.dev.vars` onto `env`. Keep `.dev.vars` in `.gitignore` (`https://developers.cloudflare.com/workers/configuration/environment-variables/`).

| Name | Type | Purpose |
| --- | --- | --- |
| `VAPID_PUBLIC_KEY` | Var / Secret (also `VITE_VAPID_PUBLIC_KEY` in SPA) | Uncompressed P-256 base64url public key (`k` / `applicationServerKey`) |
| `VAPID_PRIVATE_KEY` | Secret (`wrangler secret put`) | P-256 private key (base64url raw or JWK depending on push library) |
| `VAPID_SUBJECT` | Var (`mailto:ops@example.com` or `https://...`) | RFC 8292 `sub` contact URI |
| `JWT_SECRET` or `JWKS_URL` | Secret (`JWT_SECRET`) / Var (`JWKS_URL`) | HS256 shared secret OR RS256/ES256 JWKS endpoint URL |
| `JWT_ISSUER` | Var | Expected `iss` claim in `jwtVerify` |
| `JWT_AUDIENCE` | Var | Expected `aud` claim in `jwtVerify` |
| `ALLOWED_ORIGIN` | Var | Exact SPA origin for CORS & WebSocket `Origin` check (e.g. `https://admin.example.com`) |
| `DB` | D1 Binding | `d1_databases` binding name for chat history & push subscriptions |
| `CHAT_ROOM` | Durable Object Binding | `durable_objects.bindings` name for the WebSocket Hibernation DO |

---

## 6. Testing Workers with Vitest

### 6.1 Package Evolution & Versions (`@cloudflare/vitest-pool-workers` -> `@cloudflare/vitest-plugin`)

- **`@cloudflare/vitest-pool-workers`** was **deprecated and renamed** to **`@cloudflare/vitest-plugin`** starting with v1.0 (`https://developers.cloudflare.com/workers/testing/vitest-integration/`, `https://www.npmjs.com/package/@cloudflare/vitest-plugin`).
  - Legacy `@cloudflare/vitest-pool-workers` reached `0.23.0` (*exact `0.23.0` publish date `UNVERIFIED` directly from npm*) and targeted Vitest 2.x/3.x (and up to 4.1 in later 0.2x patches) using `defineWorkersConfig` + `poolOptions.workers` + `SELF` from `cloudflare:test` (`https://developers.cloudflare.com/workers/testing/vitest-integration/`).
  - Current **`@cloudflare/vitest-plugin`** is **`1.8.4`** (published November 17, 2026) (`https://www.npmjs.com/package/@cloudflare/vitest-plugin`), supporting **Vitest `^4.1.0 || ^5.0.0`** via the `cloudflareTest()` Vite plugin (`defineWorkersConfig` was removed, and `SELF`/`env` from `cloudflare:test` were replaced by `exports.default.fetch` and `env` from `cloudflare:workers`) (`https://developers.cloudflare.com/workers/testing/vitest-integration/`).

### 6.2 Configuration (`vitest.config.ts`)

#### Current (`@cloudflare/vitest-plugin` 1.x + Vitest 4/5)

```ts
import path from "node:path";
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

export default defineConfig(async () => {
  const migrations = await readD1Migrations(path.join(__dirname, "migrations"));
  return {
    test: {
      setupFiles: ["./test/apply-migrations.ts"],
    },
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations },
        },
      }),
    ],
  };
});
```

#### Legacy Reference (`@cloudflare/vitest-pool-workers` 0.x + Vitest <= 3.x)

```ts
import path from "node:path";
import { defineWorkersConfig, readD1Migrations } from "@cloudflare/vitest-pool-workers/config";

export default defineWorkersConfig(async () => {
  const migrations = await readD1Migrations(path.join(__dirname, "migrations"));
  return {
    test: {
      setupFiles: ["./test/apply-migrations.ts"],
      poolOptions: {
        workers: {
          wrangler: { configPath: "./wrangler.jsonc" },
          miniflare: {
            bindings: { TEST_MIGRATIONS: migrations },
          },
        },
      },
    },
  };
});
```
*(Source: `https://developers.cloudflare.com/workers/testing/vitest-integration/`.)*

### 6.3 Applying D1 Migrations & Testing Fetch / Durable Objects

- **Setup (`test/apply-migrations.ts`):** `readD1Migrations()` runs in Node inside `vitest.config.ts`; `applyD1Migrations(env.DB, env.TEST_MIGRATIONS)` runs inside `workerd` (`cloudflare:test`) (`https://developers.cloudflare.com/workers/testing/vitest-integration/`).
- **Worker `fetch` testing:**
  - Current 1.x: `import { env, exports } from "cloudflare:workers";` then `await exports.default.fetch(new Request("https://example.com/health"), env);` (`https://developers.cloudflare.com/workers/testing/vitest-integration/`).
  - Legacy 0.x: `import { SELF, env } from "cloudflare:test";` then `await SELF.fetch("https://example.com/health");`.
- **Durable Object helpers (`cloudflare:test`):**
  - `runInDurableObject(stub, async (instance, state) => { ... })`: Inspects DO class instance and internal `state.storage` / `state.storage.sql` (`https://developers.cloudflare.com/workers/testing/vitest-integration/`).
  - `runDurableObjectAlarm(stub)`: Immediately executes a scheduled `alarm()` without waiting for timers (`https://developers.cloudflare.com/workers/testing/vitest-integration/`).
  - `listDurableObjectIds(env.CHAT_ROOM)`: Lists all DO IDs created in the namespace within the isolated test file (`https://developers.cloudflare.com/workers/testing/vitest-integration/`).

---

## 7. Open Questions / Risks

1. **WebSocket Authentication in Browser APIs:** Standard browser `new WebSocket(url)` cannot set custom `Authorization: Bearer ...` headers. Design must pick a safe handshake pattern (short-lived single-use WS ticket fetched via authenticated `POST /ws-ticket` using the normal `Authorization` header, or `Sec-WebSocket-Protocol` subprotocol token — avoid long-lived JWTs in URL query strings that appear in logs).
2. **D1 vs. DO SQLite Source-of-Truth & Dual-Write Consistency:** Writing messages to D1 from `webSocketMessage` adds cross-network latency and potential partial failure (broadcast succeeds, D1 write fails) unless D1 write precedes fan-out or retries via DO `storage`/`alarm()`.
3. **Free-Plan Daily Ceilings:** Workers Free caps D1 writes at `100,000 rows/day` and DO requests at `100,000/day` + `13,000 GB-s/day`, with hard errors until 00:00 UTC on overrun. Typing indicators or frequent presence pings that write to D1/DO storage will exhaust free quotas quickly; keep typing/presence ephemeral in-memory/WS-only.
4. **`@block65/webcrypto-web-push` v2.0.0 Option Surface (`UNVERIFIED`):** Exact parameter names (`ttl`, `urgency`, `subject`) and private key input format (raw base64url scalar vs PKCS#8 vs JWK) for `@block65/webcrypto-web-push@2.0.0` vs `@pushforge/builder@2.0.5` should be verified against the installed `.d.ts` before writing the Worker push sender.
5. **Safari / iOS Admin Adoption:** Admins on iOS/iPadOS will never receive Web Push from a regular Safari tab — onboarding UI must guide them through "Add to Home Screen" with a valid `"display": "standalone"` manifest, and handle `Notification` / `PushManager` feature-detection gracefully when opened in Safari tab mode.
6. **Notification Payload Privacy:** Admin chat previews in push payloads transit Apple/Google/Mozilla push services (encrypted end-to-end via RFC 8291, yet rendered on OS lock screens). Consider whether sensitive admin messages should send generic notification text (`"New message from <Admin>"`) rather than full message body.
7. **Vitest Version Alignment:** Existing SPA Vite/Vitest versions may lag behind `@cloudflare/vitest-plugin@1.8.4` (`vitest ^4.1.0 || ^5.0.0`). Keeping the Worker in its own workspace/package with independent `vitest` avoids Vite/Vitest major version conflicts with the SPA.

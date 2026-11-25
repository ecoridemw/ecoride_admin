# Owner decisions: message drafts and Live Chat

Recorded 25-11-2026. Research: `research/messages-and-drafts.md`, `research/auth-deploy-ui.md`, `research/cloudflare-d1-webpush.md`.

## Messages
- The Inbox tab becomes its own page, "System Messages". The Sent tab becomes its own page, "Marketing Messages", with two tabs: "Sent <count>" and "Drafts <count>".
- Message drafts reuse the shared `AdminCreationDraft` store under a new kind, `message`. The API needs a migration that extends the kind CHECK.
- Any admin can see and continue any draft, as with the other draft kinds.
- Add a delete-draft action. This needs a new API endpoint; no draft kind can be deleted today.
- A draft leaves Drafts once its message is sent.
- "Select all" is saved as a rule (select all, plus exclusions and filters), not as a list of IDs. The draft stays under the 262144-byte cap and picks up new recipients when it is sent.

## Live Chat
- The Worker lives in `ecoride_admin/workers/live-chat/` with its own `package.json` and wrangler config, and is deployed separately.
- Storage is Cloudflare D1. Nothing about chat is stored in the Ecoride database.
- Auth: an API endpoint mints a 15-minute chat JWT, signed with its own key (precedent: `RoutingPortalTokenService`). Only the Worker gets the verification key. `Jwt:Secret` is never shared.
- Directory: a new API endpoint, open to any admin, returns id, name and role for every active admin. Any admin can message any other admin.
- Realtime: a Durable Object WebSocket in the Worker. This is an approved exception to the AGENTS.md "use the existing SignalR context" rule, and it must be documented in AGENTS.md.
- Web Push: VAPID, sent by the Worker. The admin app adds a service worker for closed-tab notifications.
- Cloudflare setup: the owner runs `npx wrangler login` once. Agents run the remote steps (create D1, apply migrations, set secrets, deploy) only after the owner approves each one.
- Sidebar: a "Live Chat" item directly below Dashboard. The route and query keys must not collide with `/messages` or `adminQueryKeys.messages`.
- Layout: follow the inbox reference screenshot (list pane on the left, conversation on the right, empty-state icon) with `PageHeader` on top, the edgeless boxy style and the app palette.

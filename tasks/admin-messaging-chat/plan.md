# Implementation plan: message drafts and admin Live Chat

## Overview
There are two features, built in two repositories:

1. **Messages.** The Messages page becomes two pages. "System Messages" is today's Inbox tab. "Marketing Messages" is today's Sent tab, with "Sent" and "Drafts" tabs that both carry badge counts. Admins can save a marketing message as a server-side draft, resume it, delete it, and send it.
2. **Live Chat.** An admin-to-admin chat page sits below Dashboard in the sidebar. Its data is stored in Cloudflare D1 behind a Cloudflare Worker. Delivery is realtime over a Durable Object WebSocket, and other admins get browser Web Push notifications, even when their tab is closed.

Owner decisions: `decisions.md`. Research: `research/messages-and-drafts.md`, `research/auth-deploy-ui.md` and `research/cloudflare-d1-webpush.md`; the package versions in the last note were checked against npm on 25-11-2026. Tasks are tracked as GitHub issues on project 1 (ecoridemw); this file is their ordered index.

## Architecture decisions
- **Drafts reuse `AdminCreationDraft`** under the new kind `message`. There is no new entity or controller. A generic `DELETE api/admin/creation-drafts/{kind}/{id}` follows the same authorization as `PUT`.
- **Draft payload.** The serialized compose state is versioned (`v: 1`). Recipients are a rule: `{ mode: "all", filters, includeInactive, excludedIds }` or `{ mode: "explicit", ids }`. Pure serialize and parse functions live outside the dialog and validate untrusted JSON.
- **Remove on send.** Once every campaign batch succeeds, the client deletes the draft. If the delete fails, a warning snackbar appears; the send is not rolled back.
- **Pages.** The new routes are `/messages/system` and `/messages/marketing`. `/messages` redirects to `/messages/system`. The sidebar gets two Control Centre items. The unread badge moves to System Messages. The tab is held in the URL (`?tab=sent|drafts`).
- **Chat identity.** `POST api/admin/live-chat/session` returns a 15-minute HS256 JWT signed with `LiveChat:TokenSigningKey`, mirroring `RoutingPortalTokenService`. Its claims are sub, name, roles, iss `ecoride-api` and aud `ecoride-live-chat`. The Worker holds the same key as `LIVE_CHAT_JWT_SECRET`, and `Jwt:Secret` is never shared.
- **Chat directory.** `GET api/admin/live-chat/directory` is open to any admin (`AdminOnly`) and returns `{ id, name, role }[]` for active admins.
- **Worker layout.** `workers/live-chat/` is its own npm package with its own lockfile: wrangler 4, `jose@6.2.18`, `@block65/webcrypto-web-push@2.0.0`, and `@cloudflare/vitest-plugin` pinned to a release at least two weeks old. One `AdminHub` Durable Object (SQLite class, Free plan) holds every admin socket, tagged by admin id, using the hibernation API. D1 stores conversations, participants, messages, read cursors and push subscriptions.
- **Shared contract.** Request and response types plus runtime parsers live in `workers/live-chat/src/contract.ts`. The SPA imports them through one re-export in `src/live-chat/contract.ts`, so both sides stay in sync.
- **Push.** The Worker sends Web Push on every new message to each recipient's subscriptions, using `ctx.waitUntil`. It prunes 404 and 410 responses. The service worker skips showing a notification when a focused client is already on that conversation.
- **Service worker.** `public/sw.js` is registered only after the admin opts in, by a click in Live Chat. It handles `push` and `notificationclick`, which opens `/live-chat?c=<id>`. nginx and Vercel serve `sw.js` with `no-cache`.
- **SignalR exception.** Chat realtime uses the Worker WebSocket. The exception is documented in `AGENTS.md`, and every other realtime feature stays on SignalR.
- **Layout.** The page follows the reference inbox screenshot: `PageHeader`, then a list pane (title, count badge, All/Unread `ClickableSelectorTab`, divided rows with name, time, preview and unread dot), then the thread pane with an empty-state icon. The style is edgeless and boxy: dividers, no rounded cards, and message blocks without rounded bubbles. The route is `/live-chat` and the query keys are `adminQueryKeys.liveChat`.
- **Branches.** Branch names follow the repository convention, `feature/251126<work>`. Dependent tasks in one repository land as stacked PRs (`gh stack`).

## Task list
Each task links to its issue. Size is shown in brackets. The board also has draft items for the two checkpoints and for P1.

### Phase 0: Environment (first)
- [ ] **C0 (admin) [M]** [ecoride_admin#302](https://github.com/ecoridemw/ecoride_admin/issues/302): scaffold the Worker package.
  - `wrangler.jsonc` with the D1 binding and the `AdminHub` DO (`new_sqlite_classes`), plus `tsconfig`.
  - A vitest-plugin harness with one smoke test, and `npm test`.
  - D1 migration `0001_init.sql`.
  - `contract.ts` with types and parsers.
  - `.dev.vars.example`, and a `README.md` setup runbook covering local D1, remote create, secrets, VAPID key generation and deploy.
  - In `AGENTS.md`, a Live Chat section with the SignalR exception and the Worker test commands.
  - A standalone PR to `main`.

### Phase 1: Contracts and foundations (parallel)
- [ ] **A1 (ecoride) [S]** [ecoride#293](https://github.com/ecoridemw/ecoride/issues/293): add the `message` draft kind: a migration extending the kind CHECK, `AuthorizeAsync`, and the realtime domain mapping. Tests cover save, list and authorization.
- [ ] **A2 (ecoride) [S]** [ecoride#294](https://github.com/ecoridemw/ecoride/issues/294): add `DELETE api/admin/creation-drafts/{kind}/{id}`, with authorization and an audit trail. Tests cover success, a missing draft, the wrong kind and a forbidden caller.
- [ ] **A3 (ecoride) [M]** [ecoride#295](https://github.com/ecoridemw/ecoride/issues/295): add the Live Chat session token endpoint and the directory endpoint, the `LiveChat:TokenSigningKey` config and documentation. Tests cover claims, expiry, the inactive-admin filter and a non-admin caller.
- [ ] **M1 (admin) [M]** [ecoride_admin#303](https://github.com/ecoridemw/ecoride_admin/issues/303): split Messages into the System Messages and Marketing Messages pages, plus the sidebar items and the `/messages` redirect. This is stack `messages`, layer 1.

### Checkpoint: Foundations
- [ ] The Worker smoke test passes and the admin `npm run build` passes. Focused `dotnet test` passes for A1–A3.
- [ ] The owner reviews and merges C0 and A1–A3, and confirms the System Messages and Marketing Messages pages look right.

### Phase 2: Message drafts (stack `messages`)
- [ ] **M2 (admin) [M]** [ecoride_admin#304](https://github.com/ecoridemw/ecoride_admin/issues/304): add the draft model: versioned serialize and parse for the compose state, with the selection rule. The compose dialog accepts an initial state and exposes its current state. There is no visible change yet.
- [ ] **M3 (admin) [M]** [ecoride_admin#305](https://github.com/ecoridemw/ecoride_admin/issues/305): add the Drafts tab: a "Save draft" action in compose, a draft table with Continue and Delete (with confirmation), remove on send, and badge counts on Sent and Drafts. Needs A1, A2, M1 and M2.

### Phase 2b: Delete for every draft kind (owner decision, 25-11-2026)
- [ ] **F1 (ecoride) [S]** [ecoride#300](https://github.com/ecoridemw/ecoride/issues/300): scope delete per kind. An analytics delete returns 409 while an export is unfinished, and driver drafts need an active admin row.
- [ ] **D1 (admin) [M]** [ecoride_admin#316](https://github.com/ecoridemw/ecoride_admin/issues/316): Delete buttons for promotion, reward, analytics and driver drafts. M3 reuses its API function.

### Phase 3: Live Chat Worker (stack `chat-worker`, on `main` after C0)
- [ ] **C1 [M]** [ecoride_admin#306](https://github.com/ecoridemw/ecoride_admin/issues/306): JWT verification, CORS, and REST routes: list conversations, open a direct conversation, page messages, post a message, mark read. Tests cover auth, rejection paths and pagination.
- [ ] **C2 [M]** [ecoride_admin#307](https://github.com/ecoridemw/ecoride_admin/issues/307): the `AdminHub` DO: authenticated WebSocket upgrade, hibernation, fan-out on post and read events, and ping auto-response. Tests cover connect, fan-out and an expired token.
- [ ] **C3 [M]** [ecoride_admin#308](https://github.com/ecoridemw/ecoride_admin/issues/308): Web Push: subscribe and unsubscribe routes, VAPID secrets, sending on post with `waitUntil`, and pruning 404 and 410. Tests cover the send call and pruning.

### Phase 4: Live Chat UI (stack `chat-ui`, on `main` after C0)
- [ ] **C4 [M]** [ecoride_admin#309](https://github.com/ecoridemw/ecoride_admin/issues/309): chat API client: the session token cache from A3, the Worker client, `adminQueryKeys.liveChat`, a WebSocket hook with reconnect and cleanup, and `VITE_LIVE_CHAT_URL` in `vite-env.d.ts` and `.env.example`.
- [ ] **C5 [M]** [ecoride_admin#310](https://github.com/ecoridemw/ecoride_admin/issues/310): the page shell: a "Live Chat" sidebar item below Dashboard with an unread badge, the `/live-chat` route, `PageHeader`, the conversation list pane with the All/Unread filter, and the empty state.
- [ ] **C6 [M]** [ecoride_admin#311](https://github.com/ecoridemw/ecoride_admin/issues/311): the thread pane: message list, composer (shared text area control), the new-conversation picker from the directory, read marking, and live updates.
- [ ] **C7 [M]** [ecoride_admin#312](https://github.com/ecoridemw/ecoride_admin/issues/312): browser push: `public/sw.js`, the opt-in control, subscribe and unsubscribe through the Worker, `notificationclick` routing, and `no-cache` headers for `sw.js` in nginx and Vercel. Needs C3.

### Checkpoint: Live Chat end to end
- [ ] Local: `wrangler dev` (local D1) plus `npm run dev`. Two admin sessions exchange messages live, a push arrives in a background tab, and screenshots are compared with the reference.
- [ ] The owner reviews and merges the stacks.

### Phase 5: Provisioning (owner-approved remote steps)
- [ ] **P1 [S] (checklist item)**: the owner runs `npx wrangler login`. Then, after approval of each step: create the D1 database, apply migrations with `--remote`, set the Worker secrets (`LIVE_CHAT_JWT_SECRET` and the VAPID keys), deploy, set `VITE_LIVE_CHAT_URL` in Vercel, and set `LiveChat:TokenSigningKey` in the API configuration.

## Parallel waves (at most 4 Fable agents, plus at most 4 Antigravity agents)
1. C0, A1, A2, A3 and M1. API tests run one at a time under `/tmp/ecoride-tests.lock`.
2. M2, C1 and C4. C4 depends only on the contract and A3.
3. M3, C2 and C5.
4. C3 and C6, then C7.

## Risks and mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Web Push differs across browsers (Safari or iOS needs an installed PWA) | Med | Target desktop Chrome, Edge and Firefox. Document the iOS limitation. |
| The D1 Free tier allows 100k writes a day | Low | Admin chat volume is tiny. Track usage in the README. |
| The 15-minute token expires while a socket is open | Med | The client re-mints the token before it expires and reconnects. The DO closes sockets once their token expires. |
| The "no rounded cards" rule and the "lists use standard tables" rule against the inbox layout | Med | The owner asked for the reference layout. Rows are divided, not boxed. The deviation is disclosed in the PRs. |
| The admin repo has no unit test runner | Med | Draft serialization logic is tested in the Worker-style harness, or see the open question. |
| Draft JSON cap of 262144 bytes | Low | Recipients are saved as a selection rule. Explicit lists over the cap fail with a clear message. |

## Resolved questions
- On 25-11-2026 the owner approved the plan, and approved adding vitest with an `npm test` script to `ecoride_admin`. This goes in C0 as its own commit and covers pure-logic tests only, with no browser or DOM tests. M2 and C4 add unit tests through it.

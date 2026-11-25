# Messages page and drafts: research note

Date: 2026-11-25. Read-only investigation. Paths are relative to `ecoride_admin/` (admin) or
`ecoride/services/api/` (API) unless stated.

## 1. Messages page (`/messages`)

### Files

| Role | File |
| --- | --- |
| Page | `src/pages/services/admin-messages-page.tsx` (1414 lines) |
| Compose side panel | `src/components/send-custom-message-dialog.tsx` (1160 lines) |
| Rider widget block editor | `src/components/admin-message-widget-editor.tsx` (750 lines) |
| API client and types | `src/api.ts:5729-5921` (types), `src/api.ts:6371-6627` (calls) |
| Query keys | `src/utils/admin-query.ts:140-167` |
| Route | `src/app.tsx:107-109` (lazy import), `src/app.tsx:430-433` (`path="messages"`, no route guard) |

### Component tree

- `AdminMessagesPage` (`admin-messages-page.tsx:695`)
  - `ScrollableTabNav<'inbox' | 'sent'>` (`:1054-1077`), shown only when `canUseAdminMessageApi` (admin or super_admin, `:699`).
  - `PageHeader` title "Messages" (`:1080`), right slot: "mark all read" (inbox view) and "Compose Message" button (`:1113-1115`).
  - Inbox view: `MetricsGrid`/`MetricCard` tiles, `DataCard` with `ClickableSelectorTab<MessageFilter>` (`:1206`), then table (`:1311-1381`).
  - Sent view: `SentCampaigns` (`:127`), table `#table-admin-sent-messages` (`:333`), expandable row with deliveries table (`:469-559`).
  - `SendCustomMessageDialog` (`:1397-1405`), opened by `composeOpen` state (`:710`).
  - `RiderDetailsDialog` for API-error caller (`:1406-1411`).

### Tabs and counts

- Folder state is local: `useState<'inbox' | 'sent'>('inbox')` (`:709`). It is not in the URL. Only `?messageId=` is read (`:702-703`).
- Tabs: **Inbox** and **Sent** only. There is no Drafts tab.
- Inbox count = `scopedMessages.length` (`:1062-1065`), the loaded list (max 200, `PAGE_LIMIT` `:57`), not unread.
- Sent count = `campaignsCountQuery.data?.total` (`:1069-1071`); the query shares the Sent list's first-page cache (`:805-814`).
- `showZeroCount` is set (`:1075`). Count rendering: `src/components/scrollable-tab-nav.tsx:11,25,61,121`.
- Inbox filter pills: `all | unread | system | api_errors | client_errors | internal` (`:596-597`, items `:1206-1225`).
- Derived counts: `unreadCount` (`:964`), `urgentCount` (`:972`), `systemCount` (`:979`), `resolvedCount` (`:986`).

### Compose flow (`SendCustomMessageDialog`)

- Shell: `AdminSidePanel size="xl"` (`send-custom-message-dialog.tsx:551-556`). Header "Compose Custom Message" / "Confirm Custom Message" (`:564-566`).
- Props: `onClose`, `onSuccess(message)` only (`:181-187`). No initial-value prop, so the panel cannot be pre-filled today.
- All state is local `useState` (`:189-226`): `audience`, `search`, `includeInactive`, `page`, `selected` (Map of full `AdminMessageRecipient`), `channels` (default `push`), `contextRoutes` per audience, `riderActionType`, `widgetDraft`, `riderExternalUrl`, `title`, `body`, `confirming`, `acknowledgeInactive`.
- Sections: recipients list, channels (`CHANNELS` `:54`), "Push destination" (`:774`, `AppRoutePicker` `:96`), "Rider widget" (`:945`, `AdminMessageWidgetEditor` `:950`), title and body.
- Two steps: "Review Message" sets `confirming` (`:1136-1143`), then "Send Message Now" runs `sendMutation` (`:1126-1132`).
- Send: recipients are split into batches of 500 (`CAMPAIGN_BATCH_SIZE` `:52`), one `POST /admin/messages/campaigns` per batch, each with its own `clientRequestId` (`:355-433`). A failed run resumes from the next unqueued batch (`:419-427`, `:451-454`).
- On success: invalidates `adminQueryKeys.messages.all`, calls `onSuccess`, closes (`:446-453`). The page then switches to Sent (`admin-messages-page.tsx:1400-1403`).
- Nothing is persisted: no `localStorage`, no draft call. Closing the panel loses the message.
- Widget editor model: `WidgetDraft` / `DraftWidgetBlock` (`admin-message-widget-editor.tsx:52-78`), `createWidgetDraft` (`:89`), `widgetDraftToRequest` (`:106`), `validateWidgetDraft` (`:152`). Block IDs come from a module counter (`:80-81`), so they are not stable across reloads. "Draft" here means in-memory editor state only.
- Widget images upload immediately through `uploadAdminMessageWidgetImage` (`:345-347`); the block keeps the returned `url`.

### API calls and React Query keys

| Call (`src/api.ts`) | Endpoint | Query key |
| --- | --- | --- |
| `getAdminMessages` `:6371` | `GET /admin/messages?limit&offset` | `messages.list(200, 0)` |
| `getAdminUnreadMessageCount` `:6483` | `GET /admin/messages/unread-count` | `messages.unreadCount` |
| `getAfricasTalkingBalance` `:6498` | `GET /admin/messages/africas-talking-balance` | `messages.providerBalance` |
| `markAdminMessageRead` `:6532` | `POST /admin/messages/{id}/read` | mutation, invalidates `messages.all` |
| `markAllAdminMessagesRead` `:6541` | `POST /admin/messages/read-all` | mutation, invalidates `messages.all` |
| `getAdminMessageRecipients` `:6548` | `GET /admin/messages/recipients` | `messages.recipients(audience, search, includeInactive, page)` |
| `getAdminMessageRoutes` `:6562` | `GET /admin/messages/routes` | `messages.routes` |
| `uploadAdminMessageWidgetImage` `:6568` | `POST /admin/messages/widget-images` | none |
| `getAdminMessageCampaigns` `:6590` | `GET /admin/messages/campaigns` | `[...messages.campaigns(page, pageSize), sort]` |
| `getAdminMessageCampaign` `:6603` | `GET /admin/messages/campaigns/{id}` | `messages.campaign(id)` |
| `createAdminMessageCampaign` `:6612` | `POST /admin/messages/campaigns` | mutation |

- Types: `AdminMessageItem` `:5729`, `AdminMessagesResponse` `:5747`, `AdminMessageRecipient` `:5765`, `AdminMessageCampaign` `:5786`, `AdminMessageDelivery` `:5811`, `CreateAdminMessageCampaignRequest` `:5836`, `AdminMessageWidget*` `:5856-5903`, `AdminMessageRouteCatalog` `:5916`.
- Polling: `adminPollingTiers.standard` on list, campaigns and balance (`admin-messages-page.tsx:798-822`).
- Inbox also merges live SignalR notifications (`mergeMessages` `:71`, `useSignalR` `:712-713`).
- API controller: `Controllers/Admin/AdminMessagesController.cs:19-20`, policy `AdminOnly`. Routes at `:38, :65, :91, :123, :134, :145, :194, :308, :371-372, :384, :454`.

## 2. System vs marketing distinction

There is **no** explicit system/marketing/category field on campaigns. Inbox and Sent are two unrelated data sources.

- **Inbox** rows are `UserNotification` rows, not campaigns. Selection is `Category == "admin"`, or `Type == "system_config_confirmed"`, or `NotificationType.AppSource == AdminAppSource` (`Controllers/Admin/AdminMessagesController.cs:209-213`).
  - `UserNotification.Type` and `.Category` exist (`Entities/UserNotification.cs:9-10`), but the list DTO exposes only `Type` (`DTOs/Admin/AdminMessageDtos.cs:6`, default `"admin_activity"`). `Category` is not sent to the admin.
  - Admin type: `AdminMessageItem.type: string` plus `severity` (`src/api.ts:5731-5732`). No `category` or `source` field.
- **Sent** rows are `AdminMessageCampaign` (`Entities/AdminMessageCampaign.cs:3-31`). Fields: title, body, channels, routes, `RiderActionType` (`route|url|widget`, `:15`), `RiderWidgetJson`, status, counters. No type, category, purpose or source column. Same for `AdminMessageCampaignSummaryDto` (`DTOs/Admin/AdminMessageDtos.cs:139`) and admin `AdminMessageCampaign` (`src/api.ts:5786-5809`).
- The only "system" notion in the admin is a client-side heuristic: `postedByName` equals `"system"` (`admin-messages-page.tsx:979-985`, filter `:1005-1008`); `resolveInitiator` falls back to `'System'` when no poster is known (`:59-69`).
- The other client-side split is by `type`: `api_error`, `client_error`, and "internal" = everything else (`:989-1000`, `:600`).
- `AdminMessageWidgetActionDto.Kind` (`DTOs/Admin/AdminMessageDtos.cs:105`) is the widget button kind (`dismiss|route`), unrelated to message category.

Conclusion: a system-vs-marketing split on campaigns needs a new field end to end (entity, migration, DTOs, admin types). For the inbox, `Category`/`Type` already exist server-side but only `Type` reaches the admin.

## 3. Existing drafts

One shared mechanism exists: **creation drafts**. It is server-stored, shared between administrators, and used by four flows.

### API (`ecoride/services/api`)

- Entity `AdminCreationDraft` (`Entities/AdminCreationDraft.cs:3-15`): `Id`, `Kind`, `Title`, `PayloadJson`, `Revision`, `CreatedById`, `UpdatedById`, `CreatedAt`, `UpdatedAt`, `PublishedEntityId`.
- Table `admin_creation_drafts` (`Data/EcorideDbContext.cs:3602-3615`, DbSet `:87`): `kind varchar(16)`, `title varchar(120)`, `payload_json jsonb`, `revision` as concurrency token.
- DB CHECK on `kind`: `('promotion','reward','analytics','driver')` (`Migrations/255_DriverRegistrationDrafts.sql:4-6`; history `181_AddSharedCreationDrafts.sql:3`, `219_AnalyticsHub.sql:3-5`). Open-draft index `(kind, updated_at DESC) WHERE published_entity_id IS NULL` (`181:13-14`).
- Controller `Controllers/Admin/CreationDraftsController.cs:11-35`, route `api/admin/creation-drafts/{kind}`, policy `AdminTier`:
  - `GET` list (`:19-20`).
  - `PUT {id:guid}` save/upsert, `RequestSizeLimit(300000)` (`:22-25`).
  - **No DELETE endpoint.** No GET-by-id.
  - Errors: 403 / 400 / 409 with `{ error }` (`:27-34`).
- Service `Services/Admin/AdminCreationDraftService.cs`:
  - `AuthorizeAsync` (`:22-29`): `analytics` uses `AnalyticsDrafts`; `driver` is admin tier; `promotion`/`reward` use wallet-allocation rights; any other kind throws "Unknown creation draft type." (`:27`).
  - `ListAsync` (`:31-37`): all unpublished drafts of the kind, newest first. Not filtered by owner: drafts are shared.
  - `SaveAsync` (`:39-72`): title max 120, payload must be a JSON object, max 262144 bytes (`:43-45`); client-generated ID, `Revision == 0` creates (`:49-54`); optimistic concurrency by revision (`:55-56`); audit entry `creation_draft_saved` (`:60-67`); realtime publish to domain `analytics` / `drivers` / `promotions` (`:70`).
  - Consumption: `ForPublicationAsync` (`:75-86`) and `Published` (`:88-92`) set `PublishedEntityId` inside the publishing transaction. A published draft drops out of the list. This is the only way a draft disappears.
  - Callers: `Services/Admin/AdminService.cs:2028-2036, 2207` (driver; request fields `DTOs/Admin/AdminDtos.cs:40-42`), `Services/Promotions/PromotionService.cs:1381, 1446`, `Services/Promotions/SpecialRewardService.cs:114, 182`. Analytics drafts are never consumed (`AdminCreationDraftService.cs:79`).
- Registered at `Program.cs:1652`. Tests: `services/api.Tests/Unit/Services/CreationDraftTests.cs`.

### Admin (`ecoride_admin`)

- Client `src/creation-drafts-api.ts`: `CreationDraftKind = 'promotion' | 'reward' | 'analytics' | 'driver'` (`:3`), `CreationDraft<T>` (`:4-14`), `getCreationDrafts` (`:15-24`), `saveCreationDraft` (`:25-42`), `creationDraftError` (`:43-55`).
- Shared list UI `src/components/creation-drafts.tsx:17-114`: query key `['adminCreationDrafts', kind]` (`:27`), polling, `DataCard` table with columns Draft / Last saved / Actions and one "Continue draft" button (`:99-105`). Headings and row subtitles are hard-coded per kind (`:65-69`, `:88-92`). **No delete action.**
- Realtime invalidation: `src/context/signal-r-context.tsx:328-336` (`promotions` invalidates `['adminCreationDrafts']`, `analytics` invalidates `['adminCreationDrafts','analytics']`).

#### Driver registration (`src/pages/user-centre/register-driver-page.tsx`)

- Two layers:
  1. Local autosave in `localStorage`, key `ecoride_draft_driver_registration` (`:98`, write `:396-413`, remove `:415-418`), restored on mount (`:454-456`), written on form change (`:751-776`).
  2. Shared server draft, kind `driver`, payload `SharedDriverRegistrationDraft` version 2 (`:100`, `:147-159`), saved by the "Save Draft" button (`persistDraftNow` `:799-889`, `saveCreationDraft` `:849-855`).
- Draft identity: client-generated `draftId` and `draftRevision`, revision 0 = not yet shared (`:459-465`). On 409 a new ID is started (`:877-879`).
- Files are not in the shared payload. They stay in IndexedDB in the saving browser (`src/utils/driver-registration-file-cache.ts:1-9`, save `:101`, load `:161`, evict `:200`, prune `:215`).
- Tabs: `Register` and `Drafts` with `count: drafts.data?.length` (`:1436-1441`, `ScrollableTabNav` `:1446-1452`). This is the existing "draft badge" pattern.
- Drafts tab renders `<CreationDrafts kind="driver">` (`:1516-1521`); resume is `continueDraft` (`:950-994`) with payload validation (`parseSharedDriverDraft` `:345`) and a replace-confirm dialog (`:966-971`).
- "Clear Draft" (`:996-1027`) clears only the local form and detaches from the shared draft; the shared draft "stays listed" (`:1023`).
- Registering sends `creationDraftId` + `draftRevision` (`:1116`), which consumes the draft server-side; local copy and files are removed (`:734-736`).

#### Other draft users

- Promotions: `src/pages/services/promotions-page.tsx`. `localStorage` key `ecoride_draft_create_promotion` (`:140`, `:167-217`) plus shared draft via `saveCreationDraft` (`:559-576`); clear keeps shared drafts (`:707-712`).
- Special rewards: `src/components/special-rewards.tsx`. Shared draft only (`:272-309`), list via `<CreationDrafts>` (`:2463-2468`), publish passes `creationDraftId`/`draftRevision` (`:465-466`).
- Analytics: `src/pages/analytics/analytics-page.tsx`. Hub tab `drafts` "Shared drafts" (`:75-78`, `:714-719`), save (`:283-311`), open (`:343-373`), reload on conflict (`:400-430`). Drafts are reusable and never consumed.

## 4. Sidebar nav and routes

- There is no nav config array. The sidebar is hand-written JSX in `src/components/layout.tsx` (1379 lines), three role variants:
  - Corporate admin: `:415-497` (Dashboard `:418-426`, Messages `:487-495`).
  - Fleet manager: `:500-537` (Dashboard `:507-508`, Messages `:528-536`).
  - Standard admin: `:540-940`. **Dashboard** is the first item, `to="/"` `end`, icon `DashboardCustomize` (`:543-551`). **Messages** is the last item of the collapsible "Control Centre" group, admin tier only (`:927-935`).
- Nav item component: `SidebarNavLink` (`layout.tsx:1327-1378`). Props `to`, `end`, `collapsed`, `badge?: number | string`, `activeOverride`, `onClick`.
- Badge rule: rendered when `badge !== undefined && badge !== 0` (`:1366`); teal pill, right-aligned when expanded (`:1371-1374`), corner bubble when collapsed (`:1367-1370`).
- Badge data:
  - Most counts come from one query, `getAdminShellSummary` → `GET /admin/shell-summary` (`layout.tsx:197-203`, `src/api.ts:800-801`), key `adminQueryKeys.shell.summary`.
  - Messages badge: `messagesBadgeCount = isAdminTier ? inboxUnread?.count : unreadCount` (`:243`); `inboxUnread` is `getAdminUnreadMessageCount` on key `messages.unreadCount` (`:221-227`); non-admin tiers use the SignalR `unreadCount` (`:132-138`).
  - Header bell uses `unifiedUnreadCount` (`:242`, `:1106-1108`). Notification click navigates to `/messages?messageId=...` (`:316`).
- Routes: `src/app.tsx`. Pages are `lazy()` imports (`:28-110`); `<Route>` elements sit under `Layout`. Messages: `:430-433`. Page-level tabs are declared inside each page with `ScrollableTabNav` + `PAGE_TAB_WRAPPER`/`PAGE_TAB_NAV` (`src/components/shared-classes-2`), not in the router.

## 5. What message drafts need

The existing creation-draft mechanism fits, but **not as-is**. No new entity or controller is required; one API change set is.

### Required API changes

1. Migration: extend `admin_creation_drafts_kind_check` to allow a new kind, e.g. `'message'` (pattern: `Migrations/255_DriverRegistrationDrafts.sql`). Kind must be ≤ 16 chars.
2. `AdminCreationDraftService.AuthorizeAsync` (`:22-29`): accept the new kind. Note the policy mismatch is only nominal: the drafts controller uses `AdminTier` and the messages controller uses `AdminOnly`, and both require `admin_role` in `admin, super_admin` (`Program.cs:1996-1997, 2007-2008`).
3. Realtime domain mapping (`:70`): the default branch publishes `promotions`. A message kind should publish a domain the admin maps to `['adminCreationDrafts','message']` (admin map: `signal-r-context.tsx:328-336`).

### Gaps to decide

- **Delete.** No delete endpoint and no delete UI exist for any draft kind. A message draft would leave the list only if consumed. A Drafts tab with a delete action needs a new `DELETE api/admin/creation-drafts/{kind}/{id}` (with revision check and audit) or a soft "discarded" state.
- **Consumption on send.** Existing flows consume the draft inside the publishing transaction via `CreationDraftId`/`DraftRevision` on the publish request. `CreateAdminMessageCampaignRequestDto` has no such fields (`DTOs/Admin/AdminMessageDtos.cs:72-93`). One compose can also create several campaigns (500-recipient batches), while `PublishedEntityId` holds one ID. Options: consume on the first batch, or delete the draft client-side after all batches queue (needs the delete endpoint).
- **Sharing.** Creation drafts are shared with every administrator of the kind (`ListAsync` has no owner filter). Per-author message drafts would need an owner filter; `CreatedById` already exists on the row.
- **Payload size.** Limit is 262144 bytes of JSON. Recipients as `{userId, audience}` are about 70 bytes each, so roughly 3,500 recipients fit; "select all matching" can exceed that. Store the selection criteria or cap it. The compose panel keeps full `AdminMessageRecipient` objects in `selected`, which must be re-fetched or stored on resume.
- **Widget images.** Already uploaded to object storage at edit time, so the draft stores URLs only. No IndexedDB file cache is needed (unlike driver drafts).
- **Title.** Draft title max 120 chars; campaign title can serve as draft title.

### Required admin changes

- `CreationDraftKind` union (`src/creation-drafts-api.ts:3`) and the hard-coded per-kind copy in `CreationDrafts` (`creation-drafts.tsx:65-69, 88-92`).
- `SendCustomMessageDialog` needs an initial-draft prop and a "Save draft" action; today it takes only `onClose`/`onSuccess` (`:181-187`). `WidgetDraft` block IDs must be regenerated on load (`admin-message-widget-editor.tsx:80-81`).
- Messages page folder union `'inbox' | 'sent'` (`admin-messages-page.tsx:709`, `:1054`) gains `'drafts'` with `count: drafts.data?.length`, mirroring `register-driver-page.tsx:1436-1441`.
- A sidebar badge for drafts is not available today: the Messages nav badge is the unread count only (`layout.tsx:243`), and `shell-summary` has no draft count.
- No local autosave exists for compose; promotions and driver registration add a `localStorage` layer on top of the shared draft. That layer is optional.

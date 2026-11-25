# Sidebar and System Messages counters

Read-only investigation, 25 Nov 2026. Sources are `origin/main` of both repos:
admin `5cbde38` (PR #327) and API `d414d0dd` (PR #304). Paths are repo-relative.
Admin = `ecoride_admin`, API = `ecoride/services/api`.

Owner screenshot of `/messages/system`: sidebar "System Messages" **986**, tab
"Inbox **200**", tiles "**188** Unread Messages", "**123** Urgent Alerts",
"**155** System Notifications".

## 1. What each number counts

### Sidebar "System Messages" badge (986)

- Admin `src/components/layout.tsx:224-230`: `useQuery(adminQueryKeys.messages.unreadCount, getAdminUnreadMessageCount)`,
  polled every 60 s (`adminPollingTiers.standard`), enabled for admin/super_admin.
- `layout.tsx:246`: `messagesBadgeCount = isAdminTier ? inboxUnread?.count : unreadCount` (SignalR count for other roles).
- Rendered at `layout.tsx:943-950` (Control Centre), and also `:491-498` (corporate nav) and `:532-539` (fleet nav).
- Client: `src/api.ts:6512-6515` calls `GET /api/admin/messages/unread-count`.
- API `Controllers/Admin/AdminMessagesController.cs:316-377` (`GetUnreadCount`):
  - SQL: every `UserNotifications` row where `UserId == me && SeenAt == null` (`:330`). No time window, no row cap.
    It has no SQL category filter, so it loads all the caller's unseen rows into memory.
  - In memory: keeps rows where `IsAdminMessage` is true (`:588-612`): `Category == "admin"`, or
    `Type == "system_config_confirmed"`, or `NotificationType.AppSource == admin`, or `data_json.appSource == admin`.
  - Corporate admins only: company scoping (`:355-360`).
  - Returns the count of **distinct message IDs** (`:366-369`). The message ID comes from `data_json.messageId`,
    then `notificationId`, then the row ID (`:579-586`).
- Meaning: **distinct admin messages addressed to me that I have not opened, over all history.**
  It does not hide `api_error`/`client_error` rows by role (the list does, `:256-258`). This is harmless today,
  because those rows go only to admin/super_admin (`Services/Admin/AdminActivityFeedService.cs:162-165`).

### Tab "Inbox" count (200)

- Admin `src/pages/services/system-messages-page.tsx:49`: `PAGE_LIMIT = 200`.
- `:282-287`: `getAdminMessages(200, 0)`, which calls `GET /api/admin/messages?limit=200&offset=0` (`src/api.ts:6400-6408`).
- `:331-362`: API items merged with this session's SignalR notifications (`mergeMessages`, `:63-81`, dedupe by `messageId`).
- `:387-435`: corporate admins get a second, client-side text filter. Admin/super_admin keep everything.
- `:530-537`: tab `count = scopedMessages.length`. This is **the number of loaded rows**, not a server total.
- API `AdminMessagesController.cs:202-314` (`GetMessages`):
  - `limit` clamped to 1..200 (`:216`).
  - SQL: newest **2000** `UserNotifications` rows matching the admin categories, for **all users** (`:219-241`,
    `MaxScanRows = 2000` at `:23`). There is no `UserId == me` filter.
  - In memory: `IsAdminMessage`, and `api_error`/`client_error` only for admin/super_admin (`:254-258`).
    Then corporate scoping (`:260-265`). Then group by message ID, newest first, `Skip(offset).Take(limit)` (`:267-271`).
  - The response has `Items`, `Returned`, `Offset` and `Limit` (`:307-313`). It has **no total**.
- Meaning: **min(200, messages present in the newest 2000 rows) + SignalR extras.** "200" means the cap was hit.

### Tile "Unread Messages" (188)

- `system-messages-page.tsx:437-444`: count of loaded rows where `!isReadByMe`.
- API `:280`: `isReadByMe = group.Any(row.UserId == me && row.SeenAt != null)`.
- A message with **no recipient row for me** is therefore always "unread" on the page. I can never clear it:
  `POST {id}/read` and `read-all` only update rows where `UserId == me` (`:407`, `:476`). Such messages exist because:
  - Super-admin-only messages (`RecordForSuperAdminsAsync`, `AdminActivityFeedService.cs:50-58,159-161`; used by
    `AdminRideBookingService.Approvals.cs:105`) appear to every admin in the list.
  - Recipients are captured when the message is sent (`AdminActivityFeedService.cs:146-166`). An admin added later has
    no row for older messages, but still sees them.
  - An admin who left `/admin` categories, a deactivated recipient, and similar cases.
- Meaning: **of the ≤200 loaded messages, those I have not read or was never sent.** Read and unread messages both
  count toward the 200; there is no window other than the cap.

### Tile "Urgent Alerts" (123)

- `system-messages-page.tsx:445-451`: loaded rows where `severity` (lower-cased) is `high` or `critical`.
- Severity comes from `data_json.severity`, default `info` (API `:289`).
- It counts read **and** unread messages, and only within the ≤200 loaded.

### Tile "System Notifications" (155)

- `system-messages-page.tsx:452-458`: loaded rows where `postedByName` (lower-cased) is `"system"`.
- `postedByName` comes from `data_json.postedByName` (API `:294`).
- It counts read and unread messages, and only within the ≤200 loaded.

### Tile "Resolved Issues" (not in the screenshot)

- `:459`: `scopedMessages.length - unreadCount`, which is 200 − 188 = 12 here.
- This tile measures "read", not "resolved".

### A fourth unread definition (top-bar bell)

- `layout.tsx:241-245`: `unifiedUnreadCount = max(shellSummary.unreadMessages, SignalR unreadCount)`, shown at `:1130-1133` (99+).
- API `Services/Admin/AdminShellSummaryService.cs:70-80`: `CountAsync` of the caller's unseen admin rows.
- It counts **rows**, not distinct messages, and it skips the data-only `appSource` case.
- This number differs again from the sidebar's distinct-message count.

## 2. Root cause and correct definitions

### Root cause

The numbers have different denominators. None of them is wrong arithmetically.

| Number | Population | Unread rule | Cap |
|---|---|---|---|
| Sidebar 986 | messages with a row for me | my row unseen | none, all history |
| Tab 200 | messages in the newest 2000 rows, any recipient | n/a | 200 messages, 2000 rows |
| Tiles 188/123/155 | the same 200 | "no seen row of mine" | 200 |
| Bell | rows for me | unseen | none, counts rows |

So 986 > 188: about 800 unread messages are older than the newest 200. The 188 is also inflated by messages never
addressed to me. Those messages cannot be marked read, so the tiles can never reach 0, even after "Mark all read".

### Correct single definitions

- **Inbox population**: admin messages with a recipient row for the caller, with the existing api_error and corporate
  scoping. Read counts by other admins still come from the whole group, so filter **groups** that contain my row.
  Do not filter rows.
- **Unread**: distinct inbox messages whose caller row has `SeenAt == null`. This is the current `unread-count`.
- **Sidebar badge** = Unread (unchanged).
- **Bell** = the same Unread. Switch `shellSummary.unreadMessages` to distinct messages, or have the bell use
  `messages/unread-count`.
- **Tab "Inbox" badge** = server **total** of the inbox population. Do not use `items.length`. If the owner wants a
  badge that matches the sidebar, show Unread instead. Pick one; do not show a loaded-row count.
- **Tiles** = server aggregates over the whole inbox population:
  - Unread (same number as the sidebar badge).
  - Urgent (`severity ∈ {high, critical}`). Decide whether to count **unread only**: an "alert" count that includes
    read items keeps growing forever.
  - System (`postedByName == "system"`). Better: use a server field such as `type`/`source`, because a display name
    is fragile.
  - Read (rename "Resolved Issues" to match what it counts).

### Consistent fix

1. API: add `Total` to `AdminMessagesResponseDto`, and add a summary endpoint such as `GET /api/admin/messages/summary`
   returning `{ total, unread, urgent, urgentUnread, system }`. Use the same scoping as the list.
   - Compute the summary in SQL, not over the 2000-row scan. `data_json` is `jsonb` (`Data/EcorideDbContext.cs:401`),
     so `messageId`, `severity` and `postedByName` can be grouped and filtered in PostgreSQL.
   - Otherwise, keep the in-memory path, but scope the scan to `UserId == me` first. That bounds it by one admin's
     history rather than everyone's.
2. API list: restrict to groups that contain a row for the caller. This removes the never-clearable unread items.
   Optionally, have read-all/read set `SeenAt` with a single SQL `UPDATE` rather than loading every row
   (`:405-408` loads **all** of the caller's notifications).
3. Admin: tab `count = data.total` (or `summary.unread`). Tiles read from the summary query.
   - Invalidate the summary query together with `messages.unreadCount` in the optimistic read and read-all updates
     (`system-messages-page.tsx:200-280`).
   - Keep the 200-row page for the table, and add paging or "load more" if older messages must be reachable.
4. Shell summary: make `unreadMessages` distinct-message, or delete it and point the bell at the same source.

## 3. Sidebar badges for Marketing Messages, Live Chat and External Balances

### How badges render

`SidebarNavLink` (`layout.tsx:1355-1401`) shows a pill only when `badge !== undefined && badge !== 0` (`:1390`).
Strings render as-is, so `'—'` placeholders (for example `totalPromotions ?? '—'`, `:332`) show a dash pill while the
summary is missing.

### Where the badge numbers come from

- `GET /api/admin/shell-summary` (`Controllers/Admin/AdminShellController.cs`, AdminTier policy). Fields come from
  `AdminShellSummaryService.cs:232-268`, the DTO is `DTOs/Admin/AdminShellSummaryDto.cs`, and the admin type is
  `src/types.ts:1146-1186`.
  - The query is `layout.tsx:200-206`, every 60 s, enabled only when `showOperationalBadges`
    (admin tier, not corporate or fleet; `:150-151`).
  - Mapping: pending approvals = `pendingApprovals + pendingDocuments + pendingCorporateRequests + pendingVehicleRequests`
    (`:236-240`); Calendar = `upcomingCalendar`; Criticality = `unassignedOpenCriticality`; Fare disputes =
    `openFareDisputes`; Drivers and Riders totals; Favorites; Sessions; revenue and finance totals; Admin Actions =
    `adminActionsLast24Hours`; System Configs = `totalSystemConfigurations`; Super Admin = `totalAdminUsers`.
- Separate queries: messages `unread-count` (above), fleet pending vehicle requests (`:216-222`), special rewards
  (`:208-214`), and Live Chat (below).

### Marketing Messages

- Defined at `layout.tsx:952-959` (`to="/messages/marketing"`).
- It has **no `badge` prop**, and the shell summary has no marketing-campaign field. That is why no badge shows.
- If one is wanted, the data exists in `GET /api/admin/messages/campaigns` (`AdminMessagesController.cs:131-140`).
  A campaign count, or an "in progress/failed" count, would need a new shell-summary field. Pick a meaningful one
  (active or failed campaigns); a lifetime total is noise.

### External Balances

- Defined at `layout.tsx:926-933` (`to="/external-balances"`), with **no `badge` prop** and no shell-summary field.
  See section 4.

### Live Chat

- Defined at `layout.tsx:556-567`. It renders for `isAdminTier && !isCorporatePortal`, regardless of whether Live Chat
  is configured, with `badge={liveChatUnreadCount}` (`:247`).
- `src/hooks/use-live-chat-conversations.ts:31-37`: sum of `conversation.unreadCount` over `client.listConversations()`.
  The query runs only when `isEnabled` (`:25`).
- The Worker computes per-conversation unread as messages from other senders after the caller's read cursor
  (`workers/live-chat/src/store.ts:90-100`).
- **Hides at 0: confirmed.** The sum is 0, and `SidebarNavLink` drops a 0 badge (`layout.tsx:1390`).
- **Hides when `VITE_LIVE_CHAT_URL` is unset: confirmed.**
  1. `resolveLiveChatBaseUrl` returns `null` for an empty or invalid URL (`src/live-chat/client.ts:44-55`).
  2. Then `isConfigured = baseUrl !== null` is false (`client.ts:140`).
  3. Then `isEnabled = isConfigured && adminId !== null` is false (`src/context/live-chat-context.tsx:57-63`).
  4. The query is disabled, `data` is undefined, the sum is 0, and there is no badge.
  The **nav item itself still shows** when the URL is unset; only the badge hides.

## 4. External Balances

### Page and data sources

- Page `src/pages/settings/external-balances-page.tsx`. Rows are built in `src/pages/settings/external-balances-data.ts:32-143`.
- Four queries (`page.tsx:42-61`, `staleTime` 60 s, all called with `refresh=true`):
  - Resend: `GET /api/admin/external-balances/resend` (`src/api.ts:6379-6388`; API `ExternalBalancesController.cs:24-28`).
    The source is `Services/Email/ResendUsageService.cs`, cached in `IMemoryCache` for 60 s when live and 15 s otherwise (`:66`).
  - Google Maps: `GET /api/admin/system-configurations/google-maps-limits` (`src/api.ts:6365-6377`; API
    `SystemConfigurationsController.cs:1572-1579`, `IGoogleMapsMonitoringService`).
  - Africa's Talking: `GET /api/admin/messages/africas-talking-balance` (`src/api.ts:6527-6537`; API
    `AdminMessagesController.cs:379-390`). The source is `Services/Sms/AfricasTalkingService.cs:35`, cached for 60 s (`:16`).
  - SMS activity: `GET /api/admin/external-balances/sms-activity`, paged. The client counts this month's sends in CAT
    (`external-sms-usage.ts:26-53`).

### What "exhausted quota or remaining balance" maps to

Nothing computes "exhausted" today: no API field and no client status. The closest existing logic is per provider:

| Provider row | Data | "Exhausted" condition | Exists today? |
|---|---|---|---|
| Resend quota (`data.ts:39-59`) | `ResendQuota { used, limit, isUnlimited, remaining }`. The API computes `remaining = max(0, limit − used)` only when both are known (`ResendUsageService.cs:93-100`). | `!isUnlimited && limit != null && remaining == 0` (equivalently `used >= limit`) | No. Row status is only `Live`/`Partial` (`data.ts:52-55`). |
| Africa's Talking SMS wallet (`data.ts:107-141`) | `amount`, `isLive`, `status` | `isLive && status == "active" && amount <= 0`. Africa's Talking rejects sends at or below zero (`data.ts:108-109`). | Yes, client-only. Status becomes `'Wallet empty'` and the note gets `SMS_WALLET_EMPTY_WARNING` (`:27-28`). |
| Google Maps (`data.ts:61-106`) | 24 h request counts and quota limits with different windows | Not computable. Remaining is "Not comparable" (`:100`). | No, and it should not count. |

There is no "low" threshold anywhere, only zero. The SMS estimate (`external-sms-usage.ts:55-79`) provides
`remainingMessages` (balance ÷ MWK 25) and `remainingDays`. A "low" tier, such as < N days, would be a new product rule.

### Cheapest correct way to show a count in the sidebar

- **Recommended: a nullable shell-summary field**, for example `externalBalanceAlerts: int?`.
  - Value: Resend quotas with `!IsUnlimited && Limit != null && Remaining == 0`, plus 1 when the Africa's Talking wallet
    is live, active and `Amount <= 0`.
  - Inject `IResendUsageService` and `IAfricasTalkingService` into `AdminShellSummaryService`, and call both with
    `refresh: false`. The existing 60 s memory caches serve them, which matches the 60 s shell poll, so at most about
    one provider call per minute per API instance.
  - Wrap each call so a provider failure or timeout yields `null` (unknown) and never fails or delays the summary
    much. Put a short timeout on the call.
  - Wire it in `layout.tsx:926-933` with `badge={shellSummary?.externalBalanceAlerts ?? undefined}`. A 0 or null value
    shows nothing.
  - Add the field to `AdminShellSummaryResponse` and `src/types.ts`.
- **Caveat:** `AdminShellSummaryService` is documented as "aggregate-only" DB queries (`:16-19`). Adding outbound
  provider calls breaks that contract.
- **Clean alternative**, at the same frontend cost: a small `GET /api/admin/external-balances/alerts`
  returning `{ count, items[] }` from the same cached services, polled at `adminPollingTiers.slow` (5 min). It keeps the
  shell summary DB-only and isolates provider latency.
  - Either way, compute the rule **server-side, once**. Then the page row status (`'Wallet empty'`, a new `'Exhausted'`)
    and the badge share one definition.
  - Do not reuse the client's `buildExternalBalanceRows` in the shell: it needs four queries, including paged SMS
    activity.

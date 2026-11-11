# System Configurations & Pricing Rules Guide

This guide explains how to manage **system configurations** and **pricing rules** for the Ecoride platform via the admin dashboard.

## Accessing the System Configs Page

Navigate to: **<https://ecoride-admin.computemore.com/system-configs>**

The page has two tabs:

- **General Settings** — Key-value system configurations
- **Pricing Rules** — Ride fare parameters (base fare, per-km rate, etc.)

## Contents

- [System Configurations \& Pricing Rules Guide](#system-configurations--pricing-rules-guide)
  - [Accessing the System Configs Page](#accessing-the-system-configs-page)
  - [Contents](#contents)
  - [Tab 1: General Settings](#tab-1-general-settings)
    - [Adding a Configuration](#adding-a-configuration)
    - [Editing a Configuration](#editing-a-configuration)
    - [Deleting a Configuration](#deleting-a-configuration)
  - [Tab 2: Pricing Rules](#tab-2-pricing-rules)
    - [Understanding the Fare Formula](#understanding-the-fare-formula)
    - [Pricing Rule Fields](#pricing-rule-fields)
    - [Adding a Pricing Rule](#adding-a-pricing-rule)
    - [Editing a Pricing Rule](#editing-a-pricing-rule)
    - [Changing Ride Prices](#changing-ride-prices)
    - [Activating Surge Pricing](#activating-surge-pricing)
    - [Deactivating a Pricing Rule](#deactivating-a-pricing-rule)
  - [API Endpoints Reference](#api-endpoints-reference)
    - [System Configurations](#system-configurations)
    - [Pricing Rules](#pricing-rules)
    - [Example: Create a pricing rule via API](#example-create-a-pricing-rule-via-api)
  - [How Pricing Rules Are Selected at Runtime](#how-pricing-rules-are-selected-at-runtime)
  - [Quick Reference: Common Tasks](#quick-reference-common-tasks)

---

## Tab 1: General Settings

General settings are simple key-value pairs used throughout the system.

### Primary Admin Operations Emails

Set **Notify Primary Admin Operations** (`NotifyPrimaryAdminOperations`) in the **Operations** category to a comma-separated list of up to 20 email addresses. Use the existing Stage and verification/confirmation flow. Blank or inactive disables these emails; duplicate addresses receive one copy.

- New driver registrations, compliance submissions, corporate driver enrolments and vehicle requests generate alerts with driver/Pending Approvals links.
- New criticality cases include their exact case link.
- Hourly driver totals and five city hotspot images run from **06:00 to 18:00 inclusive**.
- Outstanding approval reminders run daily at **08:00 and 12:00**.

All times use **Africa/Blantyre (CAT)**. The API owns scheduling, delivery and retries. Counts distinguish available, busy and on-trip drivers; the images use the same hotspot and latest-location data as the dashboard. The API's migration 187, email provider and Hangfire worker must be deployed/enabled first. See the [operations email deployment guide](../ecoride/docs/operations/primary-admin-operations-emails.md).

### Adding a Configuration

1. Click **"+ Add Configuration"**
2. Fill in:
   - **Key** — Unique identifier (e.g., `max_ride_radius_km`)
   - **Value** — The config value (e.g., `50`)
   - **Description** — What this config controls
   - **Active** — Toggle on/off
3. Click **Save**

### Editing a Configuration

1. Find the row in the table
2. Click **Edit**
3. Modify the value/description/status
4. Click **Save**

> **Note:** The Key cannot be changed after creation. Create a new config if you need a different key.

### Deleting a Configuration

1. Click **Delete** on the row
2. Confirm the deletion

---

## Tab 2: Pricing Rules

Pricing rules control how ride fares are calculated. The system uses these rules in real-time when riders request a ride.

### Understanding the Fare Formula

```
totalFare = (baseFare + perKmRate × distance_km + perMinuteRate × duration_min) × surgeMultiplier
```

If the calculated fare is below the **Minimum Fare**, the minimum fare is charged instead.

For **Luxury rides**, the base fare, distance fare, and time fare all get an extra percentage added (the **Luxury Markup %**).

### Pricing Rule Fields

| Field | Description | Example |
| --- | --- | --- |
| **Ride Type** | Which ride tier this rule applies to | `Ecoride Fast` or `Ecoride Luxury` |
| **Base Fare** | Fixed fee charged per ride (MWK) | `1500` |
| **Per Km Rate** | Amount charged per kilometre (MWK) | `750` |
| **Per Minute Rate** | Amount charged per minute of ride time (MWK) | `150` |
| **Minimum Fare** | Lowest possible fare (MWK) | `3500` |
| **Surge Multiplier** | Fare multiplier. `1.0` = normal, `1.5` = 50% surge | `1.0` |
| **Luxury Markup %** | Extra percentage added for luxury rides | `65` |
| **Effective From** | Date when this rule starts applying | `2026-01-01` |
| **Effective Until** | Date when this rule expires (blank = no end) | blank |
| **Active** | Whether this rule is currently in use | ✅ |

### Adding a Pricing Rule

1. Go to the **Pricing Rules** tab
2. Click **"+ Add Pricing Rule"**
3. Select the **Ride Type** (Fast or Luxury)
4. Fill in the fare parameters
5. Optionally set **Effective From** / **Effective Until** dates
6. The **formula preview** at the bottom shows a sample 10km/20min fare
7. Click **Create**

### Editing a Pricing Rule

1. Find the pricing rule card
2. Click **Edit**
3. Modify the fare parameters
4. Click **Update**

### Changing Ride Prices

To change ride prices **immediately**:

1. Open the **existing active rule** for the ride type
2. Click **Edit**
3. Change the values you want (e.g., increase `Per Km Rate` from 750 → 850)
4. Click **Update**

To **schedule a future price change**:

1. Click **"+ Add Pricing Rule"** to create a new rule
2. Set the same ride type
3. Enter the new price values
4. Set **Effective From** to the future date
5. The system will automatically switch to the new rule on that date

### Activating Surge Pricing

1. Edit the active pricing rule
2. Change **Surge Multiplier** from `1.0` to the desired multiplier (e.g., `1.5` for 50% increase)
3. Click **Update**
4. **Remember to set it back to `1.0`** when the surge period ends

### Deactivating a Pricing Rule

Toggle the **Active** checkbox off. The system will fall back to the next most recent active rule for that ride type.

> ⚠️ **Important:** Always ensure at least one pricing rule is active for each ride type (`ecoride_fast` and `ecoride_luxury`). If no active rule exists, rides for that type will fail with an error.

---

## API Endpoints Reference

### System Configurations

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/admin/system-configurations` | List all configs |
| `GET` | `/api/admin/system-configurations/{key}` | Get config by key |
| `POST` | `/api/admin/system-configurations` | Create config |
| `PUT` | `/api/admin/system-configurations/{key}` | Update config |
| `DELETE` | `/api/admin/system-configurations/{key}` | Delete config |

### Pricing Rules

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/admin/pricing-rules` | List all pricing rules |
| `GET` | `/api/admin/pricing-rules/{id}` | Get rule by ID |
| `POST` | `/api/admin/pricing-rules` | Create pricing rule |
| `PUT` | `/api/admin/pricing-rules/{id}` | Update pricing rule |
| `DELETE` | `/api/admin/pricing-rules/{id}` | Delete pricing rule |

### Example: Create a pricing rule via API

```bash
curl -X POST https://ecoride-api.computemore.com/api/admin/pricing-rules \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "rideType": "ecoride_fast",
    "baseFare": 1500,
    "perKmRate": 750,
    "perMinuteRate": 150,
    "minimumFare": 3500,
    "surgeMultiplier": 1.0,
    "luxuryMarkupPercent": 65,
    "isActive": true
  }'
```

---

## How Pricing Rules Are Selected at Runtime

The backend (`PricingService.cs`) selects the active pricing rule with this logic:

1. Filter rules where `rideType` matches the requested ride type
2. Filter where `isActive = true`
3. Filter where `effectiveFrom <= now`
4. Filter where `effectiveUntil` is null OR `effectiveUntil > now`
5. Pick the **most recently effective** rule (latest `effectiveFrom`)

This means:

- Creating a rule with a future `effectiveFrom` date will auto-activate it on that date
- Setting `effectiveUntil` to a past date effectively expires the rule
- The newest active rule always takes priority

---

## Quick Reference: Common Tasks

| Task | Steps |
| --- | --- |
| **Raise prices by 10%** | Edit active rule → multiply Base Fare, Per Km, Per Min by 1.1 |
| **Enable surge pricing** | Edit active rule → set Surge Multiplier to 1.5 (or desired) |
| **Disable surge pricing** | Edit active rule → set Surge Multiplier back to 1.0 |
| **Schedule holiday pricing** | Create new rule with future Effective From + set Effective Until |
| **Add new ride type** | Create new rule (would need backend changes for new ride types) |
| **Compare old vs new pricing** | Keep old rule (inactive) + create new active rule |

### External Balances: month-to-date SMS estimates

The SMS row uses locally recorded live Africa’s Talking acceptances for the current Malawi calendar month. The admin calculates the total, estimated cost at MWK 25/message, remaining messages, and estimated days remaining. Days use the average across calendar days this month including today. These are estimates beside the provider's actual balance; missing history, zero usage, failed refreshes, and unavailable/non-MWK balances are identified explicitly. No SMS aggregates or depletion calculations run on the API. Deploy companion API migration `188_RecordAfricasTalkingSmsUsage.sql`; earlier sends cannot be backfilled. See the [SMS usage deployment guide](../ecoride/docs/operations/sms-monthly-usage.md).

### Page guide runtime

The existing page guide controller now uses React Joyride 3.2.0. Guide cards retain the application's existing buttons, colors, progress, first-visit record and replay action. Seen guides remain seen after the engine change. Nested page/table scrolling reveals partially or fully clipped controls before positioning a step; expanded finance, transaction, disbursement, criticality and external-balance guides cover lower tables and off-screen columns. Vite prebundles Joyride at startup to avoid late dependency discovery; refresh open development tabs after replacing the tour dependency.

### Malawi Phone Number SMS Router

In **System Configs → Authentication**, edit `Sms:MalawiPhoneNumberSmsRouter` using the existing selector, staging and approval panel. Choose **Africa's Talking** (default) or **Twilio**. Only new `+265` phone verification attempts switch; pending codes keep their recorded provider, and ordinary SMS and email are unaffected. The API validates both values and reads the active DB setting per request; missing/inactive settings use Africa’s Talking.

Deploy API `1.00.047-beta` and apply migration `189_MalawiPhoneNumberSmsRouter.sql`. Twilio requires the existing Verify enable flag, service SID, credentials and OTP proof-hash key. See the [routing guide](../ecoride/docs/operations/malawi-phone-verification-router.md) for rollout and pending-code behavior.

### Manual operations reminder and navigation counters

Pending Approvals has a **Send admin email reminder** `btn-green` action beside the tab title. Admin/super-admin users can queue the same outstanding-approvals digest sent automatically at 08:00/12:00, at any time. It uses **Notify Primary Admin Operations**, includes every outstanding approval category, and retains the scheduled email's links and retry behavior. Loading disables repeat clicks. The existing shared feedback panel distinguishes queued work from unavailable email configuration; queued does not mean delivered.

Messages shows the shared unread-inbox count, including immediate cache updates when messages are read. Super Admin shows the total accounts in its directory, including inactive accounts; System Configs shows total persisted rows, including inactive settings. Zero or unavailable counts remain hidden, using the existing sidebar badge treatment. Corporate/fleet portals keep their existing local-notification behavior. API shell counts are aggregate queries; the sidebar does not fetch full account/configuration lists. See [operations delivery](../ecoride/docs/operations/primary-admin-operations-emails.md).

## Instant driver disbursements

`Disbursements:Cadence` accepts `daily`, `weekly`, `hourly`, and `instant`.
Choose `instant` to make new completed ride earnings eligible after 60 seconds.
The API checks every minute, so normal submission is roughly 1–2 minutes after
completion, plus queue/provider delay. Payout confirmation may take longer.
Settlement-delay days and local/weekly run times do not apply to this cadence.
Verified payout methods, holds, minimums, limits, debt offsets and dry-run controls
still apply. Existing ride maturity timestamps remain unchanged.

Deploy API migration `212_AddInstantDisbursementCadence.sql` and the API before
using the option. Live automatic payments require `Disbursements:Enabled = true`,
`Disbursements:AutomatedEnabled = true`, and `Disbursements:DryRun = false`.
This release does not change those live settings.

## Payout method cooldown settings

Under **System Configurations → Disbursements**:

| Key | Default | Meaning |
| --- | --- | --- |
| `Disbursements:MethodChangeCooldownHours` | `24` hours | Security hold after payout-detail changes; `0` disables it. Selecting an existing method does not create this hold. |
| `Disbursements:MethodSwitchCooldownMinutes` | `0` minutes | Wait before another default-method switch; `0` allows immediate switching. Range `0–10080`; `15` means 15 minutes, `60` means one hour. Does not hold payouts. |

Active database values override deployment defaults. These defaults do not
establish the currently deployed values. API migration
`221_DisbursementMethodSwitchInterval.sql` is required before the updated API.

Manual admin disbursement bypasses recognized method-change holds, while other
finance/access restrictions, verified payout details, balance and caps still
apply. The trigger panel reads existing driver details to show the specific
reason and release time (or that administrator action is required). A `409`
uses the API's explanation in the existing error container and `ActionSnackbar`.
Individual provider failures returned in a successful batch response are also
reported, without closing the panel as a success.

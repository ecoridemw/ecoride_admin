# Task - Bug Fixes and Improvements to Configs in Driver-Admin

Act as a principal software engineer and provide a good prompts for fixing a few issues we are having in our ecoride driver-admin platform-wide configs. These issues include:

- The platform wide configs are not matchingthe app-settings environments in the home servicees/api, such as for example Platform:CommissionRate. This is not obviosu to the admin suers that when they are setting this it must be saved by Platform:CommissionRate
- We need to read the services/api and list all possible augmentable configs and wire theses as options in the system configs in the driver-admin
- We need to ensurethat all the appropiate data types are being used with regards to the platform configs i.e. if needs to be parsed as int, then we read what kind it is in our backend and properly wire it in th driver-admin
- We need to fix the UX, as the configs editor and adding dialog is cutoff at the bottom...we need to make each page virtually have the entire screen height avaialble to it includign in the dialog mode - this probklem also extends to all other pages in teh repo
- We need to add the forgot password flows to the user settings (same way we have it on the login page) but now also in the user settings page for the admin users. Currently, what exists is a "Change Password" which requires knowledge of the old password, but no forgot password flow exists for admins who may have lost access to their accounts. We need to add this flow and make it seamless for the admin users to reset their passwords without needing to contact support.

## To do

- No toy implementations, we want to solve real-problems with real solutions that can be implemented in the codebase and deployed to production.
- If changes require architectural changes, first let me review them and then we push them into the exisitng architecture
- Read the current architecture then spit out a prompt which encapsulates all the issues outlined above, I will then use this prompt to make a detaield plan and then we can execute on it together
- Cotnext
  - api: ecoride/services/api (.net 8 C# backend, pgsql database, REST API, servicebus message queue, singalr realtime adminhub and ridehub)
  - admin: ecoride/driver-admin (typescript with vite, react, tailwind etc., pure dashboard style app for internal use by the ecoride team to manage drivers, rides, and platform configs)

## To not do

- No hallucination, if unclear please ask for clarification

## Engineering Prompt: Driver-Admin — System Configs & Account Settings Fixes

**Repo:** `ecoride/driver-admin` (TypeScript + Vite + React + Tailwind)  
**Backend:** `ecoride/services/api` (.NET 8, PostgreSQL, `SystemConfiguration` entity, `SystemConfigurationsController` at `api/admin/system-configurations`)  
**Date:** 2026-05-07

---

### Context and Current Architecture

The admin stores runtime tunables in two distinct layers:

**Layer A — Database-backed (`system_configurations` table, read via `EcorideDbContext.SystemConfigurations`)**  
Keys seeded by migration 072_SystemConfigsAndOverDriven.sql:  
- `OverDrivenDistanceMultiplier` — `decimal` — "Multiplier applied to estimated distance to flag a ride as over-driven (e.g. 1.2 = +20%)"  
- `AcceptanceThreshold` — `decimal` — "Minimum driver acceptance rate (0–1)"  
- `DriverRatingWeight` — `decimal` — "Weight of recent trips on driver rating"  

Read at runtime by RideService.cs via:  
```csharp
await _context.SystemConfigurations.FirstOrDefaultAsync(c => c.Key == "OverDrivenDistanceMultiplier" && c.IsActive)
```

**Layer B — appsettings.json / environment variable-backed (read via `IConfiguration`)**  
Keys actively consumed in the codebase right now:  
- `Platform:CommissionRate` — `decimal` — consumed in RideService.cs (×2): `_configuration.GetValue<decimal>("Platform:CommissionRate", 0.20m)` — driver earnings split  
- `Dispatch:DriverDecisionTimeSeconds` — `int` — consumed in ConfigController.cs: `_configuration.GetValue<int>("Dispatch:DriverDecisionTimeSeconds", 20)`  
- `DriverMatching:AutoAssign` — `bool` — declared in appsettings.json as `false`  
- `GoogleMaps:MockMode` — `bool` — consumed in FavoritePlacesController.cs  
- `Ecoride:MalawiGeofence:Enabled` — `bool`  

The admin `SystemConfigsPage` (`src/pages/system-configs-page.tsx`) currently has a **free-form text `<input>` for the key field** with no catalog, no grouping by source layer, no data-type-aware value inputs, and no indication that e.g. `Platform:CommissionRate` is the correct key string to use. Admin users writing `CommissionRate` or `commission_rate` instead of the exact colon-delimited path will create inert records that the backend never reads.

---

### Problem Statements (to implement)

---

#### Problem 1 — Key Catalogue: Replace Free-Form Key Input with a Predefined Catalogue

**What is broken:** The "Key" input in the Add/Edit Config modal is a plain `<input type="text">`. There is no indication of which keys the backend actually reads, their canonical names (including colon-separated path format for `IConfiguration` keys), their data types, or their defaults.

**What to build:**

On the **backend (api)**, add a new read-only endpoint to `SystemConfigurationsController`:

```
GET /api/admin/system-configurations/catalogue
```

This endpoint returns a static, hardcoded catalogue of every augmentable config key the system supports, grouped by source layer. The response shape:

```csharp
public record ConfigCatalogueEntry(
    string Key,           // canonical key, e.g. "Platform:CommissionRate"
    string Label,         // human label, e.g. "Commission Rate"
    string Description,   // one-liner
    string DataType,      // "decimal" | "int" | "bool" | "string"
    string DefaultValue,  // stringified default
    string Layer,         // "db" | "appsettings"
    string Category       // "Rides" | "Dispatch" | "Maps" | "Matching" | "Platform"
);
```

The initial catalogue must include at minimum these entries (derive from the grep results above — do not make up keys):

| Key | DataType | Default | Layer | Category |
|---|---|---|---|---|
| `OverDrivenDistanceMultiplier` | `decimal` | `1.2` | `db` | `Rides` |
| `AcceptanceThreshold` | `decimal` | `0.7` | `db` | `Dispatch` |
| `DriverRatingWeight` | `decimal` | `0.8` | `db` | `Platform` |
| `Platform:CommissionRate` | `decimal` | `0.20` | `appsettings` | `Platform` |
| `Dispatch:DriverDecisionTimeSeconds` | `int` | `20` | `appsettings` | `Dispatch` |
| `DriverMatching:AutoAssign` | `bool` | `false` | `appsettings` | `Matching` |
| `GoogleMaps:MockMode` | `bool` | `false` | `appsettings` | `Maps` |
| `Ecoride:MalawiGeofence:Enabled` | `bool` | `true` | `appsettings` | `Platform` |

The endpoint is `[AllowAnonymous]` to allow frontend fetch without extra auth ceremony, or keep `[Authorize(Roles = "admin,superadmin")]` consistent with the rest of the controller — your call, but be consistent.

On the **frontend (driver-admin)**, replace the free-form key text input in the Add Configuration modal with a `<select>` (or a `SelectorMenu` component, matching the existing pattern used in the pricing modal for ride type) populated from this catalogue endpoint. Wire it via a `useQuery` with `queryKey: ['configCatalogue']`. When a catalogue entry is selected:
- Pre-fill `configForm.key` with the canonical key string
- Pre-fill `configForm.description` with the catalogue description
- Pre-fill `configForm.dataType` with the catalogue data type
- Show a hint badge "Layer: DB" or "Layer: appsettings" so the admin understands whether this will be read from the database or will require a deployment-side environment variable set

Editing an existing record should still allow editing `value`, `description`, `isActive` but the key must remain locked (already the case: `disabled={!!editingConfig}`).

---

#### Problem 2 — Data-Type-Aware Value Input

**What is broken:** The "Value" field in the config modal is always `<input type="text">`, even when `dataType` is `bool` (where any non-empty string is truthy to a developer but `"true"` / `"false"` is what the C# `bool.Parse(config.Value)` actually needs) or `int` / `decimal` (where `"twenty"` would crash `decimal.Parse` at runtime).

**What to build:**

In the modal form, replace the static value input with a rendered-by-type component:

```tsx
function ConfigValueInput({ dataType, value, onChange }) {
  if (dataType === 'bool') {
    // Render a toggle or <select> with "true" / "false" string options
  }
  if (dataType === 'int') {
    // <input type="number" step="1" />
  }
  if (dataType === 'decimal') {
    // <input type="number" step="0.01" />
  }
  // fallback: <input type="text" />
}
```

The stored value must remain a `string` (the `SystemConfiguration.Value` column is `TEXT`), so the component converts the typed value to string on change. Add client-side validation before submit: if `dataType === 'int'` assert `Number.isInteger(Number(value))`, if `dataType === 'decimal'` assert `!isNaN(Number(value))`, if `dataType === 'bool'` assert `value === 'true' || value === 'false'`.

---

#### Problem 3 — Modal and Page Viewport Overflow

**What is broken:** `Layout` (`src/components/layout.tsx`) establishes `h-[100dvh] overflow-hidden` at the root. The modals in system-configs-page.tsx use:

```tsx
<div className="fixed inset-0 z-10 overflow-y-auto">
  <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 ...">
```

Two structural problems:
1. `z-10` is too low. The sidebar uses higher z-indices for its mobile overlay (`z-[1200]`), meaning modals can render beneath the sidebar on certain viewport sizes.
2. `items-end` aligns the dialog to the bottom of the viewport. On short screens the content overflows below the fold with no scroll affordance visible to the user because the outer `overflow-y-auto` wrapper is also `fixed inset-0`, making its scroll axis invisible.

**What to build:**

Replace the modal shell pattern across **all modals in the repo** with a consistent pattern. The simplest correct pattern for this app:

```tsx
{/* Backdrop */}
<div className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
     onClick={onClose}>
  {/* Panel — stops click propagation, scrollable internally */}
  <div className="relative w-full max-w-xl bg-white rounded-xl shadow-2xl
                  max-h-[90dvh] overflow-y-auto"
       onClick={(e) => e.stopPropagation()}>
    {/* content */}
  </div>
</div>
```

Key points:
- `z-[200]` clears all sidebar z-indices
- `items-center` centers vertically
- `max-h-[90dvh] overflow-y-auto` on the panel itself (not the backdrop) gives the scroll affordance
- `onClick` on the backdrop + `e.stopPropagation()` on the panel preserves the "click outside to close" behaviour

Apply this to both modals in system-configs-page.tsx (configs modal and pricing modal). Then audit every other page in the repo that has a modal/dialog and apply the same pattern. Pages to audit (based on file listing): `drivers-page.tsx`, `vehicle-approvals-page.tsx`, `super-admin-page.tsx`, `promotions-page.tsx`, `grant-admin-page.tsx`, `deactivated-drivers-page.tsx`, `fleets-page.tsx`.

Also fix the page-level overflow: pages rendered inside `<Outlet>` currently have no guaranteed scrollable container. The `<Outlet>` wrapper in layout.tsx should be:

```tsx
<main className="flex-1 overflow-y-auto min-h-0 p-4 lg:p-6">
  <div className="admin-page-transition">
    <Outlet key={pageTransitionKey} />
  </div>
</main>
```

`min-h-0` on a flex child is required to allow `overflow-y-auto` to actually activate — without it the child expands to fill unbounded flex space and never scrolls.

---

#### Problem 4 — Forgot Password Flow in Account Settings

**What is broken:** `AccountSettingsPage` (`src/pages/account-settings-page.tsx`) has a "Change Password" section that calls `changeAdminPassword` (requires `currentPassword`). An admin who has lost access and cannot remember their current password has no self-service recovery path from inside the app — they must navigate away to the standalone `ForgotPasswordPage` (which redirects logged-in users away: `if (isAuthenticated) navigate('/')`).

**What to build:**

Add an inline "Forgot / Reset Password" collapsible section to the password area of `AccountSettingsPage`. The section should be a secondary link/button labelled "Forgot your password? Reset it here" placed immediately below the "Change Password" form. When activated it renders an inline step flow that mirrors `ForgotPasswordPage` logic but runs inside the authenticated session:

**Step 1 — Request OTP**  
- Pre-populate the email field from `effectiveUser.email` (masked display, read-only — the admin is already authenticated so the email is known)  
- Button: "Send Reset Code"  
- Call: `requestAdminPasswordResetOtp({ email: effectiveUser.email })`  
- Show resend countdown using the existing `OTP_RESEND_COOLDOWN_SECONDS` / `OTP_EXPIRY_SECONDS` constants from forgot-password-page.tsx

**Step 2 — Enter OTP + New Password**  
- Use the existing `OtpCodeInput` component (`src/components/otp-code-input.tsx`) — already used on the login and forgot-password pages  
- New password + confirm password fields  
- Password strength indicator using the existing `getPasswordStrengthUI` utility (`src/utils/password-strength`)  
- Button: "Reset Password"  
- Call: `resetAdminPassword({ email, otp, newPassword })`

**Step 3 — Success state**  
- Show confirmation within the settings panel  
- Do **not** log the user out — this is an in-session reset, the existing session tokens remain valid  
- Clear all flow state and collapse the inline section

The OTP APIs (`requestAdminPasswordResetOtp`, `resetAdminPassword`) are already exported from api.ts and already used by `ForgotPasswordPage`. No backend changes are required.

---

### Files to create or modify

**Backend (api)**
- `Controllers/Admin/SystemConfigurationsController.cs` — add `GET /catalogue` action returning the static catalogue list

**Frontend (driver-admin)**
- `src/api.ts` — add `getConfigCatalogue()` fetch function, type `ConfigCatalogueEntry`
- `src/pages/system-configs-page.tsx` — Problem 1 (catalogue selector), Problem 2 (data-type-aware input), Problem 3 (modal fix)
- `src/components/layout.tsx` — Problem 3 (`<main>` overflow fix)
- `src/pages/account-settings-page.tsx` — Problem 4 (inline forgot-password flow)
- All other pages with modals — Problem 3 (modal pattern audit)

---

### Constraints

- Do not change the `SystemConfiguration` entity shape or DB schema — the `DataType` column already exists and `decimal` / `int` / `bool` / `string` are the accepted values
- Do not alter the `ForgotPasswordPage` — it serves the pre-auth flow and is unrelated to this work
- The catalogue endpoint returns static data; it does not need to be seeded into the DB or made editable. It is documentation-as-code for the backend's own config keys
- Respect existing component patterns: use `SelectorMenu` for dropdowns, `OtpCodeInput` for OTP, `getPasswordStrengthUI` for password feedback — do not introduce new component librariesYou've used 100% of your weekly rate limit. Your weekly rate limit will reset on May 11 at 2:00 AM. [Learn More](https://aka.ms/github-copilot-rate-limit-error)
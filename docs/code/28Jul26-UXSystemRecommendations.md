# Ecoride Admin Corporate UX System Recommendations

Date: 28 July 2026  
Status: implemented recommendations for the audited corporate-page scope.

## 1. Corporate date and time fields

File: `src/pages/corporate/corporate-admin-controls-page.tsx`

Replace this:

```tsx
<TextField label="Period start" type="date" value={budget.periodStart} onChange={...} />
```

With this:

```tsx
<DateInputField label="Period start" type="date" value={budget.periodStart} onChange={...} />
```

Apply the same replacement to Period end, Earliest pickup, and Latest pickup. This is implemented.

File: `src/pages/corporate/corporate-admin-workforce-page.tsx`

Replace this:

```tsx
<label>
  Link expires
  <input className="input-corporate" type="datetime-local" ... />
</label>
```

With this:

```tsx
<DateInputField label="Link expires" type="datetime-local" ... />
```

Apply the same replacement to Service time. This is implemented.

## 1A. Basic corporate form fields

Files:

- `src/pages/corporate/corporate-admin-controls-page.tsx`
- `src/pages/corporate/corporate-admin-employees-page.tsx`
- `src/pages/corporate/corporate-admin-workforce-page.tsx`
- `src/pages/corporate/corporate-page.tsx`

Replace this:

```tsx
<label>
  First name
  <input className="input-corporate" value={value} onChange={...} />
</label>
```

With this:

```tsx
<TextInputField label="First name" value={value} onChange={setValue} />
```

Use `NumberInputField` for numeric values and `TextAreaField` for multiline values. These shared primitives were added in `src/components/form-controls.tsx`, exported through `src/components/index.ts`, and are implemented across the audited corporate forms.

## 2. Workforce navigation

File: `src/pages/corporate/corporate-admin-workforce-page.tsx`

Replace this:

```tsx
<div className="flex gap-2">
  {tabs.map((item) => <button className={activeClasses}>...</button>)}
</div>
```

With this:

```tsx
<ScrollableTabNav
  items={workforceTabs}
  activeValue={tab}
  onChange={setTab}
  ariaLabel="Workforce travel sections"
/>
```

This is implemented and centralizes overflow, active state, and tab accessibility.

## 3. Corporate editor modal

File: `src/pages/corporate/corporate-admin-employees-page.tsx`

Replace this:

```tsx
return <div className="fixed inset-0 z-[1400] ... backdrop-blur-xs">...</div>;
```

With this:

```tsx
return createPortal(
  <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
    <form className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl space-y-4">
      ...
    </form>
  </div>,
  document.body,
);
```

This is implemented. Preserve click propagation on the form so backdrop clicks close without swallowing interactions.

## 4. Operations corporate modals

Files:

- `src/pages/corporate/corporate-page.tsx`
- `src/pages/corporate/corporate-admin-drivers-page.tsx`
- `src/pages/corporate/corporate-admin-employees-page.tsx`

Replace this:

```tsx
<div className="... rounded-xl bg-white p-4 shadow-2xl">...</div>
```

With this:

```tsx
<div className="max-h-[90dvh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl space-y-4">
  ...
</div>
```

Apply it to create/edit company, company detail, and employee XLSX upload portals. This is implemented.

Delete the obsolete commented metric/filter JSX in the same page. The live shared-component implementation is now the only source of truth.

## 5. Shared surface primitives

Files:

- `src/pages/corporate/corporate-admin-controls-page.tsx`
- `src/pages/corporate/corporate-admin-finance-page.tsx`

Replace this:

```tsx
<section className="rounded-2xl border border-border bg-card p-5 shadow-sm">...</section>
```

With this:

```tsx
<DataCard>...</DataCard>
```

This is implemented for Travel policy, Cost centres, Budget controls, Pending approvals, Invoices, Sustainability, and Anomaly review.

Replace this:

```tsx
function Metric({ label, value }) {
  return <div className="rounded-2xl ...">...</div>;
}
```

With this:

```tsx
<MetricCard label={label} value={value} />
```

This is implemented throughout Corporate Finance.

## 6. Status presentation

File: `src/pages/corporate/corporate-page.tsx`

Replace this:

```tsx
<span className={isActive ? 'bg-green-100 ...' : 'bg-red-100 ...'}>
  {isActive ? 'Active' : 'Inactive'}
</span>
```

With this:

```tsx
<StatusPill status={isActive ? 'active' : 'inactive'} />
```

Insert this for linked state where the visible copy differs from the status key:

```tsx
<StatusPill status={isLinked ? 'linked' : 'unlinked'}>
  {isLinked ? 'Linked' : 'Not Linked'}
</StatusPill>
```

Apply the same replacement to driver online/offline, employee linked/eligibility, and CSV import-result states. All mobile, table, and import-history instances are implemented.

## 7. Bulk SMS recipient interaction

File: `src/components/send-driver-update-sms-dialog.tsx`

Replace this:

```tsx
<input aria-label="Driver Phone Number" value={phoneNumber} ... />
```

With this when multiple drivers are selected:

```tsx
<button type="button" aria-haspopup="dialog" onClick={() => setRecipientPickerOpen(true)}>
  Selected {selectedDriverIds.size} Phone Numbers
</button>
```

Insert this at `document.body`:

```tsx
{recipientPickerOpen
  ? createPortal(<RecipientPicker drivers={driverOptions} selectedIds={selectedDriverIds} ... />, document.body)
  : null}
```

This is implemented. Keep phone resolution and first-name personalization on the server; the browser submits driver IDs, never an authoritative phone list.

Insert this in the Drivers page selection state so recipients selected on previous pages are not discarded:

```tsx
const [selectedDriversById, setSelectedDriversById] = useState<Map<string, DriverSummary>>(new Map());
setBulkSmsDrivers([...selectedDriversById.values()]);
```

This is implemented; the picker receives the retained selected records plus the currently displayed driver options.

## 8. Marketing image reversibility

File: `src/pages/services/marketing-showcases-page.tsx`

Insert this immediately beside the selected local file state:

```tsx
<button
  type="button"
  className="btn-secondary"
  onClick={() => {
    setImage(null);
    if (imageInputRef.current) imageInputRef.current.value = '';
  }}
>
  Clear selected image
</button>
```

This is implemented. Keep the separate saved-image removal checkbox because it represents persisted server state, while this button only clears the current unsaved file.

## 9. Corporate grant-admin verification

Files:

- `src/pages/user-centre/grant-admin-page.tsx`
- backend `services/api/Controllers/Admin/AdminAccessController.cs`
- backend `services/api/Services/Admin/AdminService.cs`

Replace this:

```tsx
await grantAdminAccess(form);
```

With this for a corporate grantor:

```tsx
const challenge = await requestGrantAdminOtp(form);
setPendingGrant(form);
setOtpChallenge(challenge);
```

Then insert OTP confirmation before calling `grantAdminAccess({ ...pendingGrant, otpCode })`. This is implemented. The backend validates the OTP against the authenticated grantor’s email and company scope, and corporate invitations use `https://corporate.ecoridemw.com/login`.

## 10. Page-domain architecture

File: `src/app.tsx`

Replace this:

```tsx
import CorporateAdminRidesPage from './pages/corporate-admin-rides-page';
```

With this:

```tsx
import CorporateAdminRidesPage from './pages/corporate/corporate-admin-rides-page';
```

Apply the same domain routing to every page import and move the page sources into `corporate/`, `rides/`, `user-centre/`, `settings/`, `finances/`, `services/`, or `root/`. This is implemented, including page-relative imports and the calendar stylesheet.

## Forward rule

Before adding a corporate control, search `src/components/index.ts`. Use `TextInputField`, `NumberInputField`, or `TextAreaField` for basic entry; `DataSelector` or `SelectorMenu` for dropdown behavior; `DateInputField` or `SplitDateTimeField` for temporal values; `ScrollableTabNav` for tabs; `DataCard`/`MetricCard` for surfaces; `StatusPill` for state; and the standard body portal shell for dialogs. Use a direct `input-corporate` control only for specialized compositions such as icon searches, checkboxes, or file uploads where no more specific primitive exists.

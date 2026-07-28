# Ecoride Admin Corporate UX System Recommendations

Date: 28 July 2026  
Status: all recommendations in this corporate-page scope are implemented.

## 1. Persist one reporting period across the corporate hub

Files:

- `src/context/corporate-reporting-context.tsx`
- `src/App.tsx`
- all report-bearing pages under `src/pages/corporate/`

Replace this:

```tsx
const [preset, setPreset] = useState<CorporatePeriodPreset>('this_month');
const [period, setPeriod] = useState(() => getCorporatePeriodQuery('this_month'));
```

With this:

```tsx
const { preset, query: period, setPreset, setQuery: setPeriod } =
  useCorporateReportingPeriod();
```

Insert the provider above the protected application routes:

```tsx
<CorporateReportingProvider>
  <AppRoutes />
</CorporateReportingProvider>
```

This is implemented for Dashboard, Rides, Department Spending, Policies/Cost Controls, and Finance. Current-state pages such as Workforce, Employees, and Our Drivers intentionally do not invent a historical period.

## 2. Replace the legacy corporate finance response and screen

File: `src/api.ts`

Replace this:

```tsx
api.get('/corporate/admin/billing')
```

With this:

```tsx
api.get('/corporate/admin/finance', { params: { from, to } })
```

File: `src/pages/corporate/corporate-admin-finance-page.tsx`

Replace the basic balance and invoice table with:

```tsx
<MetricsGrid>
  <MetricCard label="Amount owed" value={formatMoney(data.outstandingBalance, 'MWK')} />
  <MetricCard label="Pending verification" value={formatMoney(data.pendingPaymentsAmount, 'MWK')} />
  <MetricCard label="Payments cleared" value={formatMoney(data.clearedPaymentsAmount, 'MWK')} />
</MetricsGrid>
```

Insert explicit document actions on every invoice:

```tsx
<button onClick={() => downloadCorporateInvoice(invoice.id, invoice.invoiceNumber)}>Invoice PDF</button>
<button onClick={() => downloadCorporateDigitalLogbook(invoice.id, invoice.invoiceNumber)}>Logbook</button>
```

Then insert the payment ledger and bank-instruction cards. This is implemented; the ledger masks historical account snapshots while active payment instructions show the full receiving account.

## 3. Make corporate payment state transitions visible

File: `src/pages/corporate/corporate-company-detail-page.tsx`

Replace any one-step “mark paid” action with this sequence:

```tsx
recordAdminCorporatePayment(companyId, {
  bankAccountId,
  transactionReference,
  amount,
  paidAt,
});
```

Then, only after verification:

```tsx
reconcileAdminCorporatePayment(paymentId, 'cleared');
```

Insert a `pending` status between those operations, plus a separate `rejected` path. This is implemented, and only the cleared path changes the amount owed.

## 4. Centralize company rates and Ecoride bank accounts

Files:

- `src/components/corporate-billing-settings.tsx`
- `src/pages/settings/system-configs-page.tsx`

Insert a `Corporate Billing` System Configurations tab:

```tsx
{ value: 'corporate_billing', label: 'Corporate Billing', count: 1 }
```

Replace a generic key/value rate with a company-scoped policy call:

```tsx
saveAdminCorporateTravelPolicy(companyId, {
  ...policy,
  billingPerKilometreRate,
  vatRate,
});
```

Insert full operations-only bank-account editing fields for bank, branch, account name, account number, active/default state, and display order. This is implemented. Authenticated corporate administrators can read active receiving-account instructions but cannot edit them.

## 5. Replace preferred/fallback drivers with an allocated pool

File: `src/pages/corporate/corporate-admin-drivers-page.tsx`

Replace this:

```tsx
title="Preferred driver pool"
subtitle="Fallback remains available when the pool is busy."
```

With this:

```tsx
title="Our drivers"
subtitle="Corporate ride requests are dispatched only to this approved pool."
```

Delete corporate-side `Approve` and `Remove` actions. Fetch only:

```tsx
getCorporateAllocatedDrivers()
```

Insert the editable pool under the operations company page instead:

```tsx
replaceAdminCorporateAllocatedDrivers(companyId, selectedDriverIds)
```

This is implemented.

## 6. Add a company Billing & Operations workspace

Files:

- `src/App.tsx`
- `src/pages/corporate/corporate-page.tsx`
- `src/pages/corporate/corporate-company-detail-page.tsx`

Replace a profile-only “View details” action with a primary operations route:

```tsx
navigate(`/corporate/${company.id}`)
```

Insert route:

```tsx
<Route path="corporate/:companyId" element={<CorporateCompanyDetailPage />} />
```

The page must compose existing primitives for invoice dates, bank selection, payment evidence, reconciliation tables, policy rates, and driver multi-selection. This is implemented.

## 7. Replace direct search fields

Files:

- `src/pages/corporate/corporate-page.tsx`
- `src/pages/corporate/corporate-admin-rides-page.tsx`

Replace this:

```tsx
<input className="input-corporate" type="text" value={search} onChange={...} />
```

With this:

```tsx
<TextInputField label="Search" value={search} onChange={setSearch} />
```

This is implemented.

## 8. Replace page-local checkboxes and hidden uploads

Files:

- `src/components/form-controls.tsx`
- `src/pages/corporate/corporate-admin-controls-page.tsx`
- `src/pages/corporate/corporate-admin-employees-page.tsx`
- `src/pages/corporate/corporate-page.tsx`
- `src/pages/corporate/corporate-company-detail-page.tsx`

Replace this:

```tsx
<label><input type="checkbox" checked={checked} onChange={...} />Active</label>
```

With this:

```tsx
<CheckboxField label="Active" checked={checked} onChange={setChecked} />
```

Replace this:

```tsx
<input ref={uploadRef} type="file" className="hidden" onChange={...} />
```

With this:

```tsx
<HiddenFileInput ref={uploadRef} accept=".csv,.xlsx" onFile={uploadFile} />
```

Both shared primitives are implemented and exported from `src/components/index.ts`.

## 9. Use one MWK formatter

File: `src/pages/corporate/corporate-admin-controls-page.tsx`

Replace this:

```tsx
const money = new Intl.NumberFormat('en-MW', { style: 'currency', currency: 'MWK' });
```

With this:

```tsx
formatMoney(value, 'MWK')
```

Apply the shared formatter throughout corporate finance, invoices, balances, budgets, and payments. This is implemented; no USD or dollar formatting remains in the corporate scope.

## 10. Keep the document pair explicit

Files:

- corporate finance page
- operations company detail page

Do not replace the two downloads with one ambiguous “Documents” action. Keep:

```tsx
Invoice PDF
Digital logbook
```

The invoice is the financial obligation. The landscape logbook is the ride-level evidence. This is implemented.

## Forward rule

Before adding a corporate UX control, search `src/components/index.ts`. Page code must use shared field, date, selector, checkbox, file, surface, table, status, and period primitives. Before adding a corporate report query, use `useCorporateReportingPeriod`. Before exposing a company financial or dispatch operation, scope it by authenticated company on corporate routes and by explicit company id on administrator routes.

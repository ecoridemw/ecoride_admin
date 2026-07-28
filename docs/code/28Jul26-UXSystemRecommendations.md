# Ecoride Admin Page Primitive Recommendations

Date: 28 July 2026  
Status: implemented for every TSX page under `src/pages/`.

## 1. Replace the hidden second selector system

File: `src/components/data-selector.tsx`

Replace this:

```tsx
<Select value={value} onChange={handleChange}>
  {options.map((option) => <MenuItem value={option.value}>{option.label}</MenuItem>)}
</Select>
```

With this:

```tsx
const dropdown = useDropdownMenu();

<SelectorMenu
  menuRef={dropdown.menuRef}
  isOpen={dropdown.isOpen}
  selectedLabel={selectedLabel}
  selectedValue={value}
  options={options}
  onToggle={dropdown.toggleMenu}
  onSelect={(nextValue) => {
    onChange(nextValue);
    dropdown.closeMenu();
  }}
/>
```

This is the critical corporate correction. Every `DataSelector` consumer now renders the same selector trigger, menu, focus treatment, and keyboard behavior as direct `SelectorMenu` consumers.

## 2. Add one low-level form-control boundary

File: `src/components/form-controls.tsx`

Replace page-owned native controls in composite layouts:

```tsx
<input className="input-corporate" {...props} />
<textarea className="input-corporate" {...props} />
```

With:

```tsx
<InputControl {...props} />
<TextAreaControl {...props} />
```

Use `TextInputField`, `NumberInputField`, and `TextAreaField` instead when the component should own its visible label. `InputControl` is for searches, password reveal composites, table selection, file controls, OTP-support fields, and established forms whose label/layout is already external.

This replacement is implemented across Finances, Rides, Root/Auth, Services, Settings, and User Centre pages. The Corporate pages already used the higher-level components. The same rule is now enforced inside composed feature components including scheduling, calendar tasks, bulk SMS, driver restriction, department selection, and disbursement operations.

## 3. Keep dates out of the generic input primitive

Files:

- `src/pages/rides/rides-activity-page.tsx`
- `src/pages/services/marketing-showcases-page.tsx`
- `src/pages/settings/system-configs-page.tsx`
- `src/pages/user-centre/driver-detail-page.tsx`
- `src/pages/user-centre/register-driver-page.tsx`

Replace this:

```tsx
<InputControl type="datetime-local" value={value} onChange={(event) => setValue(event.target.value)} />
```

With this:

```tsx
<DateInputField
  type="datetime-local"
  label="Starts at"
  value={value}
  onChange={setValue}
/>
```

Use `SplitDateTimeField` where separate date and time values are part of the existing data model. All page-level date/time controls now follow this rule.

## 4. Replace native selects with canonical selectors

Files:

- `src/pages/services/criticality-centre-page.tsx`
- `src/pages/settings/system-configs-page.tsx`

Replace this:

```tsx
<select value={value} onChange={(event) => setValue(event.target.value)}>
  <option value="daily">daily</option>
</select>
```

With this:

```tsx
<DataSelector
  ariaLabel="Configuration value"
  value={value}
  onChange={setValue}
  options={[{ value: 'daily', label: 'daily' }]}
/>
```

Use direct `SelectorMenu` only when the page needs its lower-level menu composition. `DataSelector` now supports disabled choices, which preserves unavailable refund delivery methods without falling back to a native select.

## 5. Replace direct tables with the shared table primitive

Files:

- `src/pages/services/fleet-manager-dashboard-page.tsx`
- `src/pages/finances/finances-page.tsx`
- `src/pages/root/dashboard-page.tsx`
- `src/pages/user-centre/riders-page.tsx`
- `src/pages/user-centre/driver-detail-page.tsx`

Replace this:

```tsx
<table className="standard-data-table">...</table>
```

With this:

```tsx
<StandardTable className="min-w-full table-fixed text-sm">...</StandardTable>
```

Use `StandardTableHead`, `StandardHeadCell`, and `TableSurface`/`ResponsiveDataSurface` where the table needs sorting and responsive presentation. The five remaining direct tables were replaced.

## 6. Keep standard button semantics and variants

For ordinary actions, replace one-off button styling with the existing variants:

```tsx
<button type="button" className="btn-primary">Save</button>
<button type="button" className="btn-secondary">Cancel</button>
<button type="button" className="btn-danger">Delete</button>
```

Do not force navigation rows, tabs, calendar events, disclosure triggers, image/profile triggers, or full-card targets into the ordinary action-button shape. They are semantically buttons but intentionally use their owning component’s interaction styling. Use `RowActionsMenu` for repeated row-level action sets.

## 7. Preserve purpose-built portals

Replace page-local implementations only when an existing workflow component matches:

```tsx
<SendDriverUpdateSmsDialog />
<RestrictDriverAccessDialog />
<RideDeletionDialog />
<TargetedDisbursementDialog />
<WalletAuditDrawer />
<ProfilePicturePortal />
```

Do not collapse unrelated multi-step forms into a generic dialog solely to remove JSX. Their content, validation, and state transitions differ. Page-specific portals must retain `role="dialog"`, `aria-modal`, a labelled title, backdrop dismissal rules, and standard `.btn-*` actions.

## 8. Enforce the rule automatically

Files:

- `scripts/check-page-primitives.mjs`
- `package.json`

Insert this validation command:

```json
"qa:page-primitives": "node scripts/check-page-primitives.mjs"
```

The script must fail for:

- native `input`, `select`, `textarea`, or `table` in a page module;
- direct page imports from `@mui/material`;
- `InputControl` used with `date`, `time`, or `datetime-local`.
- native controls inside feature components; only `form-controls.tsx`, `otp-code-input.tsx`, and `data-page-primitives.tsx` may own the corresponding native elements.

Run it with lint and build before merging:

```bash
npm run qa:page-primitives
npm run lint
npm run build
```

## Page-by-page enforcement map

| Group | Pages | Required primitives |
| --- | --- | --- |
| Corporate | all 10 corporate pages | `DataSelector`/`SelectorMenu`, labelled fields, date controls, checkbox/file controls, page/table/status primitives |
| Finances | wallet audit, transactions, disbursements, finances | shared search/input, selectors, `StandardTable`, pagination, finance formatters |
| Rides | calendar, ride activity | shared search, date controls, selectors, table/status primitives; calendar interaction layer remains specialized |
| Root | dashboard, forgot password, login | shared table/input/OTP controls; authentication button variants remain specialized |
| Services | messages, criticality, fleet dashboard, fleets, showcases, promotions | shared fields/textareas, canonical selectors, dates, tables, row actions, status |
| Settings | account, system configurations | shared password/file/OTP controls, canonical selectors, date/time controls, tables |
| User Centre | all nine pages | shared fields, dates, checkboxes/files, selectors, tables, pagination, row actions, purpose-built dialogs |

## Forward rule

Before adding a page control, search `src/components/index.ts`. Use a labelled field component when it owns the label; use `InputControl`/`TextAreaControl` only inside an existing composite; use date primitives for temporal values; use `DataSelector`/`SelectorMenu` for choices; and use `StandardTable` for tabular data. Extend a shared primitive at its boundary when a capability is missing instead of swapping its internals to another design system.

# UX System Recommendations (Repository-Wide)

In accordance with the Exhaustive Recursion Mandate, these recommendations span the entire repository to ensure the anti-patterns are eradicated everywhere, not just on the isolated dashboard and calendar pages.

## 1. Unify Surfaces and Strip Extreme Radiuses

Multiple files have deviated from the corporate aesthetic by using widget-like radiuses (`rounded-[20px]`, `rounded-[30px]`) and extreme blur effects (`bg-white/85 backdrop-blur`, `border-white/70`).

**Action:** Recursively replace all instances of extreme custom radiuses with standard Tailwind tokens (`rounded-xl` or `rounded-lg`).

In `src/pages/calendar-page.tsx` (multiple instances):
Replace this:

```tsx
className="rounded-[20px] border border-white/70 bg-white/85 p-4 sm:p-4 dark:border-[var(--admin-dark-border)] dark:bg-[rgba(8,12,21,0.94)]"
// AND
className="rounded-[30px] border border-white/70 bg-white/85 p-4 shadow-[...]"
// AND
className="rounded-[22px] bg-white px-4 py-4 shadow-[...]"
```

With this (Design System Aligned):

```tsx
className="rounded-xl border border-border bg-white p-4 shadow-sm dark:bg-slate-950"
```

In `src/pages/login-page.tsx` and `src/pages/forgot-password-page.tsx`:
Replace this:

```tsx
className="border border-white/70 bg-white/95 rounded-[28px] shadow-[...] backdrop-blur-xl p-6 sm:p-6"
```

With this (Design System Aligned):

```tsx
className="border border-border bg-white rounded-xl shadow-lg p-6 sm:p-6 dark:bg-slate-950"
```

In `src/components/scheduling-panel.tsx`:
Replace this:

```tsx
className="... rounded-[22px] border border-gray-200 bg-slate-50/70 ..."
```

With this (Design System Aligned):

```tsx
className="... rounded-lg border border-border bg-slate-50 dark:bg-slate-900 ..."
```

---

## 2. Exhaustive Search-and-Replace for `border-gray-200`

To unify the dark mode experience natively, the hardcoded `border-gray-200` utility must be replaced repository-wide with the semantic `border-border` token.

**Action:** Execute a global search-and-replace across all `.tsx` files in `src/pages/` and `src/components/`.

In EVERY affected file (e.g., `dashboard-page.tsx`, `finances-page.tsx`, `drivers-page.tsx`, `driver-detail-page.tsx`, `account-settings-page.tsx`, etc.):
Replace this:

```tsx
border border-gray-200
// AND
border-b border-gray-200
// AND
border-t border-gray-200
```

With this (Design System Aligned):

```tsx
border border-border
// AND
border-b border-border
// AND
border-t border-border
```

*Note:* Ensure that the parent container has `dark:bg-slate-950` or `dark:bg-slate-900` applied so the semantic border renders correctly in dark mode.

---

## 3. Standardize Toggles and Secondary Buttons to Pill Shapes (`rounded-full`)

Remove custom pixel radiuses from interactive button elements and unify to `rounded-full` (for pills) or `rounded-md` (for standard form inputs).

In `src/pages/dashboard-page.tsx` (Time Period Filters):
Replace this:

```tsx
<div className="inline-flex items-center border border-gray-200 bg-gray-50 rounded-[16px] p-1 mb-2">
  <button className="justify-between gap-2 rounded-[14px] px-3 py-1 ...">
```

With this (Design System Aligned):

```tsx
<div className="inline-flex items-center border border-border bg-slate-50 dark:bg-slate-900 rounded-full p-1 mb-2">
  <button className="justify-between gap-2 rounded-full px-3 py-1 ...">
```

In `src/pages/rides-activity-page.tsx` (Reset Button):
Replace this:

```tsx
className="h-9 rounded-md border border-border bg-background px-4 text-xs font-medium text-foreground hover:bg-muted"
```

With this (Design System Aligned):

```tsx
className="h-9 rounded-full border border-border bg-background px-4 text-xs font-medium text-foreground hover:bg-muted transition-colors"
```

In `src/pages/calendar-page.tsx` (Header Nav Buttons):
Replace this:

```tsx
className="rounded-full border border-gray-200 bg-white px-3 h-8 text-xs ..."
```

With this (Design System Aligned):

```tsx
className="rounded-full border border-border bg-white px-3 h-8 text-xs ... dark:bg-slate-950 dark:text-gray-300 dark:hover:bg-slate-800 transition-colors"
```

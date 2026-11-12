# Substream 01 Work Summary — ecoride_admin / main

## Work metadata

| Field | Value |
| --- | --- |
| Substream ID | `01` |
| Date | 12 August 2026 |
| Target repository | `ecoride_admin` |
| Active branch | `main` |
| Baseline | Parent `d16d62a`; safety commit `1ff920f` is current `HEAD` and tag `0.9.9.93` |
| Target release | `0.9.9.94` |
| Author / agent | Codex working with Paul Namalomba |
| Verification status | ESLint, TypeScript, and production Vite build pass |

## Executive summary

Substream 01 adds the urgent, audited “Complete ride” operation to the ride activity table without changing permanent deletion. It exposes the action only to admin/super-admin users for assigned rides in eligible live/payment states, presents authoritative ride/payment/fare context, requires an operational reason, accepts optional cash, prevents duplicate submission, preserves server validation errors, and refreshes activity once after success.

The same activity surface recognizes API `completionOutcome = ended_early` and displays “Ended Early” while retaining the canonical completed status and payment/receipt compatibility.

## Detailed technical breakdown

### 1. Typed API contract

- `AdminLiveRide` accepts `awaiting_payment`, `awaiting_additional_payment`, `completionOutcome`, and `outstandingBalanceAppliedAmount`.
- `adminCompleteRide(rideId, request)` posts `AdminCompleteRideRequest { reason, cashReceived? }` to `/admin/rides/{rideId}/complete`.
- The typed response exposes waived additional fare, exact cash, returned change, and resulting RideHub debt.

### 2. Role/status/assignment gate

- `hasAnyAdminTier(user, ['admin', 'super_admin'])` owns client visibility.
- The action additionally requires `driverId` and status `in_progress`, `awaiting_payment`, or `awaiting_additional_payment`.
- Fleet/corporate-only admins do not see the action; API 0.99.97-alpha remains independently authoritative.
- The established super-admin permanent deletion action is untouched.

### 3. Confirmation and mutation behavior

- `RideCompletionDialog` shows ride ID, assigned driver, status, payment type, actual/current fare, and pending additional fare.
- Reason is required, trimmed, and bounded to 1,000 characters.
- Cash appears only for cash rides and is optional. Blank means exact recalculated fare; the dialog explains shortfall debt and returned change.
- React Query pending state disables closing and resubmission.
- API validation text is presented in an accessible alert.
- Success closes once, clears expanded details, reports resulting debt, and invalidates `adminRidesActivity` once.

### 4. Outcome presentation

- Activity rows show “Ended Early” when `completionOutcome` is `ended_early`.
- Expanded details expose completion outcome.
- The corrected expanded-row `colSpan=10` matches the actual table columns.

## Touched files matrix

| File | Status | Responsibility |
| --- | --- | --- |
| `src/api.ts` | Modified | Additive ride statuses/fields and typed completion request. |
| `src/pages/rides/rides-activity-page.tsx` | Modified | Visibility gate, row action, dialog state, outcome label, and one-shot refresh. |
| `src/components/ride-completion-dialog.tsx` | Created | Context, reason/cash inputs, mutation guard, errors, and confirmation UI. |

## Git status captured before the external safety commit

```text

```

## Git diff baseline

The following is the complete implementation diff that became commit `1ff920f` relative to parent `d16d62a`, including the new dialog as a `/dev/null` addition. The user's safety automation committed it while this documentation was being prepared; Codex did not create or alter that commit/tag.

```diff
diff --git a/src/components/ride-completion-dialog.tsx b/src/components/ride-completion-dialog.tsx
new file mode 100644
index 0000000..7fb83bb
--- /dev/null
+++ b/src/components/ride-completion-dialog.tsx
@@ -0,0 +1,148 @@
+import { useEffect, useState } from 'react';
+import { createPortal } from 'react-dom';
+import { useMutation } from '@tanstack/react-query';
+import TaskAltOutlinedIcon from '@mui/icons-material/TaskAltOutlined';
+import {
+  adminCompleteRide,
+  type AdminCompleteRideResponse,
+  type AdminLiveRide,
+} from '../api';
+import { NumberInputField, TextAreaField } from './form-controls';
+
+type ApiError = {
+  response?: { data?: { error?: string } };
+  message?: string;
+};
+
+function getErrorMessage(error: unknown): string {
+  const apiError = error as ApiError;
+  return apiError.response?.data?.error ?? apiError.message ?? 'Could not complete this ride.';
+}
+
+function formatMoney(value: number | null | undefined): string {
+  return value === null || value === undefined
+    ? '—'
+    : `MWK ${value.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
+}
+
+export function RideCompletionDialog({
+  ride,
+  onClose,
+  onCompleted,
+}: {
+  ride: AdminLiveRide;
+  onClose: () => void;
+  onCompleted: (response: AdminCompleteRideResponse) => void;
+}) {
+  const [reason, setReason] = useState('');
+  const [cashReceived, setCashReceived] = useState<number>();
+  const [error, setError] = useState('');
+  const isCash = !ride.paymentType || ride.paymentType.toLowerCase() === 'cash';
+
+  const mutation = useMutation({
+    mutationFn: () => adminCompleteRide(ride.id, {
+      reason: reason.trim(),
+      ...(isCash && cashReceived !== undefined ? { cashReceived } : {}),
+    }),
+    onSuccess: onCompleted,
+    onError: (mutationError) => setError(getErrorMessage(mutationError)),
+  });
+
+  useEffect(() => {
+    const onKeyDown = (event: KeyboardEvent) => {
+      if (event.key === 'Escape' && !mutation.isPending) onClose();
+    };
+    document.addEventListener('keydown', onKeyDown);
+    return () => document.removeEventListener('keydown', onKeyDown);
+  }, [mutation.isPending, onClose]);
+
+  if (typeof document === 'undefined') return null;
+
+  return createPortal(
+    <div
+      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
+      role="dialog"
+      aria-modal="true"
+      aria-labelledby="complete-ride-title"
+      onMouseDown={(event) => {
+        if (event.currentTarget === event.target && !mutation.isPending) onClose();
+      }}
+    >
+      <div className="max-h-[90dvh] w-full max-w-2xl space-y-4 overflow-y-auto rounded-xl border border-border bg-card p-6 text-card-foreground shadow-2xl">
+        <div className="flex items-start gap-3">
+          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-700">
+            <TaskAltOutlinedIcon sx={{ fontSize: 22 }} />
+          </span>
+          <div>
+            <h2 id="complete-ride-title" className="text-base font-semibold">Complete ride</h2>
+            <p className="mt-1 text-sm text-muted-foreground">
+              This emergency action finalizes the normal ride ledger, waives pending additional fare,
+              releases the driver, and records your identity and reason in the audit trail.
+            </p>
+          </div>
+        </div>
+
+        <div className="grid gap-3 rounded-lg border border-border bg-muted/40 p-4 text-xs sm:grid-cols-2">
+          <p><span className="font-semibold">Ride:</span> <span className="font-mono">{ride.id}</span></p>
+          <p><span className="font-semibold">Driver:</span> {ride.driverName || 'Unassigned'}</p>
+          <p><span className="font-semibold">Status:</span> {ride.status.replace(/_/g, ' ')}</p>
+          <p><span className="font-semibold">Payment:</span> {ride.paymentType.replace(/_/g, ' ')}</p>
+          <p><span className="font-semibold">Current fare:</span> {formatMoney(ride.actualFare ?? ride.fare)}</p>
+          <p><span className="font-semibold">Pending additional:</span> {formatMoney(ride.pendingAdditionalFare)}</p>
+        </div>
+
+        <TextAreaField
+          label="Completion reason (required)"
+          value={reason}
+          onChange={(value) => {
+            setReason(value);
+            setError('');
+          }}
+          rows={4}
+          maxLength={1000}
+          disabled={mutation.isPending}
+          placeholder="Describe the driver-app or operational fault requiring this override"
+        />
+
+        {isCash ? (
+          <div>
+            <NumberInputField
+              label="Cash received (MWK, optional)"
+              value={cashReceived}
+              onChange={(value) => {
+                setCashReceived(value);
+                setError('');
+              }}
+              min={0}
+              step="0.01"
+              disabled={mutation.isPending}
+              placeholder="Blank means exact recalculated fare"
+            />
+            <p className="mt-1 text-[11px] text-muted-foreground">
+              A shortfall becomes RideHub debt; an excess is recorded as change returned.
+            </p>
+          </div>
+        ) : null}
+
+        {error ? (
+          <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">{error}</p>
+        ) : null}
+
+        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
+          <button type="button" className="btn-secondary" disabled={mutation.isPending} onClick={onClose}>
+            Cancel
+          </button>
+          <button
+            type="button"
+            className="btn-primary"
+            disabled={mutation.isPending || reason.trim().length < 3}
+            onClick={() => mutation.mutate()}
+          >
+            {mutation.isPending ? 'Completing ride…' : 'Confirm completion'}
+          </button>
+        </div>
+      </div>
+    </div>,
+    document.body,
+  );
+}
```

## Empirical build and verification results

- `npm run lint`: passed with zero warnings/errors.
- `npm run build`: passed; `tsc` and Vite completed, with 2,268 modules transformed.
- Vite reported only its established large-chunk advisory.
- No live administrator action, production API mutation, browser automation, push, or deployment was performed. External safety commit `1ff920f` and its moved `0.9.9.93` tag were preserved without amend/reset/retag operations.

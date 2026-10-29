import { useId, useRef, useState } from 'react';
import {
  useMutation,
  useQuery,
} from '@tanstack/react-query';
import { Link, useNavigate } from 'react-router-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import {
  createFareDispute,
  getCriticalityCases,
  type AdminLiveRide,
} from '../api';
import { useAdminDialog } from '../context/admin-dialog-context';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { createRequestId } from '../utils/request-id';
import { formatMoney } from '../utils/formatters';
import { AdminSidePanel } from './admin-side-panel';
import {
  NumberInputField,
  TextAreaField,
} from './form-controls';
import { SelectorMenu } from './selector-menu';
import { DetailItem } from './detail-item';

const complaints = [
  { value: 'fare_difference', label: 'Fare difference' },
  { value: 'waiting_fee', label: 'Waiting fee' },
  { value: 'cash_collection', label: 'Cash collection' },
  { value: 'wallet_funding', label: 'Wallet funding' },
  { value: 'other', label: 'Other' },
];

export function FareDisputePanel({
  ride,
  onClose,
}: {
  ride: AdminLiveRide;
  onClose: () => void;
}) {
  const titleId = useId();
  const [complaintType, setComplaintType] = useState(
    'fare_difference',
  );
  const [description, setDescription] = useState('');
  const [reportedAmount, setReportedAmount] =
    useState<number>();
  const [requestId] = useState(createRequestId);
  const submitting = useRef(false);
  const complaintMenu = useDropdownMenu();
  const dialog = useAdminDialog();
  const navigate = useNavigate();
  const existing = useQuery({
    queryKey: ['criticality', 'fareDispute', ride.id],
    queryFn: ({ signal }) =>
      getCriticalityCases(
        {
          rideId: ride.id,
          category: 'fare_dispute',
          page: 1,
          pageSize: 1,
        },
        signal,
      ),
  });
  const mutation = useMutation({
    mutationFn: () =>
      createFareDispute(
        {
          rideId: ride.id,
          complaintType,
          description: description.trim(),
          reportedAmount,
        },
        requestId,
      ),
    onSettled: () => {
      submitting.current = false;
    },
    onSuccess: (item) => {
      onClose();
      navigate(
        `/criticality?case=${encodeURIComponent(item.id)}`,
      );
    },
  });
  const close = async () => {
    if (submitting.current || mutation.isPending) return;
    if (
      (description.trim() ||
        reportedAmount != null ||
        complaintType !== 'fare_difference') &&
      (await dialog.confirm(
        'Discard this unsaved fare dispute?',
      )) !== true
    )
      return;
    onClose();
  };
  const valid =
    description.trim().length >= 3 &&
    description.length <= 2000 &&
    (reportedAmount == null ||
      (Number.isFinite(reportedAmount) &&
        reportedAmount >= 0 &&
        reportedAmount <= 100000000));
  const existingCase = existing.data?.items[0];
  return (
    <AdminSidePanel
      size="xl"
      labelledBy={titleId}
      onClose={() => void close()}
      closeDisabled={mutation.isPending}
    >
      <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h2
            id={titleId}
            className="text-lg font-semibold text-foreground"
          >
            Open fare dispute
          </h2>
          <p className="mt-0 break-all font-mono text-xs text-muted-foreground">
            {ride.id}
          </p>
        </div>
        <button
          type="button"
          className="admin-icon-button"
          aria-label="Close fare dispute"
          disabled={mutation.isPending}
          onClick={() => void close()}
        >
          <CloseOutlinedIcon sx={{ fontSize: 16 }} />
        </button>
      </header>
      <form
        className="flex-1 space-y-4 overflow-y-auto p-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (
            valid &&
            existing.isSuccess &&
            !existingCase &&
            !mutation.isPending &&
            !submitting.current
          ) {
            submitting.current = true;
            mutation.mutate();
          }
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <DetailItem
            label="Rider"
            value={ride.riderName ?? '—'}
          />
          <DetailItem
            label="Recorded service fare"
            value={formatMoney(
              ride.serviceFare ?? ride.originalFare,
            )}
          />
        </div>
        {existing.isPending ? (
          <p
            role="status"
            className="text-xs text-muted-foreground"
          >
            Checking existing disputes…
          </p>
        ) : existing.isError ? (
          <p
            role="alert"
            className="text-xs text-destructive"
          >
            Existing disputes could not be checked.{' '}
            <button
              type="button"
              className="btn-secondary text-xs"
              onClick={() => void existing.refetch()}
            >
              Retry
            </button>
          </p>
        ) : existingCase ? (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">
              This ride already has a dispute. Add evidence
              or reopen its existing case to retain the
              history.
            </p>
            <Link
              className="btn-secondary text-xs"
              onClick={onClose}
              to={`/criticality?case=${encodeURIComponent(existingCase.id)}`}
            >
              Open existing dispute CR-
              {existingCase.caseNumber}
            </Link>
          </div>
        ) : (
          <>
            <div>
              <p className="block text-xs font-semibold text-foreground mb-1">
                Complaint type
              </p>
              <SelectorMenu
                {...complaintMenu}
                onToggle={complaintMenu.toggleMenu}
                ariaLabel="Complaint type"
                selectedLabel={
                  complaints.find(
                    (item) => item.value === complaintType,
                  )?.label ?? 'Choose complaint'
                }
                options={complaints}
                onSelect={(value) => {
                  setComplaintType(value);
                  complaintMenu.closeMenu();
                }}
              />
            </div>
            <TextAreaField
              label="Complaint description (required)"
              value={description}
              onChange={setDescription}
              rows={4}
            />
            {description.length > 2000 && (
              <p
                role="alert"
                className="text-xs text-destructive"
              >
                Use at most 2000 characters.
              </p>
            )}
            <NumberInputField
              label="Amount reported by the customer (MWK, optional)"
              value={reportedAmount}
              onChange={setReportedAmount}
              min={0}
              max={100000000}
            />
            <p className="text-xs text-muted-foreground">
              The reported amount is evidence, not an
              authorized refund. Review the recorded fare,
              funding and prior adjustments in the case
              before choosing a remedy.
            </p>
            {mutation.isError && (
              <p
                role="alert"
                className="text-xs text-destructive"
              >
                The dispute could not be opened. Your
                entries have been kept; retry or check the
                existing cases.
              </p>
            )}
            <button
              type="submit"
              className="btn-primary"
              disabled={!valid || mutation.isPending}
            >
              {mutation.isPending
                ? 'Opening dispute…'
                : 'Open dispute case'}
            </button>
          </>
        )}
      </form>
    </AdminSidePanel>
  );
}

import { useRef, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  Link,
  useNavigate,
  useSearchParams,
} from 'react-router-dom';
import {
  createFareDispute,
  getAdminRideEvidence,
  getCriticalityCases,
} from '../../api';
import { PageHeader, SelectorMenu } from '../../components';
import { DetailItem } from '../../components/detail-item';
import { FieldHelpButton } from '../../components/field-help-button';
import {
  NumberInputField,
  TextAreaField,
} from '../../components/form-controls';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import { createRequestId } from '../../utils/request-id';
import { formatMoney } from '../../utils/formatters';

const complaints = [
  { value: 'fare_difference', label: 'Fare difference' },
  { value: 'waiting_fee', label: 'Waiting fee' },
  { value: 'cash_collection', label: 'Cash collection' },
  { value: 'wallet_funding', label: 'Wallet funding' },
  { value: 'other', label: 'Other' },
];

export default function FareDisputeNewPage() {
  const [params] = useSearchParams();
  const rideId = params.get('rideId') ?? '';
  const navigate = useNavigate();
  const client = useQueryClient();
  const [complaintType, setComplaintType] = useState(
    'fare_difference',
  );
  const [description, setDescription] = useState('');
  const [reportedAmount, setReportedAmount] =
    useState<number>();
  const [requestId] = useState(createRequestId);
  const submitting = useRef(false);
  const complaintMenu = useDropdownMenu();
  const ride = useQuery({
    queryKey: ['criticality', 'fareDisputeRide', rideId],
    queryFn: ({ signal }) =>
      getAdminRideEvidence(rideId, signal),
    enabled: !!rideId,
  });
  const existing = useQuery({
    queryKey: ['criticality', 'fareDispute', rideId],
    queryFn: ({ signal }) =>
      getCriticalityCases(
        {
          rideId,
          category: 'fare_dispute',
          page: 1,
          pageSize: 1,
        },
        signal,
      ),
    enabled: !!rideId,
  });
  const mutation = useMutation({
    mutationFn: () =>
      createFareDispute(
        {
          rideId,
          complaintType,
          description: description.trim(),
          reportedAmount,
        },
        requestId,
      ),
    onSettled: () => {
      submitting.current = false;
    },
    onSuccess: async (item) => {
      await client.invalidateQueries({
        queryKey: ['criticality'],
      });
      navigate(`/fare-disputes/${item.id}`, {
        replace: true,
      });
    },
  });
  const valid =
    description.trim().length >= 3 &&
    description.length <= 2000 &&
    (reportedAmount == null ||
      (Number.isFinite(reportedAmount) &&
        reportedAmount >= 0 &&
        reportedAmount <= 100000000));
  const existingCase = existing.data?.items[0];

  return (
    <div className="space-y-4">
      <Link
        to="/fare-disputes"
        className="text-xs font-semibold text-primary hover:underline"
      >
        ← Fare disputes
      </Link>
      <PageHeader
        title="Open fare dispute"
        subtitle={
          <span className="break-all font-mono">
            {rideId || 'No ride selected'}
          </span>
        }
      />
      {!rideId ? (
        <p className="text-sm text-muted-foreground">
          Choose a ride in Rides Activity and select “Open
          fare dispute”.
        </p>
      ) : (
        <form
          data-tour="page-content"
          className="max-w-2xl space-y-4 rounded-lg border border-border p-5"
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
              value={
                ride.isLoading
                  ? 'Loading…'
                  : (ride.data?.riderName ?? '—')
              }
            />
            <DetailItem
              label="Recorded service fare"
              value={
                ride.data
                  ? formatMoney(
                      ride.data.serviceFare ??
                        ride.data.originalFare ??
                        null,
                    )
                  : '—'
              }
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
            <p role="alert" className="text-xs text-destructive">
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
                This ride already has a dispute. Add evidence or
                reopen it to keep the history in one case.
              </p>
              <Link
                className="btn-secondary text-xs"
                to={`/fare-disputes/${encodeURIComponent(existingCase.id)}`}
              >
                Open existing dispute CR-
                {existingCase.caseNumber}
              </Link>
            </div>
          ) : (
            <>
              <div>
                <p className="mb-1 block text-xs font-semibold text-foreground">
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
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <NumberInputField
                    label="Amount reported by the rider (MWK, optional)"
                    value={reportedAmount}
                    onChange={setReportedAmount}
                    min={0}
                    max={100000000}
                  />
                </div>
                <FieldHelpButton
                  title="Reported amount"
                  description="What the rider says they were charged or overcharged. It is evidence for the review, not an approved refund."
                />
              </div>
              {mutation.isError && (
                <p
                  role="alert"
                  className="text-xs text-destructive"
                >
                  The dispute could not be opened. Your entries
                  are kept; retry or check the existing cases.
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
      )}
    </div>
  );
}

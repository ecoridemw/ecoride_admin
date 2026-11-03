import { useState } from 'react';
import {
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  getAdminRideEvidence,
  getRidePaymentStatus,
} from '../api';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../utils/admin-query';
import {
  formatDistance,
  formatMoney,
  formatStatus,
} from '../utils/formatters';
import {
  RideFareEvidence,
  DetailSection,
} from './ride-fare-evidence';
import { DetailItem } from './detail-item';
import { ActualDropoffDetails } from './actual-dropoff-details';
import { RouteSnapshotImage } from './route-snapshot-image';
import { RideAuditTimeline } from './ride-audit-timeline';
import { AdminUserDetailsDialog } from './admin-user-details-dialog';
import {
  RideCashCorrectionDialog,
  canCorrectCashOvercharge,
} from './ride-cash-correction-dialog';
import { useAuth } from '../context/auth-context';
import { hasAnyAdminTier } from '../utils/admin-access';

export function FareDisputeEvidence({
  rideId,
  divider = true,
}: {
  rideId: string;
  /** Draws the top divider; off where the host already separates the section. */
  divider?: boolean;
}) {
  const [adminId, setAdminId] = useState<string>();
  const [correctingCash, setCorrectingCash] =
    useState(false);
  const client = useQueryClient();
  const { user } = useAuth();
  const rideQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'evidence',
      rideId,
    ],
    queryFn: ({ signal }) =>
      getAdminRideEvidence(rideId, signal),
    retry: shouldRetryAdminQuery,
    refetchInterval: adminPollingTiers.frequent,
  });
  const ride = rideQuery.data;
  const paymentQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.rideActivity.all,
      'payment',
      rideId,
      ride?.paymentId,
    ],
    queryFn: ({ signal }) =>
      getRidePaymentStatus(ride!.paymentId!, signal),
    enabled: Boolean(
      ride?.paymentId &&
      ride.paymentType === 'mobile_money',
    ),
    retry: shouldRetryAdminQuery,
  });
  const paidPayment =
    paymentQuery.data?.paymentId === ride?.paymentId &&
    paymentQuery.data?.rideId === rideId &&
    paymentQuery.data?.status === 'completed'
      ? paymentQuery.data
      : undefined;
  if (rideQuery.isPending)
    return (
      <p
        role="status"
        className="text-xs text-muted-foreground"
      >
        Loading recorded fare evidence…
      </p>
    );
  if (rideQuery.isError || !ride)
    return (
      <p
        role="alert"
        className="text-xs text-destructive"
      >
        Recorded ride evidence is unavailable.{' '}
        <button
          type="button"
          className="btn-secondary text-xs"
          onClick={() => void rideQuery.refetch()}
        >
          Retry ride evidence
        </button>
      </p>
    );
  return (
    <div
      className={
        divider
          ? 'space-y-4 border-t border-border pt-4'
          : 'space-y-4'
      }
    >
      <RideFareEvidence
        ride={ride}
        paidPayment={paidPayment}
      />
      <DetailSection title="Recorded route and funding">
        <DetailItem
          label="Estimated distance"
          value={formatDistance(
            ride.estimatedDistanceMeters,
            2,
          )}
        />
        <DetailItem
          label="Actual distance"
          value={formatDistance(
            ride.actualDistanceMeters,
            2,
          )}
        />
        <DetailItem
          label="Promotion discount"
          value={formatMoney(ride.promoDiscount)}
        />
        <DetailItem
          label="Wallet contribution"
          value={formatMoney(ride.referralBalanceUsed)}
        />
        <DetailItem
          label="Wallet reservation"
          value={formatStatus(ride.walletReservationStatus)}
        />
        <DetailItem
          label="Additional fare"
          value={formatMoney(ride.pendingAdditionalFare)}
        />
        <ActualDropoffDetails
          latitude={ride.actualDropoffLatitude}
          longitude={ride.actualDropoffLongitude}
        />
      </DetailSection>
      <p className="text-xs text-muted-foreground">
        Historical quote-to-ride attribution is unavailable
        for unlinked observations. Original fare is a
        recorded ride value, not proof of the quote viewed
        by the rider.
      </p>
      {(ride.routeSnapshotUrl ||
        ride.cancelledRouteSnapshotUrl) && (
        <RouteSnapshotImage
          src={
            (ride.routeSnapshotUrl ||
              ride.cancelledRouteSnapshotUrl)!
          }
          className="max-h-64 w-full object-contain"
          openOnClick
        />
      )}
      <Link
        className="btn-secondary text-xs"
        to={`/rides-activity?scope=${ride.corporateUserId ? 'corporate' : 'normal'}&period=all&search=${encodeURIComponent(rideId)}`}
      >
        Open ride details and correction actions
      </Link>
      {hasAnyAdminTier(user, ['admin', 'super_admin']) &&
        canCorrectCashOvercharge(ride) && (
          <button
            className="btn-secondary text-xs"
            onClick={() => setCorrectingCash(true)}
          >
            Review cash overcharge correction
          </button>
        )}
      {correctingCash && (
        <RideCashCorrectionDialog
          ride={ride}
          onClose={() => setCorrectingCash(false)}
          onCorrected={() => {
            setCorrectingCash(false);
            void client.invalidateQueries({
              queryKey: adminQueryKeys.rideActivity.all,
            });
            void client.invalidateQueries({
              queryKey: ['criticality'],
            });
          }}
        />
      )}
      <RideAuditTimeline
        rideId={rideId}
        onAdminSelected={setAdminId}
      />
      {adminId && (
        <AdminUserDetailsDialog
          userId={adminId}
          onClose={() => setAdminId(undefined)}
        />
      )}
    </div>
  );
}

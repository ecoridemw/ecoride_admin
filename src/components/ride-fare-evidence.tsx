import type { ReactNode } from 'react';
import type { AdminLiveRide, RidePaymentStatus } from '../api';
import {
  formatDate,
  formatMoney,
  formatRideType,
  formatStatus,
} from '../utils/formatters';
import { DetailItem } from './detail-item';

export function getPaymentTypeLabel(
  ride: Pick<
    AdminLiveRide,
    | 'paymentType'
    | 'corporateUserId'
    | 'referralBalanceUsed'
    | 'actualFare'
    | 'fare'
  >,
): string {
  const type = ride.paymentType
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, '_');
  if (ride.corporateUserId || type === 'corporate') return 'Corporate';
  if (type === 'wallet') return 'Wallet';

  // This legacy field contains the total wallet contribution, including RideHub.
  const walletUsed = ride.referralBalanceUsed ?? 0;
  const usesWallet = Number.isFinite(walletUsed) && walletUsed > 0;
  // Actual fare is already net of wallet/promo funding; do not deduct it again.
  const payableFare = ride.actualFare ?? ride.fare;
  if (
    usesWallet &&
    payableFare != null &&
    Number.isFinite(payableFare) &&
    payableFare <= 0
  )
    return 'Wallet';
  if (type === 'mobile_money' || type === 'mobilemoney') return 'Mobile Money';
  if (type === 'cash') return usesWallet ? 'Cash + Wallet' : 'Cash';
  return formatRideType(ride.paymentType);
}

export function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
        {title}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {children}
      </div>
    </div>
  );
}

export function DetailSectionFive({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
        {title}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {children}
      </div>
    </div>
  );
}

export function DetailSectionThree({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
        {title}
      </p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {children}
      </div>
    </div>
  );
}

export function RideFareEvidence({
  ride,
  paidPayment,
}: {
  ride: AdminLiveRide;
  paidPayment?: RidePaymentStatus;
}) {
  const isMobileMoney = ride.paymentType.toLowerCase() === 'mobile_money';
  return (
    <DetailSection title="Payment and Fare">
      <DetailItem
        label="Payment Type"
        value={getPaymentTypeLabel(ride)}
      />
      <DetailItem
        label="Payment Status"
        value={formatStatus(ride.paymentStatus)}
      />
      {isMobileMoney && (
        <DetailItem
          label="Payment Time"
          value={formatDate(paidPayment?.completedAt)}
        />
      )}
      <DetailItem
        label="Payment ID"
        value={ride.paymentId ?? '—'}
        mono
      />
      <DetailItem
        label="Payment Method ID"
        value={ride.paymentMethodId ?? '—'}
        mono
      />
      <DetailItem
        label="Base Fare"
        value={formatMoney(ride.baseFare)}
      />
      <DetailItem
        label="Distance Fare"
        value={formatMoney(ride.distanceFare)}
      />
      <DetailItem
        label="Time Fare"
        value={formatMoney(ride.timeFare)}
      />
      <DetailItem
        label="Stops Surcharge"
        value={
          typeof ride.stopsSurcharge === 'number' &&
          Number.isFinite(ride.stopsSurcharge)
            ? formatMoney(ride.stopsSurcharge)
            : (ride.stops?.length ?? 0) > 0
              ? 'Not recorded'
              : '—'
        }
      />
      <DetailItem
        label="Original Fare"
        value={formatMoney(ride.originalFare ?? ride.actualFare)}
      />
      <DetailItem
        label="Service Fare"
        value={formatMoney(ride.serviceFare)}
      />
      <DetailItem
        label="Actual Fare"
        value={formatMoney(ride.actualFare)}
      />
      <DetailItem
        label="Waiting Fee"
        value={formatMoney(ride.waitingFee ?? null)}
      />
      {ride.waitingFeeForgivenAt && (
        <DetailItem
          label="Waiting Fee Forgiven"
          value={`${formatMoney(ride.waitingFeeForgivenAmount ?? null)} · ${formatDate(ride.waitingFeeForgivenAt)}`}
        />
      )}
      <DetailItem
        label={isMobileMoney ? 'Paid Amount' : 'Fare Collected'}
        value={
          isMobileMoney
            ? paidPayment
              ? formatMoney(paidPayment.amount, paidPayment.currency)
              : '—'
            : formatMoney(ride.fareCollected)
        }
      />
      <DetailItem
        label="Driver Earnings"
        value={formatMoney(ride.driverEarnings)}
      />
      <DetailItem
        label="Cash Collected"
        value={formatMoney(ride.actualCashCollected)}
      />
      <DetailItem
        label="Change Given"
        value={formatMoney(ride.changeGiven)}
      />
      <DetailItem
        label="Credited To Rider"
        value={formatMoney(ride.creditedToRider)}
      />
    </DetailSection>
  );
}

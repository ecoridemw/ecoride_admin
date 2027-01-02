import type { RegistrationFeeSettlementMode } from '../types';
import { formatMK } from './formatters';

type RegistrationFee = {
  registrationFeeStatus?: 'paid' | 'unpaid';
  registrationFeeSettlementMode?: RegistrationFeeSettlementMode | null;
};

/** A paid fee goes back after a rejection, unless the driver still owes it in the ledger. */
export const hasRefundableFee = (driver: RegistrationFee) =>
  driver.registrationFeeStatus === 'paid' &&
  driver.registrationFeeSettlementMode !== 'ledger_deferred';

/** A selected driver that we have not loaded counts as refundable: one look too many is safe. */
export const needsRefundAfterRejection = (
  selectedIds: Iterable<string>,
  loaded: (RegistrationFee & { id: string })[],
) => {
  const byId = new Map(loaded.map((driver) => [driver.id, driver]));
  return [...selectedIds].some((id) => {
    const driver = byId.get(id);
    return !driver || hasRefundableFee(driver);
  });
};

/** The rejection itself sends no money. Without a known amount we name none. */
export const refundAfterRejection = (amount?: number | null) =>
  `Afterwards, open the Criticality Centre: if the fee${amount ? ` of ${formatMK(amount)}` : ''} has not gone back yet, refund it there. The corrected registration requires a new immediate payment.`;

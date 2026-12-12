import type { DriverFinancialPositionCandidate } from '../types';

export interface MaturityReleaseRequest {
  amountMwk: number;
  reason: string;
  requestId: string;
}

/** Keep the submitted payload unchanged when a response may have been lost. */
export function maturityReleaseRequest(
  previous: MaturityReleaseRequest | null,
  amountMwk: number,
  reason: string,
  createId: () => string,
): MaturityReleaseRequest {
  return (
    previous ?? { amountMwk, reason: reason.trim(), requestId: createId() }
  );
}

export function canOfferMaturityRelease(
  canManage: boolean,
  driver: DriverFinancialPositionCandidate,
): boolean {
  return (
    canManage &&
    driver.position === 'owed' &&
    (driver.immatureBalance ?? 0) > 0 &&
    driver.currentNetBalance > driver.pendingReservedAmount
  );
}

export function canConfirmMaturityRelease(
  request: MaturityReleaseRequest | null,
  reason: string,
  eligibility: number | undefined,
  previewUnavailable: boolean,
): boolean {
  const reasonLength = Array.from(reason.trim()).length;
  return (
    reasonLength >= 3 &&
    reasonLength <= 500 &&
    (request !== null ||
      (!previewUnavailable && eligibility !== undefined && eligibility > 0))
  );
}

/** Keep an uncertain submission available for replay with its original identity. */
export function maturityReleaseCloseBlocked(
  request: MaturityReleaseRequest | null,
  pending: boolean,
  stale: boolean,
): boolean {
  return pending || (request !== null && !stale);
}

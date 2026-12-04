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
  return (
    reason.trim().length >= 3 &&
    reason.trim().length <= 500 &&
    (request !== null ||
      (!previewUnavailable && eligibility !== undefined && eligibility > 0))
  );
}

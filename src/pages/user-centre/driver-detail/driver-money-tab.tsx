import { useState } from 'react';
import {
  BorderedPageSection,
  InlineNotice,
  PageHeader,
  StatusPill,
  TargetedDisbursementDialog,
} from '../../../components';
import { toTitleCase } from '../../../components/data-page-primitives';
import { DetailItem } from '../../../components/detail-item';
import { PayoutAccountNumber } from '../../../components/payout-account-number';
import type { Driver } from '../../../types';
import { formatDate, formatMKDecimal } from '../../../utils/formatters';
import { targetedDriverDisbursementCandidate } from '../../../utils/targeted-driver-disbursement';
import {
  dateOnly,
  inFuture,
  restrictionBlocksPayouts,
  type DriverRights,
  type DriverTab,
} from './driver-detail-model';
import { useDriverAppSettings } from './driver-detail-queries';
import { SectionTitle } from './driver-detail-ui';

export function DriverMoneyTab({
  driver,
  rights,
  onOpenTab,
}: {
  driver: Driver;
  rights: DriverRights;
  onOpenTab: (tab: DriverTab) => void;
}) {
  const [showDisbursement, setShowDisbursement] = useState(false);
  const settings = useDriverAppSettings(driver.id);
  const manualPayouts = settings.data?.devices.find((item) => item.isCurrent)
    ?.preferences?.manualPayouts;

  return (
    <>
      <PageHeader
        title="Money"
        subtitle="What we owe the driver or the driver owes us, and what is needed for a payout."
        right={
          rights.disburse ? (
            <button
              type="button"
              className="btn-green"
              onClick={() => setShowDisbursement(true)}
            >
              Trigger Disbursement
            </button>
          ) : undefined
        }
      />
      {restrictionBlocksPayouts(driver) ? (
        <InlineNotice
          tone="warning"
          icon
          action={{
            label: 'View access controls',
            onClick: () => onOpenTab('access'),
          }}
        >
          An access restriction blocks payouts to this driver.
        </InlineNotice>
      ) : null}
      <BorderedPageSection padding="y">
        <SectionTitle>Balance</SectionTitle>
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
          <DetailItem
            label="Current Net Position"
            value={
              <span className="inline-flex flex-wrap items-center gap-1">
                {formatMKDecimal(Math.abs(driver.currentNetBalance ?? 0))}
                <StatusPill
                  status={driver.financialPositionStatus ?? 'settled'}
                />
              </span>
            }
          />
          <DetailItem
            label="Mature Available"
            value={formatMKDecimal(driver.matureAvailableBalance ?? 0)}
          />
          <DetailItem
            label="Pending Payout"
            value={formatMKDecimal(driver.pendingDisbursementAmount ?? 0)}
          />
          <DetailItem
            label="Lifetime Disbursed"
            value={formatMKDecimal(driver.lifetimeDisbursedAmount ?? 0)}
          />
          <DetailItem
            label="Last payout"
            value={
              driver.lastSuccessfulDisbursementAt
                ? formatDate(driver.lastSuccessfulDisbursementAt)
                : 'None yet'
            }
          />
        </div>
      </BorderedPageSection>
      <BorderedPageSection padding="y">
        <SectionTitle>Payouts</SectionTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <DetailItem
            label="Default Payout Method"
            value={
              driver.defaultPayoutMethodMasked ? (
                <>
                  {toTitleCase(
                    (driver.defaultPayoutMethodType ?? '').replace(/_/g, ' '),
                  )}{' '}
                  <PayoutAccountNumber
                    target={{ kind: 'driver', id: driver.id }}
                    masked={driver.defaultPayoutMethodMasked}
                    methodType={driver.defaultPayoutMethodType}
                  />
                </>
              ) : (
                'Method required'
              )
            }
          />
          <DetailItem
            label="Payout hold"
            value={
              inFuture(driver.disbursementHoldUntil)
                ? `Until ${dateOnly(driver.disbursementHoldUntil)}: ${driver.disbursementHoldReason || 'no reason saved'}`
                : 'No hold'
            }
          />
          <DetailItem
            label="Manual Payouts"
            value={
              settings.isError && !settings.data
                ? 'Unavailable'
                : settings.isPending
                  ? 'Loading…'
                  : manualPayouts == null
                    ? 'Not reported'
                    : 'Feature not enabled'
            }
          />
        </div>
      </BorderedPageSection>
      {showDisbursement ? (
        <TargetedDisbursementDialog
          drivers={[
            targetedDriverDisbursementCandidate(
              driver,
              !driver.defaultPayoutMethodMasked,
            ),
          ]}
          onClose={() => setShowDisbursement(false)}
        />
      ) : null}
    </>
  );
}

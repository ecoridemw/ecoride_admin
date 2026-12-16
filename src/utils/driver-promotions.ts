import type {
  DriverPromotionCampaign,
  DriverPromotionKind,
  DriverPromotionStatus,
} from '../api';
import type { AdminPeriodBounds } from './admin-periods';
import { addDays, dateInBusinessTimezone } from './corporate-reporting';

export const driverPromotionKinds: Record<DriverPromotionKind, string> = {
  shortRidesChampion: 'Short Rides Champion',
  mostRides: 'Most rides',
};

export const driverPromotionStatuses: Record<DriverPromotionStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  active: 'Active',
  ended: 'Ended',
  paused: 'Paused',
};

export function driverPromotionIcon(
  campaign: Pick<DriverPromotionCampaign, 'icon' | 'kind'>,
): string {
  if (campaign.icon === 'trophy' || campaign.icon === '🏆') return '🏆';
  if (campaign.icon === 'route' || campaign.icon === '🚕') return '🚕';
  return campaign.kind === 'shortRidesChampion' ? '🏆' : '🚕';
}

export function driverPromotionListState(
  bounds: AdminPeriodBounds,
  queryStatus: 'pending' | 'error' | 'success',
): 'invalidPeriod' | 'pending' | 'error' | 'success' {
  return bounds.error ? 'invalidPeriod' : queryStatus;
}

export function driverPromotionDateLabel(value: string | null): string {
  return value ? value.split('-').reverse().join('-') : '—';
}

export interface DriverPromotionFilters {
  search: string;
  status: string;
  from: string;
  through: string;
}

export function filterDriverPromotions(
  campaigns: DriverPromotionCampaign[],
  { search, status, from, through }: DriverPromotionFilters,
): DriverPromotionCampaign[] {
  const term = search.trim().toLowerCase();
  return campaigns.filter((campaign) => {
    if (status !== 'all' && campaign.status !== status) return false;
    const start = campaign.startsOn;
    if (from && (!start || start < from)) return false;
    if (through && (!start || start > through)) return false;
    return (
      !term ||
      [campaign.campaignId, campaign.title, campaign.description].some(
        (value) => value.toLowerCase().includes(term),
      )
    );
  });
}

export function driverPromotionSettlementDates({
  fromUtc,
  toUtc,
}: AdminPeriodBounds) {
  return {
    settledFrom: fromUtc
      ? dateInBusinessTimezone(new Date(fromUtc))
      : undefined,
    settledThrough: toUtc
      ? addDays(dateInBusinessTimezone(new Date(toUtc)), -1)
      : undefined,
  };
}

export function driverPromotionMetrics(campaigns: DriverPromotionCampaign[]) {
  return campaigns.reduce(
    (metrics, campaign) => {
      metrics.active += Number(campaign.status === 'active');
      metrics.ended += Number(campaign.status === 'ended');
      metrics.scheduled += Number(campaign.status === 'scheduled');
      metrics.posted += campaign.periodPostedAwards;
      metrics.credited += campaign.periodCreditedAmount;
      metrics.budget += campaign.budgetAmount ?? 0;
      metrics.unspent += Math.max(
        0,
        (campaign.budgetAmount ?? 0) - campaign.creditedAmount,
      );
      return metrics;
    },
    {
      active: 0,
      ended: 0,
      scheduled: 0,
      posted: 0,
      credited: 0,
      budget: 0,
      unspent: 0,
    },
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { EcorideStarIcon } from '@/icons-barrel';
import {
  BorderedPageSection,
  InlineNotice,
  PageHeader,
  StatusPill,
} from '../../../components';
import { DetailItem } from '../../../components/detail-item';
import {
  DriverActivityDrawer,
  percentile,
  statusPill,
} from '../../../components/driver-activity-drawer';
import { DriverPerformanceCards } from '../../../components/driver-performance-cards';
import { DriverRideList } from '../../../components/driver-ride-list';
import type {
  Driver,
  DriverPerformanceMetric,
  DriverPerformancePeriod,
} from '../../../types';
import {
  formatDate,
  formatMK,
  formatMKDecimal,
  formatStatus,
} from '../../../utils/formatters';
import type { DriverRights } from './driver-detail-model';
import {
  useDriverAllTimePerformance,
  useDriverAppSettings,
  useDriverCurrentRides,
} from './driver-detail-queries';
import { FACT_GRID, SectionTitle } from './driver-detail-ui';

function RetryButton({ label, retry }: { label: string; retry: () => void }) {
  return (
    <button
      type="button"
      className="text-primary-600 underline max-sm:min-h-11"
      onClick={retry}
      aria-label={label}
    >
      Unavailable · Retry
    </button>
  );
}

function CurrentRide({ driver }: { driver: Driver }) {
  const query = useDriverCurrentRides(driver.id);
  const rides = query.data?.rides;
  return (
    <BorderedPageSection padding="y">
      <SectionTitle>Current ride</SectionTitle>
      {query.isError ? (
        <InlineNotice
          tone="error"
          action={{ label: 'Retry', onClick: () => void query.refetch() }}
        >
          We could not check whether the driver has a ride.
        </InlineNotice>
      ) : !rides ? (
        <p
          role="status"
          className="text-xs text-muted-foreground"
        >
          Loading…
        </p>
      ) : !rides.length ? (
        <p className="text-xs text-muted-foreground">
          No accepted or running ride.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {rides.map((ride) => (
            <li
              key={ride.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2 first:pt-0 last:pb-0"
            >
              <div className="min-w-0 space-y-1 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-medium text-foreground">
                    {formatStatus(ride.rideType)}
                  </span>
                  <StatusPill status={ride.status} />
                  {ride.scheduledAt ? (
                    <span className="text-muted-foreground">
                      Scheduled for {formatDate(ride.scheduledAt)}
                    </span>
                  ) : ride.acceptedAt ? (
                    <span className="text-muted-foreground">
                      Accepted {formatDate(ride.acceptedAt)}
                    </span>
                  ) : null}
                </div>
                <p className="[overflow-wrap:anywhere] text-foreground">
                  {ride.pickupLabel} to {ride.destinationLabel}
                </p>
              </div>
              <Link
                to={`/rides-activity?scope=${ride.corporateUserId ? 'corporate' : 'normal'}&period=all&search=${encodeURIComponent(ride.id)}`}
                className="btn-secondary"
              >
                Open ride
              </Link>
            </li>
          ))}
        </ul>
      )}
    </BorderedPageSection>
  );
}

export function DriverStatsTab({
  driver,
  rights,
}: {
  driver: Driver;
  rights: DriverRights;
}) {
  const [activityView, setActivityView] = useState<{
    metric: DriverPerformanceMetric;
    period: DriverPerformancePeriod;
  } | null>(null);
  const allTime = useDriverAllTimePerformance(driver.id);
  const settings = useDriverAppSettings(driver.id);
  const ranks = allTime.data?.ranks;
  const dailyGoal = settings.data?.account.dailyGoalMwk;
  const trackingPath = `/drivers/${encodeURIComponent(driver.id)}/live-tracking`;

  return (
    <>
      <PageHeader
        title="Stats & activity"
        subtitle="How the driver performs, the ride they are on, and their recent rides."
        right={
          rights.manage ? (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`${trackingPath}?replay=5`}
                className="btn-secondary"
              >
                Replay last rides
              </Link>
              <Link
                to={trackingPath}
                className="btn-secondary"
              >
                View Live Map
              </Link>
            </div>
          ) : undefined
        }
      />
      <DriverPerformanceCards
        driverId={driver.id}
        onMetricClick={(metric, period) => setActivityView({ metric, period })}
      />
      <BorderedPageSection padding="y">
        <SectionTitle>All time</SectionTitle>
        <div className={FACT_GRID}>
          <DetailItem
            label="Rank among drivers"
            value={
              allTime.isError ? (
                <RetryButton
                  label="Retry loading the rank"
                  retry={() => void allTime.refetch()}
                />
              ) : allTime.isPending ? (
                'Loading…'
              ) : ranks?.overallPercentile != null ? (
                <span className={statusPill(ranks.overallPercentile)}>
                  {percentile({
                    percentile: ranks.overallPercentile,
                    cohortSize: ranks.cohortSize,
                  })}
                </span>
              ) : (
                'Not enough data'
              )
            }
          />
          <DetailItem
            label="Rating"
            value={
              <span className="inline-flex items-center gap-1">
                <EcorideStarIcon
                  className="text-yellow-400"
                  sx={{ fontSize: 16 }}
                  aria-hidden="true"
                />
                {driver.rating.toFixed(2)}
              </span>
            }
          />
          <DetailItem
            label="Total Completed Trips"
            value={driver.totalTrips.toLocaleString('en-US')}
          />
          <DetailItem
            label="Total Cancelled Trips"
            value={
              allTime.isError ? (
                <RetryButton
                  label="Retry loading total cancelled trips"
                  retry={() => void allTime.refetch()}
                />
              ) : allTime.data ? (
                allTime.data.relevantCancelledTrips.toLocaleString('en-US')
              ) : (
                'Loading…'
              )
            }
          />
          <DetailItem
            label="Total Earnings"
            value={formatMKDecimal(driver.totalEarnings)}
          />
          <DetailItem
            label="Kilometres Driven"
            value={`${(driver.totalKilometres ?? 0).toFixed(1)} km`}
          />
          <DetailItem
            label="Hours Driven"
            value={`${(driver.totalHours ?? 0).toFixed(1)} hrs`}
          />
          <DetailItem
            label="Daily Goal"
            value={
              settings.isError && !settings.data ? (
                <RetryButton
                  label="Retry loading the daily goal"
                  retry={() => void settings.refetch()}
                />
              ) : settings.isPending ? (
                'Loading…'
              ) : dailyGoal != null ? (
                formatMK(dailyGoal)
              ) : (
                'No goal set'
              )
            }
          />
        </div>
      </BorderedPageSection>
      <CurrentRide driver={driver} />
      <BorderedPageSection padding="y">
        <DriverRideList
          driverId={driver.id}
          metric="activity"
          period="all"
          title="Recent rides"
          canOpenRide
        />
      </BorderedPageSection>
      {activityView ? (
        <DriverActivityDrawer
          key={`${activityView.metric}-${activityView.period}`}
          driverId={driver.id}
          driverName={driver.fullName}
          profilePictureUrl={driver.profilePictureUrl}
          metric={activityView.metric}
          period={activityView.period}
          onClose={() => setActivityView(null)}
        />
      ) : null}
    </>
  );
}

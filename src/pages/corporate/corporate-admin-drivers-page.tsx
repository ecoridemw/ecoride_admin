import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import StarRateRoundedIcon from '@mui/icons-material/StarRateRounded';
import {
  getCorporateAdminDashboard,
  getCorporateAllocatedDrivers,
} from '../../api';
import {
  DataCard,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { formatDate } from '../../utils/formatters';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';

export default function CorporateAdminDriversPage() {
  const [searchParams] = useSearchParams();
  const selectedDriverId = searchParams.get('driverId');
  const dashboard = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.profile,
    queryFn: getCorporateAdminDashboard,
    staleTime: adminPollingTiers.slow,
  });
  const drivers = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.allocatedDrivers,
    queryFn: getCorporateAllocatedDrivers,
    staleTime: adminPollingTiers.standard,
    refetchInterval: 30_000,
  });
  const pool = selectedDriverId
    ? (drivers.data ?? []).filter(
        (driver) => driver.driverId === selectedDriverId,
      )
    : (drivers.data ?? []);

  if (drivers.error)
    return (
      <div
        className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:text-xs"
        role="alert"
      >
        Unable to load allocated drivers. Check your company access and try
        again.
      </div>
    );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Our Drivers"
        subtitle={`Drivers assigned by Ecoride to ${dashboard.data?.companyName ?? 'your company'}. Eligible company drivers are offered corporate requests before the wider enrolled corporate pool.`}
      />
      {selectedDriverId ? (
        <Link
          to="/company-drivers"
          className="admin-touch-target inline-flex items-center text-sm text-blue-600 underline dark:text-blue-400 max-sm:text-xs"
        >
          Show all drivers
        </Link>
      ) : null}
      <MetricsGrid>
        <MetricCard
          icon={<BadgeOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Assigned drivers"
          value={(drivers.data ?? []).length.toLocaleString()}
          note={
            <span className="max-sm:hidden">company-first dispatch tier</span>
          }
        />
        <MetricCard
          icon={<BadgeOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Available now"
          value={(drivers.data ?? [])
            .filter((driver) => driver.isOnline)
            .length.toLocaleString()}
          note={
            <span className="max-sm:hidden">
              online within the company-first tier
            </span>
          }
        />
      </MetricsGrid>
      <DataCard>
        {drivers.isLoading ? (
          <p className="p-8 text-center text-sm text-muted-foreground max-sm:px-0 max-sm:text-xs">
            Loading allocated drivers...
          </p>
        ) : pool.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center max-sm:!rounded-none max-sm:border-0 max-sm:px-0">
            <p className="text-sm font-medium text-foreground max-sm:text-xs">
              No drivers allocated
            </p>
            <p className="mt-0 text-xs text-foreground">
              Contact Ecoride operations before requesting company rides.
            </p>
          </div>
        ) : (
          <ResponsiveDataSurface
            className="border-0 bg-transparent shadow-none"
            mobile={pool.map((driver) => (
              <div
                key={driver.driverId}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      className="admin-touch-target inline-flex items-center break-words text-xs font-medium text-blue-600 underline dark:text-blue-400"
                      to={`/company-drivers?driverId=${encodeURIComponent(driver.driverId)}`}
                    >
                      {driver.fullName}
                    </Link>
                    <p className="inline-flex items-center gap-1 text-xs text-amber-600">
                      {Number(driver.rating).toFixed(1)}
                      <StarRateRoundedIcon sx={{ fontSize: 16 }} />
                      <span className="text-muted-foreground">
                        · {driver.totalTrips.toLocaleString()} trips
                      </span>
                    </p>
                  </div>
                  <StatusPill status={driver.isOnline ? 'online' : 'offline'}>
                    {driver.availability}
                  </StatusPill>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Partner priority</p>
                    <StatusPill status={driver.priorityStatus}>
                      {driver.priorityStatus}
                    </StatusPill>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Compliance</p>
                    <StatusPill status={driver.complianceStatus}>
                      {driver.complianceStatus}
                    </StatusPill>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Licence expiry</p>
                    <p className="admin-mobile-stat-value font-mono">
                      {formatDate(driver.licenseExpiry)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Allocation notes</p>
                    <p className="admin-mobile-stat-value break-words">
                      {driver.notes || '—'}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            desktop={
              <TableSurface id="table-corporate-preferred-drivers">
                <StandardTable className="w-full min-w-[860px] text-sm">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell>Driver</StandardHeadCell>
                      <StandardHeadCell className="text-center">
                        Rating
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Lifetime trips
                      </StandardHeadCell>
                      <StandardHeadCell>Availability</StandardHeadCell>
                      <StandardHeadCell>Partner priority</StandardHeadCell>
                      <StandardHeadCell>Compliance</StandardHeadCell>
                      <StandardHeadCell>Licence expiry</StandardHeadCell>
                      <StandardHeadCell>Allocation notes</StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {pool.map((driver) => (
                      <tr
                        key={driver.driverId}
                        className="hover:bg-muted/40"
                      >
                        <td className="px-4 py-2 font-medium">
                          <Link
                            className="text-blue-600 underline dark:text-blue-400"
                            to={`/company-drivers?driverId=${encodeURIComponent(driver.driverId)}`}
                          >
                            {driver.fullName}
                          </Link>
                        </td>
                        <td className="px-4 py-2 text-center">
                          <span className="inline-flex items-center gap-1 text-amber-600">
                            {Number(driver.rating).toFixed(1)}
                            <StarRateRoundedIcon sx={{ fontSize: 16 }} />
                          </span>
                        </td>
                        <td className="px-4 py-2 text-right">
                          {driver.totalTrips.toLocaleString()}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill
                            status={driver.isOnline ? 'online' : 'offline'}
                          >
                            {driver.availability}
                          </StatusPill>
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill status={driver.priorityStatus}>
                            {driver.priorityStatus}
                          </StatusPill>
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill status={driver.complianceStatus}>
                            {driver.complianceStatus}
                          </StatusPill>
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={driver.licenseExpiry ?? ''}
                          className="px-4 py-2 text-xs font-mono"
                        >
                          {formatDate(driver.licenseExpiry)}
                        </td>
                        <td className="px-4 py-2 text-xs text-muted-foreground">
                          {driver.notes || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}
      </DataCard>
    </div>
  );
}

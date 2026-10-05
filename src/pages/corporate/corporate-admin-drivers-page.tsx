import { useQuery } from '@tanstack/react-query';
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
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { formatDate } from '../../utils/formatters';
import {
  adminPollingTiers,
  adminQueryKeys,
} from '../../utils/admin-query';

export default function CorporateAdminDriversPage() {
  const dashboard = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.profile,
    queryFn: getCorporateAdminDashboard,
    staleTime: adminPollingTiers.slow,
  });
  const drivers = useQuery({
    queryKey:
      adminQueryKeys.corporateAdmin.allocatedDrivers,
    queryFn: getCorporateAllocatedDrivers,
    staleTime: adminPollingTiers.standard,
    refetchInterval: 30_000,
  });
  const pool = drivers.data ?? [];

  if (drivers.error)
    return (
      <div className="rounded-md border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        Unable to load allocated drivers. Check your company
        access and try again.
      </div>
    );

  return (
    <div className="space-y-4">
      <PageHeader
        title="Our Drivers"
        subtitle={`Drivers assigned by Ecoride to ${dashboard.data?.companyName ?? 'your company'}. Eligible company drivers are offered corporate requests before the wider enrolled corporate pool.`}
      />
      <MetricsGrid>
        <MetricCard
          icon={<BadgeOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Assigned drivers"
          value={pool.length.toLocaleString()}
          note="company-first dispatch tier"
        />
        <MetricCard
          icon={<BadgeOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Available now"
          value={pool
            .filter((driver) => driver.isOnline)
            .length.toLocaleString()}
          note="online within the company-first tier"
        />
      </MetricsGrid>
      <DataCard>
        {drivers.isLoading ? (
          <p className="p-8 text-center text-sm text-muted-foreground">
            Loading allocated drivers...
          </p>
        ) : pool.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center">
            <p className="text-sm font-medium text-foreground">
              No drivers allocated
            </p>
            <p className="mt-0 text-xs text-foreground">
              Contact Ecoride operations before requesting
              company rides.
            </p>
          </div>
        ) : (
          <TableSurface id="table-corporate-preferred-drivers">
            <StandardTable className="w-full min-w-[860px] text-sm">
              <StandardTableHead>
                <tr>
                  <StandardHeadCell>
                    Driver
                  </StandardHeadCell>
                  <StandardHeadCell className="text-center">
                    Rating
                  </StandardHeadCell>
                  <StandardHeadCell className="text-right">
                    Lifetime trips
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Availability
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Partner priority
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Compliance
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Licence expiry
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Allocation notes
                  </StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {pool.map((driver) => (
                  <tr
                    key={driver.driverId}
                    className="hover:bg-muted/40"
                  >
                    <td className="px-4 py-2 font-semibold">
                      {driver.fullName}
                    </td>
                    <td className="px-4 py-2 text-center">
                      <span className="inline-flex items-center gap-1 text-amber-600">
                        {Number(driver.rating).toFixed(1)}
                        <StarRateRoundedIcon
                          sx={{ fontSize: 16 }}
                        />
                      </span>
                    </td>
                    <td className="px-4 py-2 text-right">
                      {driver.totalTrips.toLocaleString()}
                    </td>
                    <td className="px-4 py-2">
                      <StatusPill
                        status={
                          driver.isOnline
                            ? 'online'
                            : 'offline'
                        }
                      >
                        {driver.availability}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-2">
                      <StatusPill
                        status={driver.priorityStatus}
                      >
                        {driver.priorityStatus}
                      </StatusPill>
                    </td>
                    <td className="px-4 py-2">
                      <StatusPill
                        status={driver.complianceStatus}
                      >
                        {driver.complianceStatus}
                      </StatusPill>
                    </td>
                    <td
                      data-sort-type="date"
                      data-sort-value={
                        driver.licenseExpiry ?? ''
                      }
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
        )}
      </DataCard>
    </div>
  );
}

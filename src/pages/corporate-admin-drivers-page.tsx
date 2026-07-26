import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import StarRateRoundedIcon from '@mui/icons-material/StarRateRounded';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import { getCorporateAdminDrivers, getCorporateAdminDashboard, getCorporatePreferredDrivers, updateCorporatePreferredDriver } from '../api';
import {
  DataCard,
  DataPagination,
  MetricCard,
  MetricsGrid,
  PageHeader,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../components';
import { formatDate } from '../utils/formatters';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';

export default function CorporateAdminDriversPage() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  // Fetch company dashboard stats
  const { data: dashboard } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.profile,
    queryFn: getCorporateAdminDashboard,
    staleTime: adminPollingTiers.slow,
  });

  // Fetch drivers list
  const { data: driversData, isLoading, error } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.drivers({ page, pageSize }),
    queryFn: () => getCorporateAdminDrivers(page, pageSize),
    staleTime: adminPollingTiers.standard,
  });
  const { data: pool = [] } = useQuery({
    queryKey: ['corporate', 'preferred-drivers'],
    queryFn: getCorporatePreferredDrivers,
    staleTime: adminPollingTiers.standard,
    refetchInterval: 30_000,
  });
  const poolMutation = useMutation({
    mutationFn: ({ driverId, approved }: { driverId: string; approved: boolean }) =>
      updateCorporatePreferredDriver(driverId, { status: approved ? 'approved' : 'suspended' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['corporate', 'preferred-drivers'] }),
  });

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 p-4">
        <p className="text-red-600">Failed to load drivers list. Please check your permissions.</p>
      </div>
    );
  }

  const drivers = driversData?.drivers ?? [];
  const total = driversData?.total ?? 0;
  const totalPages = driversData?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Preferred driver pool"
        subtitle={`Control priority matching, live availability, and compliance for ${dashboard?.companyName || 'your organization'}. Fallback remains available when the pool is busy.`}
      />

      {/* Metrics */}
      <MetricsGrid>
        <MetricCard
          icon={<BadgeOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Total Drivers"
          value={total.toLocaleString()}
          note="drivers with completed company trips"
        />
        <MetricCard icon={<BadgeOutlinedIcon sx={{ fontSize: 16 }} />} label="Preferred pool" value={pool.filter((x) => x.isPreferred).length.toLocaleString()} note={`${pool.filter((x) => x.isOnline).length} currently available`} />
      </MetricsGrid>

      {/* Drivers Data Card */}
      <DataCard>
        {isLoading ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading drivers...</div>
        ) : drivers.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center">
            <p className="text-sm font-medium text-foreground">No drivers yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Drivers who complete rides for your company will be listed here.</p>
          </div>
        ) : (
          <TableSurface>
            <StandardTable>
              <StandardTableHead>
                <tr className="border-b border-border">
                  <StandardHeadCell>Driver Name</StandardHeadCell>
                  <StandardHeadCell className="text-center">Rating</StandardHeadCell>
                  <StandardHeadCell className="text-right">Completed</StandardHeadCell>
                  <StandardHeadCell className="text-right">Completion</StandardHeadCell>
                  <StandardHeadCell>Last company trip</StandardHeadCell>
                  <StandardHeadCell>Vehicle Details</StandardHeadCell>
                  <StandardHeadCell>License Plate</StandardHeadCell>
                  <StandardHeadCell>Availability</StandardHeadCell>
                  <StandardHeadCell className="text-right">Priority pool</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                {drivers.map((driver) => {
                  const live = pool.find((item) => item.driverId === driver.driverId);
                  return (
                  <tr key={driver.driverId} className="hover:bg-muted/40 transition-colors">
                    <td className="px-4 py-2 text-sm">
                      <div className="font-semibold text-gray-900 dark:text-white">
                        {driver.fullName}
                      </div>
                    </td>
                    <td className="px-4 py-2 text-sm text-center">
                      <div className="inline-flex items-center gap-1 font-medium text-amber-600 dark:text-amber-500">
                        <span>{Number(driver.rating).toFixed(1)}</span>
                        <StarRateRoundedIcon sx={{ fontSize: 16 }} />
                      </div>
                    </td>
                    <td className="px-4 py-2 text-sm text-right font-bold text-gray-900 dark:text-white">
                      {driver.completedTripsForCompany.toLocaleString()}
                    </td>
                    <td className="px-4 py-2 text-sm text-right font-medium text-gray-900 dark:text-white">{driver.completionRate.toFixed(1)}%</td>
                    <td className="px-4 py-2 text-xs font-mono text-muted-foreground">{formatDate(driver.lastCorporateTripAt)}</td>
                    <td className="px-4 py-2 text-sm text-gray-900 dark:text-white">
                      {driver.vehicleMake && driver.vehicleModel
                        ? `${driver.vehicleMake} ${driver.vehicleModel}`
                        : '—'}
                    </td>
                    <td className="px-4 py-2 text-sm text-gray-500 font-mono">
                      {driver.vehicleLicensePlate || '—'}
                    </td>
                    <td className="px-4 py-2 text-sm"><span className={`inline-flex rounded-full px-2 py-1 text-xs font-semibold ${live?.isOnline ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>{live?.isOnline ? 'Online' : 'Offline'}</span></td>
                    <td className="px-4 py-2 text-right"><button type="button" className={live?.isPreferred ? 'btn-secondary' : 'btn-primary'} disabled={poolMutation.isPending} onClick={() => poolMutation.mutate({ driverId: driver.driverId, approved: !live?.isPreferred })}>{live?.isPreferred ? 'Remove' : 'Approve'}</button></td>
                  </tr>
                  );
                })}
              </tbody>
            </StandardTable>
          </TableSurface>
        )}

        <DataPagination
          page={page}
          totalPages={totalPages}
          canPrev={page > 1}
          canNext={page < totalPages}
          onPrev={() => setPage((p) => Math.max(1, p - 1))}
          onNext={() => setPage((p) => Math.min(totalPages, p + 1))}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          pageSizeOptions={[10, 20, 50]}
          totalCount={total}
        />
      </DataCard>
    </div>
  );
}

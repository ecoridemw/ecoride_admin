import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import StarRateRoundedIcon from '@mui/icons-material/StarRateRounded';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import { getCorporateAdminDrivers, getCorporateAdminDashboard } from '../api';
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
        title="Our Drivers"
        subtitle={`Verified drivers who have completed rides for ${dashboard?.companyName || 'your organization'}.`}
      />

      {/* Metrics */}
      <MetricsGrid>
        <MetricCard
          icon={<BadgeOutlinedIcon sx={{ fontSize: 16 }} />}
          label="Total Drivers"
          value={total.toLocaleString()}
          note="drivers with completed company trips"
        />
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
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                {drivers.map((driver) => (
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
                    <td className="px-4 py-2 text-sm text-gray-500">{formatDate(driver.lastCorporateTripAt, { mode: 'date' })}</td>
                    <td className="px-4 py-2 text-sm text-gray-900 dark:text-white">
                      {driver.vehicleMake && driver.vehicleModel
                        ? `${driver.vehicleMake} ${driver.vehicleModel}`
                        : '—'}
                    </td>
                    <td className="px-4 py-2 text-sm text-gray-500 font-mono">
                      {driver.vehicleLicensePlate || '—'}
                    </td>
                  </tr>
                ))}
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

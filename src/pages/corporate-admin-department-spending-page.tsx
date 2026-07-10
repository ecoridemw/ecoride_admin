import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import PaidOutlinedIcon from '@mui/icons-material/PaidOutlined';
import RouteOutlinedIcon from '@mui/icons-material/RouteOutlined';
import {
  getCorporateAdminDepartmentSpending,
  getCorporateAdminEmployees,
} from '../api';
import {
  DataCard,
  DataCardHeader,
  DataPagination,
  MetricCard,
  PageHeader,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  ContactCell,
  ScrollableTabNav,
  type ScrollableTabNavItem,
} from '../components';
import { formatMK } from '../utils/formatters';
import { EcorideSearchIcon } from '@/icons-barrel';

export default function CorporateAdminDepartmentSpendingPage() {
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Fetch department spending breakdown
  const { data: deptSpending } = useQuery({
    queryKey: ['corporateAdminDeptSpending'],
    queryFn: getCorporateAdminDepartmentSpending,
    refetchInterval: 60000,
  });

  // Fetch ALL corporate employees once (large page size) to filter locally
  const { data: employeesData, isLoading: isLoadingEmployees } = useQuery({
    queryKey: ['corporateAdminEmployeesAll'],
    queryFn: () => getCorporateAdminEmployees({ page: 1, pageSize: 1000 }),
    refetchInterval: 30000,
  });


  // Calculate department employee counts dynamically
  const departmentCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    if (employeesData) {
      for (const emp of employeesData.users) {
        if (emp.department) {
          counts[emp.department] = (counts[emp.department] || 0) + 1;
        }
      }
    }
    return counts;
  }, [employeesData]);

  // Build tabs dynamically
  const tabs = useMemo<ScrollableTabNavItem[]>(() => {
    const list: ScrollableTabNavItem[] = [
      { value: 'all', label: 'All Departments', count: employeesData?.users.length ?? 0 }
    ];

    if (deptSpending) {
      for (const dept of deptSpending.departments) {
        list.push({
          value: dept.department,
          label: dept.department,
          count: departmentCounts[dept.department] ?? 0
        });
      }
    } else {
      // Fallback
      for (const [deptName, count] of Object.entries(departmentCounts)) {
        list.push({
          value: deptName,
          label: deptName,
          count
        });
      }
    }
    return list;
  }, [deptSpending, employeesData, departmentCounts]);

  // Perform local reactive filtering
  const displayedEmployees = useMemo(() => {
    if (!employeesData) return [];
    let list = [...employeesData.users];

    // Filter by selected department
    if (selectedDept !== 'all') {
      list = list.filter(e => e.department === selectedDept);
    }

    // Filter by search input
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      list = list.filter(e =>
        (e.firstName || '').toLowerCase().includes(term) ||
        (e.lastName || '').toLowerCase().includes(term) ||
        (e.employeeId || '').toLowerCase().includes(term) ||
        (e.email || '').toLowerCase().includes(term) ||
        (e.phone || '').includes(term)
      );
    }

    // Sort by totalSpend descending
    list.sort((a, b) => b.totalSpend - a.totalSpend);

    return list;
  }, [employeesData, selectedDept, searchTerm]);

  // Paginate local list
  const totalEmployees = displayedEmployees.length;
  const totalPages = Math.max(1, Math.ceil(totalEmployees / pageSize));
  
  const pagedEmployees = useMemo(() => {
    const startIndex = (page - 1) * pageSize;
    return displayedEmployees.slice(startIndex, startIndex + pageSize);
  }, [displayedEmployees, page, pageSize]);

  // Calculate total company distance
  const totalDistanceKm = useMemo(() => {
    if (!deptSpending) return 0;
    return deptSpending.departments.reduce((sum, d) => sum + (d.totalDistanceKm ?? 0), 0);
  }, [deptSpending]);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Departmental Spending"
        subtitle="Analyze expenditures, ride metrics, and employee activity per department."
      />

      {/* Comparative Dashboard Layout */}
      {deptSpending && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Col 1: Comparative Spending breakdown */}
          <div className="admin-panel p-6 bg-white dark:bg-slate-900 border border-border rounded-lg shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-base font-bold text-gray-900 dark:text-white">Comparative Spending</h2>
              <span className="text-xs text-muted-foreground font-semibold uppercase tracking-wider">
                {deptSpending.departments.length} Department{deptSpending.departments.length !== 1 ? 's' : ''}
              </span>
            </div>

            <div className="space-y-4">
              {deptSpending.departments.map((dept) => {
                const pct = deptSpending.grandTotalSpend > 0
                  ? (dept.totalSpend / deptSpending.grandTotalSpend) * 100
                  : 0;
                return (
                  <div key={dept.department} className="space-y-1.5">
                    <div className="flex items-center justify-between text-sm">
                      <div>
                        <span className="font-semibold text-gray-800 dark:text-gray-200">{dept.department}</span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({dept.employeeCount} employee{dept.employeeCount !== 1 ? 's' : ''})
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-gray-900 dark:text-white">{formatMK(dept.totalSpend)}</span>
                        <span className="ml-1.5 text-xs text-muted-foreground">({pct.toFixed(1)}%)</span>
                      </div>
                    </div>
                    {/* Progress Bar with Gradient and Hover Effect */}
                    <div className="w-full bg-slate-100 dark:bg-slate-800 h-2.5 rounded-full overflow-hidden">
                      <div
                        className="bg-gradient-to-r from-teal-500 to-teal-400 h-full rounded-full transition-all duration-500 hover:opacity-85"
                        style={{ width: `${Math.min(pct, 100)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Total Footer */}
            <div className="mt-6 pt-4 border-t border-border flex items-center justify-between">
              <span className="text-sm font-semibold text-gray-700 dark:text-gray-300">Total Spend</span>
              <div className="text-right">
                <p className="text-lg font-bold text-gray-900 dark:text-white">{formatMK(deptSpending.grandTotalSpend)}</p>
                <p className="text-xs text-muted-foreground">{deptSpending.grandTotalRides} ride{deptSpending.grandTotalRides !== 1 ? 's' : ''}</p>
              </div>
            </div>
          </div>

          {/* Col 2: 2 rows of vertical stat cards */}
          <div className="flex flex-col gap-6">
            <MetricCard
              icon={<PaidOutlinedIcon sx={{ fontSize: 24 }} />}
              label="Total Company Spending"
              value={formatMK(deptSpending.grandTotalSpend)}
              note="all departments combined"
            />
            <MetricCard
              icon={<RouteOutlinedIcon sx={{ fontSize: 24 }} />}
              label="Total Distance Driven"
              value={`${totalDistanceKm.toFixed(1)} km`}
              note="essential per-kilometer logistics metric"
            />
          </div>
        </div>
      )}

      {/* Reactive ScrollableTabNav department selector */}
      <div className="border-b border-border">
        <ScrollableTabNav
          items={tabs}
          activeValue={selectedDept}
          onChange={(value) => {
            setSelectedDept(value);
            setPage(1);
          }}
        />
      </div>

      {/* Employees List Card */}
      <DataCard>
        <DataCardHeader>
          <div className="flex flex-wrap items-end gap-3 w-full">
            <div className="relative flex-1 min-w-[240px]">
              <label className="block text-xs font-medium text-gray-700 mb-1">Search Employee</label>
              <div className="relative">
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSearchInput(val);
                    setSearchTerm(val.trim());
                    setPage(1);
                  }}
                  placeholder="Search by name, email, phone or Employee ID..."
                  className="input-corporate rounded-full w-full h-9"
                  style={{ paddingLeft: '2.6rem' }}
                />
                <EcorideSearchIcon sx={{ fontSize: 16 }} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              </div>
            </div>
          </div>
        </DataCardHeader>

        {isLoadingEmployees ? (
          <div className="p-8 text-center text-sm text-muted-foreground">Loading employees...</div>
        ) : pagedEmployees.length === 0 ? (
          <div className="rounded-md border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
            No employees found for this department.
          </div>
        ) : (
          <TableSurface>
            <StandardTable>
              <StandardTableHead>
                <tr className="border-b border-border">
                  <StandardHeadCell>Name</StandardHeadCell>
                  <StandardHeadCell>Employee ID</StandardHeadCell>
                  <StandardHeadCell>Department</StandardHeadCell>
                  <StandardHeadCell>Contact Details</StandardHeadCell>
                  <StandardHeadCell className="text-right">Rides</StandardHeadCell>
                  <StandardHeadCell className="text-right">Distance</StandardHeadCell>
                  <StandardHeadCell className="text-right">Total Spend</StandardHeadCell>
                  <StandardHeadCell>Status</StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border bg-white dark:bg-slate-950">
                {pagedEmployees.map((employee) => (
                  <tr key={employee.id} className="hover:bg-muted/40 transition-colors">
                    <td className="px-4 py-3 text-sm">
                      <div className="font-semibold text-gray-900 dark:text-white">
                        {employee.firstName} {employee.lastName}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-900 dark:text-white font-mono">
                      {employee.employeeId || '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-gray-500">
                      {employee.department || '—'}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <ContactCell email={employee.email} phone={employee.phone} />
                    </td>
                    <td className="px-4 py-3 text-sm text-right font-medium text-gray-900 dark:text-white">
                      {employee.totalRides.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-sm text-right text-gray-500">
                      {employee.totalDistanceKm ? `${employee.totalDistanceKm.toFixed(1)} km` : '—'}
                    </td>
                    <td className="px-4 py-3 text-sm text-right font-bold text-gray-900 dark:text-white">
                      {formatMK(employee.totalSpend)}
                    </td>
                    <td className="px-4 py-3 text-sm">
                      <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${
                        employee.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {employee.isActive ? 'Active' : 'Inactive'}
                      </span>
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
          onPrev={() => setPage(p => Math.max(1, p - 1))}
          onNext={() => setPage(p => Math.min(totalPages, p + 1))}
          pageSize={pageSize}
          onPageSizeChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
          pageSizeOptions={[10, 20, 50]}
          totalCount={totalEmployees}
        />
      </DataCard>
    </div>
  );
}

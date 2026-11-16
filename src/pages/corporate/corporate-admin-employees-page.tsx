import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { PANEL_BOTTOM_STYLE } from '../../components/shared-classes-2';
import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import {
  downloadCorporateAdminEmployeesExport,
  downloadCsvTemplate,
  getCorporateAdminEmployees,
  getCorporateAdminOverview,
  getCsvImportHistory,
  upsertCorporateEmployee,
  uploadCorporateCsv,
  uploadCorporateXlsx,
} from '../../api';
import {
  ContactCell,
  CorporateHelpButton,
  CorporateHelpPortal,
  CheckboxField,
  HiddenFileInput,
  DataCard,
  DataPagination,
  DataSelector,
  DepartmentSelector,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
  TextInputField,
  toTitleCase,
  type CorporateHelpTopic,
} from '../../components';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import type { CorporateLinkingMethod, CorporateUser } from '../../types';
import { formatMK, formatDate } from '../../utils/formatters';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';

type EmployeeFilters = {
  page: number;
  pageSize: number;
  userId?: string;
  search?: string;
  department?: string;
  isActive?: boolean;
  isMatched?: boolean;
  sortBy: string;
  sortOrder: string;
};

type EmployeeForm = {
  employeeId: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  linkingMethod: CorporateLinkingMethod;
  department: string;
  jobTitle: string;
  isActive: boolean;
};

const emptyForm: EmployeeForm = {
  employeeId: '',
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  linkingMethod: 'phone',
  department: '',
  jobTitle: '',
  isActive: true,
};

function EmployeeEditor({
  employee,
  companyId,
  departments,
  onClose,
}: {
  employee?: CorporateUser;
  companyId: string;
  departments: string[];
  onClose: () => void;
}) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<EmployeeForm>(
    employee
      ? {
          employeeId: employee.employeeId ?? '',
          firstName: employee.firstName,
          lastName: employee.lastName,
          email: employee.email ?? '',
          phone: employee.phone ?? '',
          linkingMethod: employee.linkingMethod,
          department: employee.department ?? '',
          jobTitle: '',
          isActive: employee.isActive,
        }
      : emptyForm,
  );

  const mutation = useMutation({
    mutationFn: () =>
      upsertCorporateEmployee({
        id: employee?.id,
        companyId,
        ...form,
        employeeId: form.employeeId || undefined,
        email: form.email || undefined,
        phone: form.phone || undefined,
        department: form.department || undefined,
        jobTitle: form.jobTitle || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['corporateAdmin', 'employees'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['corporateAdmin'],
      });
      onClose();
    },
  });

  const update = (key: keyof EmployeeForm, value: string | boolean) =>
    setForm((current) => ({ ...current, [key]: value }));

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-1'}
      onClose={onClose}
      size="md"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
        className="flex w-full flex-col border border-border bg-card px-6 pt-6 text-card-foreground space-y-4 min-h-full max-sm:border-0"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2
              id={panelTitleId + '-1'}
              className="text-base font-medium"
            >
              {employee ? 'Edit employee' : 'Add employee'}
            </h2>
            <p className="mt-0 text-xs text-foreground">
              {form.linkingMethod === 'email'
                ? 'The employee must verify this email on their Ecoride rider account before it can link.'
                : 'The phone number is used to link the employee to their Ecoride rider account.'}
            </p>
          </div>
          <button
            type="button"
            className="admin-icon-button"
            aria-label="Close employee editor"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <TextInputField
            label="First name"
            required
            value={form.firstName}
            onChange={(value) => update('firstName', value)}
          />
          <TextInputField
            label="Last name"
            required
            value={form.lastName}
            onChange={(value) => update('lastName', value)}
          />
          <DataSelector
            label="Link account by"
            value={form.linkingMethod}
            options={[
              { value: 'phone', label: 'Phone number' },
              { value: 'email', label: 'Verified email' },
            ]}
            onChange={(value) => {
              if (value === 'phone' || value === 'email')
                update('linkingMethod', value);
            }}
            className="sm:col-span-2"
          />
          <TextInputField
            label="Phone"
            type="tel"
            required={form.linkingMethod === 'phone'}
            value={form.phone}
            onChange={(value) => update('phone', value)}
          />
          <TextInputField
            label="Email"
            type="email"
            required={form.linkingMethod === 'email'}
            value={form.email}
            onChange={(value) => update('email', value)}
          />
          <TextInputField
            label="Employee ID"
            value={form.employeeId}
            onChange={(value) => update('employeeId', value)}
          />

          {/* Upgraded Department Selector Primitive with Preloaded Scope */}
          <DepartmentSelector
            label="Department"
            value={form.department}
            departments={departments}
            onChange={(dept) => update('department', dept)}
          />

          <TextInputField
            label="Job title"
            value={form.jobTitle}
            onChange={(value) => update('jobTitle', value)}
            containerClassName="sm:col-span-2"
          />

          <CheckboxField
            className="sm:col-span-2 pt-1 text-sm font-medium max-sm:text-xs"
            label="Eligible for corporate rides"
            checked={form.isActive}
            onChange={(checked) => update('isActive', checked)}
          />
        </div>

        {mutation.error ? (
          <p className="text-xs text-red-700">
            Failed to save employee: {mutation.error.message}
          </p>
        ) : null}

        <div className={`${PANEL_BOTTOM_STYLE} !mt-auto !-mx-6 !px-6 max-sm:!-mx-gutter max-sm:!px-gutter`}>
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={mutation.isPending}
          >
            {mutation.isPending ? 'Saving...' : 'Save employee'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}

export default function CorporateAdminEmployeesPage() {
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('search')?.trim() ?? '';
  const initialUserId = searchParams.get('userId') ?? undefined;
  const queryClient = useQueryClient();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [helpTopic, setHelpTopic] = useState<CorporateHelpTopic | null>(null);

  const [filters, setFilters] = useState<EmployeeFilters>({
    page: 1,
    pageSize: 20,
    sortBy: 'last_name',
    sortOrder: 'asc',
    search: initialSearch || undefined,
    userId: initialUserId,
  });
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [editingEmployee, setEditingEmployee] = useState<
    CorporateUser | null | undefined
  >(undefined);

  const overviewQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.overview({
      company: true,
    }),
    queryFn: () => getCorporateAdminOverview(),
    staleTime: adminPollingTiers.slow,
  });

  const employeesQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.employees(filters),
    queryFn: () => getCorporateAdminEmployees(filters),
    staleTime: adminPollingTiers.standard,
  });

  const importsQuery = useQuery({
    queryKey: ['corporateAdmin', 'imports', overviewQuery.data?.companyId],
    queryFn: () => getCsvImportHistory(overviewQuery.data!.companyId),
    enabled: Boolean(overviewQuery.data?.companyId),
    staleTime: adminPollingTiers.slow,
  });

  const departments = useMemo(
    () =>
      Array.from(
        new Set(
          (employeesQuery.data?.users ?? [])
            .map((employee) => employee.department)
            .filter(Boolean),
        ),
      ).sort() as string[],
    [employeesQuery.data?.users],
  );

  const uploadMutation = useMutation({
    mutationFn: async (file: File) =>
      file.name.toLowerCase().endsWith('.xlsx')
        ? uploadCorporateXlsx(overviewQuery.data!.companyId, file)
        : uploadCorporateCsv(overviewQuery.data!.companyId, file),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['corporateAdmin'],
      });
    },
  });

  const employees = employeesQuery.data?.users ?? [];
  const setFilter = (values: Partial<EmployeeFilters>) =>
    setFilters((current) => ({
      ...current,
      ...values,
      page: 1,
    }));

  return (
    <div className="space-y-4">
      <PageHeader
        title="Employees"
        subtitle="Manage company eligibility, account linkage, and corporate ride activity."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <CorporateHelpButton
              onClick={() => setHelpTopic('travel_policy')}
              label="Roster Guidance"
            />
            <button
              type="button"
              className="btn-secondary"
              onClick={() =>
                void downloadCorporateAdminEmployeesExport(filters)
              }
            >
              <DownloadOutlinedIcon sx={{ fontSize: 12 }} /> Export CSV
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void downloadCsvTemplate()}
            >
              <DownloadOutlinedIcon sx={{ fontSize: 12 }} /> CSV template
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => uploadRef.current?.click()}
            >
              <CloudUploadOutlinedIcon sx={{ fontSize: 12 }} /> Import roster
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setEditingEmployee(null)}
            >
              <AddOutlinedIcon sx={{ fontSize: 12 }} /> Add employee
            </button>
            <HiddenFileInput
              ref={uploadRef}
              accept=".csv,.xlsx"
              onFile={(file) => uploadMutation.mutate(file)}
            />
          </div>
        }
      />

      <MetricsGrid>
        <MetricCard
          label="Employees"
          value={(employeesQuery.data?.total ?? 0).toLocaleString()}
          note={<span className="max-sm:hidden">matching current filters</span>}
        />
        <MetricCard
          label="Linked accounts"
          value={employees
            .filter((employee) => employee.isLinked)
            .length.toLocaleString()}
          note={<span className="max-sm:hidden">on current page</span>}
        />
        <MetricCard
          label="Eligible employees"
          value={employees
            .filter((employee) => employee.isActive)
            .length.toLocaleString()}
          note={<span className="max-sm:hidden">on current page</span>}
        />
        <MetricCard
          label="Recent imports"
          value={(importsQuery.data?.length ?? 0).toLocaleString()}
          note={
            uploadMutation.isPending ? (
              'Importing roster...'
            ) : (
              <span className="max-sm:hidden">last 50 imports</span>
            )
          }
        />
      </MetricsGrid>

      <DataCard>
        {filters.userId ? (
          <Link
            to="/company-employees"
            className="admin-touch-target mb-3 inline-flex items-center text-sm text-blue-600 underline dark:text-blue-400 max-sm:text-xs"
            onClick={() => {
              setFilters((current) => ({
                ...current,
                userId: undefined,
                page: 1,
              }));
              setSearchInput('');
            }}
          >
            Show all employees
          </Link>
        ) : null}
        <div className="grid gap-2 max-sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_200px_160px_160px]">
          <TextInputField
            label="Search"
            value={searchInput}
            onChange={(value) => {
              setSearchInput(value);
              setFilter({
                search: value.trim() || undefined,
                userId: undefined,
              });
            }}
            placeholder="Name, email, phone or employee ID"
            containerClassName="max-sm:col-span-2"
          />

          {/* Upgraded DataSelector Primitives for UX Parity */}
          <DataSelector
            label="Department"
            value={filters.department ?? ''}
            options={[
              { value: '', label: 'All departments' },
              ...departments.map((dept) => ({
                value: dept,
                label: dept,
              })),
            ]}
            onChange={(val) => setFilter({ department: val || undefined })}
            className="max-sm:col-span-2"
          />

          <DataSelector
            label="Account"
            value={filters.isMatched == null ? '' : String(filters.isMatched)}
            options={[
              { value: '', label: 'All accounts' },
              { value: 'true', label: 'Linked' },
              { value: 'false', label: 'Unlinked' },
            ]}
            onChange={(val) =>
              setFilter({
                isMatched: val === '' ? undefined : val === 'true',
              })
            }
          />

          <DataSelector
            label="Eligibility"
            value={filters.isActive == null ? '' : String(filters.isActive)}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'true', label: 'Eligible' },
              { value: 'false', label: 'Inactive' },
            ]}
            onChange={(val) =>
              setFilter({
                isActive: val === '' ? undefined : val === 'true',
              })
            }
          />
        </div>

        {uploadMutation.error ? (
          <p
            className="mt-3 text-xs text-red-700"
            role="alert"
          >
            Roster import failed: {uploadMutation.error.message}
          </p>
        ) : null}

        <p className="mt-3 text-xs text-muted-foreground max-sm:hidden">
          Set <span className="font-mono">linking_method</span> to{' '}
          <span className="font-mono">phone</span> or{' '}
          <span className="font-mono">email</span> per imported row. Older files
          default to phone; email-linked rows may leave phone blank.
        </p>

        {employeesQuery.isLoading ? (
          <p
            className="py-8 text-center text-sm text-muted-foreground max-sm:text-xs"
            role="status"
          >
            Loading employees...
          </p>
        ) : employees.length === 0 ? (
          <p className="mt-3 rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground max-sm:!rounded-none max-sm:border-0 max-sm:px-0 max-sm:text-xs">
            No employees match these filters.
          </p>
        ) : (
          <ResponsiveDataSurface
            className="mt-4 border-0 bg-transparent shadow-none"
            mobile={employees.map((employee) => (
              <div
                key={employee.id}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-xs font-medium text-foreground">
                      {employee.firstName} {employee.lastName}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {employee.employeeId ?? 'No employee ID'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <StatusPill
                      status={employee.isActive ? 'eligible' : 'inactive'}
                    />
                    <button
                      type="button"
                      className="admin-icon-button"
                      aria-label={`Edit ${employee.firstName} ${employee.lastName}`}
                      onClick={() => setEditingEmployee(employee)}
                    >
                      <EditOutlinedIcon sx={{ fontSize: 12 }} />
                    </button>
                  </div>
                </div>
                <ContactCell
                  className="mt-1"
                  email={employee.email}
                  phone={employee.phone}
                  primaryClassName="admin-text-caption [overflow-wrap:anywhere]"
                  secondaryClassName="admin-text-caption [overflow-wrap:anywhere]"
                />
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Department</p>
                    <p className="admin-mobile-stat-value break-words">
                      {employee.department ?? 'Unassigned'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Account</p>
                    <StatusPill
                      status={toTitleCase(
                        employee.isLinked ? 'linked' : 'unlinked',
                      )}
                    />
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Link by</p>
                    <p className="admin-mobile-stat-value">
                      {toTitleCase(employee.linkingMethod)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Rides / Spend</p>
                    <p className="admin-mobile-stat-value">
                      {employee.totalRides.toLocaleString()} ·{' '}
                      {formatMK(employee.totalSpend)}
                    </p>
                  </div>
                </div>
              </div>
            ))}
            desktop={
              <TableSurface id="table-corporate-employees-list">
                <StandardTable className="w-full min-w-[1060px] text-sm">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell>Employee</StandardHeadCell>
                      <StandardHeadCell>Department</StandardHeadCell>
                      <StandardHeadCell className="w-[260px]">
                        Contact
                      </StandardHeadCell>
                      <StandardHeadCell>Link by</StandardHeadCell>
                      <StandardHeadCell>Account</StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Rides
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Spend
                      </StandardHeadCell>
                      <StandardHeadCell>Eligibility</StandardHeadCell>
                      <StandardHeadCell className={TABLE_STYLE_ROW_ACTIONS}>
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {employees.map((employee) => (
                      <tr
                        key={employee.id}
                        className="hover:bg-muted/40 transition-colors"
                      >
                        <td className="px-4 py-2">
                          <p className="text-xs font-medium">
                            {employee.firstName} {employee.lastName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {employee.employeeId ?? 'No employee ID'}
                          </p>
                        </td>
                        <td className="px-4 py-2 text-xs font-medium">
                          {employee.department ?? 'Unassigned'}
                        </td>
                        <td className="px-4 py-2">
                          <ContactCell
                            email={employee.email}
                            phone={employee.phone}
                          />
                        </td>
                        <td className="px-4 py-2 text-xs font-medium">
                          {toTitleCase(employee.linkingMethod)}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill
                            status={toTitleCase(
                              employee.isLinked ? 'linked' : 'unlinked',
                            )}
                          />
                        </td>
                        <td className="px-4 py-2 text-right font-mono text-xs">
                          {employee.totalRides.toLocaleString()}
                        </td>
                        <td className="px-4 py-2 text-right font-medium">
                          {formatMK(employee.totalSpend)}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill
                            status={employee.isActive ? 'eligible' : 'inactive'}
                          />
                        </td>
                        <td className="px-4 py-2 text-right">
                          <button
                            type="button"
                            className="admin-icon-button"
                            aria-label={`Edit ${employee.firstName} ${employee.lastName}`}
                            onClick={() => setEditingEmployee(employee)}
                          >
                            <EditOutlinedIcon sx={{ fontSize: 12 }} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
          />
        )}

        <DataPagination
          page={filters.page}
          totalPages={employeesQuery.data?.totalPages ?? 1}
          canPrev={filters.page > 1}
          canNext={filters.page < (employeesQuery.data?.totalPages ?? 1)}
          onPrev={() =>
            setFilters((current) => ({
              ...current,
              page: current.page - 1,
            }))
          }
          onNext={() =>
            setFilters((current) => ({
              ...current,
              page: current.page + 1,
            }))
          }
          pageSize={filters.pageSize}
          onPageSizeChange={(pageSize) => setFilter({ pageSize })}
          totalCount={employeesQuery.data?.total ?? 0}
        />
      </DataCard>

      <DataCard className="border-t border-border -mx-gutter px-gutter pt-5">
        <div>
          <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
            Roster import history
          </h2>
          <p className="mt-0 text-xs text-foreground">
            Most recent CSV and XLSX employee roster uploads.
          </p>
        </div>
        {importsQuery.isLoading ? (
          <p
            className="py-5 text-sm text-muted-foreground max-sm:text-xs"
            role="status"
          >
            Loading imports...
          </p>
        ) : (importsQuery.data?.length ?? 0) === 0 ? (
          <p className="mt-3 rounded-md border border-dashed border-border p-5 text-center text-xs text-muted-foreground max-sm:!rounded-none max-sm:border-0 max-sm:px-0">
            No roster imports have been recorded.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-border rounded-md border border-border max-sm:!rounded-none max-sm:border-0">
            {importsQuery.data?.slice(0, 5).map((item) => (
              <div
                key={item.id}
                className="grid gap-2 p-3 items-center text-xs max-sm:px-0 sm:grid-cols-[minmax(0,1fr)_120px_160px_100px]"
              >
                <div>
                  <p className="break-words font-medium text-foreground">
                    {item.filename}
                  </p>
                  <p className="text-muted-foreground">
                    {item.successfulRows} successful · {item.failedRows} failed
                  </p>
                </div>
                <StatusPill
                  status={item.status}
                  className="w-fit"
                />
                <span className="font-mono text-xs text-muted-foreground">
                  {formatDate(item.createdAt)}
                </span>
                <span className="text-muted-foreground sm:text-right">
                  {item.totalRows} rows
                </span>
              </div>
            ))}
          </div>
        )}
      </DataCard>

      {editingEmployee !== undefined && overviewQuery.data ? (
        <EmployeeEditor
          employee={editingEmployee ?? undefined}
          companyId={overviewQuery.data.companyId}
          departments={departments}
          onClose={() => setEditingEmployee(undefined)}
        />
      ) : null}

      <CorporateHelpPortal
        topic={helpTopic}
        isOpen={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
      />
    </div>
  );
}

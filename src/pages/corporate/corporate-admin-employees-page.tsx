import { filterCombinations, unionPage } from '../../utils/filter-union';
import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import {
  LINK_STYLE_1,
  PANEL_BOTTOM_STYLE,
} from '../../components/shared-classes-2';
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
  getUserFacingError,
  upsertCorporateEmployee,
  uploadCorporateCsv,
  uploadCorporateXlsx,
} from '../../api';
import {
  ContactCell,
  CorporateHelpButton,
  CorporateHelpPortal,
  BorderedPageSection,
  CheckboxField,
  HiddenFileInput,
  DataCard,
  DataCardHeader,
  DataPagination,
  DataSelector,
  DataState,
  DepartmentSelector,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  SearchInputControl,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
  TableSurface,
  TextInputField,
  toTitleCase,
  type CorporateHelpTopic,
} from '../../components';
import type { CorporateLinkingMethod, CorporateUser } from '../../types';
import { FORM_LABEL_CLASS } from '../../components/form-controls';
import { formatMK, formatDate } from '../../utils/formatters';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';

type EmployeeFilters = {
  page: number;
  pageSize: number;
  userId?: string;
  search?: string;
  departments: string[];
  eligibility: string[];
  accounts: string[];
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
      closeDisabled={mutation.isPending}
      onClose={onClose}
      size="md"
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          mutation.mutate();
        }}
        className="flex w-full flex-col bg-card px-6 pt-6 text-card-foreground space-y-4 min-h-full"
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
            disabled={mutation.isPending}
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
            className="sm:col-span-2 pt-1"
            label="Eligible for corporate rides"
            checked={form.isActive}
            onChange={(checked) => update('isActive', checked)}
          />
        </div>

        {mutation.error ? (
          <InlineNotice tone="error">
            Failed to save employee:{' '}
            {getUserFacingError(
              mutation.error,
              'The employee could not be saved. Try again.',
            )}
          </InlineNotice>
        ) : null}

        <div
          className={`${PANEL_BOTTOM_STYLE} !mt-auto !-mx-6 !px-6 max-sm:!-mx-gutter max-sm:!px-gutter`}
        >
          <button
            type="button"
            className="btn-secondary"
            disabled={mutation.isPending}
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
    departments: [],
    eligibility: [],
    accounts: [],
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

  const {
    departments: selectedDepartments,
    eligibility,
    accounts,
    ...request
  } = filters;
  const employeeFilters = filterCombinations({
    department: selectedDepartments,
  }).map((filter) => ({
    ...request,
    ...filter,
    isActive: eligibility.length === 1 ? eligibility[0] === 'true' : undefined,
    isMatched: accounts.length === 1 ? accounts[0] === 'true' : undefined,
  }));
  const employeesQuery = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.employees(filters),
    queryFn: ({ signal }) =>
      unionPage({
        filters: employeeFilters,
        page: filters.page,
        pageSize: filters.pageSize,
        signal,
        fetchPage: (filter, page, pageSize) =>
          getCorporateAdminEmployees({ ...filter, page, pageSize }),
        items: (response) => response.users,
        total: (response) => response.total,
        id: (employee) => employee.id,
        compare: (a, b) => {
          const direction = filters.sortOrder === 'desc' ? -1 : 1;
          switch (filters.sortBy) {
            case 'total_rides':
              return direction * (a.totalRides - b.totalRides);
            case 'total_spend':
              return direction * (a.totalSpend - b.totalSpend);
            default:
              return direction * a.lastName.localeCompare(b.lastName);
          }
        },
        merge: (first, users, total) => ({
          ...first,
          users,
          total,
          page: filters.page,
          totalPages: Math.ceil(total / filters.pageSize),
        }),
      }),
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
          [
            ...selectedDepartments,
            ...(overviewQuery.data?.departments ?? []).map(
              (item) => item.department,
            ),
            ...(employeesQuery.data?.users ?? []).map(
              (employee) => employee.department,
            ),
          ].filter((value): value is string => !!value),
        ),
      ).sort(),
    [
      selectedDepartments,
      overviewQuery.data?.departments,
      employeesQuery.data?.users,
    ],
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
                void downloadCorporateAdminEmployeesExport(employeeFilters)
              }
            >
              <DownloadOutlinedIcon sx={{ fontSize: 16 }} /> Export CSV
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => void downloadCsvTemplate()}
            >
              <DownloadOutlinedIcon sx={{ fontSize: 16 }} /> CSV template
            </button>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => uploadRef.current?.click()}
            >
              <CloudUploadOutlinedIcon sx={{ fontSize: 16 }} /> Import roster
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setEditingEmployee(null)}
            >
              <AddOutlinedIcon sx={{ fontSize: 16 }} /> Add employee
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
        <DataCardHeader>
          {filters.userId ? (
            <Link
              to="/company-employees"
              className={`${LINK_STYLE_1} admin-touch-target inline-flex items-center`}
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
            <div className="min-w-0 max-sm:col-span-2">
              <label
                htmlFor="corporate-employees-search"
                className={`${FORM_LABEL_CLASS} mb-1`}
              >
                Search
              </label>
              <SearchInputControl
                id="corporate-employees-search"
                value={searchInput}
                onValueChange={(value) => {
                  setSearchInput(value);
                  setFilter({
                    search: value.trim() || undefined,
                    userId: undefined,
                  });
                }}
                placeholder="Name, email, phone or employee ID"
              />
            </div>

            {/* Upgraded DataSelector Primitives for UX Parity */}
            <DataSelector
              label="Department"
              multiple
              allValue=""
              value={filters.departments}
              options={[
                { value: '', label: 'All departments' },
                ...departments.map((dept) => ({
                  value: dept,
                  label: dept,
                })),
              ]}
              onChange={(values) => setFilter({ departments: values })}
              className="max-sm:col-span-2"
            />

            <DataSelector
              label="Account"
              multiple
              allValue=""
              value={filters.accounts}
              options={[
                { value: '', label: 'All accounts' },
                { value: 'true', label: 'Linked' },
                { value: 'false', label: 'Unlinked' },
              ]}
              onChange={(values) => setFilter({ accounts: values })}
            />

            <DataSelector
              label="Eligibility"
              multiple
              allValue=""
              value={filters.eligibility}
              options={[
                { value: '', label: 'All statuses' },
                { value: 'true', label: 'Eligible' },
                { value: 'false', label: 'Inactive' },
              ]}
              onChange={(values) => setFilter({ eligibility: values })}
            />
          </div>
        </DataCardHeader>

        {uploadMutation.error ? (
          <InlineNotice tone="error">
            Roster import failed:{' '}
            {getUserFacingError(
              uploadMutation.error,
              'The roster file could not be imported. Try again.',
            )}
          </InlineNotice>
        ) : null}

        <p className="text-xs text-muted-foreground max-sm:hidden">
          Set <span className="font-mono">linking_method</span> to{' '}
          <span className="font-mono">phone</span> or{' '}
          <span className="font-mono">email</span> per imported row. Older files
          default to phone; email-linked rows may leave phone blank.
        </p>

        {employeesQuery.isLoading ? (
          <DataState
            kind="loading"
            label="Loading employees"
          />
        ) : employees.length === 0 ? (
          <DataState
            kind="empty"
            title="No employees match these filters."
          />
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
                      <EditOutlinedIcon sx={{ fontSize: 16 }} />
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
                <StandardTable
                  className="w-full min-w-[1060px] text-sm"
                  sortMode="server"
                  sort={{
                    key: filters.sortBy,
                    direction:
                      filters.sortOrder === 'desc' ? 'descending' : 'ascending',
                  }}
                  onSortChange={(sort) =>
                    setFilter({
                      sortBy: sort.key,
                      sortOrder:
                        sort.direction === 'descending' ? 'desc' : 'asc',
                    })
                  }
                >
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell sortKey="last_name">
                        Employee
                      </StandardHeadCell>
                      <StandardHeadCell className="text-left">
                        Department
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[240px] text-left">
                        Contact
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[84px] text-left">
                        Link by
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[104px] text-left">
                        Account
                      </StandardHeadCell>
                      <StandardHeadCell
                        numeric
                        sortKey="total_rides"
                        className="w-[72px]"
                      >
                        Rides
                      </StandardHeadCell>
                      <StandardHeadCell
                        numeric
                        sortKey="total_spend"
                        className="w-[128px]"
                      >
                        Spend
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[104px] text-left">
                        Eligibility
                      </StandardHeadCell>
                      <StandardActionsHead />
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
                        <td
                          className={`px-4 py-2 font-mono text-xs ${TABLE_NUMERIC_CELL}`}
                        >
                          {employee.totalRides.toLocaleString()}
                        </td>
                        <td
                          className={`px-4 py-2 text-xs font-medium ${TABLE_NUMERIC_CELL}`}
                        >
                          {formatMK(employee.totalSpend)}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill
                            status={employee.isActive ? 'eligible' : 'inactive'}
                          />
                        </td>
                        <StandardActionsCell>
                          <button
                            type="button"
                            className="admin-icon-button"
                            aria-label={`Edit ${employee.firstName} ${employee.lastName}`}
                            onClick={() => setEditingEmployee(employee)}
                          >
                            <EditOutlinedIcon sx={{ fontSize: 16 }} />
                          </button>
                        </StandardActionsCell>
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

      <BorderedPageSection>
        <DataCard>
          <div>
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Roster import history
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Most recent CSV and XLSX employee roster uploads.
            </p>
          </div>
          {importsQuery.isLoading ? (
            <DataState
              kind="loading"
              label="Loading imports"
            />
          ) : (importsQuery.data?.length ?? 0) === 0 ? (
            <DataState
              kind="empty"
              title="No roster imports have been recorded."
            />
          ) : (
            <div className="mt-3 divide-y divide-border">
              {importsQuery.data?.slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="grid gap-2 py-3 items-center text-xs sm:grid-cols-[minmax(0,1fr)_120px_160px_100px]"
                >
                  <div>
                    <p className="break-words font-medium text-foreground">
                      {item.filename}
                    </p>
                    <p className="text-muted-foreground">
                      {item.successfulRows} successful · {item.failedRows}{' '}
                      failed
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
      </BorderedPageSection>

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

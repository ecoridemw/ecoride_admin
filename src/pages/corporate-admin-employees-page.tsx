import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import AddOutlinedIcon from '@mui/icons-material/AddOutlined';
import CloudUploadOutlinedIcon from '@mui/icons-material/CloudUploadOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';
import EditOutlinedIcon from '@mui/icons-material/EditOutlined';
import { downloadCorporateAdminEmployeesExport, downloadCsvTemplate, getCorporateAdminEmployees, getCorporateAdminOverview, getCsvImportHistory, upsertCorporateEmployee, uploadCorporateCsv, uploadCorporateXlsx } from '../api';
import { ContactCell, DataCard, DataPagination, MetricCard, MetricsGrid, PageHeader, StandardHeadCell, StandardTable, StandardTableHead, TableSurface } from '../components';
import type { CorporateUser } from '../types';
import { formatMK } from '../utils/formatters';
import { formatDate } from '../utils/formatters';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';

type EmployeeFilters = { page: number; pageSize: number; search?: string; department?: string; isActive?: boolean; isMatched?: boolean; sortBy: string; sortOrder: string };
type EmployeeForm = { employeeId: string; firstName: string; lastName: string; email: string; phone: string; department: string; jobTitle: string; isActive: boolean };

const emptyForm: EmployeeForm = { employeeId: '', firstName: '', lastName: '', email: '', phone: '', department: '', jobTitle: '', isActive: true };

function EmployeeEditor({ employee, companyId, onClose }: { employee?: CorporateUser; companyId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [form, setForm] = useState<EmployeeForm>(employee ? { employeeId: employee.employeeId ?? '', firstName: employee.firstName, lastName: employee.lastName, email: employee.email ?? '', phone: employee.phone, department: employee.department ?? '', jobTitle: '', isActive: employee.isActive } : emptyForm);
  const mutation = useMutation({
    mutationFn: () => upsertCorporateEmployee({ id: employee?.id, companyId, ...form, employeeId: form.employeeId || undefined, email: form.email || undefined, department: form.department || undefined, jobTitle: form.jobTitle || undefined }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['corporateAdmin', 'employees'] }); void queryClient.invalidateQueries({ queryKey: ['corporateAdmin'] }); onClose(); },
  });
  const update = (key: keyof EmployeeForm, value: string | boolean) => setForm((current) => ({ ...current, [key]: value }));
  return <div className="fixed inset-0 z-[1400] flex items-center justify-center bg-black/45 p-4"><form onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }} className="w-full max-w-2xl rounded-lg border border-border bg-card p-5 shadow-xl"><div className="flex items-start justify-between gap-4"><div><h2 className="text-base font-semibold">{employee ? 'Edit employee' : 'Add employee'}</h2><p className="mt-1 text-xs text-muted-foreground">A phone number is used to link the employee account when they register.</p></div><button type="button" className="admin-icon-button" aria-label="Close employee editor" onClick={onClose}>×</button></div><div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">{([['firstName', 'First name'], ['lastName', 'Last name'], ['phone', 'Phone'], ['email', 'Email'], ['employeeId', 'Employee ID'], ['department', 'Department'], ['jobTitle', 'Job title']] as Array<[keyof EmployeeForm, string]>).map(([key, label]) => <label key={key} className="grid gap-1 text-xs font-medium text-muted-foreground">{label}<input required={key === 'firstName' || key === 'lastName' || key === 'phone'} value={String(form[key])} onChange={(event) => update(key, event.target.value)} className="input" /></label>)}<label className="flex items-center gap-2 self-end pb-2 text-sm"><input type="checkbox" checked={form.isActive} onChange={(event) => update('isActive', event.target.checked)} /> Eligible for corporate rides</label></div>{mutation.error ? <p className="mt-3 text-xs text-red-700">{mutation.error.message}</p> : null}<div className="mt-5 flex justify-end gap-2"><button type="button" className="btn-secondary" onClick={onClose}>Cancel</button><button type="submit" className="btn-primary" disabled={mutation.isPending}>{mutation.isPending ? 'Saving...' : 'Save employee'}</button></div></form></div>;
}

export default function CorporateAdminEmployeesPage() {
  const queryClient = useQueryClient();
  const uploadRef = useRef<HTMLInputElement>(null);
  const [filters, setFilters] = useState<EmployeeFilters>({ page: 1, pageSize: 20, sortBy: 'last_name', sortOrder: 'asc' });
  const [searchInput, setSearchInput] = useState('');
  const [editingEmployee, setEditingEmployee] = useState<CorporateUser | null | undefined>(undefined);
  const overviewQuery = useQuery({ queryKey: adminQueryKeys.corporateAdmin.overview({ company: true }), queryFn: () => getCorporateAdminOverview(), staleTime: adminPollingTiers.slow });
  const employeesQuery = useQuery({ queryKey: adminQueryKeys.corporateAdmin.employees(filters), queryFn: () => getCorporateAdminEmployees(filters), staleTime: adminPollingTiers.standard });
  const importsQuery = useQuery({ queryKey: ['corporateAdmin', 'imports', overviewQuery.data?.companyId], queryFn: () => getCsvImportHistory(overviewQuery.data!.companyId), enabled: Boolean(overviewQuery.data?.companyId), staleTime: adminPollingTiers.slow });
  const departments = useMemo(() => Array.from(new Set((employeesQuery.data?.users ?? []).map((employee) => employee.department).filter(Boolean))).sort(), [employeesQuery.data?.users]);
  const uploadMutation = useMutation({ mutationFn: async (file: File) => file.name.toLowerCase().endsWith('.xlsx') ? uploadCorporateXlsx(overviewQuery.data!.companyId, file) : uploadCorporateCsv(overviewQuery.data!.companyId, file), onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['corporateAdmin'] }); } });
  const employees = employeesQuery.data?.users ?? [];
  const setFilter = (values: Partial<EmployeeFilters>) => setFilters((current) => ({ ...current, ...values, page: 1 }));

  return <div className="space-y-5"><PageHeader title="Employees" subtitle="Manage company eligibility, account linkage, and corporate ride activity." right={<div className="flex flex-wrap gap-2"><button type="button" className="btn-secondary" onClick={() => void downloadCorporateAdminEmployeesExport(filters)}><DownloadOutlinedIcon sx={{ fontSize: 16 }} /> Export CSV</button><button type="button" className="btn-secondary" onClick={() => void downloadCsvTemplate()}><DownloadOutlinedIcon sx={{ fontSize: 16 }} /> CSV template</button><button type="button" className="btn-secondary" onClick={() => uploadRef.current?.click()}><CloudUploadOutlinedIcon sx={{ fontSize: 16 }} /> Import roster</button><button type="button" className="btn-primary" onClick={() => setEditingEmployee(null)}><AddOutlinedIcon sx={{ fontSize: 16 }} /> Add employee</button><input ref={uploadRef} type="file" accept=".csv,.xlsx" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; if (file) uploadMutation.mutate(file); event.currentTarget.value = ''; }} /></div>} />
    <MetricsGrid>
      <MetricCard label="Employees" value={(employeesQuery.data?.total ?? 0).toLocaleString()} note="matching current filters" />
      <MetricCard label="Linked accounts" value={employees.filter((employee) => employee.isLinked).length.toLocaleString()} note="on current page" />
      <MetricCard label="Eligible employees" value={employees.filter((employee) => employee.isActive).length.toLocaleString()} note="on current page" />
      <MetricCard label="Recent imports" value={(importsQuery.data?.length ?? 0).toLocaleString()} note={uploadMutation.isPending ? 'Importing roster...' : 'last 50 imports'} />
    </MetricsGrid>
    <DataCard><div className="grid gap-2 lg:grid-cols-[minmax(0,1fr)_180px_150px_150px]"><label className="grid gap-1 text-xs font-medium text-muted-foreground">Search<input value={searchInput} onChange={(event) => { setSearchInput(event.target.value); setFilter({ search: event.target.value.trim() || undefined }); }} className="input" placeholder="Name, email, phone or employee ID" /></label><label className="grid gap-1 text-xs font-medium text-muted-foreground">Department<select value={filters.department ?? ''} onChange={(event) => setFilter({ department: event.target.value || undefined })} className="input"><option value="">All departments</option>{departments.map((department) => <option key={department} value={department}>{department}</option>)}</select></label><label className="grid gap-1 text-xs font-medium text-muted-foreground">Account<select value={filters.isMatched == null ? '' : String(filters.isMatched)} onChange={(event) => setFilter({ isMatched: event.target.value === '' ? undefined : event.target.value === 'true' })} className="input"><option value="">All accounts</option><option value="true">Linked</option><option value="false">Unlinked</option></select></label><label className="grid gap-1 text-xs font-medium text-muted-foreground">Eligibility<select value={filters.isActive == null ? '' : String(filters.isActive)} onChange={(event) => setFilter({ isActive: event.target.value === '' ? undefined : event.target.value === 'true' })} className="input"><option value="">All statuses</option><option value="true">Eligible</option><option value="false">Inactive</option></select></label></div>
      {uploadMutation.error ? <p className="mt-3 text-xs text-red-700">Roster import failed: {uploadMutation.error.message}</p> : null}
      {employeesQuery.isLoading ? <p className="py-8 text-center text-sm text-muted-foreground">Loading employees...</p> : employees.length === 0 ? <p className="mt-3 rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">No employees match these filters.</p> 
      : <TableSurface>
          <StandardTable className="w-full min-w-[980px] text-sm">
            <StandardTableHead>
              <tr>
                <StandardHeadCell>Employee</StandardHeadCell>
                <StandardHeadCell>Department</StandardHeadCell>
                <StandardHeadCell>Contact</StandardHeadCell>
                <StandardHeadCell>Account</StandardHeadCell>
                <StandardHeadCell className="text-right">Rides</StandardHeadCell>
                <StandardHeadCell className="text-right">Spend</StandardHeadCell>
                <StandardHeadCell>Eligibility</StandardHeadCell>
                <StandardHeadCell className="text-right">Actions</StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody className="divide-y divide-border">{employees.map((employee) => <tr key={employee.id} className="hover:bg-muted/40">
              <td className="px-4 py-2"><p className="font-medium">{employee.firstName} {employee.lastName}</p><p className="text-xs text-muted-foreground">{employee.employeeId ?? 'No employee ID'}</p></td>
              <td className="px-4 py-2 text-xs">{employee.department ?? 'Unassigned'}</td><td className="px-4 py-2"><ContactCell email={employee.email} phone={employee.phone} /></td>
              <td className="px-4 py-2"><span className={employee.isLinked ? 'badge badge-green' : 'badge badge-yellow'}>{employee.isLinked ? 'Linked' : 'Unlinked'}</span></td>
              <td className="px-4 py-2 text-right">{employee.totalRides.toLocaleString()}</td><td className="px-4 py-2 text-right font-medium">{formatMK(employee.totalSpend)}</td>
              <td className="px-4 py-2"><span className={employee.isActive ? 'badge badge-green' : 'badge badge-gray'}>{employee.isActive ? 'Eligible' : 'Inactive'}</span></td>
              <td className="px-4 py-2 text-right"><button type="button" className="admin-icon-button" aria-label={`Edit ${employee.firstName} ${employee.lastName}`} onClick={() => setEditingEmployee(employee)}><EditOutlinedIcon sx={{ fontSize: 16 }} /></button></td></tr>)}
            </tbody>
          </StandardTable>
        </TableSurface>}
      <DataPagination page={filters.page} totalPages={employeesQuery.data?.totalPages ?? 1} canPrev={filters.page > 1} canNext={filters.page < (employeesQuery.data?.totalPages ?? 1)} onPrev={() => setFilters((current) => ({ ...current, page: current.page - 1 }))} onNext={() => setFilters((current) => ({ ...current, page: current.page + 1 }))} pageSize={filters.pageSize} onPageSizeChange={(pageSize) => setFilter({ pageSize })} totalCount={employeesQuery.data?.total ?? 0} />
    </DataCard>
    <DataCard><div><h2 className="text-sm font-semibold">Roster import history</h2><p className="mt-1 text-xs text-muted-foreground">Most recent CSV and XLSX employee roster uploads.</p></div>{importsQuery.isLoading ? <p className="py-5 text-sm text-muted-foreground">Loading imports...</p> : (importsQuery.data?.length ?? 0) === 0 ? <p className="mt-3 rounded-md border border-dashed border-border p-5 text-center text-xs text-muted-foreground">No roster imports have been recorded.</p> : <div className="mt-3 divide-y divide-border rounded-md border border-border">{importsQuery.data?.slice(0, 5).map((item) => <div key={item.id} className="grid gap-2 p-3 text-xs sm:grid-cols-[minmax(0,1fr)_120px_160px_100px]"><div><p className="font-medium text-foreground">{item.filename}</p><p className="text-muted-foreground">{item.successfulRows} successful · {item.failedRows} failed</p></div><span className={item.status === 'completed' ? 'badge badge-green w-fit' : item.status === 'failed' ? 'badge badge-red w-fit' : 'badge badge-yellow w-fit'}>{item.status}</span><span className="text-muted-foreground">{formatDate(item.createdAt, { mode: 'dateTimeWithYear' })}</span><span className="text-right text-muted-foreground">{item.totalRows} rows</span></div>)}</div>}</DataCard>
    {editingEmployee !== undefined && overviewQuery.data ? <EmployeeEditor employee={editingEmployee ?? undefined} companyId={overviewQuery.data.companyId} onClose={() => setEditingEmployee(undefined)} /> : null}</div>;
}


import { useMemo, useRef, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  getCorporateStats,
  getCompanies,
  createCompany,
  updateCompany,
  deleteCompany,
  getCompanyUsers,
  uploadCorporateXlsx,
  downloadCorporateXlsxTemplate,
  getCsvImportHistory,
  getSystemConfiguration,
} from '../api';
import {
  ContactCell,
  DataCard,
  DataCardHeader,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  SelectorMenu,
  CorporateHelpButton,
  CorporateHelpPortal,
  type CorporateHelpTopic,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../components';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { Company, CreateCompanyRequest, UpdateCompanyRequest } from '../types';
import { formatDate as formatAdminDate, formatMoney } from '../utils/formatters';
import { adminQueryKeys } from '../utils/admin-query';
import {
  EcorideAddIcon,
  EcorideArrowUpIcon,
  EcorideCloseIcon,
  // EcorideDeleteIcon,
  // EcorideEditIcon,
  EcorideInfoIcon,
  EcorideSearchIcon,
  // EcorideVisibilityIcon,
} from '@/icons-barrel';
import { createPortal } from 'react-dom';

type ModalMode = 'create' | 'edit' | 'view' | 'upload' | null;
type CompanySortBy = 'companyName' | 'totalEmployees' | 'totalRides' | 'totalSpend';

const companySortOptions: Array<{ value: CompanySortBy; label: string }> = [
  { value: 'totalSpend', label: 'Earnings' },
  { value: 'totalRides', label: 'Rides' },
  { value: 'totalEmployees', label: 'Employees' },
  { value: 'companyName', label: 'Name' },
];

export default function CorporatePage() {
  const queryClient = useQueryClient();
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [formData, setFormData] = useState<CreateCompanyRequest>({
    companyName: '',
    contactEmail: '',
    contactPhone: '',
    billingAddress: '',
    taxId: '',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<CompanySortBy>('totalSpend');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [helpTopic, setHelpTopic] = useState<CorporateHelpTopic | null>(null);
  const sortMenu = useDropdownMenu();

  // Fetch corporate commission rate from system config
  const { data: commissionConfig } = useQuery({
    queryKey: adminQueryKeys.configs.singleSystem('Platform:CorporateRidePlatformCommissionRate'),
    queryFn: () => getSystemConfiguration('Platform:CorporateRidePlatformCommissionRate'),
    staleTime: 60_000,
  });

  const corporateCommissionRate = commissionConfig?.isActive
    ? (parseFloat(commissionConfig.value) || 0.1)
    : 0.1;
  const corporateCommissionPct = Math.round(corporateCommissionRate * 100);
  const driverFleetPct = 100 - corporateCommissionPct;

  // Fetch corporate stats
  const { data: stats } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.stats,
    queryFn: getCorporateStats,
  });

  // Fetch companies
  const { data: companies, isLoading } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.companies,
    queryFn: getCompanies,
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: CreateCompanyRequest) => createCompany(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.companies });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.stats });
      closeModal();
    },
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateCompanyRequest }) => updateCompany(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.companies });
      closeModal();
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteCompany(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.companies });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.stats });
    },
  });

  const openCreateModal = () => {
    setFormData({
      companyName: '',
      contactEmail: '',
      contactPhone: '',
      billingAddress: '',
      taxId: '',
    });
    setSelectedCompany(null);
    setModalMode('create');
  };

  const openEditModal = (company: Company) => {
    setFormData({
      companyName: company.companyName,
      contactEmail: company.contactEmail || '',
      contactPhone: company.contactPhone || '',
      billingAddress: company.billingAddress || '',
      taxId: company.taxId || '',
    });
    setSelectedCompany(company);
    setModalMode('edit');
  };

  const openViewModal = (company: Company) => {
    setSelectedCompany(company);
    setModalMode('view');
  };

  const openUploadModal = (company: Company) => {
    setSelectedCompany(company);
    setModalMode('upload');
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedCompany(null);
    setFormData({
      companyName: '',
      contactEmail: '',
      contactPhone: '',
      billingAddress: '',
      taxId: '',
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (modalMode === 'create') {
      createMutation.mutate(formData);
    } else if (modalMode === 'edit' && selectedCompany) {
      updateMutation.mutate({ id: selectedCompany.id, data: formData });
    }
  };

  const handleDelete = (company: Company) => {
    if (window.confirm(`Are you sure you want to delete "${company.companyName}"? This will remove all corporate users associated with this company.`)) {
      deleteMutation.mutate(company.id);
    }
  };

  const formatCurrency = (amount: number) => {
    return formatMoney(amount);
  };

  const totalCorporateSpend = stats?.totalCorporateSpend ?? 0;
  const platformShareTotal = totalCorporateSpend * corporateCommissionRate;
  // const driverOrFleetShareTotal = totalCorporateSpend * (1 - corporateCommissionRate);

  const filteredCompanies = useMemo(() => {
    const source = companies ?? [];
    const normalizedSearch = searchTerm.trim().toLowerCase();

    const searched = source.filter((company) => {
      if (!normalizedSearch) return true;

      const searchableText = [
        company.companyName,
        company.companyCode,
        company.contactEmail,
        company.contactPhone,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(normalizedSearch);
    });

    return [...searched].sort((a, b) => {
      if (sortBy === 'companyName') {
        return sortOrder === 'asc'
          ? a.companyName.localeCompare(b.companyName)
          : b.companyName.localeCompare(a.companyName);
      }

      const numericA =
        sortBy === 'totalEmployees'
          ? a.totalEmployees
          : sortBy === 'totalRides'
            ? a.totalRides
            : a.totalSpend;
      const numericB =
        sortBy === 'totalEmployees'
          ? b.totalEmployees
          : sortBy === 'totalRides'
            ? b.totalRides
            : b.totalSpend;

      return sortOrder === 'asc' ? numericA - numericB : numericB - numericA;
    });
  }, [companies, searchTerm, sortBy, sortOrder]);

  const sortFilterLabel = companySortOptions.find((option) => option.value === sortBy)?.label ?? 'Earnings';

  return (
    <div className="space-y-4">
      {/* Header */}
      {/* <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"> */}
        <PageHeader
          title="Corporate Program"
          subtitle="Manage corporate clients and employee riders."
          right={<CorporateHelpButton onClick={() => setHelpTopic('travel_policy')} label="Program Guidance" />}
        />
      {/* </div> */}

      {/* Stats Cards */}
      {stats && (
        <MetricsGrid>
          <MetricCard label="Companies" value={stats.totalCompanies} note="total onboarded organisations" />
          <MetricCard label="Corporate Users" value={stats.totalCorporateUsers} note="all registered staff riders" />
          {/* <MetricCard label="Linked Accounts" value={stats.linkedUsers} note="users linked to company codes" /> */}
          <MetricCard label="Total Spend" value={formatCurrency(stats.totalCorporateSpend)} note="gross corporate fare value" />
          <MetricCard label={`Our Earnings (${corporateCommissionPct}%)`} value={formatCurrency(platformShareTotal)} note="platform commission share" />
          {/* <MetricCard label={`Driver/Fleet Earnings (${driverFleetPct}%)`} value={formatCurrency(driverOrFleetShareTotal)} note="payout pool after platform cut" /> */}
        </MetricsGrid>
      )}

      <div className="pb-0"/>

      {/* 
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="admin-panel flex min-h-[50px] flex-col justify-center p-4">
            <p className="text-xs text-gray-500">Our Earnings from Corporate Rides ({corporateCommissionPct}%)</p>
            <p className="text-lg font-bold text-gray-900">{formatCurrency(platformShareTotal)}</p>
          </div>
          <div className="admin-panel flex min-h-[50px] flex-col justify-center p-4">
            <p className="text-xs text-gray-500">Driver/Fleet Corporate-Linked Earnings ({driverFleetPct}%)</p>
            <p className="text-lg font-bold text-gray-900">{formatCurrency(driverOrFleetShareTotal)}</p>
          </div>
        </div>
      )} */}

      {/* <div className="mb-2 flex w-full flex-col gap-4 md:flex-row md:items-end">
        <div className="relative w-full md:flex-1">
          <input
            type="text"
            placeholder="Search by company, code, email, or phone..."
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            className="input-corporate rounded-full"
            style={{ paddingLeft: '2.6rem' }}
          />
          <EcorideSearchIcon sx={{ fontSize: 16 }} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        </div>

        <div className="w-full md:w-56">
          <div className="mb-1 flex items-center justify-between">
            <label className="mb-1 block text-xs font-medium text-gray-600">Sort by</label>
            <button
              type="button"
              onClick={() => setSortOrder((current) => (current === 'asc' ? 'desc' : 'asc'))}
              className="mb-1 text-xs underline text-green-600 font-bold"
            >
              {sortOrder === 'asc' ? 'Ascending' : 'Descending'}
            </button>
          </div>
          <SelectorMenu
            menuRef={sortMenu.menuRef}
            isOpen={sortMenu.isOpen}
            selectedLabel={sortFilterLabel}
            options={companySortOptions}
            onToggle={sortMenu.toggleMenu}
            onSelect={(value) => {
              setSortBy(value as CompanySortBy);
              sortMenu.closeMenu();
            }}
            wrapperClassName="w-full"
          />
        </div>
      </div> */}

      {/* Loading */}
      {isLoading && (
        <div className="flex justify-center py-12">
          <div className="animate-spin h-8 w-8 border-b-2 border-accent-600"></div>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && companies?.length === 0 && (
        <div className="text-center py-12 admin-panel">
          <EcorideInfoIcon sx={{ fontSize: 48 }} className="mx-auto text-gray-400" />
          <h3 className="mt-2 text-xs font-medium text-gray-900">No companies yet</h3>
          <p className="mt-1 text-xs text-gray-500">Get started by adding a corporate client.</p>
          <button
            onClick={openCreateModal}
            className="mt-4 inline-flex items-center gap-2 btn-blue"
          >
            <EcorideAddIcon sx={{ fontSize: 20 }} />
            Add Company
          </button>
        </div>
      )}

      {/* Companies list */}
      {companies && companies.length > 0 && filteredCompanies.length === 0 && (
        <div className="admin-panel py-10 text-center">
          <p className="text-xs text-gray-600">No companies match your current search/filter.</p>
        </div>
      )}

      {companies && filteredCompanies.length > 0 && (
        <DataCard>
          <div className="mb-2 flex w-full flex-col gap-2 md:flex-row md:items-end">
            {/* Add Company Button */}
            <button
              onClick={openCreateModal}
              className="inline-flex py-4 items-center gap-2 btn-blue"
            >
              <EcorideAddIcon sx={{ fontSize: 20 }} />
              Add Company
            </button>

            <div className="relative w-full md:flex-1">
              <input
                type="text"
                placeholder="Search by company, code, email, or phone..."
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                className="input-corporate rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <EcorideSearchIcon sx={{ fontSize: 16 }} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            </div>

            <div className="w-full md:w-56">
              <div className="mb-1 flex items-center justify-between">
                <label className="mb-1 block text-xs font-medium text-gray-600">Sort by</label>
                <button
                  type="button"
                  onClick={() => setSortOrder((current) => (current === 'asc' ? 'desc' : 'asc'))}
                  className="mb-1 text-xs underline text-green-600 font-bold"
                >
                  {sortOrder === 'asc' ? 'Ascending' : 'Descending'}
                </button>
              </div>
              <SelectorMenu
                menuRef={sortMenu.menuRef}
                isOpen={sortMenu.isOpen}
                selectedLabel={sortFilterLabel}
                options={companySortOptions}
                onToggle={sortMenu.toggleMenu}
                onSelect={(value) => {
                  setSortBy(value as CompanySortBy);
                  sortMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
            </div>
          </div>

          <DataCardHeader>
            <div className="sr-only">Corporate companies table</div>
          </DataCardHeader>
          <ResponsiveDataSurface
          mobile={filteredCompanies.map((company) => (
            <div key={company.id} className="admin-mobile-data-card">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-gray-900">{company.companyName}</p>
                  <p className="truncate font-mono text-xs text-gray-500">{company.companyCode}</p>
                  {company.contactEmail ? <p className="truncate text-xs text-gray-500">{company.contactEmail}</p> : null}
                </div>
                <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${company.isActive ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                  {company.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-3">
                <div>
                  <p className="admin-mobile-stat-label">Employees</p>
                  <p className="admin-mobile-stat-value font-medium">{company.totalEmployees} <span className="text-xs text-gray-500">({company.activeEmployees} active)</span></p>
                </div>
                <div>
                  <p className="admin-mobile-stat-label">Rides</p>
                  <p className="admin-mobile-stat-value font-medium">{company.totalRides}</p>
                </div>
                <div>
                  <p className="admin-mobile-stat-label">Total Spend</p>
                  <p className="admin-mobile-stat-value font-medium">{formatCurrency(company.totalSpend)}</p>
                </div>
                <div>
                  <p className="admin-mobile-stat-label">Platform</p>
                  <p className="admin-mobile-stat-value font-medium">{formatCurrency(company.totalSpend * corporateCommissionRate)}</p>
                </div>
              </div>

              <div className="mt-2">
                <p className="admin-mobile-stat-label">Driver/Fleet</p>
                <p className="admin-mobile-stat-value font-medium">{formatCurrency(company.totalSpend * (1 - corporateCommissionRate))}</p>
              </div>

              <div className="mt-4 flex items-center justify-end border-t border-gray-100 pt-3">
                <RowActionsMenu
                  items={[
                    { label: 'View details', onSelect: () => openViewModal(company) },
                    { label: 'Upload CSV', onSelect: () => openUploadModal(company) },
                    { label: 'Edit', onSelect: () => openEditModal(company) },
                    { label: 'Delete', tone: 'danger', onSelect: () => handleDelete(company) },
                  ]}
                />
              </div>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable>
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="w-[270px]">Company</StandardHeadCell>
                    <StandardHeadCell className="w-[100px]">Code</StandardHeadCell>
                    <StandardHeadCell className="w-[140px]">Employees</StandardHeadCell>
                    <StandardHeadCell className="w-[80px]">Rides</StandardHeadCell>
                    <StandardHeadCell className="w-[120px]">Total Spend</StandardHeadCell>
                    <StandardHeadCell className="w-[140px]">Platform ({corporateCommissionPct}%)</StandardHeadCell>
                    <StandardHeadCell className="w-[160px]">Driver/Fleet ({driverFleetPct}%)</StandardHeadCell>
                    <StandardHeadCell className="w-[110px]">Status</StandardHeadCell>
                    <StandardHeadCell className="sticky-actions-head w-[140px] text-right">Actions</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border bg-card">
                {filteredCompanies.map((company) => (
                  <tr key={company.id} className="hover:bg-gray-50">
                    <td className="px-4 py-2 whitespace-nowrap">
                      <div>
                        <p className="font-medium text-gray-900">{company.companyName}</p>
                        {company.contactEmail && (
                          <p className="text-xs text-gray-500">{company.contactEmail}</p>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <span className="font-mono text-xs text-gray-600">{company.companyCode}</span>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap">
                      <span className="text-gray-900">{company.totalEmployees}</span>
                      <span className="text-gray-500 text-xs"> ({company.activeEmployees} active)</span>
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-gray-900">
                      {company.totalRides}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-gray-900">
                      {formatCurrency(company.totalSpend)}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-gray-900">
                      {formatCurrency(company.totalSpend * corporateCommissionRate)}
                    </td>
                    <td className="px-4 py-2 whitespace-nowrap text-gray-900">
                      {formatCurrency(company.totalSpend * (1 - corporateCommissionRate))}
                    </td>
                    {/* Status pill */}
                    <td className="px-4 py-2 whitespace-nowrap">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          company.isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                        }`}
                      >
                        {company.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="sticky-actions-cell px-4 py-2 whitespace-nowrap text-right">
                      <RowActionsMenu
                        items={[
                          { label: 'View details', onSelect: () => openViewModal(company) },
                          { label: 'Upload CSV', onSelect: () => openUploadModal(company) },
                          { label: 'Edit', onSelect: () => openEditModal(company) },
                          { label: 'Delete', tone: 'danger', onSelect: () => handleDelete(company) },
                        ]}
                      />
                    </td>
                  </tr>
                ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
        </DataCard>
      )}

      <CorporateHelpPortal
        topic={helpTopic}
        isOpen={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
      />

      {/* Create/Edit Modal */}
      {(modalMode === 'create' || modalMode === 'edit') && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={closeModal}>
          <div className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-4 shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <h3 className="text-base font-semibold text-gray-900 mb-4">
              {modalMode === 'create' ? 'Add New Company' : 'Edit Company'}
            </h3>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Company Name *
                </label>
                <input
                  type="text"
                  value={formData.companyName}
                  onChange={(e) => setFormData({ ...formData, companyName: e.target.value })}
                  required
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-accent-500 focus:border-accent-500"
                  placeholder="Enter company name"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Contact Email
                </label>
                <input
                  type="email"
                  value={formData.contactEmail}
                  onChange={(e) => setFormData({ ...formData, contactEmail: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-accent-500 focus:border-accent-500"
                  placeholder="hr@company.com"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Contact Phone
                </label>
                <input
                  type="tel"
                  value={formData.contactPhone}
                  onChange={(e) => setFormData({ ...formData, contactPhone: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-accent-500 focus:border-accent-500"
                  placeholder="+265912345678"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Billing Address
                </label>
                <textarea
                  value={formData.billingAddress}
                  onChange={(e) => setFormData({ ...formData, billingAddress: e.target.value })}
                  rows={2}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-accent-500 focus:border-accent-500"
                  placeholder="Company billing address"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Tax ID
                </label>
                <input
                  type="text"
                  value={formData.taxId}
                  onChange={(e) => setFormData({ ...formData, taxId: e.target.value })}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-accent-500 focus:border-accent-500"
                  placeholder="Company tax ID"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-full btn-secondary inline-flex items-center gap-2 justify-center disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  className="w-full btn-blue inline-flex items-center gap-2 justify-center disabled:opacity-50"
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? 'Saving...'
                    : modalMode === 'create'
                    ? 'Add Company'
                    : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* View Modal */}
      {modalMode === 'view' && selectedCompany && (
        <CompanyDetailModal company={selectedCompany} onClose={closeModal} />
      )}

      {/* Upload Modal */}
      {modalMode === 'upload' && selectedCompany && (
        <CsvUploadModal company={selectedCompany} onClose={closeModal} />
      )}
    </div>
  );
}

// Company Detail Modal
function CompanyDetailModal({ company, onClose }: { company: Company; onClose: () => void }) {
  // Fetch company users
  const { data: users, isLoading } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.companyUsers(company.id),
    queryFn: () => getCompanyUsers(company.id),
  });

  const formatCurrency = (amount: number) => {
    return formatMoney(amount);
  };

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
        {/* Header */}
        <div className="p-4 border-b border-border">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-xl font-semibold text-gray-900">{company.companyName}</h3>
              <p className="text-xs text-gray-500">Company Code: {company.companyCode}</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
              <EcorideCloseIcon sx={{ fontSize: 18 }} className="text-gray-500" />
            </button>
          </div>

          {/* Company stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
            <div>
              <p className="text-base font-bold text-accent-600">{company.totalEmployees}</p>
              <p className="text-xs text-gray-500">Total Employees</p>
            </div>
            <div>
              <p className="text-base font-bold text-green-600">{company.activeEmployees}</p>
              <p className="text-xs text-gray-500">Active Employees</p>
            </div>
            <div>
              <p className="text-base font-bold text-accent-600">{company.totalRides}</p>
              <p className="text-xs text-gray-500">Total Rides</p>
            </div>
            <div>
              <p className="text-base font-bold text-accent-600">{formatCurrency(company.totalSpend)}</p>
              <p className="text-xs text-gray-500">Total Spend</p>
            </div>
          </div>
        </div>

        {/* Users list */}
        <div className="flex-1 overflow-y-auto p-4">
          <h4 className="font-medium text-gray-900 mb-4">Corporate Users</h4>

          {isLoading && (
            <div className="flex justify-center py-8">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent-600"></div>
            </div>
          )}

          {!isLoading && users?.length === 0 && (
            <p className="text-center text-gray-500 py-8">
              No users yet. Upload a CSV to add employees.
            </p>
          )}

          {users && users.length > 0 && (
            <ResponsiveDataSurface
              className="shadow-none"
              mobile={users.map((user) => (
                <div key={user.id} className="admin-mobile-data-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-900">{user.firstName} {user.lastName}</p>
                      <ContactCell
                        email={user.email}
                        phone={user.phone}
                        primaryClassName="text-xs text-gray-500"
                        secondaryClassName="text-xs text-gray-500"
                        fallbackText="-"
                      />
                      {user.employeeId ? <p className="text-xs text-gray-400">ID: {user.employeeId}</p> : null}
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${user.isLinked ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'}`}>
                      {user.isLinked ? 'Linked' : 'Not Linked'}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <div>
                      <p className="admin-mobile-stat-label">Department</p>
                      <p className="admin-mobile-stat-value">{user.department || '-'}</p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">Rides</p>
                      <p className="admin-mobile-stat-value">{user.totalRides}</p>
                    </div>
                    <div className="col-span-2">
                      <p className="admin-mobile-stat-label">Spend</p>
                      <p className="admin-mobile-stat-value font-medium">{formatCurrency(user.totalSpend)}</p>
                    </div>
                  </div>
                </div>
              ))}
              desktop={
                <TableSurface>
                  <StandardTable>
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell className="w-[240px]">Name</StandardHeadCell>
                        <StandardHeadCell className="w-[240px]">Contact</StandardHeadCell>
                        <StandardHeadCell className="w-[160px]">Department</StandardHeadCell>
                        <StandardHeadCell className="w-[120px]">Linked</StandardHeadCell>
                        <StandardHeadCell className="w-[120px]">Rides</StandardHeadCell>
                        <StandardHeadCell className="w-[120px]">Spend</StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border bg-card">
                  {users.map((user) => (
                    <tr key={user.id}>
                      <td className="px-4 py-2">
                        <div>
                          <p className="font-medium text-gray-900">
                            {user.firstName} {user.lastName}
                          </p>
                          {user.employeeId && (
                            <p className="text-xs text-gray-500">ID: {user.employeeId}</p>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-2">
                        <ContactCell
                          email={user.email}
                          phone={user.phone}
                          primaryClassName="text-xs text-gray-600"
                          secondaryClassName="text-xs text-gray-500"
                          fallbackText="-"
                        />
                      </td>
                      <td className="px-4 py-2 text-xs text-gray-600">{user.department || '-'}</td>
                      <td className="px-4 py-2">
                        <span
                          className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                            user.isLinked ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {user.isLinked ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td className="px-4 py-2 text-xs text-gray-900">{user.totalRides}</td>
                      <td className="px-4 py-2 text-xs text-gray-900">{formatCurrency(user.totalSpend)}</td>
                    </tr>
                  ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

// XLSX Upload Modal
function CsvUploadModal({ company, onClose }: { company: Company; onClose: () => void }) {
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);

  // Fetch import history
  const { data: imports } = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.csvImports(company.id),
    queryFn: () => getCsvImportHistory(company.id),
  });

  // Upload mutation
  const uploadMutation = useMutation({
    mutationFn: (file: File) => uploadCorporateXlsx(company.id, file),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.csvImports(company.id) });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.companyUsers(company.id) });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.companies });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.corporateAdmin.stats });
      setSelectedFile(null);
    },
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.name.toLowerCase().endsWith('.xlsx')) {
      setSelectedFile(file);
    }
  };

  const handleUpload = () => {
    if (selectedFile) {
      uploadMutation.mutate(selectedFile);
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      await downloadCorporateXlsxTemplate();
    } catch (error) {
      console.error('Failed to download template:', error);
    }
  };

  const formatDate = (dateStr: string) => {
    return formatAdminDate(dateStr, { locale: 'en-US', mode: 'dateTimeWithYear' });
  };

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
        {/* Header */}
        <div className="p-4 border-b border-border">
          <div className="flex items-start justify-between">
            <div>
              <h3 className="text-xl font-semibold text-gray-900">Upload Employee XLSX</h3>
              <p className="text-xs text-gray-500">{company.companyName}</p>
            </div>
            <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg">
              <EcorideCloseIcon sx={{ fontSize: 18 }} className="text-gray-500" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Download template */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <EcorideInfoIcon sx={{ fontSize: 18 }} className="mt-0.5 text-blue-600" />
              <div className="flex-1">
                <p className="text-xs text-blue-800">
                  Download the XLSX template to see the required format. Include columns: phone, first_name, last_name, email, employee_id, department, job_title.
                </p>
                <button
                  onClick={handleDownloadTemplate}
                  className="mt-2 text-xs font-medium text-blue-600 hover:text-blue-800"
                >
                  Download Template →
                </button>
              </div>
            </div>
          </div>

          {/* Upload area */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
              dragOver
                ? 'border-accent-500 bg-accent-50'
                : 'border-gray-300 hover:border-accent-400 hover:bg-gray-50'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx"
              onChange={handleFileSelect}
              className="hidden"
            />
            <EcorideArrowUpIcon sx={{ fontSize: 48 }} className="mx-auto text-gray-400" />
            <p className="mt-2 text-xs text-gray-600">
              {selectedFile ? selectedFile.name : 'Click to select or drag and drop an XLSX file'}
            </p>
          </div>

          {/* Selected file */}
          {selectedFile && (
            <div className="flex items-center justify-between bg-gray-50 rounded-lg p-4">
              <div className="flex items-center gap-3">
                <EcorideInfoIcon sx={{ fontSize: 28 }} className="text-accent-600" />
                <div>
                  <p className="font-medium text-gray-900">{selectedFile.name}</p>
                  <p className="text-xs text-gray-500">{(selectedFile.size / 1024).toFixed(1)} KB</p>
                </div>
              </div>
              <button
                onClick={handleUpload}
                disabled={uploadMutation.isPending}
                className="px-4 py-2 bg-accent-600 text-white rounded-lg hover:bg-accent-700 disabled:opacity-50 font-medium text-xs"
              >
                {uploadMutation.isPending ? 'Uploading...' : 'Upload'}
              </button>
            </div>
          )}

          {/* Upload result */}
          {uploadMutation.isSuccess && uploadMutation.data && (
            <div className="bg-green-50 border border-green-200 rounded-lg p-4">
              <p className="text-xs text-green-800">
                ✓ Successfully processed {uploadMutation.data.successfulRows} of {uploadMutation.data.totalRows} rows
                {uploadMutation.data.failedRows > 0 && ` (${uploadMutation.data.failedRows} failed)`}
              </p>
            </div>
          )}

          {uploadMutation.isError && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4">
              <p className="text-xs text-red-800">
                Failed to upload CSV. Please check the format and try again.
              </p>
            </div>
          )}

          {/* Import history */}
          {imports && imports.length > 0 && (
            <div>
              <h4 className="font-medium text-gray-900 mb-3">Import History</h4>
              <div className="space-y-2">
                {imports.slice(0, 5).map((imp) => (
                  <div
                    key={imp.id}
                    className="flex items-center justify-between bg-gray-50 rounded-lg p-3 text-xs"
                  >
                    <div>
                      <p className="font-medium text-gray-900">{imp.filename}</p>
                      <p className="text-xs text-gray-500">{formatDate(imp.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <span
                        className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          imp.status === 'completed'
                            ? 'bg-green-100 text-green-800'
                            : imp.status === 'failed'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-yellow-100 text-yellow-800'
                        }`}
                      >
                        {imp.status}
                      </span>
                      <p className="text-xs text-gray-500 mt-1">
                        {imp.successfulRows}/{imp.totalRows} rows
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-border">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

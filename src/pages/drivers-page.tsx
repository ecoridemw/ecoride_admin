import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { getDrivers, deactivateDriver, activateDriver, getStats } from '../api';
import { ContactCell, ResponsiveDataSurface, ScrollableTabNav, SelectorMenu, type ScrollableTabNavItem } from '../components';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { ListDriversQuery } from '../types';
import { adminPollingTiers, adminQueryKeys } from '../utils/admin-query';

const driverStatusFilterOptions = [
  { value: '', label: 'All' },
  { value: 'online', label: 'Online' },
  { value: 'offline', label: 'Offline' },
  { value: 'busy', label: 'Busy' },
  { value: 'on_trip', label: 'On Trip' },
];

const driverSortOptions = [
  { value: 'created_at', label: 'Newest' },
  { value: 'name', label: 'Name' },
  { value: 'rating', label: 'Rating' },
  { value: 'trips', label: 'Trips' },
  { value: 'vehicles', label: 'Vehicles' },
];

const corporateFilterOptions = [
  { value: '', label: 'All' },
  { value: 'true', label: 'Corporate' },
  { value: 'false', label: 'Individual' },
];

export default function DriversPage() {
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const viewParam = (searchParams.get('view') ?? '').toLowerCase();
  const view: 'active' | 'deactivated' = viewParam === 'deactivated' ? 'deactivated' : 'active';
  const isActiveView = view === 'active';

  const [query, setQuery] = useState<ListDriversQuery & { approvalStatus?: string }>({
    page: 1,
    pageSize: 10,
    sortBy: 'created_at',
    sortOrder: 'desc',
    isActive: true,
    approvalStatus: 'approved',
  });
  const [searchInput, setSearchInput] = useState('');
  const statusFilterMenu = useDropdownMenu();
  const corporateFilterMenu = useDropdownMenu();
  const sortMenu = useDropdownMenu();

  useEffect(() => {
    setQuery((prev) => ({
      ...prev,
      isActive: isActiveView,
      approvalStatus: isActiveView ? 'approved' : undefined,
      page: 1,
    }));
  }, [isActiveView]);

  const { data, isLoading, error } = useQuery({
    queryKey: adminQueryKeys.drivers.list(query),
    queryFn: () => getDrivers(query),
  });

  const { data: stats } = useQuery({
    queryKey: adminQueryKeys.stats.all,
    queryFn: getStats,
    refetchInterval: adminPollingTiers.frequent,
  });

  const activeDriversCount = stats?.activeDrivers ?? (isActiveView ? data?.totalCount : undefined);
  const deactivatedDriversCount = stats
    ? Math.max(stats.totalDrivers - stats.activeDrivers, 0)
    : (!isActiveView ? data?.totalCount : undefined);
  const tabs: ScrollableTabNavItem<'active' | 'deactivated'>[] = [
    {
      value: 'active',
      label: 'Active Drivers',
      count: activeDriversCount,
    },
    {
      value: 'deactivated',
      label: 'Deactivated/Removed',
      count: deactivatedDriversCount,
    },
  ];

  const deactivateMutation = useMutation({
    mutationFn: deactivateDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
    },
  });

  const activateMutation = useMutation({
    mutationFn: activateDriver,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.drivers.all });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.stats.all });
    },
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setQuery((prev) => ({ ...prev, search: searchInput, page: 1 }));
  };

  const handleStatusFilter = (status: string) => {
    setQuery((prev) => ({ ...prev, status: status || undefined, page: 1 }));
  };

  const handleSortFilter = (sortValue: string) => {
    const preferredSortOrder: Record<string, 'asc' | 'desc'> = {
      created_at: 'desc',
      name: 'asc',
      rating: 'desc',
      trips: 'desc',
      vehicles: 'desc',
    };

    setQuery((prev) => ({
      ...prev,
      sortBy: sortValue,
      sortOrder: preferredSortOrder[sortValue] ?? prev.sortOrder ?? 'desc',
      page: 1,
    }));
  };

  const handleCorporateFilter = (corporateValue: string) => {
    setQuery((prev) => ({
      ...prev,
      isCorporateDriver: corporateValue === '' ? undefined : corporateValue === 'true',
      page: 1,
    }));
  };

  const firstLetterUpper = (str: string) => {
    return str.charAt(0).toUpperCase() + str.slice(1);
  };

  // Helper functions to determine badge classes based on driver properties
  const getCorporateBadge = (isCorporate: boolean) => {
    return isCorporate ? 'badge-blue' : 'badge-gray';
  };

  // Mapping of driver statuses to badge classes
  const getStatusBadge = (status: string) => {
    const badges: Record<string, string> = {
      online: 'badge-green',
      offline: 'badge-gray',
      busy: 'badge-yellow',
      on_trip: 'badge-blue',
    };
    return badges[status] || 'badge-gray';
  };

  const statusFilterLabel = driverStatusFilterOptions.find((option) => option.value === (query.status || ''))?.label ?? 'All';
  const corporateFilterLabel = corporateFilterOptions.find((option) => option.value === (query.isCorporateDriver === undefined ? '' : String(query.isCorporateDriver)))?.label ?? 'All';
  const sortFilterLabel = driverSortOptions.find((option) => option.value === (query.sortBy || 'created_at'))?.label ?? 'Newest';

  const displayedDrivers = useMemo(() => {
    const filteredDrivers = (data?.drivers ?? []).filter((driver) =>
      query.isCorporateDriver === undefined ? true : driver.isCorporateDriver === query.isCorporateDriver
    );
    const drivers = [...filteredDrivers];
    const sortBy = query.sortBy ?? 'created_at';
    const isAsc = (query.sortOrder ?? 'desc') === 'asc';
    const direction = isAsc ? 1 : -1;

    const compareText = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' });

    drivers.sort((a, b) => {
      switch (sortBy) {
        case 'name': {
          return compareText(a.fullName ?? '', b.fullName ?? '') * direction;
        }
        case 'rating': {
          return ((a.rating ?? 0) - (b.rating ?? 0)) * direction;
        }
        case 'trips': {
          return ((a.totalTrips ?? 0) - (b.totalTrips ?? 0)) * direction;
        }
        case 'vehicles': {
          return ((a.vehicleCount ?? 0) - (b.vehicleCount ?? 0)) * direction;
        }
        case 'created_at':
        default: {
          const aTime = new Date(a.createdAt ?? 0).getTime();
          const bTime = new Date(b.createdAt ?? 0).getTime();
          return (aTime - bTime) * direction;
        }
      }
    });

    return drivers;
  }, [data?.drivers, query.isCorporateDriver, query.sortBy, query.sortOrder]);

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 p-4">
        <p className="text-red-600">Failed to load drivers</p>
      </div>
    );
  }

  return (
    <div>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between mb-4">
        {/* Header */}
        <div>
          <h1 className="ecoride-header">
            {isActiveView ? 'Drivers' : 'Deactivated Drivers'}
          </h1>
          <p className="text-xs text-gray-600">
            {isActiveView
              ? 'List of all drivers, you can click to see their details'
              : 'Drivers that have been deactivated'}
          </p>
        </div>
      </div>
        
      <div className="flex flex-col gap-4">
        {/* Tabs */}
        <div className="mb-0 flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
          <ScrollableTabNav
            className="flex-1"
            items={tabs}
            activeValue={view}
            onChange={(nextView) => {
              const next = new URLSearchParams(searchParams);
              next.set('view', nextView);
              setSearchParams(next, { replace: true });
            }}
          />
          <Link to="/drivers/new" className="btn-green flex items-center gap-2 self-start xl:self-auto">
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
            Register New Driver
          </Link>
        </div>
      </div>

      {/* Alerts */}
      {/* {((stats?.pendingApprovalCount ?? 0) > 0 || (stats?.pendingKycCount ?? 0) > 0 || (stats?.expiringLicensesCount ?? 0) > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          {(stats?.pendingApprovalCount ?? 0) > 0 && (
            <Link to="/pending-approvals" className="bg-white border border-gray-200 border-l-4 border-l-orange-400 p-4 hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-orange-100 relative rounded-full justify-center flex items-center">
                  <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z"
                    />
                  </svg>
                  <span className="absolute -top-2   -right-1 bg-orange-500 text-white text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full">
                    {stats?.pendingApprovalCount}
                  </span>
                </div>
                <div>
                  <h3 className="text-xs font-medium text-gray-900">Pending Approvals</h3>
                  <p className="text-sm text-gray-500">{stats?.pendingApprovalCount} drivers awaiting review</p>
                </div>
              </div>
            </Link>
          )}
          {(stats?.pendingKycCount ?? 0) > 0 && (
            <Link to="/pending-approvals" className="bg-white border border-gray-200 border-l-4 border-l-orange-400 p-4 hover:shadow-md transition-shadow">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-yellow-100 relative rounded-full justify-center flex items-center">
                  <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
                    />
                  </svg>
                  <span className="absolute -top-2 -right-1 bg-yellow-500 text-white text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full">
                    {stats?.pendingKycCount}
                  </span>
                </div>
                <div>
                  <h3 className="text-xs font-medium text-gray-900">Pending KYC</h3>
                  <p className="text-sm text-gray-500">{stats?.pendingKycCount} drivers need verification</p>
                </div>
              </div>
            </Link>
          )}
          {(stats?.expiringLicensesCount ?? 0) > -1 && (
            <div className="bg-white border border-gray-200 border-l-4 border-l-[#FF0000] p-4">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-100 relative rounded-full justify-center flex items-center">
                  <svg className="w-5 h-5 text-[#FF0000]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  <span className="absolute -top-2 -right-1 bg-red-500 text-white text-xs font-bold w-5 h-5 flex items-center justify-center rounded-full">
                    {stats?.expiringLicensesCount}
                  </span>
                </div>
                <div>
                  <h3 className="text-xs font-medium text-gray-900">Expiring Licenses</h3>
                  <p className="text-sm text-gray-500">{stats?.expiringLicensesCount} licenses expire in 30 days</p>
                </div>
              </div>
            </div>
          )}
        </div>
      )} */}


      <div className="grid grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-2 mb-0 max-w-xl">
        <div className="flex min-h-[50px] flex-col justify-center px-4 pt-4">
          <div className="ecoride-data-label">Total Drivers</div>
          <div className="ecoride-data-value">{stats?.totalDrivers ?? '—'}</div>
        </div>
        <div className="flex min-h-[50px] flex-col justify-center px-4 pt-4">
          <div className="ecoride-data-label">Active Drivers</div>
          <div className="ecoride-data-value">{stats?.activeDrivers ?? '—'}</div>
        </div>
        <div className="flex min-h-[50px] flex-col justify-center px-4 pt-4">
          <div className="ecoride-data-label">Online Drivers</div>
          <div className="ecoride-data-value">{stats?.onlineDrivers ?? '—'}</div>
        </div>
        <div className="flex min-h-[50px] flex-col justify-center px-4 pt-4">
          <div className="ecoride-data-label">On Trip</div>
          <div className="ecoride-data-value">{stats?.onTripDrivers ?? '—'}</div>
        </div>
      </div>

      {/* Filters */}
      <div className="mb-4 w-full flex">
        <div className="flex w-full flex-col gap-2 md:flex-row md:items-end">
          <form onSubmit={handleSearch} className="w-full">
            <div className="relative w-full">
              <input
                type="text"
                placeholder="Search by name, email, or license..."
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                className="input rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </form>
          <div className="w-full md:w-56">
            <label className="mb-1 block text-xs font-medium text-gray-600">Filter by Driver Status</label>
            <SelectorMenu
              menuRef={statusFilterMenu.menuRef}
              isOpen={statusFilterMenu.isOpen}
              selectedLabel={statusFilterLabel}
              options={driverStatusFilterOptions}
              onToggle={statusFilterMenu.toggleMenu}
              onSelect={(value) => {
                handleStatusFilter(value);
                statusFilterMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />
          </div>
          <div className="w-full md:w-56">
            <label className="mb-1 block text-xs font-medium text-gray-600">Sort by</label>
            <SelectorMenu
              menuRef={sortMenu.menuRef}
              isOpen={sortMenu.isOpen}
              selectedLabel={sortFilterLabel}
              options={driverSortOptions}
              onToggle={sortMenu.toggleMenu}
              onSelect={(value) => {
                handleSortFilter(value);
                sortMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />
          </div>
          <div className="w-full md:w-56">
            <label className="mb-1 block text-xs font-medium text-gray-600">Corporate Status</label>
            <SelectorMenu
              menuRef={corporateFilterMenu.menuRef}
              isOpen={corporateFilterMenu.isOpen}
              selectedLabel={corporateFilterLabel}
              options={corporateFilterOptions}
              onToggle={corporateFilterMenu.toggleMenu}
              onSelect={(value) => {
                handleCorporateFilter(value);
                corporateFilterMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />
          </div>
        </div>
      </div>

      {/* Table */}
        {isLoading ? (
          <div className="card p-0">
            <div className="flex items-center justify-center h-64">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
            </div>
          </div>
        ) : (
          <>
            <ResponsiveDataSurface
              mobile={displayedDrivers.map((driver) => (
                <div key={driver.id} className="admin-mobile-data-card">
                  <div className="flex flex-col gap-2">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary-100">
                        {driver.profilePictureUrl ? (
                          <img src={driver.profilePictureUrl} alt="" className="h-10 w-10 rounded-full object-cover" />
                        ) : (
                          <span className="text-xs font-medium text-primary-700">
                            {driver.fullName
                              .split(' ')
                              .map((n) => n[0])
                              .join('')}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <Link to={`/drivers/${driver.id}`} className="block truncate text-sm font-medium text-gray-900 hover:text-primary-600">
                          {driver.fullName}
                        </Link>
                        <ContactCell
                          email={driver.email}
                          phone={driver.phone}
                          primaryClassName="truncate text-xs text-gray-500"
                          secondaryClassName="truncate text-xs text-gray-500"
                          fallbackText="-"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2">
                      <div className="truncate text-xs text-gray-500">{driver.licenseNumber}</div>

                      <div className="flex items-center gap-2">
                        {driver.isActive ? <span className={`badge ${getStatusBadge(driver.status)}`}>{firstLetterUpper(driver.status)}</span> : <span className="badge badge-red">Inactive</span>}
                      </div>

                      <div className="flex items-center gap-2">
                        {driver.isActive ? <span className={`badge ${getCorporateBadge(driver.isCorporateDriver)}`}>{driver.isCorporateDriver ? 'Corporate' : 'Individual'}</span> : <span className="badge badge-red">Inactive</span>}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <div className="flex items-center gap-1">
                        <svg className="h-4 w-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                          <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                        </svg>
                        <span className="text-xs text-gray-700">{driver.rating.toFixed(2)}</span>
                      </div>

                      <div className="text-xs text-gray-500">Trips {driver.totalTrips}</div>
                      <div className="text-xs text-gray-500">Vehicles {driver.vehicleCount}</div>

                      <div className="ml-auto flex items-center gap-2">
                        <Link to={`/drivers/${driver.id}`} className="admin-icon-button text-blue-600 hover:text-blue-900" title="View driver">
                          <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                        </Link>
                        {driver.isActive ? (
                          <button
                            onClick={() => {
                              if (confirm('Are you sure you want to deactivate this driver?')) {
                                deactivateMutation.mutate(driver.id);
                              }
                            }}
                            className="admin-icon-button text-red-600 hover:text-red-800"
                            disabled={deactivateMutation.isPending}
                            title="Deactivate driver"
                          >
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                            </svg>
                          </button>
                        ) : (
                          <button
                            onClick={() => activateMutation.mutate(driver.id)}
                            className="admin-icon-button text-green-600 hover:text-green-800"
                            disabled={activateMutation.isPending}
                            title="Activate driver"
                          >
                            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              desktop={
                <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] table-fixed">
                  <thead className="bg-teal-600/80 text-white">
                    <tr>
                      <th className="w-[360px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Driver</th>
                      <th className="w-[160px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">License</th>
                      <th className="w-[90px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Status</th>
                      <th className="w-[90px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Corporate</th>
                      <th className="w-[90px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Rating</th>
                      <th className="w-[70px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Trips</th>
                      <th className="w-[80px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Vehicles</th>
                      <th className="w-[130px] px-4 py-2 text-right text-xs font-semibold uppercase tracking-[0.16em]">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {displayedDrivers.map((driver) => (
                      <tr key={driver.id} className="hover:bg-gray-50">
                        {/* Driver */}
                        <td className="w-[360px] px-4 py-2 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center">
                              {driver.profilePictureUrl ? (
                                <img src={driver.profilePictureUrl} alt="" className="w-10 h-10 rounded-full object-cover" />
                              ) : (
                                <span className="text-primary-700 font-medium text-xs">
                                  {driver.fullName
                                    .split(' ')
                                    .map((n) => n[0])
                                    .join('')}
                                </span>
                              )}
                            </div>
                            <div>
                              <Link to={`/drivers/${driver.id}`} className="font-medium text-gray-900 hover:text-primary-600">
                                {driver.fullName}
                              </Link>
                              <ContactCell
                                email={driver.email}
                                phone={driver.phone}
                                primaryClassName="truncate text-xs text-gray-500"
                                secondaryClassName="truncate text-xs text-gray-500"
                                fallbackText="-"
                              />
                            </div>
                          </div>
                        </td>
                        {/* License */}
                        <td className="w-[160px] px-4 py-2 whitespace-nowrap text-xs text-gray-500 font-mono">{driver.licenseNumber}</td>
                        {/* Status */}
                        <td className="w-[90px] px-4 py-2 whitespace-nowrap">
                          {driver.isActive && <span className={`badge ${getStatusBadge(driver.status)}`}>{firstLetterUpper(driver.status)}</span>}
                          {!driver.isActive && <span className="badge badge-red ml-2">Inactive</span>}
                        </td>
                        {/* Corporate */}
                        <td className="w-[90px] px-4 py-2 whitespace-nowrap">
                          {driver.isActive && <span className={`badge ${getCorporateBadge(driver.isCorporateDriver)}`}>{driver.isCorporateDriver ? 'Corporate' : 'Individual'}</span>}
                          {!driver.isActive && <span className="badge badge-red ml-2">Inactive</span>}
                        </td>
                        {/* Rating */}
                        <td className="w-[90px] px-4 py-2 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <svg className="w-4 h-4 text-yellow-400" fill="currentColor" viewBox="0 0 20 20">
                              <path d="M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.07 3.292a1 1 0 00.95.69h3.462c.969 0 1.371 1.24.588 1.81l-2.8 2.034a1 1 0 00-.364 1.118l1.07 3.292c.3.921-.755 1.688-1.54 1.118l-2.8-2.034a1 1 0 00-1.175 0l-2.8 2.034c-.784.57-1.838-.197-1.539-1.118l1.07-3.292a1 1 0 00-.364-1.118L2.98 8.72c-.783-.57-.38-1.81.588-1.81h3.461a1 1 0 00.951-.69l1.07-3.292z" />
                            </svg>
                            <span className="text-xs text-gray-700">{driver.rating.toFixed(2)}</span>
                          </div>
                        </td>
                        {/* Total Trips */}
                        <td className="w-[70px] px-4 py-2 whitespace-nowrap text-xs text-gray-500">{driver.totalTrips}</td>
                        {/* Vehicle Count */}
                        <td className="w-[80px] px-4 py-2 whitespace-nowrap text-xs text-gray-500">{driver.vehicleCount}</td>
                        {/* Actions */}
                        <td className="w-[130px] px-4 py-2 whitespace-nowrap text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Link
                              to={`/drivers/${driver.id}`}
                              className="text-blue-600 hover:text-blue-900"
                              title="View"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </Link>
                              {/* {driver.isActive ? (
                            <button
                              onClick={() => { 
                                if (window.confirm(`Delete "${config.key}"?`)) 
                                deleteConfigMutation.mutate(config.key); 
                              }} 
                              className="text-red-600 hover:text-red-900"
                              title="Delete"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>

                            <Link to={`/drivers/${driver.id}`} className="text-primary-600 hover:text-primary-800">
                              View
                            </Link> */}
                            {driver.isActive ? (
                              <button
                                onClick={() => {
                                  if (confirm('Are you sure you want to deactivate this driver?')) {
                                    deactivateMutation.mutate(driver.id);
                                  }
                                }}
                                className="text-red-600 hover:text-red-800"
                                disabled={deactivateMutation.isPending}
                              >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              </button>
                            ) : (
                              <button
                                onClick={() => activateMutation.mutate(driver.id)}
                                className="text-green-600 hover:text-green-800"
                                disabled={activateMutation.isPending}
                              >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                              </svg>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                </div>
              }
            />

            {/* Empty state */}
            {displayedDrivers.length === 0 && (
              <div className="text-center py-12">
                <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <h3 className="mt-2 text-xs font-medium text-gray-900">No drivers found</h3>
                <p className="mt-1 text-xs text-gray-500">
                  {query.search ? 'Try adjusting your search or filters.' : 'Get started by registering a new driver.'}
                </p>
                <div className="mt-6">
                  <Link to="/drivers/new" className="btn-primary">
                    Register Driver
                  </Link>
                </div>
              </div>
            )}

            {/* Pagination */}
            {data && data.totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-gray-200">
                <p className="text-xs text-gray-500">
                  Showing {((data.page - 1) * data.pageSize) + 1} to {Math.min(data.page * data.pageSize, data.totalCount)} of {data.totalCount} drivers
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() => setQuery({ ...query, page: query.page! - 1 })}
                    disabled={!data.hasPreviousPage}
                    className="btn-secondary disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() => setQuery({ ...query, page: query.page! + 1 })}
                    disabled={!data.hasNextPage}
                    className="btn-secondary disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
    </div>
  );
}

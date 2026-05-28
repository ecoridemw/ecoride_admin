import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { getAdminUsers } from '../api';
import { ContactCell, ResponsiveDataSurface, SelectorMenu } from '../components';
import { useAuth } from '../context/auth-context';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { AdminUserSummary, ListAdminUsersQuery } from '../types';
import { hasAdminTier } from '../utils/admin-access';
import { EcorideAddIcon } from '@/icons-barrel';

const adminRoleFilterOptions = [
  { value: '', label: 'All admin tiers' },
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'fleet_manager', label: 'Fleet Manager' },
  { value: 'corporate_admin', label: 'Corporate Admin' },
];

// Helper functions to convert admin role to display labels and badge colors
function getAdminRoleLabel(role: AdminUserSummary['adminRole']) {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'fleet_manager':
      return 'Fleet Manager';
    case 'corporate_admin':
      return 'Corporate Admin';
    default:
      return 'Admin';
  }
}

// Assign badge colors based on admin role
function getAdminRoleBadge(role: AdminUserSummary['adminRole']) {
  switch (role) {
    case 'super_admin':
      return 'badge-red';
    case 'fleet_manager':
      return 'badge-green';
    case 'corporate_admin':
      return 'badge-yellow';
    default:
      return 'badge-blue';
  }
}

function getScopeLabel(user: AdminUserSummary) {
  if (user.adminRole === 'fleet_manager') {
    return user.fleetName ? `Fleet: ${user.fleetName}` : 'Fleet not assigned';
  }

  if (user.adminRole === 'corporate_admin') {
    return user.companyName ? `Company: ${user.companyName}` : 'Company not assigned';
  }

  return 'Platform-wide access';
}

function getInitials(user: AdminUserSummary) {
  const firstInitial = user.firstName?.[0] ?? '';
  const lastInitial = user.lastName?.[0] ?? '';
  const fallback = user.email?.[0] ?? 'A';
  return `${firstInitial}${lastInitial}`.trim() || fallback.toUpperCase();
}

export default function SuperAdminPage() {
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const [query, setQuery] = useState<ListAdminUsersQuery>({
    page: 1,
    pageSize: 10,
    sortBy: 'created_at',
    sortOrder: 'desc',
  });
  const [searchInput, setSearchInput] = useState('');
  const adminRoleMenu = useDropdownMenu();

  const { data, isLoading, error } = useQuery({
    queryKey: ['adminUsers', query],
    queryFn: () => getAdminUsers(query),
    enabled: isSuperAdmin,
  });

  if (!isSuperAdmin) {
    return <Navigate to="/" replace />;
  }

  const navigate = useNavigate();

  const adminRoleFilterLabel = adminRoleFilterOptions.find((option) => option.value === (query.adminRole ?? ''))?.label ?? 'All admin tiers';

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setQuery((previous) => ({
      ...previous,
      search: searchInput.trim() || undefined,
      page: 1,
    }));
  };

  const handleAdminRoleFilter = (value: string) => {
    setQuery((previous) => ({
      ...previous,
      adminRole: value ? (value as ListAdminUsersQuery['adminRole']) : undefined,
      page: 1,
    }));
  };

  if (error) {
    return (
      <div className="bg-red-50 border border-red-200 p-4">
        <p className="text-red-600">Failed to load admin users</p>
      </div>
    );
  }

  return (
    <div>
      {/* Header div */}
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="ecoride-header">Super Admin</h1>
          <p className="text-xs text-gray-600">
            Review super admins, admins, fleet managers, and corporate admins. This directory is read-only for now.
          </p>
        </div>
      </div>

      {/* BTN */}
      <button 
        onClick={() => navigate("/grant-admin")} 
        className="btn-green flex items-center gap-2 mb-4"
      >
        <EcorideAddIcon sx={{ fontSize: 20 }} />
        Grant Admin Access
      </button>

      {/* Search & Filter */}
      <div className="mb-4 w-full flex">
        <div className="flex flex-col md:flex-row gap-2 w-full">
          <form onSubmit={handleSearch} className="w-full md:w-3/4 lg:w-3/4">
            <div className="relative w-full">
              <input
                type="text"
                placeholder="Search by name, email, or phone..."
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                className="input rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <svg className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
          </form>
          <div className="w-full md:w-1/4 lg:w-1/4">
            <SelectorMenu
              menuRef={adminRoleMenu.menuRef}
              isOpen={adminRoleMenu.isOpen}
              selectedLabel={adminRoleFilterLabel}
              options={adminRoleFilterOptions}
              onToggle={adminRoleMenu.toggleMenu}
              onSelect={(value) => {
                handleAdminRoleFilter(value);
                adminRoleMenu.closeMenu();
              }}
              wrapperClassName="w-full"
            />
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="card p-0">
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
          </div>
        </div>
      ) : (
        <>
          <ResponsiveDataSurface
            mobile={data?.users.map((adminUser) => (
              <div key={adminUser.id} className="admin-mobile-data-card">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden">
                    {adminUser.profilePictureUrl ? (
                      <img src={adminUser.profilePictureUrl} alt="" className="w-10 h-10 rounded-full object-cover" />
                    ) : (
                      <span className="text-primary-700 font-medium text-xs">{getInitials(adminUser)}</span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-gray-900">{adminUser.fullName || adminUser.email}</p>
                      <span className={`badge ${getAdminRoleBadge(adminUser.adminRole)}`}>{getAdminRoleLabel(adminUser.adminRole)}</span>
                    </div>
                    <ContactCell
                      email={adminUser.email}
                      phone={adminUser.phone}
                      primaryClassName="text-xs text-gray-500 truncate"
                      secondaryClassName="text-xs text-gray-500 truncate"
                      fallbackText="-"
                    />
                    <p className="mt-2 text-xs text-gray-600">{getScopeLabel(adminUser)}</p>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <span className={`badge ${adminUser.isActive ? 'badge-green' : 'badge-gray'}`}>
                        {adminUser.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-gray-500">Created {adminUser.createdAtSAST}</p>
                  </div>
                </div>
              </div>
            ))}
            desktop={
              <div className="overflow-x-auto">
                <table className="w-full min-w-[980px] table-fixed">
                  <thead className="bg-teal-600/80 text-white">
                    <tr>
                      <th className="w-[340px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Admin User</th>
                      <th className="w-[160px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Tier</th>
                      <th className="w-[220px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Scope</th>
                      <th className="w-[130px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Status</th>
                      <th className="w-[190px] px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Created</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {data?.users.map((adminUser) => (
                      <tr key={adminUser.id} className="hover:bg-gray-50">
                        <td className="px-4 py-2 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center overflow-hidden">
                              {adminUser.profilePictureUrl ? (
                                <img src={adminUser.profilePictureUrl} alt="" className="w-10 h-10 rounded-full object-cover" />
                              ) : (
                                <span className="text-primary-700 font-medium text-xs">{getInitials(adminUser)}</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-medium text-gray-900 truncate">{adminUser.fullName || adminUser.email}</p>
                              <ContactCell
                                email={adminUser.email}
                                phone={adminUser.phone}
                                primaryClassName="text-xs text-gray-500 truncate"
                                secondaryClassName="text-xs text-gray-500 truncate"
                                fallbackText="-"
                              />
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <span className={`badge ${getAdminRoleBadge(adminUser.adminRole)}`}>{getAdminRoleLabel(adminUser.adminRole)}</span>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-xs text-gray-600">{getScopeLabel(adminUser)}</td>
                        <td className="px-4 py-2 whitespace-nowrap">
                          <span className={`badge ${adminUser.isActive ? 'badge-green' : 'badge-gray'}`}>
                            {adminUser.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-2 whitespace-nowrap text-xs text-gray-500">{adminUser.createdAtSAST}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            }
          />

          {data?.users.length === 0 && (
            <div className="text-center py-12">
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
              </svg>
              <h3 className="mt-2 text-xs font-medium text-gray-900">No admin users found</h3>
              <p className="mt-1 text-xs text-gray-500">
                {query.search || query.adminRole ? 'Try adjusting your search or filters.' : 'Grant admin access to see accounts listed here.'}
              </p>
              <div className="mt-6">
                <Link to="/grant-admin" className="btn-green py-2">
                  Grant Admin Access
                </Link>
              </div>
            </div>
          )}

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between p-4 border-t border-gray-200">
              <p className="text-xs text-gray-500">
                Showing {((data.page - 1) * data.pageSize) + 1} to {Math.min(data.page * data.pageSize, data.totalCount)} of {data.totalCount} admin users
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => setQuery((previous) => ({ ...previous, page: (previous.page ?? 1) - 1 }))}
                  disabled={!data.hasPreviousPage}
                  className="btn-secondary disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  onClick={() => setQuery((previous) => ({ ...previous, page: (previous.page ?? 1) + 1 }))}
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
import { filterCombinations, unionPage } from '../../utils/filter-union';
import { adminQueryKeys } from '../../utils/admin-query';
import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { OtpCodeInput } from '../../components';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { AdminUserDetailsDialog } from '../../components/admin-user-details-dialog';
import {
  getAdminRoleLabel,
  getScopeLabel,
  getApprovalPrivilegeLabels,
} from '../../utils/admin-user-display';
import {
  InputControl,
  SearchInputControl,
  TextInputField,
} from '../../components/form-controls';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  getAdminUsers,
  updateAdminUser,
  requestAdminCredentialOtp,
  manageAdminCredentials,
  getUserFacingError,
} from '../../api';
import {
  ContactCell,
  DataCard,
  DataCardHeader,
  DataState,
  InlineNotice,
  LongPressTableRow,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  ScrollableTabNav,
  type ScrollableTabNavItem,
  SelectorMenu,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { useAuth } from '../../context/auth-context';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  AdminApprovalPrivileges,
  AdminCredentialAction,
  AdminCredentialOtpResponse,
  AdminUserSummary,
  AdminUsersListResponse,
  ListAdminUsersQuery,
} from '../../types';
import { hasAdminTier } from '../../utils/admin-access';
import { formatDate } from '../../utils/formatters';
import { EcorideAddIcon } from '@/icons-barrel';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
  PANEL_BOTTOM_STYLE,
} from '@/components/shared-classes-2';

const adminRoleFilterOptions = [
  { value: '', label: 'All admin tiers' },
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'fleet_manager', label: 'Fleet Manager' },
  { value: 'corporate_admin', label: 'Corporate Admin' },
];

function getInitials(user: AdminUserSummary) {
  const firstInitial = user.firstName?.[0] ?? '';
  const lastInitial = user.lastName?.[0] ?? '';
  const fallback = user.email?.[0] ?? 'A';
  return `${firstInitial}${lastInitial}`.trim() || fallback.toUpperCase();
}

function hasAdminRole(
  user: AdminUserSummary,
  role: AdminUserSummary['adminRole'],
) {
  return user.adminRole === role || user.adminRoles?.includes(role) === true;
}

function adminCategory(user: AdminUserSummary) {
  if (user.adminRole === 'fleet_manager') return 'fleet';
  if (user.adminRole === 'corporate_admin') return 'corporate';
  return 'normal';
}

export default function SuperAdminPage() {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const { user } = useAuth();
  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [query, setQuery] = useState<ListAdminUsersQuery>({
    page: 1,
    pageSize: 25,
    sortBy: 'created_at',
    sortOrder: 'desc',
  });
  const [searchInput, setSearchInput] = useState('');
  const [selectedAdminUser, setSelectedAdminUser] =
    useState<AdminUserSummary | null>(null);
  const [editingAdminUser, setEditingAdminUser] =
    useState<AdminUserSummary | null>(null);
  const [credentialAction, setCredentialAction] = useState<{
    adminUser: AdminUserSummary;
    action: AdminCredentialAction;
  } | null>(null);
  const [openActionsAdminId, setOpenActionsAdminId] = useState<string | null>(
    null,
  );
  const [activeCategory, setActiveCategory] = useState<
    'all' | 'normal' | 'fleet' | 'corporate'
  >('all');
  const [privilegeForm, setPrivilegeForm] = useState<AdminApprovalPrivileges>({
    canApproveDriverRequests: false,
    canApproveVehicleRequests: false,
    canApproveDocumentRequests: false,
  });
  const adminRoleMenu = useDropdownMenu();
  const [roles, setRoles] = useState<AdminUserSummary['adminRole'][]>([]);
  const adminUsersQueryKey = [
    'adminUsers',
    query,
    roles,
    activeCategory,
  ] as const;
  const { page = 1, pageSize = 25 } = query;

  const { data, isLoading, error } = useQuery({
    queryKey: adminUsersQueryKey,
    queryFn: async ({ signal }) => {
      const counts = { all: 0, normal: 0, fleet: 0, corporate: 0 };
      const seen = new Set<string>();
      const result: AdminUsersListResponse = await unionPage({
        filters: filterCombinations({ adminRole: roles }),
        page,
        pageSize,
        signal,
        overlapping: true, // A user can hold multiple admin roles.
        matches:
          activeCategory === 'all'
            ? undefined
            : (user: AdminUserSummary) => adminCategory(user) === activeCategory,
        fetchPage: async (filter, page, pageSize) => {
          const response = await getAdminUsers({
            ...query,
            ...filter,
            page,
            pageSize,
          });
          for (const user of response.users) {
            if (!seen.has(user.id)) {
              seen.add(user.id);
              counts.all++;
              counts[adminCategory(user)]++;
            }
          }
          return response;
        },
        items: (response) => response.users,
        total: (response) => response.totalCount,
        id: (user) => user.id,
        compare: (a, b) => {
          const direction = query.sortOrder === 'asc' ? 1 : -1;
          switch (query.sortBy) {
            case 'name':
              return direction * a.fullName.localeCompare(b.fullName);
            case 'role':
              return (
                direction *
                ((a.adminRoles?.join(',') ?? a.adminRole).localeCompare(
                  b.adminRoles?.join(',') ?? b.adminRole,
                ) || a.fullName.localeCompare(b.fullName))
              );
            case 'status':
              return direction * (Number(a.isActive) - Number(b.isActive));
            case 'last_session':
              return (
                Number(!a.lastSessionAt) - Number(!b.lastSessionAt) ||
                direction *
                  (a.lastSessionAt ?? '').localeCompare(b.lastSessionAt ?? '')
              );
            default:
              return direction * a.createdAt.localeCompare(b.createdAt);
          }
        },
        merge: (first, users, totalCount) => ({
          ...first,
          users,
          page,
          pageSize,
          totalCount,
          totalPages: Math.ceil(totalCount / pageSize),
          hasNextPage: page * pageSize < totalCount,
          hasPreviousPage: page > 1,
        }),
      });
      if (activeCategory === 'all') counts.all = result.totalCount;
      return { ...result, counts };
    },
    enabled: isSuperAdmin,
  });

  const filteredUsers = data?.users ?? [];

  const tabs: ScrollableTabNavItem<'all' | 'normal' | 'fleet' | 'corporate'>[] =
    [
      { value: 'all', label: 'All Admins', count: data?.counts.all ?? 0 },
      { value: 'normal', label: 'Normal', count: data?.counts.normal ?? 0 },
      { value: 'fleet', label: 'Fleet', count: data?.counts.fleet ?? 0 },
      {
        value: 'corporate',
        label: 'Corporate',
        count: data?.counts.corporate ?? 0,
      },
    ];

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof updateAdminUser>[1];
    }) => updateAdminUser(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['adminUsers'],
      });
      queryClient.invalidateQueries({
        queryKey: adminQueryKeys.shell.summary,
      });
      setSelectedAdminUser(null);
      setEditingAdminUser(null);
      setOpenActionsAdminId(null);
    },
  });

  if (!isSuperAdmin) {
    return (
      <Navigate
        to="/"
        replace
      />
    );
  }

  const handleSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setQuery((previous) => ({
      ...previous,
      search: searchInput.trim() || undefined,
      page: 1,
    }));
  };

  const canManageAdminUser = (adminUser: AdminUserSummary) =>
    adminUser.id !== user?.id;

  const openPrivilegeEditor = (adminUser: AdminUserSummary) => {
    setEditingAdminUser(adminUser);
    setSelectedAdminUser(null);
    setPrivilegeForm({
      canApproveDriverRequests:
        adminUser.approvalPrivileges?.canApproveDriverRequests ?? false,
      canApproveVehicleRequests:
        adminUser.approvalPrivileges?.canApproveVehicleRequests ?? false,
      canApproveDocumentRequests:
        adminUser.approvalPrivileges?.canApproveDocumentRequests ?? false,
    });
  };

  const elevateToSuperAdmin = async (adminUser: AdminUserSummary) => {
    if (!canManageAdminUser(adminUser)) return;
    if (
      !(await dialog.confirm(
        `Elevate ${adminUser.fullName || adminUser.email} to super admin?`,
      ))
    )
      return;
    updateMutation.mutate({
      id: adminUser.id,
      data: { adminRole: 'super_admin' },
    });
  };

  const saveApprovalPrivileges = () => {
    if (!editingAdminUser) return;
    updateMutation.mutate({
      id: editingAdminUser.id,
      data: { approvalPrivileges: privilegeForm },
    });
  };

  const getAdminActions = (adminUser: AdminUserSummary) => [
    {
      label: 'View Details',
      onSelect: () => setSelectedAdminUser(adminUser),
    },
    {
      label: 'Edit Privileges',
      disabled: !canManageAdminUser(adminUser) || updateMutation.isPending,
      onSelect: () => openPrivilegeEditor(adminUser),
    },
    {
      label: hasAdminRole(adminUser, 'super_admin')
        ? 'Already Super Admin'
        : 'Elevate to Super Admin',
      disabled:
        !canManageAdminUser(adminUser) ||
        hasAdminRole(adminUser, 'super_admin') ||
        updateMutation.isPending,
      onSelect: () => elevateToSuperAdmin(adminUser),
    },
  ];

  if (error) {
    return (
      <DataState
        kind="error"
        message="Failed to load admin users"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={activeCategory}
          onChange={(val) => {
            setActiveCategory(val);
            setRoles([]);
            setQuery((prev) => ({
              ...prev,
              page: 1,
            }));
          }}
        />
      </div>

      {/* Header div */}
      {/* <div className="mb-4"> */}
      <PageHeader
        title="Super Admin"
        subtitle="Review admin accounts, inspect details, and manage delegated approval privileges."
        right={
          <button
            onClick={() => navigate('/grant-admin')}
            className="btn-green flex items-center gap-2"
          >
            <EcorideAddIcon sx={{ fontSize: 16 }} />
            Grant Admin Access
          </button>
        }
      />
      {/* </div> */}

      <DataCard>
        <DataCardHeader>
          {/* Search & Filter */}
          <div className="w-full flex">
            <div className="flex flex-col md:flex-row gap-2 w-full">
              <form
                onSubmit={handleSearch}
                className="w-full md:flex-1"
              >
                <SearchInputControl
                  placeholder="Search by name, email, or phone..."
                  value={searchInput}
                  onValueChange={setSearchInput}
                  onClear={() =>
                    setQuery((previous) => ({
                      ...previous,
                      search: undefined,
                      page: 1,
                    }))
                  }
                />
              </form>
              <div className="w-full md:w-1/4 lg:w-1/4">
                <SelectorMenu
                  menuRef={adminRoleMenu.menuRef}
                  isOpen={adminRoleMenu.isOpen}
                  multiple
                  allValue=""
                  selectedValue={roles}
                  options={adminRoleFilterOptions}
                  onToggle={adminRoleMenu.toggleMenu}
                  onSelect={(value) => {
                    setRoles(value.filter((role): role is AdminUserSummary['adminRole'] =>
                      adminRoleFilterOptions.some((option) => option.value === role && role !== ''),
                    ));
                    setQuery((current) => ({ ...current, page: 1 }));
                  }}
                  wrapperClassName="w-full"
                />
              </div>
            </div>
          </div>
        </DataCardHeader>

        {isLoading ? (
          <DataState kind="loading" />
        ) : (
          <>
            <ResponsiveDataSurface
              mobile={filteredUsers.map((adminUser) => (
                <div
                  key={adminUser.id}
                  className="admin-mobile-data-card cursor-pointer"
                  onClick={() => setSelectedAdminUser(adminUser)}
                >
                  <div className="flex items-start gap-2">
                    <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center flex-shrink-0 overflow-hidden">
                      {adminUser.profilePictureUrl ? (
                        <img
                          src={adminUser.profilePictureUrl}
                          alt=""
                          className="w-10 h-10 rounded-full object-cover"
                        />
                      ) : (
                        <span className="text-primary-700 font-medium text-xs">
                          {getInitials(adminUser)}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="truncate text-sm max-sm:text-xs font-medium text-foreground">
                              {adminUser.fullName || adminUser.email}
                            </p>
                            <StatusPill status={adminUser.adminRole}>
                              {getAdminRoleLabel(adminUser.adminRole)}
                            </StatusPill>
                          </div>
                        </div>
                        <RowActionsMenu
                          open={openActionsAdminId === adminUser.id}
                          onOpenChange={(open) =>
                            setOpenActionsAdminId((current) =>
                              open
                                ? adminUser.id
                                : current === adminUser.id
                                  ? null
                                  : current,
                            )
                          }
                          items={getAdminActions(adminUser)}
                        />
                      </div>
                      <ContactCell
                        email={adminUser.email}
                        phone={adminUser.phone}
                        primaryClassName="text-xs text-muted-foreground truncate"
                        secondaryClassName="text-xs text-muted-foreground truncate"
                        fallbackText="-"
                      />
                      <p className="mt-2 text-xs text-muted-foreground">
                        {getScopeLabel(adminUser)}
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">
                        {getApprovalPrivilegeLabels(adminUser).join(', ')}
                      </p>
                      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <StatusPill status={adminUser.isActive ? 'active' : 'inactive'}>
                          {adminUser.isActive ? 'Active' : 'Inactive'}
                          </StatusPill>
                      </div>
                      <p className="mt-2 text-xs font-mono text-muted-foreground">
                        Created {formatDate(adminUser.createdAt)}
                      </p>
                      <p className="mt-2 text-xs font-mono text-muted-foreground">
                        Last admin session {formatDate(adminUser.lastSessionAt)}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              desktop={
                <TableSurface id="table-super-admin-users">
                  <StandardTable
                    sortMode="server"
                    sort={{
                      key: query.sortBy ?? 'created_at',
                      direction:
                        query.sortOrder === 'asc' ? 'ascending' : 'descending',
                    }}
                    onSortChange={(next) => {
                      const key = next.key;
                      if (
                        key === 'created_at' ||
                        key === 'name' ||
                        key === 'role' ||
                        key === 'status' ||
                        key === 'last_session'
                      )
                        setQuery((current) => ({
                          ...current,
                          sortBy: key,
                          sortOrder:
                            next.direction === 'ascending' ? 'asc' : 'desc',
                          page: 1,
                        }));
                    }}
                  >
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell
                          sortKey="name"
                          className="w-[240px]"
                        >
                          Admin User
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="role"
                          className="w-[148px]"
                        >
                          Tier
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[172px] text-left">
                          Scope
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[148px] text-left">
                          Approval Privileges
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="status"
                          className="w-[96px]"
                        >
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="created_at"
                          className="w-[140px]"
                        >
                          Created
                        </StandardHeadCell>
                        <StandardHeadCell
                          sortKey="last_session"
                          className="w-[140px]"
                        >
                          Last Admin Session
                        </StandardHeadCell>
                        <StandardActionsHead />
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {filteredUsers.map((adminUser) => (
                        <LongPressTableRow
                          key={adminUser.id}
                          className="cursor-pointer hover:bg-gray-50"
                          onClick={() => setSelectedAdminUser(adminUser)}
                          onLongPress={() =>
                            setOpenActionsAdminId(adminUser.id)
                          }
                        >
                          <td className="px-4 py-2 whitespace-nowrap">
                            <div className="flex items-center gap-2">
                              <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center overflow-hidden">
                                {adminUser.profilePictureUrl ? (
                                  <img
                                    src={adminUser.profilePictureUrl}
                                    alt=""
                                    className="w-10 h-10 rounded-full object-cover"
                                  />
                                ) : (
                                  <span className="text-primary-700 font-medium text-xs">
                                    {getInitials(adminUser)}
                                  </span>
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-foreground truncate">
                                  {adminUser.fullName || adminUser.email}
                                </p>
                                <ContactCell
                                  email={adminUser.email}
                                  phone={adminUser.phone}
                                  primaryClassName="text-xs text-muted-foreground truncate"
                                  secondaryClassName="text-xs text-muted-foreground truncate"
                                  fallbackText="-"
                                />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <StatusPill status={adminUser.adminRole}>
                              {getAdminRoleLabel(adminUser.adminRole)}
                            </StatusPill>
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-xs text-muted-foreground">
                            {getScopeLabel(adminUser)}
                          </td>
                          <td className="px-4 py-2 text-xs text-muted-foreground">
                            {getApprovalPrivilegeLabels(adminUser).join(', ')}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap">
                            <StatusPill status={adminUser.isActive ? 'active' : 'inactive'}>
                              {adminUser.isActive ? 'Active' : 'Inactive'}
                              </StatusPill>
                          </td>
                          <td
                            data-sort-type="date"
                            data-sort-value={adminUser.createdAt ?? ''}
                            className="px-4 py-2 whitespace-nowrap text-xs font-mono text-muted-foreground"
                          >
                            {formatDate(adminUser.createdAt)}
                          </td>
                          <td
                            data-sort-type="date"
                            data-sort-value={adminUser.lastSessionAt ?? ''}
                            className="px-4 py-2 whitespace-nowrap text-xs font-mono text-muted-foreground"
                          >
                            {formatDate(adminUser.lastSessionAt)}
                          </td>
                          <StandardActionsCell>
                            <RowActionsMenu
                              open={openActionsAdminId === adminUser.id}
                              onOpenChange={(open) =>
                                setOpenActionsAdminId((current) =>
                                  open
                                    ? adminUser.id
                                    : current === adminUser.id
                                      ? null
                                      : current,
                                )
                              }
                              items={getAdminActions(adminUser)}
                            />
                          </StandardActionsCell>
                        </LongPressTableRow>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />

            {filteredUsers.length === 0 && (
              <DataState
                kind="empty"
                title="No admin users found"
                description={
                  query.search || roles.length || activeCategory !== 'all'
                    ? 'Try adjusting your search or filters.'
                    : 'Grant admin access to see accounts listed here.'
                }
                action={
                  <Link
                    to="/grant-admin"
                    className="btn-green py-2"
                  >
                    Grant Admin Access
                  </Link>
                }
              />
            )}

            {data && data.totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-border">
                <p className="text-xs text-muted-foreground">
                  Showing {(data.page - 1) * data.pageSize + 1} to{' '}
                  {Math.min(data.page * data.pageSize, data.totalCount)} of{' '}
                  {data.totalCount} admin users
                </p>
                <div className="flex gap-2">
                  <button
                    onClick={() =>
                      setQuery((previous) => ({
                        ...previous,
                        page: (previous.page ?? 1) - 1,
                      }))
                    }
                    disabled={!data.hasPreviousPage}
                    className="btn-secondary disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    onClick={() =>
                      setQuery((previous) => ({
                        ...previous,
                        page: (previous.page ?? 1) + 1,
                      }))
                    }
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
      </DataCard>

      {selectedAdminUser && (
        <AdminUserDetailsDialog
          key={selectedAdminUser.id}
          userId={selectedAdminUser.id}
          initialUser={selectedAdminUser}
          onClose={() => setSelectedAdminUser(null)}
          actions={
            <>
              {canManageAdminUser(selectedAdminUser) && (
                <div className="mt-4 flex flex-wrap justify-end gap-2">
                  <RowActionsMenu
                    triggerLabel="Credentials"
                    ariaLabel="Credentials"
                    triggerClassName="btn-secondary inline-flex items-center gap-2 text-xs"
                    items={[
                      {
                        label: 'Reset credentials',
                        onSelect: () =>
                          setCredentialAction({
                            adminUser: selectedAdminUser,
                            action: 'reset',
                          }),
                      },
                      {
                        label: 'Resend credentials',
                        onSelect: () =>
                          setCredentialAction({
                            adminUser: selectedAdminUser,
                            action: 'resend',
                          }),
                      },
                      {
                        label: 'Set credentials',
                        onSelect: () =>
                          setCredentialAction({
                            adminUser: selectedAdminUser,
                            action: 'set',
                          }),
                      },
                    ]}
                  />
                  <button
                    type="button"
                    onClick={() => openPrivilegeEditor(selectedAdminUser)}
                    className="btn-secondary text-xs"
                  >
                    Edit Privileges
                  </button>
                  {!hasAdminRole(selectedAdminUser, 'super_admin') && (
                    <button
                      type="button"
                      onClick={() => elevateToSuperAdmin(selectedAdminUser)}
                      className="btn-green text-xs"
                    >
                      Elevate to Super Admin
                    </button>
                  )}
                </div>
              )}
            </>
          }
        />
      )}

      {credentialAction && (
        <AdminCredentialPanel
          key={`${credentialAction.adminUser.id}:${credentialAction.action}`}
          adminUser={credentialAction.adminUser}
          action={credentialAction.action}
          onClose={() => setCredentialAction(null)}
          onSuccess={() => {
            queryClient.invalidateQueries({
              queryKey: ['adminUsers'],
            });
            queryClient.invalidateQueries({
              queryKey: ['adminUserActivity', credentialAction.adminUser.id],
            });
          }}
        />
      )}

      {editingAdminUser && typeof document !== 'undefined' && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          closeDisabled={updateMutation.isPending}
          onClose={() => setEditingAdminUser(null)}
          size="sm"
        >
          <div
            className="flex w-full flex-col bg-card px-4 pt-4 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-4">
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Edit Approval Privileges
              </p>
              <h3
                id={panelTitleId + '-1'}
                className="text-lg max-sm:text-base font-medium text-foreground"
              >
                {editingAdminUser.fullName || editingAdminUser.email}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                Keep this user as an admin while delegating specific review
                workflows.
              </p>
            </div>

            <div className="space-y-3">
              <PrivilegeCheckbox
                checked={privilegeForm.canApproveDriverRequests}
                label="Approve driver registrations"
                onChange={(checked) =>
                  setPrivilegeForm((previous) => ({
                    ...previous,
                    canApproveDriverRequests: checked,
                  }))
                }
              />
              <PrivilegeCheckbox
                checked={privilegeForm.canApproveVehicleRequests}
                label="Approve vehicle requests"
                onChange={(checked) =>
                  setPrivilegeForm((previous) => ({
                    ...previous,
                    canApproveVehicleRequests: checked,
                  }))
                }
              />
              <PrivilegeCheckbox
                checked={privilegeForm.canApproveDocumentRequests}
                label="Approve vehicle documents"
                onChange={(checked) =>
                  setPrivilegeForm((previous) => ({
                    ...previous,
                    canApproveDocumentRequests: checked,
                  }))
                }
              />
            </div>

            {updateMutation.error && (
              <InlineNotice
                tone="error"
                className="mt-3"
              >
                {getUserFacingError(
                  updateMutation.error,
                  'The privileges could not be updated. Try again.',
                )}
              </InlineNotice>
            )}

            <div className={`${PANEL_BOTTOM_STYLE} mt-auto`}>
              <button
                type="button"
                disabled={updateMutation.isPending}
                onClick={() => setEditingAdminUser(null)}
                className="flex-1 btn-secondary text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={saveApprovalPrivileges}
                disabled={updateMutation.isPending}
                className="flex-1 btn-green text-xs disabled:opacity-50"
              >
                {updateMutation.isPending ? 'Saving...' : 'Save Privileges'}
              </button>
            </div>
          </div>
        </AdminSidePanel>
      )}
    </div>
  );
}

function AdminCredentialPanel({
  adminUser,
  action,
  onClose,
  onSuccess,
}: {
  adminUser: AdminUserSummary;
  action: AdminCredentialAction;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const titleId = useId();
  const [challenge, setChallenge] = useState<AdminCredentialOtpResponse | null>(
    null,
  );
  const [otpDigits, setOtpDigits] = useState<string[]>(() => Array(6).fill(''));
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const actionTitle =
    action === 'reset'
      ? 'Reset credentials'
      : action === 'resend'
        ? 'Resend credentials'
        : 'Set credentials';
  const description =
    action === 'reset'
      ? 'The current password and sessions will be invalidated. A one-time link to set a new password will be emailed to this admin user. The link expires in 30 minutes.'
      : action === 'resend'
        ? 'A fresh temporary password will replace the current one and be sent in a new welcome email. Existing sessions will end.'
        : 'Enter a new password for this admin user. Existing sessions will end. The email notification will not contain the password, so share it through a secure channel.';

  const errorMessage = (value: unknown, fallback: string) => {
    return getUserFacingError(value, fallback);
  };

  const requestCode = async () => {
    setPending(true);
    setError('');
    try {
      const result = await requestAdminCredentialOtp(adminUser.id, action);
      setChallenge(result);
      setOtpDigits(Array(6).fill(''));
    } catch (value) {
      setError(errorMessage(value, 'Could not send the verification code.'));
    } finally {
      setPending(false);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!challenge || pending) return;
    if (action === 'set') {
      if (password.length < 8 || password.length > 128) {
        setError('Password must be between 8 and 128 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }
    setPending(true);
    setError('');
    try {
      const result = await manageAdminCredentials(
        adminUser.id,
        action,
        challenge.challengeId,
        otpDigits.join(''),
        action === 'set' ? password : undefined,
      );
      setSuccess(result.message);
      setPassword('');
      setConfirmPassword('');
      setOtpDigits(Array(6).fill(''));
      onSuccess();
    } catch (value) {
      setError(
        errorMessage(value, 'Could not complete this credential action.'),
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      closeDisabled={pending}
      size="sm"
    >
      <div className="flex min-h-full flex-col gap-4 bg-card px-4 pt-4">
        <div>
          <h2
            id={titleId}
            className="text-lg max-sm:text-base font-medium text-foreground"
          >
            {actionTitle}
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {adminUser.fullName || adminUser.email} · {adminUser.email}
          </p>
        </div>
        <p className="text-sm max-sm:text-xs text-foreground">{description}</p>
        {error && (
          <InlineNotice tone="error">{error}</InlineNotice>
        )}
        {success ? (
          <>
            <InlineNotice tone="success">{success}</InlineNotice>
            <button
              type="button"
              className="btn-primary self-end"
              onClick={onClose}
            >
              Done
            </button>
          </>
        ) : (
          <form
            className="flex flex-1 flex-col space-y-4"
            onSubmit={(event) => void submit(event)}
          >
            {action === 'set' && (
              <div className="space-y-3">
                <TextInputField
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={setPassword}
                  minLength={8}
                  maxLength={128}
                  required
                  disabled={pending}
                  allowClear={false}
                />
                <TextInputField
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  minLength={8}
                  maxLength={128}
                  required
                  disabled={pending}
                  allowClear={false}
                />
              </div>
            )}
            {challenge ? (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  Enter the verification code (PIN) sent to your super admin
                  email: {challenge.emailHint}.
                </p>
                <OtpCodeInput
                  digits={otpDigits}
                  onDigitsChange={setOtpDigits}
                  autoFocusKey={challenge.challengeId}
                  disabled={pending}
                  extraClasses="otp-code-input-alt"
                />
                <button
                  type="button"
                  className="btn-secondary text-xs"
                  onClick={() => void requestCode()}
                  disabled={pending}
                >
                  Resend code
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void requestCode()}
                disabled={pending}
              >
                {pending ? 'Sending…' : 'Send verification code'}
              </button>
            )}
            <div className={`${PANEL_BOTTOM_STYLE} !mt-auto`}>
              <button
                type="button"
                className="btn-secondary"
                onClick={onClose}
                disabled={pending}
              >
                Cancel
              </button>
              {challenge && (
                <button
                  type="submit"
                  className="btn-primary"
                  disabled={pending || otpDigits.join('').length !== 6}
                >
                  {pending
                    ? 'Verifying…'
                    : `Verify and ${actionTitle.toLowerCase()}`}
                </button>
              )}
            </div>
          </form>
        )}
      </div>
    </AdminSidePanel>
  );
}

function PrivilegeCheckbox({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2 border-b border-border py-3 text-sm max-sm:text-xs text-foreground hover:bg-muted">
      <InputControl
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
      />
      <span>{label}</span>
    </label>
  );
}

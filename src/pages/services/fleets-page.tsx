import { PhoneInputControl } from '@/components/phone-input-control';
import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  useQuery,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query';
import {
  getFleets,
  createFleet,
  updateFleet,
  deleteFleet,
  getFleetVehicles,
  getFleetDrivers,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  ScrollableTabNav,
  SelectorMenu,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  type ScrollableTabNavItem,
} from '../../components';
import { TABLE_STYLE_ROW_ACTIONS } from '@/components/row-actions-menu';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  Fleet,
  CreateFleetRequest,
  UpdateFleetRequest,
} from '../../types';
import {
  formatDate as formatAdminDate,
  formatMoney,
} from '../../utils/formatters';
import {
  toTitleCase,
  toLowerCase,
} from '../../utils/input-formatters';
import {
  EcorideCloseIcon,
  EcorideFleetsIcon,
  EcorideAddIcon,
  EcorideSearchIcon,
} from '@/icons-barrel';

type ModalMode = 'create' | 'edit' | 'view' | null;
type FleetSortBy =
  | 'fleetName'
  | 'totalEarnings'
  | 'totalTrips'
  | 'totalDrivers'
  | 'totalVehicles';

const fleetSortOptions: Array<{
  value: FleetSortBy;
  label: string;
}> = [
  { value: 'totalEarnings', label: 'Earnings' },
  { value: 'totalTrips', label: 'Rides' },
  { value: 'totalDrivers', label: 'Drivers' },
  { value: 'totalVehicles', label: 'Vehicles' },
  { value: 'fleetName', label: 'Name' },
];

export default function FleetsPage() {
  const panelTitleId = useId();
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();
  const [modalMode, setModalMode] =
    useState<ModalMode>(null);
  const [selectedFleet, setSelectedFleet] =
    useState<Fleet | null>(null);
  const [formData, setFormData] =
    useState<CreateFleetRequest>({
      fleetName: '',
      ownerName: '',
      contactEmail: '',
      contactPhone: '',
      address: '',
    });
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] =
    useState<FleetSortBy>('totalEarnings');
  const [sortOrder, setSortOrder] = useState<
    'asc' | 'desc'
  >('desc');
  const sortMenu = useDropdownMenu();

  // Fetch fleets
  const { data: fleets, isLoading } = useQuery({
    queryKey: ['fleets'],
    queryFn: getFleets,
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: CreateFleetRequest) =>
      createFleet(data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['fleets'],
      });
      closeModal();
    },
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: UpdateFleetRequest;
    }) => updateFleet(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['fleets'],
      });
      closeModal();
    },
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteFleet(id),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['fleets'],
      });
    },
  });

  const openCreateModal = () => {
    setFormData({
      fleetName: '',
      ownerName: '',
      contactEmail: '',
      contactPhone: '',
      address: '',
    });
    setSelectedFleet(null);
    setModalMode('create');
  };

  const openEditModal = (fleet: Fleet) => {
    setFormData({
      fleetName: fleet.fleetName,
      ownerName: fleet.ownerName || '',
      contactEmail: fleet.contactEmail || '',
      contactPhone: fleet.contactPhone || '',
      address: fleet.address || '',
    });
    setSelectedFleet(fleet);
    setModalMode('edit');
  };

  const openViewModal = (fleet: Fleet) => {
    setSelectedFleet(fleet);
    setModalMode('view');
  };

  const closeModal = () => {
    setModalMode(null);
    setSelectedFleet(null);
    setFormData({
      fleetName: '',
      ownerName: '',
      contactEmail: '',
      contactPhone: '',
      address: '',
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (modalMode === 'create') {
      createMutation.mutate(formData);
    } else if (modalMode === 'edit' && selectedFleet) {
      updateMutation.mutate({
        id: selectedFleet.id,
        data: formData,
      });
    }
  };

  const handleDelete = async (fleet: Fleet) => {
    if (
      await dialog.confirm(
        `Are you sure you want to delete the fleet "${fleet.fleetName}"? This action cannot be undone.`,
      )
    ) {
      deleteMutation.mutate(fleet.id);
    }
  };

  const formatDate = (dateStr: string) => {
    return formatAdminDate(dateStr, { locale: 'en-US' });
  };

  const formatCurrency = (amount: number) => {
    return formatMoney(amount);
  };

  const filteredFleets = useMemo(() => {
    const normalizedSearch = searchTerm
      .trim()
      .toLowerCase();
    const source = fleets ?? [];

    const searched = source.filter((fleet) => {
      if (!normalizedSearch) return true;
      const searchableText = [
        fleet.fleetName,
        fleet.fleetCode,
        fleet.ownerName,
        fleet.contactEmail,
        fleet.contactPhone,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      return searchableText.includes(normalizedSearch);
    });

    const sorted = [...searched].sort((a, b) => {
      if (sortBy === 'fleetName') {
        return sortOrder === 'asc'
          ? a.fleetName.localeCompare(b.fleetName)
          : b.fleetName.localeCompare(a.fleetName);
      }

      const numericA =
        sortBy === 'totalEarnings'
          ? (a.totalEarnings ?? 0)
          : sortBy === 'totalTrips'
            ? (a.totalTrips ?? 0)
            : sortBy === 'totalDrivers'
              ? (a.totalDrivers ?? 0)
              : (a.totalVehicles ?? 0);
      const numericB =
        sortBy === 'totalEarnings'
          ? (b.totalEarnings ?? 0)
          : sortBy === 'totalTrips'
            ? (b.totalTrips ?? 0)
            : sortBy === 'totalDrivers'
              ? (b.totalDrivers ?? 0)
              : (b.totalVehicles ?? 0);

      return sortOrder === 'asc'
        ? numericA - numericB
        : numericB - numericA;
    });

    return sorted;
  }, [fleets, searchTerm, sortBy, sortOrder]);

  const sortFilterLabel =
    fleetSortOptions.find(
      (option) => option.value === sortBy,
    )?.label ?? 'Earnings';

  return (
    <div className="space-y-4">
      {/* Header */}
      {/* <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"> */}
      <PageHeader
        title="Fleet Management"
        subtitle="Manage vehicle fleets and their drivers."
      />
      {/* </div> */}

      {/* Loading */}
      {isLoading && (
        <div className="flex justify-center py-12">
          <div className="animate-spin h-8 w-8 border-accent-600"></div>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && fleets?.length === 0 && (
        <div className="admin-panel text-center py-12">
          <EcorideFleetsIcon
            sx={{ fontSize: 60 }}
            className="mx-auto text-muted-foreground"
          />
          <h3 className="mt-2 text-xs font-medium text-foreground">
            No fleets yet
          </h3>
          <p className="mt-1 text-xs text-muted-foreground">
            Get started by creating a new fleet.
          </p>
          <button
            onClick={openCreateModal}
            className="btn-blue inline-flex items-center gap-2 mt-4"
          >
            <EcorideAddIcon sx={{ fontSize: 20 }} />
            Create Fleet
          </button>
        </div>
      )}

      {/* Fleets grid */}
      {fleets &&
        fleets.length > 0 &&
        filteredFleets.length === 0 && (
          <div className="admin-panel py-12 text-center">
            <p className="text-xs text-foreground">
              No fleets match your current search/filter.
            </p>
          </div>
        )}

      {fleets && filteredFleets.length > 0 && (
        <DataCard>
          {/* Search and Filter */}
          <div className="mb-2 flex w-full flex-col gap-2 md:flex-row md:items-end">
            {/* Create Fleet */}
            <button
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 btn-blue"
            >
              <EcorideAddIcon sx={{ fontSize: 20 }} />
              Create Fleet
            </button>

            <div className="relative w-full md:flex-1">
              <InputControl
                type="text"
                placeholder="Search by fleet, code, owner, email, or phone..."
                value={searchTerm}
                onChange={(event) =>
                  setSearchTerm(event.target.value)
                }
                className="input-corporate rounded-full"
                style={{ paddingLeft: '2.6rem' }}
              />
              <EcorideSearchIcon
                sx={{ fontSize: 16 }}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
            </div>

            <div className="w-full md:w-56">
              <div className="mb-0 flex items-center justify-between">
                <label className="mb-0 block text-xs font-medium text-foreground">
                  Sort by
                </label>
                <button
                  type="button"
                  onClick={() =>
                    setSortOrder((current) =>
                      current === 'asc' ? 'desc' : 'asc',
                    )
                  }
                  className="text-green-600 text-xs mb-1 underline font-semibold"
                >
                  {sortOrder === 'asc'
                    ? 'Ascending'
                    : 'Descending'}
                </button>
              </div>
              <SelectorMenu
                menuRef={sortMenu.menuRef}
                isOpen={sortMenu.isOpen}
                selectedLabel={sortFilterLabel}
                options={fleetSortOptions}
                onToggle={sortMenu.toggleMenu}
                onSelect={(value) => {
                  setSortBy(value as FleetSortBy);
                  sortMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
            </div>
          </div>

          <DataCardHeader>
            <div className="sr-only">Fleets list</div>
          </DataCardHeader>
          <ResponsiveDataSurface
            mobile={filteredFleets.map((fleet) => (
              <div
                key={fleet.id}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-semibold text-foreground">
                      {fleet.fleetName}
                    </h3>
                    <p className="text-xs text-muted-foreground">
                      Code: {fleet.fleetCode}
                    </p>
                    {fleet.ownerName ? (
                      <p className="mt-1 text-xs text-muted-foreground">
                        Owner: {fleet.ownerName}
                      </p>
                    ) : null}
                  </div>
                  <span
                    className={`badge ${fleet.isActive ? 'badge-green' : 'badge-red'}`}
                  >
                    {fleet.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div>
                    <p className="admin-mobile-stat-label">
                      Vehicles
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {fleet.totalVehicles}{' '}
                      <span className="text-xs text-muted-foreground">
                        ({fleet.activeVehicles ?? 0} active)
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">
                      Drivers
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {fleet.totalDrivers}{' '}
                      <span className="text-xs text-muted-foreground">
                        ({fleet.activeDrivers ?? 0} active)
                      </span>
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">
                      Total Earnings
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {formatCurrency(
                        fleet.totalEarnings ?? 0,
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="admin-mobile-stat-label">
                      Platform
                    </p>
                    <p className="admin-mobile-stat-value font-medium">
                      {formatCurrency(
                        (fleet.totalEarnings ?? 0) * 0.1,
                      )}
                    </p>
                  </div>
                </div>

                <div className="mt-2">
                  <p className="admin-mobile-stat-label">
                    Fleet/Drivers
                  </p>
                  <p className="admin-mobile-stat-value font-medium">
                    {formatCurrency(
                      (fleet.totalEarnings ?? 0) * 0.9,
                    )}
                  </p>
                  <p className="mt-1 text-xs font-mono text-muted-foreground">
                    Created {formatDate(fleet.createdAt)}
                  </p>
                </div>

                <div className="mt-2 flex items-center justify-end border-t border-gray-100 pt-3">
                  <RowActionsMenu
                    items={[
                      {
                        label: 'View fleet',
                        onSelect: () =>
                          openViewModal(fleet),
                      },
                      {
                        label: 'Edit fleet',
                        onSelect: () =>
                          openEditModal(fleet),
                      },
                      {
                        label: 'Delete fleet',
                        tone: 'danger',
                        disabled: deleteMutation.isPending,
                        onSelect: () => handleDelete(fleet),
                      },
                    ]}
                  />
                </div>
              </div>
            ))}
            desktop={
              <TableSurface id="table-fleets-directory">
                <StandardTable>
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell className="w-[240px]">
                        Fleet
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[180px]">
                        Owner
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[130px]">
                        Vehicles
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[130px]">
                        Drivers
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[140px]">
                        Total Earnings
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[130px]">
                        Platform (10%)
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[150px]">
                        Fleet/Drivers (90%)
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[110px]">
                        Status
                      </StandardHeadCell>
                      <StandardHeadCell className="w-[130px]">
                        Created
                      </StandardHeadCell>
                      <StandardHeadCell
                        className={TABLE_STYLE_ROW_ACTIONS}
                      >
                        Actions
                      </StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {filteredFleets.map((fleet) => (
                      <tr
                        key={fleet.id}
                        className="hover:bg-gray-50"
                      >
                        <td className="px-4 py-2">
                          <p className="font-medium text-foreground">
                            {fleet.fleetName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Code: {fleet.fleetCode}
                          </p>
                        </td>
                        <td className="px-4 py-2 text-xs text-gray-700">
                          {fleet.ownerName || '—'}
                        </td>
                        <td className="px-4 py-2 text-xs text-foreground">
                          {fleet.totalVehicles}{' '}
                          <span className="text-muted-foreground">
                            ({fleet.activeVehicles ?? 0}{' '}
                            active)
                          </span>
                        </td>
                        <td className="px-4 py-2 text-xs text-foreground">
                          {fleet.totalDrivers}{' '}
                          <span className="text-muted-foreground">
                            ({fleet.activeDrivers ?? 0}{' '}
                            active)
                          </span>
                        </td>
                        <td className="px-4 py-2 text-xs text-foreground">
                          {formatCurrency(
                            fleet.totalEarnings ?? 0,
                          )}
                        </td>
                        <td className="px-4 py-2 text-xs text-foreground">
                          {formatCurrency(
                            (fleet.totalEarnings ?? 0) *
                              0.1,
                          )}
                        </td>
                        <td className="px-4 py-2 text-xs text-foreground">
                          {formatCurrency(
                            (fleet.totalEarnings ?? 0) *
                              0.9,
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <span
                            className={`badge ${fleet.isActive ? 'badge-green' : 'badge-red'}`}
                          >
                            {fleet.isActive
                              ? 'Active'
                              : 'Inactive'}
                          </span>
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={
                            fleet.createdAt ?? ''
                          }
                          className="px-4 py-2 text-xs font-mono text-muted-foreground"
                        >
                          {formatDate(fleet.createdAt)}
                        </td>
                        <td className="sticky-actions-cell px-4 py-2 text-right">
                          <RowActionsMenu
                            items={[
                              {
                                label: 'View fleet',
                                onSelect: () =>
                                  openViewModal(fleet),
                              },
                              {
                                label: 'Edit fleet',
                                onSelect: () =>
                                  openEditModal(fleet),
                              },
                              {
                                label: 'Delete fleet',
                                tone: 'danger',
                                disabled:
                                  deleteMutation.isPending,
                                onSelect: () =>
                                  handleDelete(fleet),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </StandardTable>
              </TableSurface>
            }
            mobileClassName="divide-y divide-gray-200"
          />
        </DataCard>
      )}

      {/* Create/Edit Modal */}
      {(modalMode === 'create' || modalMode === 'edit') && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          onClose={closeModal}
          size="sm"
        >
          <div
            className="w-full overflow-y-auto border border-border bg-card p-6 space-y-4 min-h-full"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id={panelTitleId + '-1'}
              className="text-base font-semibold text-foreground"
            >
              {modalMode === 'create'
                ? 'Create New Fleet'
                : 'Edit Fleet'}
            </h3>

            <form
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-foreground mb-1">
                  Fleet Name *
                </label>
                <InputControl
                  type="text"
                  value={formData.fleetName}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      fleetName: toTitleCase(
                        e.target.value,
                      ),
                    })
                  }
                  required
                  className="input-corporate"
                  placeholder="Enter fleet name"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Owner Name
                </label>
                <InputControl
                  type="text"
                  value={formData.ownerName}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      ownerName: toTitleCase(
                        e.target.value,
                      ),
                    })
                  }
                  className="input-corporate"
                  placeholder="Enter owner name"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Contact Email
                </label>
                <InputControl
                  type="email"
                  value={formData.contactEmail}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      contactEmail: toLowerCase(
                        e.target.value,
                      ),
                    })
                  }
                  className="input-corporate"
                  placeholder="contact@fleet.com"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Contact Phone
                </label>
                <PhoneInputControl
                  aria-label="Contact phone"
                  value={formData.contactPhone ?? ''}
                  onChange={(contactPhone) =>
                    setFormData({
                      ...formData,
                      contactPhone,
                    })
                  }
                  className="input-corporate"
                  placeholder="+265912345678"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">
                  Address
                </label>
                <TextAreaControl
                  value={formData.address}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      address: toTitleCase(e.target.value),
                    })
                  }
                  rows={2}
                  className="input-corporate"
                  placeholder="Fleet headquarters address"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="w-full btn-secondary inline-flex items-center gap-2 justify-center disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    createMutation.isPending ||
                    updateMutation.isPending
                  }
                  className="w-full btn-blue inline-flex items-center gap-2 justify-center disabled:opacity-50"
                >
                  {createMutation.isPending ||
                  updateMutation.isPending
                    ? 'Saving...'
                    : modalMode === 'create'
                      ? 'Create Fleet'
                      : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </AdminSidePanel>
      )}

      {/* View Modal */}
      {modalMode === 'view' &&
        selectedFleet &&
        createPortal(
          <FleetDetailModal
            fleet={selectedFleet}
            onClose={closeModal}
          />,
          document.body,
        )}
    </div>
  );
}

// Fleet Detail Modal Component
function FleetDetailModal({
  fleet,
  onClose,
}: {
  fleet: Fleet;
  onClose: () => void;
}) {
  const panelTitleId = useId();
  const [activeTab, setActiveTab] = useState<
    'vehicles' | 'drivers'
  >('vehicles');
  const tabs: ScrollableTabNavItem<
    'vehicles' | 'drivers'
  >[] = [
    {
      value: 'vehicles',
      label: 'Vehicles',
      count: fleet.totalVehicles,
    },
    {
      value: 'drivers',
      label: 'Drivers',
      count: fleet.totalDrivers,
    },
  ];

  // Fetch fleet vehicles
  const { data: vehicles, isLoading: vehiclesLoading } =
    useQuery({
      queryKey: ['fleetVehicles', fleet.id],
      queryFn: () => getFleetVehicles(fleet.id),
    });

  // Fetch fleet drivers
  const { data: drivers, isLoading: driversLoading } =
    useQuery({
      queryKey: ['fleetDrivers', fleet.id],
      queryFn: () => getFleetDrivers(fleet.id),
    });

  const formatDate = (dateStr: string) => {
    return formatAdminDate(dateStr, { locale: 'en-US' });
  };

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-1'}
      onClose={onClose}
      size="xl"
    >
      <div
        className="flex w-full flex-col overflow-hidden bg-white min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4">
          <div className="flex items-start justify-between">
            <div>
              <h3
                id={panelTitleId + '-1'}
                className="text-xl font-semibold text-foreground"
              >
                {fleet.fleetName}
              </h3>
              <p className="text-xs text-muted-foreground">
                Fleet Code:{' '}
                <strong>{fleet.fleetCode}</strong>
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-2 hover:bg-gray-100 rounded-lg"
            >
              <EcorideCloseIcon
                sx={{ fontSize: 18 }}
                className="text-muted-foreground"
              />
            </button>
          </div>

          {/* Fleet info */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-2">
            <div>
              <p className="text-2xl font-semibold text-accent-600">
                {fleet.totalVehicles}
              </p>
              <p className="text-xs text-muted-foreground">
                Total Vehicles
              </p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-green-600">
                {fleet.activeVehicles ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">
                Active Vehicles
              </p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-accent-600">
                {fleet.totalDrivers}
              </p>
              <p className="text-xs text-muted-foreground">
                Total Drivers
              </p>
            </div>
            <div>
              <p className="text-2xl font-semibold text-green-600">
                {fleet.activeDrivers ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">
                Active Drivers
              </p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-t border-gray-100 px-4 py-4">
          <ScrollableTabNav
            items={tabs}
            activeValue={activeTab}
            onChange={setActiveTab}
            className="w-full"
          />
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {/* Vehicles Tab */}
          {activeTab === 'vehicles' && (
            <div>
              {vehiclesLoading && (
                <div className="flex justify-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent-600"></div>
                </div>
              )}

              {!vehiclesLoading &&
                vehicles?.length === 0 && (
                  <p className="text-center font-semibold text-muted-foreground py-8">
                    No vehicles in this fleet
                  </p>
                )}

              {vehicles && vehicles.length > 0 && (
                <div className="space-y-3">
                  {vehicles.map((vehicle) => (
                    <div
                      key={vehicle.id}
                      className="bg-gray-50 rounded-lg p-4 flex items-center justify-between"
                    >
                      <div>
                        <p className="font-medium text-foreground">
                          {vehicle.year} {vehicle.make}{' '}
                          {vehicle.model}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {vehicle.licensePlate} •{' '}
                          {vehicle.color} •{' '}
                          {vehicle.vehicleType}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Code: {vehicle.vehicleCode}
                        </p>
                      </div>
                      <div className="text-right">
                        <span
                          className={`badge ${vehicle.isActive ? 'badge-green' : 'badge-gray'}`}
                        >
                          {vehicle.isActive
                            ? 'Active'
                            : 'Inactive'}
                        </span>
                        {vehicle.driverName && (
                          <p className="text-xs text-foreground mt-1">
                            {vehicle.driverName}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Drivers Tab */}
          {activeTab === 'drivers' && (
            <div>
              {driversLoading && (
                <div className="flex justify-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-accent-600"></div>
                </div>
              )}

              {!driversLoading && drivers?.length === 0 && (
                <p className="text-center font-semibold text-muted-foreground py-8">
                  No drivers in this fleet
                </p>
              )}

              {drivers && drivers.length > 0 && (
                <div className="space-y-3">
                  {drivers.map((driver) => (
                    <div
                      key={driver.id}
                      className="bg-gray-50 rounded-lg p-4 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-2">
                        {driver.profilePictureUrl ? (
                          <img
                            src={driver.profilePictureUrl}
                            alt=""
                            className="w-10 h-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-accent-100 flex items-center justify-center text-accent-700 font-medium">
                            {driver.firstName?.[0]}
                            {driver.lastName?.[0]}
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-foreground">
                            {driver.firstName}{' '}
                            {driver.lastName}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {driver.phone || driver.email}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span
                          className={`badge ${driver.status === 'online' ? 'badge-green' : 'badge-gray'}`}
                        >
                          {driver.status}
                        </span>
                        <p className="text-xs font-mono text-muted-foreground mt-1">
                          Joined{' '}
                          {formatDate(driver.createdAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 ">
          <button
            onClick={onClose}
            className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 font-medium text-xs"
          >
            Close
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}

import { ContactEmail, ContactPhone } from '../../components/active-contact-details';
import { PhoneInputControl } from '@/components/phone-input-control';
import { useId } from 'react';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { PANEL_BOTTOM_STYLE } from '../../components/shared-classes-2';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  FORM_LABEL_CLASS,
  InputControl,
  TextAreaControl,
} from '../../components/form-controls';
import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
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
  DataState,
  InlineNotice,
  PageHeader,
  ResponsiveDataSurface,
  RowActionsMenu,
  ScrollableTabNav,
  SearchInputControl,
  SelectorMenu,
  StandardActionsCell,
  StandardActionsHead,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
  TableSurface,
  type ScrollableTabNavItem,
} from '../../components';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  Fleet,
  CreateFleetRequest,
  UpdateFleetRequest,
} from '../../types';
import { getActionError } from '../../utils/answer-limit';
import { formatDate, formatMK } from '../../utils/formatters';
import {
  fleetDriverInitials,
  fleetDriverName,
  fleetVehicleDriverName,
} from '../../utils/fleet-names';
import { toTitleCase, toLowerCase } from '../../utils/input-formatters';
import { EcorideCloseIcon, EcorideAddIcon } from '@/icons-barrel';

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
  const [modalMode, setModalMode] = useState<ModalMode>(null);
  const [selectedFleet, setSelectedFleet] = useState<Fleet | null>(null);
  const [formData, setFormData] = useState<CreateFleetRequest>({
    fleetName: '',
    ownerName: '',
    contactEmail: '',
    contactPhone: '',
    address: '',
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [sortBy, setSortBy] = useState<FleetSortBy>('totalEarnings');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const sortMenu = useDropdownMenu();

  // Fetch fleets
  const { data: fleets, isLoading } = useQuery({
    queryKey: ['fleets'],
    queryFn: getFleets,
  });

  // Create mutation
  const createMutation = useMutation({
    mutationFn: (data: CreateFleetRequest) => createFleet(data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['fleets'],
      });
      closeModal();
    },
    onError: () =>
      void queryClient.invalidateQueries({
        queryKey: ['fleets'],
      }),
  });

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateFleetRequest }) =>
      updateFleet(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ['fleets'],
      });
      closeModal();
    },
    onError: () =>
      void queryClient.invalidateQueries({
        queryKey: ['fleets'],
      }),
  });

  // Delete mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteFleet(id),
    onSettled: () =>
      void queryClient.invalidateQueries({
        queryKey: ['fleets'],
      }),
    onError: (error) =>
      void dialog.alert(
        getActionError(error, 'The fleet could not be deleted. Try again.'),
      ),
  });

  const openCreateModal = () => {
    createMutation.reset();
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
    updateMutation.reset();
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

  const saveError =
    modalMode === 'create' ? createMutation.error : updateMutation.error;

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

  const filteredFleets = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();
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

      return sortOrder === 'asc' ? numericA - numericB : numericB - numericA;
    });

    return sorted;
  }, [fleets, searchTerm, sortBy, sortOrder]);

  const sortFilterLabel =
    fleetSortOptions.find((option) => option.value === sortBy)?.label ??
    'Earnings';

  return (
    <div className="space-y-4">
      <PageHeader
        title="Fleet Management"
        subtitle="Manage vehicle fleets and their drivers."
        right={
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-green inline-flex items-center gap-2"
          >
            <EcorideAddIcon sx={{ fontSize: 16 }} />
            Create Fleet
          </button>
        }
      />

      {isLoading && (
        <DataState
          kind="loading"
          label="Loading fleets"
        />
      )}

      {!isLoading && fleets?.length === 0 && (
        <DataState
          kind="empty"
          title="No fleets yet"
          description="Get started by creating a new fleet."
        />
      )}

      {fleets && fleets.length > 0 && (
        <DataCard>
          {/* Search and Filter */}
          <DataCardHeader>
            <div className="flex w-full flex-col gap-2 md:flex-row md:items-end">
              <SearchInputControl
                aria-label="Search fleets"
                placeholder="Search by fleet, code, owner, email, or phone..."
                value={searchTerm}
                onValueChange={setSearchTerm}
                wrapperClassName="md:flex-1"
              />

              <div className="w-full md:w-56">
                <div className="mb-0 flex items-center justify-between">
                  <label className={FORM_LABEL_CLASS}>Sort by</label>
                  <button
                    type="button"
                    onClick={() =>
                      setSortOrder((current) =>
                        current === 'asc' ? 'desc' : 'asc',
                      )
                    }
                    className="text-green-600 text-xs mb-1 underline font-medium max-sm:mb-0 max-sm:inline-flex max-sm:min-h-11 max-sm:items-center"
                  >
                    {sortOrder === 'asc' ? 'Ascending' : 'Descending'}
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
          </DataCardHeader>
          {filteredFleets.length === 0 ? (
            <DataState
              kind="empty"
              title="No fleets match your current search/filter."
            />
          ) : (
            <ResponsiveDataSurface
              mobile={filteredFleets.map((fleet) => (
                <div
                  key={fleet.id}
                  className="admin-mobile-data-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-xs font-medium text-foreground">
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
                    <StatusPill
                      status={fleet.isActive ? 'active' : 'inactive'}
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div>
                      <p className="admin-mobile-stat-label">Vehicles</p>
                      <p className="admin-mobile-stat-value font-medium">
                        {fleet.totalVehicles}{' '}
                        <span className="text-xs text-muted-foreground">
                          ({fleet.activeVehicles ?? 0} active)
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">Drivers</p>
                      <p className="admin-mobile-stat-value font-medium">
                        {fleet.totalDrivers}{' '}
                        <span className="text-xs text-muted-foreground">
                          ({fleet.activeDrivers ?? 0} active)
                        </span>
                      </p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">Total Earnings</p>
                      <p className="admin-mobile-stat-value font-medium">
                        {formatMK(fleet.totalEarnings ?? 0)}
                      </p>
                    </div>
                    <div>
                      <p className="admin-mobile-stat-label">Platform</p>
                      <p className="admin-mobile-stat-value font-medium">
                        {formatMK((fleet.totalEarnings ?? 0) * 0.1)}
                      </p>
                    </div>
                  </div>

                  <div className="mt-2">
                    <p className="admin-mobile-stat-label">Fleet/Drivers</p>
                    <p className="admin-mobile-stat-value font-medium">
                      {formatMK((fleet.totalEarnings ?? 0) * 0.9)}
                    </p>
                    <p className="mt-1 text-xs font-mono text-muted-foreground">
                      Created {formatDate(fleet.createdAt)}
                    </p>
                  </div>

                  <div className="mt-2 flex items-center justify-end border-t border-border pt-3">
                    <RowActionsMenu
                      items={[
                        {
                          label: 'View fleet',
                          onSelect: () => openViewModal(fleet),
                        },
                        {
                          label: 'Edit fleet',
                          onSelect: () => openEditModal(fleet),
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
                        <StandardHeadCell className="w-[180px]">
                          Fleet
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[120px]">
                          Owner
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="w-[110px]"
                          numeric
                        >
                          Vehicles
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="w-[110px]"
                          numeric
                        >
                          Drivers
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="w-[120px]"
                          numeric
                        >
                          Total Earnings
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="w-[110px]"
                          numeric
                        >
                          Platform (10%)
                        </StandardHeadCell>
                        <StandardHeadCell
                          className="w-[130px]"
                          numeric
                        >
                          Fleet/Drivers (90%)
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[90px]">
                          Status
                        </StandardHeadCell>
                        <StandardHeadCell className="w-[104px]">
                          Created
                        </StandardHeadCell>
                        <StandardActionsHead />
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {filteredFleets.map((fleet) => (
                        <tr
                          key={fleet.id}
                          className="text-xs hover:bg-muted/40"
                        >
                          <td className="px-4 py-2">
                            <p className="font-medium text-foreground">
                              {fleet.fleetName}
                            </p>
                            <p className="text-muted-foreground">
                              Code: {fleet.fleetCode}
                            </p>
                          </td>
                          <td className="px-4 py-2 text-foreground">
                            {fleet.ownerName || '—'}
                          </td>
                          <td
                            className={`px-4 py-2 text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {fleet.totalVehicles}{' '}
                            <span className="text-muted-foreground">
                              ({fleet.activeVehicles ?? 0} active)
                            </span>
                          </td>
                          <td
                            className={`px-4 py-2 text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {fleet.totalDrivers}{' '}
                            <span className="text-muted-foreground">
                              ({fleet.activeDrivers ?? 0} active)
                            </span>
                          </td>
                          <td
                            className={`px-4 py-2 text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {formatMK(fleet.totalEarnings ?? 0)}
                          </td>
                          <td
                            className={`px-4 py-2 text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {formatMK((fleet.totalEarnings ?? 0) * 0.1)}
                          </td>
                          <td
                            className={`px-4 py-2 text-foreground ${TABLE_NUMERIC_CELL}`}
                          >
                            {formatMK((fleet.totalEarnings ?? 0) * 0.9)}
                          </td>
                          <td className="px-4 py-2">
                            <StatusPill
                              status={fleet.isActive ? 'active' : 'inactive'}
                            />
                          </td>
                          <td
                            data-sort-type="date"
                            data-sort-value={fleet.createdAt ?? ''}
                            className="px-4 py-2 font-mono text-muted-foreground"
                          >
                            {formatDate(fleet.createdAt, { mode: 'date' })}
                          </td>
                          <StandardActionsCell>
                            <RowActionsMenu
                              items={[
                                {
                                  label: 'View fleet',
                                  onSelect: () => openViewModal(fleet),
                                },
                                {
                                  label: 'Edit fleet',
                                  onSelect: () => openEditModal(fleet),
                                },
                                {
                                  label: 'Delete fleet',
                                  tone: 'danger',
                                  disabled: deleteMutation.isPending,
                                  onSelect: () => handleDelete(fleet),
                                },
                              ]}
                            />
                          </StandardActionsCell>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}
        </DataCard>
      )}

      {/* Create/Edit Modal */}
      {(modalMode === 'create' || modalMode === 'edit') && (
        <AdminSidePanel
          labelledBy={panelTitleId + '-1'}
          closeDisabled={createMutation.isPending || updateMutation.isPending}
          onClose={closeModal}
          size="sm"
        >
          <div
            className="flex min-h-full w-full flex-col space-y-4 p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <h3
              id={panelTitleId + '-1'}
              className="admin-text-title"
            >
              {modalMode === 'create' ? 'Create New Fleet' : 'Edit Fleet'}
            </h3>

            <form
              onSubmit={handleSubmit}
              className="flex flex-1 flex-col space-y-4"
            >
              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  Fleet Name *
                </label>
                <InputControl
                  type="text"
                  value={formData.fleetName}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      fleetName: toTitleCase(e.target.value),
                    })
                  }
                  required
                  className="input-corporate"
                  placeholder="Enter fleet name"
                />
              </div>

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>Owner Name</label>
                <InputControl
                  type="text"
                  value={formData.ownerName}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      ownerName: toTitleCase(e.target.value),
                    })
                  }
                  className="input-corporate"
                  placeholder="Enter owner name"
                />
              </div>

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
                  Contact Email
                </label>
                <InputControl
                  type="email"
                  value={formData.contactEmail}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      contactEmail: toLowerCase(e.target.value),
                    })
                  }
                  className="input-corporate"
                  placeholder="contact@fleet.com"
                />
              </div>

              <div>
                <label className={`${FORM_LABEL_CLASS} mb-1`}>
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
                <label className={`${FORM_LABEL_CLASS} mb-1`}>Address</label>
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

              {saveError ? (
                <InlineNotice tone="error">
                  {getActionError(
                    saveError,
                    'The fleet could not be saved. Try again.',
                  )}
                </InlineNotice>
              ) : null}

              <div className={`${PANEL_BOTTOM_STYLE} !mt-auto`}>
                <button
                  type="button"
                  disabled={
                    createMutation.isPending || updateMutation.isPending
                  }
                  onClick={closeModal}
                  className="w-full btn-secondary inline-flex items-center gap-2 justify-center disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    createMutation.isPending || updateMutation.isPending
                  }
                  className="w-full btn-green inline-flex items-center gap-2 justify-center disabled:opacity-50"
                >
                  {createMutation.isPending || updateMutation.isPending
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
  const [activeTab, setActiveTab] = useState<'vehicles' | 'drivers'>(
    'vehicles',
  );
  const tabs: ScrollableTabNavItem<'vehicles' | 'drivers'>[] = [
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
  const { data: vehicles, isLoading: vehiclesLoading } = useQuery({
    queryKey: ['fleetVehicles', fleet.id],
    queryFn: () => getFleetVehicles(fleet.id),
  });

  // Fetch fleet drivers
  const { data: drivers, isLoading: driversLoading } = useQuery({
    queryKey: ['fleetDrivers', fleet.id],
    queryFn: () => getFleetDrivers(fleet.id),
  });

  return (
    <AdminSidePanel
      labelledBy={panelTitleId + '-1'}
      onClose={onClose}
      size="xl"
    >
      <div
        className="flex w-full flex-col bg-card min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h3
                id={panelTitleId + '-1'}
                className="admin-text-title"
              >
                {fleet.fleetName}
              </h3>
              <p className="text-xs text-muted-foreground">
                Fleet Code: <strong>{fleet.fleetCode}</strong>
              </p>
            </div>
            <button
              onClick={onClose}
              className="btn-secondary-round shrink-0"
              aria-label="Close panel"
            >
              <EcorideCloseIcon sx={{ fontSize: 16 }} />
            </button>
          </div>

          {/* Fleet info */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-2">
            <div>
              <p className="admin-text-metric text-accent-600">
                {fleet.totalVehicles}
              </p>
              <p className="text-xs text-muted-foreground">Total Vehicles</p>
            </div>
            <div>
              <p className="admin-text-metric text-green-600">
                {fleet.activeVehicles ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">Active Vehicles</p>
            </div>
            <div>
              <p className="admin-text-metric text-accent-600">
                {fleet.totalDrivers}
              </p>
              <p className="text-xs text-muted-foreground">Total Drivers</p>
            </div>
            <div>
              <p className="admin-text-metric text-green-600">
                {fleet.activeDrivers ?? 0}
              </p>
              <p className="text-xs text-muted-foreground">Active Drivers</p>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="border-t border-border px-4 py-4">
          <ScrollableTabNav
            items={tabs}
            activeValue={activeTab}
            onChange={setActiveTab}
            className="w-full"
          />
        </div>

        {/* Content */}
        <div className="flex-1 p-4">
          {/* Vehicles Tab */}
          {activeTab === 'vehicles' && (
            <div>
              {vehiclesLoading && (
                <DataState
                  kind="loading"
                  label="Loading vehicles"
                />
              )}

              {!vehiclesLoading && vehicles?.length === 0 && (
                <DataState
                  kind="empty"
                  title="No vehicles in this fleet"
                />
              )}

              {vehicles && vehicles.length > 0 && (
                <div className="divide-y divide-border">
                  {vehicles.map((vehicle) => (
                    <div
                      key={vehicle.id}
                      className="flex items-center justify-between gap-2 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-foreground">
                          {vehicle.year} {vehicle.make} {vehicle.model}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {vehicle.licensePlate} • {vehicle.color} •{' '}
                          {vehicle.vehicleType}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Code: {vehicle.vehicleCode}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <StatusPill
                          status={vehicle.isActive ? 'active' : 'inactive'}
                        />
                        {fleetVehicleDriverName(vehicle) && (
                          <p className="text-xs text-foreground mt-1">
                            {fleetVehicleDriverName(vehicle)}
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
                <DataState
                  kind="loading"
                  label="Loading drivers"
                />
              )}

              {!driversLoading && drivers?.length === 0 && (
                <DataState
                  kind="empty"
                  title="No drivers in this fleet"
                />
              )}

              {drivers && drivers.length > 0 && (
                <div className="divide-y divide-border">
                  {drivers.map((driver) => (
                    <div
                      key={driver.id}
                      className="flex items-center justify-between gap-2 py-3 text-xs"
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        {driver.profilePictureUrl ? (
                          <img
                            src={driver.profilePictureUrl}
                            alt=""
                            className="w-10 h-10 rounded-full object-cover"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded-full bg-accent-100 flex items-center justify-center text-accent-700 font-medium">
                            {fleetDriverInitials(driver)}
                          </div>
                        )}
                        <div>
                          <p className="font-medium text-foreground">
                            {fleetDriverName(driver)}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {driver.phone ? (
                              <ContactPhone phone={driver.phone} />
                            ) : (
                              <ContactEmail email={driver.email} />
                            )}
                          </p>
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <StatusPill status={driver.status} />
                        <p className="text-xs font-mono text-muted-foreground mt-1">
                          Joined{' '}
                          {formatDate(driver.createdAt, { mode: 'date' })}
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
        <div
          className={`${PANEL_BOTTOM_STYLE} mt-auto !mx-0 max-sm:!px-gutter`}
        >
          <button
            onClick={onClose}
            className="w-full btn-secondary"
          >
            Close
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}

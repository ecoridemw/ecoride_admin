import { useVehicleCatalog } from '../hooks/use-vehicle-catalog';
import { AdminSidePanel } from './admin-side-panel';
import { useRef, useState, type FormEvent } from 'react';
import {
  useMutation,
  useQuery,
} from '@tanstack/react-query';
import {
  getInsuranceCompanies,
  getVehicleActivity,
  updateVehicle,
  uploadVehicleComplianceDocument,
  type UploadVehicleComplianceDocumentRequest,
} from '../api';
import type { Vehicle, VehicleRequest } from '../types';
import { useAuth } from '../context/auth-context';
import { hasAnyAdminTier } from '../utils/admin-access';
import { adminQueryKeys } from '../utils/admin-query';
import {
  vehicleActionError,
  vehicleEditRequest,
} from '../utils/admin-vehicle';
import {
  findModelSpec,
  getCarMakes,
  getModelsForMake,
} from '../utils/car-makes-loader';
import { getLocalInsuranceCompanies } from '../utils/insurance-companies-loader';
import {
  formatDate,
  formatDateForInput,
  formatMK,
  formatStatus,
} from '../utils/formatters';
import {
  LICENSE_PLATE_COLOR_OPTIONS,
  PASSENGER_CAPACITY_OPTIONS,
  VEHICLE_TYPE_OPTIONS,
} from '../utils/selector-options';
import { VEHICLE_COLORS } from '../utils/vehicle-colors';
import { DataSelector } from './data-selector';
import { DateInputField } from './date-controls';
import {
  DataPagination,
  MetricCard,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { InputControl } from './form-controls';
import { ScrollableTabNav } from './scrollable-tab-nav';
import { StatusPill } from './status-pill';

export type VehicleDialogView =
  | 'overview'
  | 'rides'
  | 'audit'
  | 'edit'
  | 'cof'
  | 'insurance';
const labelClassName =
  'block text-xs font-semibold text-foreground mb-1';

export function VehicleDetailDialog({
  vehicle,
  initialView,
  onClose,
  onUpdated,
}: {
  vehicle: Vehicle;
  initialView: VehicleDialogView;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}) {
  const { user } = useAuth();
  const canManage = hasAnyAdminTier(user, [
    'admin',
    'super_admin',
  ]);
  const [view, setView] = useState(initialView);
  const [ridePage, setRidePage] = useState(1);
  const [auditPage, setAuditPage] = useState(1);
  const [success, setSuccess] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const busyRef = useRef(false);
  const pages = { ridePage, auditPage, pageSize: 10 };
  const activity = useQuery({
    queryKey: adminQueryKeys.vehicles.activityPage(
      vehicle.id,
      pages,
    ),
    queryFn: () => getVehicleActivity(vehicle.id, pages),
    enabled: ['overview', 'rides', 'audit'].includes(view),
    staleTime: 30_000,
  });
  const mutation = useMutation({
    mutationFn: async (
      change:
        | { kind: 'edit'; data: VehicleRequest }
        | {
            kind: 'document';
            data: UploadVehicleComplianceDocumentRequest;
          },
    ) => {
      if (!canManage)
        throw new Error(
          'Vehicle management is not permitted.',
        );
      return await (change.kind === 'edit'
        ? updateVehicle(vehicle.id, change.data)
        : uploadVehicleComplianceDocument(
            vehicle.id,
            change.data,
          ));
    },
    onSuccess: async (_, change) => {
      await onUpdated();
      setSuccess(
        change.kind === 'edit'
          ? 'Vehicle updated.'
          : 'Document uploaded. Super admin review is required before reactivation.',
      );
      setView('overview');
    },
  });
  busyRef.current = mutation.isPending;

  const tabs: Array<{
    value: VehicleDialogView;
    label: string;
  }> = [
    { value: 'overview', label: 'Overview' },
    { value: 'rides', label: 'Rides' },
    { value: 'audit', label: 'Audit log' },
    ...(canManage
      ? [{ value: 'edit' as const, label: 'Edit vehicle' }]
      : []),
  ];
  const changeView = (next: VehicleDialogView) => {
    mutation.reset();
    setSuccess('');
    setView(next);
  };
  const data = activity.data;
  const isDocumentView =
    view === 'cof' || view === 'insurance';

  return (
    <AdminSidePanel
      labelledBy="vehicle-dialog-title"
      onClose={() => {
        if (!mutation.isPending) onClose();
      }}
      size="md"
      closeDisabled={mutation.isPending}
    >
      <div
        ref={dialogRef}

        className="w-full overflow-y-auto border border-border bg-card p-6 text-card-foreground space-y-4 min-h-full"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2
              id="vehicle-dialog-title"
              className="break-words text-sm font-semibold text-foreground"
            >
              {vehicle.licensePlate} · {vehicle.make}{' '}
              {vehicle.model}
            </h2>
            <p className="text-xs text-muted-foreground">
              Vehicle details and history
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            disabled={mutation.isPending}
            onClick={onClose}
          >
            Close
          </button>
        </header>
        {isDocumentView ? (
          <button
            type="button"
            className="btn-secondary"
            disabled={mutation.isPending}
            onClick={() => changeView('overview')}
          >
            Back to overview
          </button>
        ) : (
          <div
            onKeyDown={(event) => {
              if (
                !(event.target instanceof HTMLElement) ||
                event.target.getAttribute('role') !== 'tab'
              )
                return;
              const index = tabs.findIndex(
                (tab) => tab.value === view,
              );
              const next =
                event.key === 'ArrowRight'
                  ? (index + 1) % tabs.length
                  : event.key === 'ArrowLeft'
                    ? (index + tabs.length - 1) %
                      tabs.length
                    : event.key === 'Home'
                      ? 0
                      : event.key === 'End'
                        ? tabs.length - 1
                        : -1;
              if (next < 0 || mutation.isPending) return;
              event.preventDefault();
              changeView(tabs[next].value);
              event.currentTarget
                .querySelectorAll<HTMLButtonElement>(
                  '[role="tab"]',
                )
                [next]?.focus();
            }}
          >
            <ScrollableTabNav
              items={tabs.map((tab) => ({
                ...tab,
                disabled: mutation.isPending,
              }))}
              activeValue={view}
              onChange={changeView}
              ariaLabel="Vehicle sections"
            />
          </div>
        )}
        {success && (
          <p
            role="status"
            className="rounded-md border border-green-200 bg-green-50 p-3 text-xs text-green-700"
          >
            {success}
          </p>
        )}
        {mutation.isError && (
          <p
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >
            {vehicleActionError(
              mutation.error,
              'The vehicle could not be updated. Please try again.',
            )}
          </p>
        )}
        {view === 'edit' && canManage ? (
          <VehicleEditForm
            vehicle={vehicle}
            busy={mutation.isPending}
            onSubmit={(form) =>
              mutation.mutate({ kind: 'edit', data: form })
            }
          />
        ) : isDocumentView && canManage ? (
          <VehicleDocumentForm
            key={view}
            vehicle={vehicle}
            documentType={view}
            busy={mutation.isPending}
            onSubmit={(form) =>
              mutation.mutate({
                kind: 'document',
                data: form,
              })
            }
          />
        ) : activity.isPending ? (
          <p
            role="status"
            className="p-4 text-xs text-muted-foreground"
          >
            Loading vehicle history…
          </p>
        ) : activity.isError ? (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-700"
          >
            <p>Vehicle history could not be loaded.</p>
            <button
              type="button"
              className="btn-secondary mt-2"
              onClick={() => void activity.refetch()}
            >
              Retry
            </button>
          </div>
        ) : data ? (
          <div
            role="tabpanel"
            aria-label={
              tabs.find((tab) => tab.value === view)?.label
            }
            className="space-y-4"
          >
            {view === 'overview' && (
              <>
                <div className="grid grid-cols-2 gap-4">
                  <MetricCard
                    label="Total rides"
                    value={data.totalRides}
                  />
                  <MetricCard
                    label="Completed rides"
                    value={data.completedRides}
                  />
                  <MetricCard
                    label="Cancelled rides"
                    value={data.cancelledRides}
                  />
                  <MetricCard
                    label="Completed ride fares"
                    value={formatMK(
                      data.completedFareTotal,
                    )}
                    note="Gross fares, before fees or adjustments"
                  />
                </div>
                <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border bg-card p-4 text-xs sm:grid-cols-2">
                  {[
                    [
                      'Status',
                      vehicle.isActive
                        ? 'Active'
                        : 'Inactive',
                    ],
                    [
                      'Capacity',
                      `${vehicle.capacity} passengers`,
                    ],
                    [
                      'Registered',
                      formatDate(vehicle.createdAt),
                    ],
                    [
                      'Last updated',
                      formatDate(data.updatedAt),
                    ],
                    [
                      'Last ride',
                      formatDate(data.lastRideAt),
                    ],
                    [
                      'Preferred vehicle',
                      data.isPreferred ? 'Yes' : 'No',
                    ],
                    [
                      'Luxury enabled',
                      data.isLuxuryEnabled ? 'Yes' : 'No',
                    ],
                    [
                      'Ownership',
                      data.isFleetVehicle
                        ? 'Fleet vehicle'
                        : 'Driver vehicle',
                    ],
                    [
                      'Vehicle code',
                      data.vehicleCode || '—',
                    ],
                    ['Vehicle ID', vehicle.id],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="min-w-0"
                    >
                      <dt className="text-muted-foreground">
                        {label}
                      </dt>
                      <dd className="mt-1 break-words font-medium text-foreground">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {data.fleetId && (
                  <p className="text-xs text-muted-foreground break-all">
                    Fleet ID: {data.fleetId}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  Ride totals include records assigned to
                  this vehicle, including service with
                  previous drivers. Rides without a recorded
                  vehicle are excluded.
                </p>
                {canManage && (
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => changeView('cof')}
                    >
                      Update COF
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() =>
                        changeView('insurance')
                      }
                    >
                      Update insurance
                    </button>
                  </div>
                )}
              </>
            )}
            {view === 'rides' && (
              <>
                <p className="text-xs text-muted-foreground">
                  {data.rides.totalCount} rides recorded for
                  this vehicle
                </p>
                {data.rides.items.length ? (
                  <TableSurface id="table-vehicle-rides">
                    <StandardTable className="w-full min-w-[600px] text-xs">
                      <caption className="sr-only">
                        Vehicle ride history
                      </caption>
                      <StandardTableHead>
                        <tr>
                          <StandardHeadCell className="w-[38%]">
                            Ride / requested
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[22%]">
                            Status
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[20%] text-right">
                            Distance
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[20%] text-right">
                            Fare
                          </StandardHeadCell>
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {data.rides.items.map((ride) => (
                          <tr
                            key={ride.id}
                            className="hover:bg-muted/40"
                          >
                            <td
                              data-sort-type="date"
                              data-sort-value={
                                ride.requestedAt ?? ''
                              }
                              className="px-4 py-2"
                            >
                              <span
                                className="block font-mono text-xs"
                                title={ride.id}
                              >
                                {ride.id.slice(0, 8)}
                              </span>
                              <span className="block whitespace-nowrap font-mono text-xs text-muted-foreground">
                                {formatDate(
                                  ride.requestedAt,
                                )}
                              </span>
                              {ride.completedAt && (
                                <span className="block text-xs text-muted-foreground">
                                  Ended{' '}
                                  {formatDate(
                                    ride.completedAt,
                                  )}
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2">
                              <StatusPill
                                status={ride.status}
                              >
                                {formatStatus(ride.status)}
                              </StatusPill>
                            </td>
                            <td className="whitespace-nowrap px-4 py-2 text-right">
                              {ride.actualDistanceMeters ==
                              null
                                ? '—'
                                : `${(ride.actualDistanceMeters / 1000).toFixed(1)} km`}
                            </td>
                            <td className="px-4 py-2 text-right font-semibold">
                              {formatMK(ride.totalFare)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No rides recorded on this page.
                  </p>
                )}
                <DataPagination
                  page={ridePage}
                  totalPages={data.rides.totalPages}
                  canPrev={
                    ridePage > 1 && !activity.isFetching
                  }
                  canNext={
                    ridePage < data.rides.totalPages &&
                    !activity.isFetching
                  }
                  onPrev={() =>
                    setRidePage((page) => page - 1)
                  }
                  onNext={() =>
                    setRidePage((page) => page + 1)
                  }
                />
              </>
            )}
            {view === 'audit' && (
              <>
                <p className="text-xs text-muted-foreground">
                  Recorded vehicle changes and document
                  review decisions. Older actions may
                  predate audit recording.
                </p>
                {data.audit.items.length ? (
                  <TableSurface id="table-vehicle-audit">
                    <StandardTable className="w-full min-w-[600px] text-xs">
                      <caption className="sr-only">
                        Vehicle audit log
                      </caption>
                      <StandardTableHead>
                        <tr>
                          <StandardHeadCell className="w-[35%]">
                            Event / recorded
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[25%]">
                            Actor
                          </StandardHeadCell>
                          <StandardHeadCell className="w-[40%]">
                            Changes
                          </StandardHeadCell>
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {data.audit.items.map((entry) => (
                          <tr
                            key={entry.id}
                            className="hover:bg-muted/40"
                          >
                            <td
                              data-sort-type="date"
                              data-sort-value={
                                entry.createdAt ?? ''
                              }
                              className="px-4 py-2"
                            >
                              <span className="block font-semibold">
                                {formatStatus(entry.action)}
                              </span>
                              <span className="block font-mono text-muted-foreground">
                                {formatDate(
                                  entry.createdAt,
                                )}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-muted-foreground">
                              {entry.actorName ||
                                formatStatus(
                                  entry.actorType,
                                  'Unknown actor',
                                )}
                            </td>
                            <td className="px-4 py-2">
                              {entry.changes.length
                                ? entry.changes.map(
                                    (change) => (
                                      <p
                                        key={change.field}
                                        className="break-words"
                                      >
                                        <span className="font-medium">
                                          {change.field.replace(
                                            /([a-z])([A-Z])/g,
                                            '$1 $2',
                                          )}
                                          :{' '}
                                        </span>
                                        {change.before ??
                                          '—'}{' '}
                                        →{' '}
                                        {change.after ??
                                          '—'}
                                      </p>
                                    ),
                                  )
                                : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    No audit events recorded on this page.
                  </p>
                )}
                <DataPagination
                  page={auditPage}
                  totalPages={data.audit.totalPages}
                  canPrev={
                    auditPage > 1 && !activity.isFetching
                  }
                  canNext={
                    auditPage < data.audit.totalPages &&
                    !activity.isFetching
                  }
                  onPrev={() =>
                    setAuditPage((page) => page - 1)
                  }
                  onNext={() =>
                    setAuditPage((page) => page + 1)
                  }
                />
              </>
            )}
          </div>
        ) : null}
      </div>
    </AdminSidePanel>
  );
}

function VehicleEditForm({
  vehicle,
  busy,
  onSubmit,
}: {
  vehicle: Vehicle;
  busy: boolean;
  onSubmit: (request: VehicleRequest) => void;
}) {
  const [form, setForm] = useState(() =>
    vehicleEditRequest(vehicle),
  );
  const catalogue = useVehicleCatalog();
  const makes = getCarMakes(catalogue.data).map((make) => ({
    value: make.name,
    label: make.name,
  }));
  if (!makes.some((make) => make.value === form.make))
    makes.unshift({ value: form.make, label: form.make });
  const models = getModelsForMake(form.make, catalogue.data).map(
    (model) => ({
      value: model.displayName,
      label: model.displayName,
    }),
  );
  if (
    form.model &&
    !models.some((model) => model.value === form.model)
  )
    models.unshift({
      value: form.model,
      label: form.model,
    });
  const colors: Array<{ value: string; label: string }> =
    VEHICLE_COLORS.map((color) => ({
      value: color,
      label: color,
    }));
  if (!colors.some((color) => color.value === form.color))
    colors.unshift({
      value: form.color,
      label: form.color,
    });
  const setField = <K extends keyof VehicleRequest>(
    key: K,
    value: VehicleRequest[K],
  ) => setForm((current) => ({ ...current, [key]: value }));
  const vehicleTypes: VehicleRequest['vehicleType'][] = [
    'compact',
    'sedan',
    'suv',
    'van',
    'truck',
    'luxury',
    'other',
    'hatchback',
  ];
  const plateColors: VehicleRequest['licensePlateColor'][] =
    ['blackyellow', 'blackwhite', 'redwhite', 'bluewhite'];
  const selectModel = (model: string) => {
    const spec = findModelSpec(form.make, model, catalogue.data);
    const vehicleType = vehicleTypes.find(
      (type) => type === spec?.vehicleType,
    );
    setForm((current) => ({
      ...current,
      model,
      vehicleType: vehicleType ?? current.vehicleType,
      capacity: spec?.capacity ?? current.capacity,
    }));
  };
  const selector = (
    label: string,
    value: string,
    options: Array<{ value: string; label: string }>,
    onChange: (value: string) => void,
    unavailable = false,
  ) => (
    <div>
      <span className={labelClassName}>{label}</span>
      <DataSelector
        ariaLabel={label}
        value={value}
        options={options}
        onChange={onChange}
        disabled={busy || unavailable}
      />
    </div>
  );
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit({
          ...form,
          make: form.make.trim(),
          model: form.model.trim(),
          color: form.color.trim(),
          licensePlate: form.licensePlate
            .trim()
            .toUpperCase(),
        });
      }}
    >
      <fieldset
        disabled={busy}
        className="grid grid-cols-1 gap-4 rounded-xl border border-border bg-card p-4 shadow-sm sm:grid-cols-2"
      >
        <legend className="px-1 text-xs font-semibold text-foreground">
          Vehicle information
        </legend>
        {!catalogue.data && <p className="text-xs text-muted-foreground">{catalogue.isPending ? 'Loading car assets…' : 'Car assets could not be loaded.'}</p>}
        {catalogue.isError && <button type="button" className="btn-secondary text-xs" onClick={() => void catalogue.refetch()}>Retry car assets</button>}

        {selector('Make', form.make, makes, (make) =>
          setForm((current) => ({
            ...current,
            make,
            model: '',
          })),
          !catalogue.data,
        )}
        {selector('Model', form.model, models, selectModel, !catalogue.data)}
        <label>
          <span className={labelClassName}>Year</span>
          <InputControl
            type="number"
            required
            min={1900}
            max={new Date().getFullYear() + 1}
            value={
              Number.isFinite(form.year) ? form.year : ''
            }
            onChange={(event) =>
              setField('year', event.target.valueAsNumber)
            }
          />
        </label>
        {selector('Color', form.color, colors, (color) =>
          setField('color', color),
        )}
        <label>
          <span className={labelClassName}>
            License plate
          </span>
          <InputControl
            required
            maxLength={20}
            value={form.licensePlate}
            onChange={(event) =>
              setField(
                'licensePlate',
                event.target.value.toUpperCase(),
              )
            }
          />
        </label>
        {selector(
          'Plate color',
          form.licensePlateColor,
          LICENSE_PLATE_COLOR_OPTIONS,
          (value) => {
            const color = plateColors.find(
              (color) => color === value,
            );
            if (color) setField('licensePlateColor', color);
          },
        )}
        {selector(
          'Vehicle type',
          form.vehicleType,
          VEHICLE_TYPE_OPTIONS,
          (value) => {
            const type = vehicleTypes.find(
              (type) => type === value,
            );
            if (type) setField('vehicleType', type);
          },
        )}
        {selector(
          'Passenger capacity',
          String(form.capacity),
          PASSENGER_CAPACITY_OPTIONS.some(
            (option) =>
              option.value === String(form.capacity),
          )
            ? PASSENGER_CAPACITY_OPTIONS
            : [
                ...PASSENGER_CAPACITY_OPTIONS,
                {
                  value: String(form.capacity),
                  label: `${form.capacity} passengers`,
                },
              ],
          (value) => setField('capacity', Number(value)),
        )}
      </fieldset>
      <p className="text-xs text-muted-foreground">
        Catalog rules determine capacity, vehicle type and
        luxury eligibility when a matching model exists.
        Editing does not change activation or approve
        documents.
      </p>
      <div className="flex justify-end border-t border-border pt-4">
        <button
          type="submit"
          className="btn-primary"
          disabled={
            busy ||
            !form.make.trim() ||
            !form.model.trim() ||
            !form.color.trim() ||
            !form.licensePlate.trim()
          }
        >
          {busy ? 'Saving…' : 'Save vehicle'}
        </button>
      </div>
    </form>
  );
}

function VehicleDocumentForm({
  vehicle,
  documentType,
  busy,
  onSubmit,
}: {
  vehicle: Vehicle;
  documentType: 'cof' | 'insurance';
  busy: boolean;
  onSubmit: (
    request: UploadVehicleComplianceDocumentRequest,
  ) => void;
}) {
  const doc = vehicle.documents?.find(
    (doc) => doc.documentType === documentType,
  );
  const [number, setNumber] = useState(
    (documentType === 'cof'
      ? doc?.cofNumber
      : doc?.insuranceNumber) ?? '',
  );
  const [expiry, setExpiry] = useState(
    formatDateForInput(
      documentType === 'cof'
        ? doc?.cofExpiryDate
        : doc?.insuranceExpiryDate,
    ).slice(0, 10),
  );
  const [provider, setProvider] = useState(
    doc?.insuranceProvider ?? '',
  );
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const insurers = useQuery({
    queryKey: ['insurance-companies'],
    queryFn: getInsuranceCompanies,
    enabled: documentType === 'insurance',
  });
  const options = (
    insurers.data?.length
      ? insurers.data
      : getLocalInsuranceCompanies()
  ).map((company) => ({
    value: company.code,
    label: company.displayName,
  }));
  if (
    provider &&
    !options.some((option) => option.value === provider)
  )
    options.unshift({ value: provider, label: provider });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (
      !file ||
      !number.trim() ||
      !expiry ||
      (documentType === 'insurance' && !provider)
    ) {
      setError(
        'Complete the required fields and choose a document.',
      );
      return;
    }
    if (documentType === 'cof')
      onSubmit({
        documentType,
        file,
        cofNumber: number.trim(),
        cofExpiryDate: expiry,
      });
    else
      onSubmit({
        documentType,
        file,
        insuranceNumber: number.trim(),
        insuranceProvider: provider,
        insuranceExpiryDate: expiry,
      });
  };
  return (
    <form
      className="space-y-4"
      onSubmit={submit}
    >
      <h3 className="text-sm font-semibold">
        Update{' '}
        {documentType === 'cof'
          ? 'Certificate of Fitness'
          : 'insurance'}
      </h3>
      <p className="text-xs text-muted-foreground">
        The replacement will require review. Upload a clear
        image or PDF with the current document details.
      </p>
      <fieldset
        disabled={busy}
        className="space-y-4 rounded-xl border border-border bg-card p-4 shadow-sm"
      >
        <label className="block">
          <span className={labelClassName}>
            Document number
          </span>
          <InputControl
            required
            value={number}
            onChange={(event) =>
              setNumber(event.target.value)
            }
          />
        </label>
        <DateInputField
          label="Expiry date"
          labelClassName={labelClassName}
          required
          value={expiry}
          onChange={setExpiry}
          min={formatDateForInput(
            new Date().toISOString(),
          ).slice(0, 10)}
        />
        {expiry && (
          <p className="text-xs font-mono text-muted-foreground">
            Expires {formatDate(expiry).split(',')[0]}
          </p>
        )}
        {documentType === 'insurance' && (
          <div>
            <span className={labelClassName}>
              Insurance provider
            </span>
            <DataSelector
              ariaLabel="Insurance provider"
              value={provider}
              options={options}
              onChange={setProvider}
              disabled={busy}
            />
          </div>
        )}
        <label className="block">
          <span className={labelClassName}>
            Document file
          </span>
          <InputControl
            type="file"
            required
            accept="image/jpeg,image/png,image/gif,image/webp,application/pdf"
            onChange={(event) => {
              const next = event.target.files?.[0];
              setError('');
              setFile(null);
              if (!next) return;
              if (
                next.size > 10 * 1024 * 1024 ||
                ![
                  'image/jpeg',
                  'image/png',
                  'image/gif',
                  'image/webp',
                  'application/pdf',
                ].includes(next.type)
              ) {
                setError(
                  'Choose a JPEG, PNG, GIF, WebP or PDF smaller than 10 MB.',
                );
                event.target.value = '';
                return;
              }
              setFile(next);
            }}
          />
        </label>
      </fieldset>
      {error && (
        <p
          role="alert"
          className="text-xs text-red-600"
        >
          {error}
        </p>
      )}
      <div className="flex justify-end border-t border-border pt-4">
        <button
          type="submit"
          className="btn-primary"
          disabled={busy || !file}
        >
          {busy ? 'Uploading…' : 'Upload for review'}
        </button>
      </div>
    </form>
  );
}

import { useId, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import useMediaQuery from '@mui/material/useMediaQuery';
import {
  activateVehicle,
  approveDocument,
  deactivateVehicle,
} from '../../../api';
import {
  BorderedPageSection,
  InlineNotice,
  StatusPill,
} from '../../../components';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  toTitleCase,
} from '../../../components/data-page-primitives';
import {
  FORM_LABEL_CLASS,
  TextAreaControl,
} from '../../../components/form-controls';
import { LicensePlateDisplay } from '../../../components/license-plate-display';
import { ResponsiveDataSurface } from '../../../components/responsive-data-surface';
import { RowActionsMenu } from '../../../components/row-actions-menu';
import { LINK_STYLE_1 } from '../../../components/shared-classes-2';
import {
  VehicleDetailDialog,
  type VehicleDialogView,
} from '../../../components/vehicle-detail-dialog';
import { useAdminDialog } from '../../../context/admin-dialog-context';
import type { Vehicle, VehicleDocument } from '../../../types';
import { adminQueryKeys } from '../../../utils/admin-query';
import { vehicleActionError } from '../../../utils/admin-vehicle';
import { getInsuranceDisplayName } from '../../../utils/insurance-companies-loader';
import {
  dateOnly,
  documentExpiry,
  documentName,
  documentReview,
  documentState,
  type DriverRights,
} from './driver-detail-model';
import { Pill, RED_OUTLINE_BUTTON, TABLE_CELL } from './driver-detail-ui';
import { useLateRefusal } from '../../../hooks/use-late-refusal';

const DOCUMENT_TYPES = ['cof', 'insurance'] as const;

function daysLeft(document: VehicleDocument): string | null {
  const days = document.daysUntilExpiry;
  if (days == null) return null;
  if (days < 0) return `${-days} days ago`;
  return days === 0 ? 'Expires today' : `${days} days remaining`;
}

function documentRow(vehicle: Vehicle, type: (typeof DOCUMENT_TYPES)[number]) {
  const document = vehicle.documents?.find(
    (item) => item.documentType === type,
  );
  return {
    type,
    name: documentName(type),
    document,
    state: documentState(document),
    number:
      (type === 'cof' ? document?.cofNumber : document?.insuranceNumber) || '—',
    provider:
      type === 'insurance' && document
        ? document.insuranceProviderDisplayName?.trim() ||
          getInsuranceDisplayName(document.insuranceProvider)
        : null,
    expiry: dateOnly(documentExpiry(document)),
    left: document ? daysLeft(document) : null,
    review: document ? documentReview(document) : '—',
    url:
      type === 'cof' ? document?.cofPictureUrl : document?.insurancePictureUrl,
  };
}
type DocumentRow = ReturnType<typeof documentRow>;

const STATUS_FAILED = 'Vehicle status could not be updated. Please try again.';
const REVIEW_FAILED =
  'The document review could not be saved. Please try again.';

export function DriverVehicleSection({
  vehicle,
  primaryDriverId,
  profileDriverId,
  driverName,
  rights,
  onDone,
}: {
  vehicle: Vehicle;
  primaryDriverId: string;
  profileDriverId: string;
  driverName: string;
  rights: DriverRights;
  onDone: (message: string) => void;
}) {
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();
  const reasonId = useId();
  const sectionRef = useRef<HTMLElement>(null);
  const [dialogView, setDialogView] = useState<VehicleDialogView | null>(null);
  const [rejecting, setRejecting] = useState<DocumentRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  // Seven columns with buttons need the full width; below it every action stays in view as rows.
  const isCompact = useMediaQuery('(max-width: 1279px)', { noSsr: true });
  const rows = DOCUMENT_TYPES.map((type) => documentRow(vehicle, type));

  const refreshVehicle = async () => {
    await Promise.all([
      ...Array.from(new Set([profileDriverId, primaryDriverId]), (id) =>
        queryClient.invalidateQueries({
          queryKey: adminQueryKeys.drivers.byId(id),
        }),
      ),
      ...[
        adminQueryKeys.drivers.all,
        adminQueryKeys.vehicles.register,
        adminQueryKeys.vehicles.activity(vehicle.id),
        adminQueryKeys.compliance.pendingDocuments,
        adminQueryKeys.stats.all,
        adminQueryKeys.shell.all,
      ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    ]);
  };

  const reportRefusal = useLateRefusal(driverName);
  const statusMutation = useMutation({
    mutationFn: async (active: boolean) => {
      if (active) await activateVehicle(vehicle.id);
      else await deactivateVehicle(vehicle.id);
    },
    onSuccess: async (_, active) => {
      // The page shows the result: a guest vehicle leaves this list when we deactivate it.
      onDone(active ? 'Vehicle reactivated.' : 'Vehicle deactivated.');
      await refreshVehicle();
    },
    onError: (error, active) =>
      reportRefusal(
        `We could not ${active ? 'reactivate' : 'deactivate'} vehicle ${vehicle.licensePlate} of`,
        vehicleActionError(error, STATUS_FAILED),
      ),
  });
  const changeStatus = async () => {
    const active = !vehicle.isActive;
    if (
      await dialog.confirm(
        `${active ? 'Reactivate' : 'Deactivate'} vehicle ${vehicle.licensePlate}?${active ? ' Valid, reviewed COF and insurance documents are required.' : ''}`,
      )
    )
      statusMutation.mutate(active);
  };

  const stopRejecting = () => {
    setRejecting(null);
    setRejectReason('');
  };
  const review = useMutation({
    mutationFn: (variables: {
      id: string;
      approved: boolean;
      rejectionReason?: string;
    }) =>
      approveDocument(variables.id, {
        approved: variables.approved,
        rejectionReason: variables.rejectionReason,
      }),
    onSuccess: async (_, variables) => {
      stopRejecting();
      onDone(variables.approved ? 'Document approved.' : 'Document rejected.');
      await refreshVehicle();
    },
    onError: (error) =>
      reportRefusal(
        `We could not save the document review for vehicle ${vehicle.licensePlate} of`,
        vehicleActionError(error, REVIEW_FAILED),
      ),
  });
  const approve = async (document: VehicleDocument) => {
    if (
      await dialog.confirm(
        'Approve this document? The driver will be marked as compliant for this document.',
      )
    )
      review.mutate({ id: document.id, approved: true });
  };

  const actions = (row: DocumentRow) => (
    <>
      {row.document?.status === 'pending_review' ? (
        rights.reviewDocuments ? (
          <>
            <button
              type="button"
              className="btn-green"
              disabled={review.isPending}
              onClick={() => void approve(row.document!)}
            >
              Approve
            </button>
            <button
              type="button"
              className={RED_OUTLINE_BUTTON}
              disabled={review.isPending}
              onClick={() => {
                review.reset();
                setRejecting(row);
              }}
            >
              Reject
            </button>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            Needs the right to review documents
          </span>
        )
      ) : null}
      {rights.manage ? (
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setDialogView(row.type)}
        >
          {row.type === 'cof' ? 'Update COF' : 'Update insurance'}
        </button>
      ) : null}
    </>
  );
  const link = (row: DocumentRow) =>
    row.url ? (
      <a
        href={row.url}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`View ${row.name} of ${vehicle.licensePlate}`}
        className={`${LINK_STYLE_1} max-sm:inline-flex max-sm:min-h-11 max-sm:items-center`}
      >
        View Document
      </a>
    ) : (
      <span className="text-muted-foreground">No document uploaded</span>
    );

  const compactRows = rows.map((row) => (
    <div
      key={row.type}
      className="admin-mobile-data-card"
    >
      <div className="flex items-start justify-between gap-2">
        <p className="admin-text-body font-medium">{row.name}</p>
        <Pill pill={row.state} />
      </div>
      {row.document ? (
        <>
          <p className="admin-mobile-stat-label mt-1">
            {row.number}
            {row.provider ? ` · ${row.provider}` : ''}
          </p>
          <p className="admin-mobile-stat-label">
            Expires {row.expiry}
            {row.left ? ` · ${row.left}` : ''}
          </p>
          <p className="admin-mobile-stat-label [overflow-wrap:anywhere]">
            {row.review}
          </p>
        </>
      ) : null}
      <div className="mt-2 flex flex-wrap items-center gap-3 text-xs">
        {actions(row)}
        {link(row)}
      </div>
    </div>
  ));

  return (
    <section
      ref={sectionRef}
      aria-label={`Vehicle ${vehicle.licensePlate}`}
    >
      <BorderedPageSection padding="y">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-3">
            <LicensePlateDisplay
              licensePlate={vehicle.licensePlate}
              licensePlateColor={vehicle.licensePlateColor}
            />
            <div className="min-w-0">
              <h2 className="admin-text-section break-words">
                {vehicle.year} {vehicle.make} {vehicle.model}
              </h2>
              <p className="text-xs text-muted-foreground">
                {vehicle.color} · {toTitleCase(vehicle.vehicleType)} ·{' '}
                {vehicle.capacity} passengers · {vehicle.totalRides ?? '—'}{' '}
                requested rides, {vehicle.completedRides ?? '—'} completed
              </p>
            </div>
            <StatusPill tone={vehicle.isActive ? 'success' : 'danger'}>
              {vehicle.isActive ? 'Active' : 'Inactive'}
            </StatusPill>
            {vehicle.isShared === true ? (
              <StatusPill tone="info">Shared vehicle</StatusPill>
            ) : null}
            {primaryDriverId !== profileDriverId ? (
              <StatusPill tone="info">Guest access</StatusPill>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={statusMutation.isPending}
              onClick={() => setDialogView('overview')}
            >
              Details, rides &amp; audit
            </button>
            {rights.manage ? (
              <RowActionsMenu
                items={[
                  {
                    label: 'Edit vehicle',
                    onSelect: () => {
                      sectionRef.current
                        ?.querySelector<HTMLButtonElement>(
                          'button[aria-label="More actions"]',
                        )
                        ?.focus();
                      setDialogView('edit');
                    },
                    disabled: statusMutation.isPending,
                  },
                  {
                    label: vehicle.isActive
                      ? 'Deactivate vehicle'
                      : 'Reactivate vehicle',
                    onSelect: changeStatus,
                    disabled: statusMutation.isPending,
                    tone: vehicle.isActive ? 'danger' : 'default',
                  },
                ]}
              />
            ) : null}
          </div>
        </div>
        {statusMutation.isPending ? (
          <p
            role="status"
            className="mt-2 text-xs text-muted-foreground"
          >
            Updating vehicle status…
          </p>
        ) : null}
        {statusMutation.isError ? (
          <InlineNotice
            tone="error"
            className="mt-2"
          >
            {vehicleActionError(statusMutation.error, STATUS_FAILED)}
          </InlineNotice>
        ) : null}
        {vehicle.complianceStatus === 'documents_expired' ? (
          <InlineNotice
            tone="error"
            role="status"
            className="mt-2"
          >
            Documents expired: this vehicle is not eligible for rides.
          </InlineNotice>
        ) : null}
        <div className="mt-3">
          <ResponsiveDataSurface
            mobile={compactRows}
            desktop={
              isCompact ? (
                <div className="divide-y divide-border">{compactRows}</div>
              ) : (
                <TableSurface>
                  <StandardTable
                    className="w-full min-w-[900px] table-fixed text-xs"
                    sortMode="none"
                    resizable={false}
                  >
                    <StandardTableHead>
                      <tr>
                        {(
                          [
                            ['Document', 'w-[13%] text-left'],
                            ['State', 'w-[14%] text-left'],
                            ['Number', 'w-[13%] text-left'],
                            ['Expires', 'w-[12%] text-left'],
                            ['Review', 'text-left'],
                            ['Picture', 'w-[11%] text-left'],
                            ['Actions', 'w-[20%] text-right'],
                          ] as const
                        ).map(([label, className]) => (
                          <StandardHeadCell
                            key={label}
                            sortable={false}
                            className={className}
                          >
                            {label}
                          </StandardHeadCell>
                        ))}
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {rows.map((row) => (
                        <tr key={row.type}>
                          <td className={`${TABLE_CELL} font-medium`}>
                            {row.name}
                          </td>
                          <td
                            className={`${TABLE_CELL} [&>*]:whitespace-nowrap`}
                          >
                            <Pill pill={row.state} />
                          </td>
                          <td className={`${TABLE_CELL} break-words`}>
                            <span className="font-mono">{row.number}</span>
                            {row.provider ? (
                              <span className="block text-muted-foreground">
                                {row.provider}
                              </span>
                            ) : null}
                          </td>
                          <td className={TABLE_CELL}>
                            {row.expiry}
                            {row.left ? (
                              <span className="block text-muted-foreground">
                                {row.left}
                              </span>
                            ) : null}
                          </td>
                          <td className={`${TABLE_CELL} break-words`}>
                            {row.review}
                          </td>
                          <td className={TABLE_CELL}>{link(row)}</td>
                          <td className={TABLE_CELL}>
                            <div className="flex flex-wrap items-center justify-end gap-2">
                              {actions(row)}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              )
            }
          />
        </div>
        {rejecting?.document ? (
          <form
            className="mt-3 max-w-xl space-y-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (rejectReason.trim() && !review.isPending)
                review.mutate({
                  id: rejecting.document!.id,
                  approved: false,
                  rejectionReason: rejectReason,
                });
            }}
          >
            <label
              htmlFor={reasonId}
              className={FORM_LABEL_CLASS}
            >
              Why do we reject the {rejecting.name} of {vehicle.licensePlate}?
            </label>
            <TextAreaControl
              id={reasonId}
              autoFocus
              value={rejectReason}
              onChange={(event) => setRejectReason(event.target.value)}
              disabled={review.isPending}
              className="input h-16 w-full resize-none text-xs"
              placeholder="Enter rejection reason..."
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="btn-secondary"
                disabled={review.isPending}
                onClick={stopRejecting}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={RED_OUTLINE_BUTTON}
                disabled={review.isPending || !rejectReason.trim()}
              >
                {review.isPending ? 'Rejecting…' : 'Reject document'}
              </button>
            </div>
          </form>
        ) : null}
        {review.isError ? (
          <InlineNotice
            tone="error"
            className="mt-2"
          >
            {vehicleActionError(review.error, REVIEW_FAILED)}
          </InlineNotice>
        ) : null}
        {dialogView ? (
          <VehicleDetailDialog
            vehicle={vehicle}
            driverId={primaryDriverId}
            initialView={dialogView}
            onClose={() => setDialogView(null)}
            onUpdated={refreshVehicle}
          />
        ) : null}
      </BorderedPageSection>
    </section>
  );
}

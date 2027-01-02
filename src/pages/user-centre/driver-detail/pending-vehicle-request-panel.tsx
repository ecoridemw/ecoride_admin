import { useId, useState } from 'react';
import { InlineNotice, PageHeader } from '../../../components';
import { AdminSidePanel } from '../../../components/admin-side-panel';
import { toTitleCase } from '../../../components/data-page-primitives';
import { LicensePlateDisplay } from '../../../components/license-plate-display';
import { PANEL_BOTTOM_STYLE } from '../../../components/shared-classes-2';
import type { DriverVehicleRequest } from '../../../types';
import { formatDate } from '../../../utils/formatters';
import { getInsuranceDisplayName } from '../../../utils/insurance-companies-loader';
import { DocumentPreview } from './document-preview';

// Details of a driver's pending vehicle request, reviewed before approval.
export function PendingVehicleRequestPanel({
  request,
  driverName,
  busy,
  error,
  onClose,
  onApprove,
}: {
  request: DriverVehicleRequest;
  driverName: string;
  busy: boolean;
  error: string;
  onClose: () => void;
  onApprove: () => void;
}) {
  const titleId = useId();
  const [previewFailures, setPreviewFailures] = useState<
    Record<string, boolean>
  >({});
  const vehicleDetails: Array<[string, React.ReactNode]> = [
    [
      'License plate',
      <LicensePlateDisplay
        key="plate"
        compact
        licensePlate={request.licensePlate}
        licensePlateColor={request.licensePlateColor}
      />,
    ],
    [
      'Make / model',
      [request.make, request.model].filter(Boolean).join(' ') || '—',
    ],
    ['Year', request.year ? String(request.year) : '—'],
    ['Colour', request.color || '—'],
    [
      'Vehicle type',
      request.vehicleType
        ? toTitleCase(request.vehicleType.replace(/_/g, ' '))
        : '—',
    ],
    ['Capacity', request.capacity ? `${request.capacity} passengers` : '—'],
    ['Ownership', request.isFleetVehicle ? 'Fleet vehicle' : 'Driver vehicle'],
    ['Vehicle code', request.vehicleCode || '—'],
  ];
  const documents = [
    {
      key: 'cof',
      title: 'Certificate of Fitness',
      url: request.cofPictureUrl,
      rows: [
        ['Number', request.cofNumber || '—'],
        [
          'Expiry date',
          request.cofExpiryDate
            ? formatDate(request.cofExpiryDate, { mode: 'date' })
            : '—',
        ],
      ],
    },
    {
      key: 'insurance',
      title: 'Insurance',
      url: request.insurancePictureUrl,
      rows: [
        ['Number', request.insuranceNumber || '—'],
        [
          'Provider',
          request.insuranceProvider
            ? getInsuranceDisplayName(request.insuranceProvider)
            : '—',
        ],
        [
          'Expiry date',
          request.insuranceDocumentExpiryDate
            ? formatDate(request.insuranceDocumentExpiryDate, { mode: 'date' })
            : '—',
        ],
      ],
    },
  ];

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={() => {
        if (!busy) onClose();
      }}
      size="md"
      closeDisabled={busy}
    >
      <div
        className="flex min-h-full w-full flex-col gap-4 bg-card px-4 pt-4 text-card-foreground"
        onClick={(event) => event.stopPropagation()}
      >
        <PageHeader
          title={<span id={titleId}>Pending vehicle request</span>}
          subtitle={`${driverName} · ${toTitleCase(request.requestType.replace(/_/g, ' '))} request · Submitted ${formatDate(request.createdAt)}`}
        />
        <section className="space-y-2">
          <h3 className="text-xs font-medium text-foreground">
            Vehicle details
          </h3>
          <dl className="grid grid-cols-1 gap-2 border-t border-border pt-3 text-xs sm:grid-cols-2">
            {vehicleDetails.map(([label, value]) => (
              <div
                key={label}
                className="min-w-0"
              >
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="mt-1 break-words font-medium text-foreground">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {request.notes && (
            <p className="text-xs text-muted-foreground">
              Driver notes: {request.notes}
            </p>
          )}
        </section>
        <section className="space-y-2">
          <h3 className="text-xs font-medium text-foreground">
            Compliance documents
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {documents.map((document) => (
              <div
                key={document.key}
                className="min-w-0 space-y-2 border-t border-border pt-3 text-xs"
              >
                <p className="font-medium text-foreground">{document.title}</p>
                <dl className="space-y-1">
                  {document.rows.map(([label, value]) => (
                    <div
                      key={label}
                      className="flex justify-between gap-2"
                    >
                      <dt className="text-muted-foreground">{label}</dt>
                      <dd className="break-words text-right font-medium text-foreground">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
                {document.url ? (
                  <>
                    <DocumentPreview
                      src={document.url}
                      alt={`${document.title} upload`}
                      previewFailed={Boolean(previewFailures[document.key])}
                      onError={() =>
                        setPreviewFailures((current) => ({
                          ...current,
                          [document.key]: true,
                        }))
                      }
                      frameClassName="w-full border"
                      aspectClassName="aspect-square"
                      imageClassName="h-full w-full object-contain object-center"
                    />
                    <a
                      href={document.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 underline hover:underline"
                    >
                      View full document
                    </a>
                  </>
                ) : (
                  <p className="text-muted-foreground">No document uploaded</p>
                )}
              </div>
            ))}
          </div>
        </section>
        <p className="text-xs text-muted-foreground">
          Approving applies these vehicle details and any uploaded COF/insurance
          documents. An add request for a plate this driver already has updates
          that vehicle.
        </p>
        {error && <InlineNotice tone="error">{error}</InlineNotice>}
        <div className={`${PANEL_BOTTOM_STYLE} mt-auto`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-green"
            disabled={busy}
            onClick={onApprove}
          >
            {busy ? 'Approving…' : 'Approve request'}
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}

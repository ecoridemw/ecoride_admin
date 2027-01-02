import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  downloadDriverReportPdf,
  getUserFacingError,
  updateDriver,
} from '../../../api';
import {
  BorderedPageSection,
  DocumentPreviewPortal,
  InlineNotice,
  PageHeader,
  StatusPill,
} from '../../../components';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
  toTitleCase,
} from '../../../components/data-page-primitives';
import { DetailItem } from '../../../components/detail-item';
import { useAdminDialog } from '../../../context/admin-dialog-context';
import type { Driver } from '../../../types';
import { adminQueryKeys } from '../../../utils/admin-query';
import {
  formatDate,
  formatMK,
  formatRegistrationOrigin,
} from '../../../utils/formatters';
import { dateOnly, refundText, type DriverRights } from './driver-detail-model';
import { SectionTitle, TABLE_CELL } from './driver-detail-ui';
import { DocumentPreview } from './document-preview';
import { EditDriverPanel } from './edit-driver-panel';
import { useLateRefusal } from '../../../hooks/use-late-refusal';

const REPORT_FAILED = 'The PDF could not be downloaded. Try again.';
const ENROLMENT_FAILED = 'Corporate enrolment could not be changed. Try again.';
const LICENCE_WARNING_MS = 30 * 24 * 60 * 60 * 1000;

function kycTone(status: string) {
  if (status === 'verified') return 'success';
  return status === 'rejected' ? 'danger' : 'warning';
}

function LicenceExpiry({ expiry }: { expiry: string }) {
  const left = Date.parse(expiry) - Date.now();
  if (!Number.isFinite(left)) return <>—</>;
  return (
    <>
      {dateOnly(expiry)}{' '}
      {left < 0 ? (
        <StatusPill tone="danger">Expired</StatusPill>
      ) : left < LICENCE_WARNING_MS ? (
        <StatusPill status="expiring_soon">Expiring Soon</StatusPill>
      ) : null}
    </>
  );
}

/** Who decided on the registration, and when. Our API does not tell who rejected it. */
function decisionText(driver: Driver): string {
  if (driver.approvalStatus === 'approved' && driver.approvedAt)
    return `Approved ${formatDate(driver.approvedAt)}${driver.approvedByName ? ` by ${driver.approvedByName}` : ''}`;
  const rejectedAt = driver.registrationRejectedAt ?? driver.rejectedAt;
  if (driver.approvalStatus === 'rejected' && rejectedAt)
    return `Rejected ${formatDate(rejectedAt)}. By whom: not known`;
  return 'Not decided yet';
}

export function DriverInfoTab({
  driver,
  rights,
  onDone,
}: {
  driver: Driver;
  rights: DriverRights;
  onDone: (message: string) => void;
}) {
  const dialog = useAdminDialog();
  const queryClient = useQueryClient();
  const [isEditing, setIsEditing] = useState(false);
  const [showLicence, setShowLicence] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const isApproved = driver.approvalStatus === 'approved';
  const feePaid = driver.registrationFeeStatus === 'paid';
  const favourites = (driver.corporatePreferences ?? []).filter(
    (preference) => preference.status.toLowerCase() === 'approved',
  );

  useEffect(() => {
    setPreviewFailed(false);
    setShowLicence(false);
  }, [driver.licenseUrl]);

  const reportRefusal = useLateRefusal(driver.fullName);
  const report = useMutation({
    mutationFn: () => downloadDriverReportPdf(driver.id, driver.fullName),
    onError: (error) =>
      reportRefusal(
        'We could not download the PDF of',
        getUserFacingError(error, REPORT_FAILED),
      ),
  });
  const enrolment = useMutation({
    mutationFn: (isCorporateDriver: boolean) =>
      updateDriver(driver.id, { isCorporateDriver }),
    onSuccess: (updatedDriver, isCorporateDriver) => {
      queryClient.setQueryData(['driver', driver.id], updatedDriver);
      for (const queryKey of [
        adminQueryKeys.drivers.all,
        adminQueryKeys.corporate.requests,
        adminQueryKeys.shell.all,
      ])
        void queryClient.invalidateQueries({ queryKey });
      onDone(
        isCorporateDriver
          ? 'Corporate enrolment enabled. The driver can now receive eligible corporate ride requests.'
          : 'Corporate enrolment disabled. The driver has been removed from corporate ride eligibility.',
      );
    },
    onError: (error) =>
      reportRefusal(
        'We could not change the corporate enrolment of',
        getUserFacingError(error, ENROLMENT_FAILED),
      ),
  });
  const changeEnrolment = async () => {
    const enable = !driver.isCorporateDriver;
    const effect = enable
      ? 'This driver will become eligible to receive corporate ride requests.'
      : 'This driver will stop receiving corporate ride requests. Existing company assignment records will remain available.';
    if (
      await dialog.confirm(
        `Are you sure you want to ${enable ? 'enable' : 'disable'} corporate enrolment for ${driver.fullName}? ${effect}`,
      )
    )
      enrolment.mutate(enable);
  };

  return (
    <>
      <PageHeader
        title="Driver info"
        subtitle="Who the driver is, the licence, and how the registration went."
        right={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="btn-secondary"
              disabled={report.isPending}
              onClick={() => report.mutate()}
            >
              {report.isPending ? 'Downloading…' : 'Download PDF'}
            </button>
            {isApproved && rights.manage ? (
              <>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={enrolment.isPending}
                  onClick={() => void changeEnrolment()}
                >
                  {enrolment.isPending
                    ? 'Updating Corporate Enrolment…'
                    : driver.isCorporateDriver
                      ? 'Disable Corporate Enrolment'
                      : 'Enable Corporate Enrolment'}
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setIsEditing(true)}
                >
                  Edit
                </button>
              </>
            ) : null}
          </div>
        }
      />
      {report.isError ? (
        <InlineNotice tone="error">
          {getUserFacingError(report.error, REPORT_FAILED)}
        </InlineNotice>
      ) : null}
      {enrolment.isError ? (
        <InlineNotice tone="error">
          {getUserFacingError(enrolment.error, ENROLMENT_FAILED)}
        </InlineNotice>
      ) : null}

      <BorderedPageSection
        padding="none"
        className="grid max-md:divide-y max-md:divide-border md:grid-cols-2 md:gap-x-8 xl:grid-cols-4"
      >
        <div className="space-y-3 py-5">
          <SectionTitle>Personal information</SectionTitle>
          <DetailItem
            label="First Name"
            value={driver.firstName}
          />
          <DetailItem
            label="Last Name"
            value={driver.lastName}
          />
          <DetailItem
            label="National ID / Passport"
            value={driver.nationalId}
            mono
          />
          <DetailItem
            label="KYC Status"
            value={
              driver.kycStatus ? (
                <StatusPill tone={kycTone(driver.kycStatus)}>
                  {toTitleCase(driver.kycStatus)}
                </StatusPill>
              ) : null
            }
          />
        </div>
        <div className="space-y-3 py-5">
          <SectionTitle>Driver&apos;s licence</SectionTitle>
          <DetailItem
            label="Licence Number"
            value={driver.licenseNumber}
            mono
          />
          <DetailItem
            label="Licence Expiry"
            value={<LicenceExpiry expiry={driver.licenseExpiry} />}
          />
          {driver.licenseUrl ? (
            <div className="max-w-[296px] space-y-2">
              <DocumentPreview
                src={driver.licenseUrl}
                alt="Driver's licence"
                previewFailed={previewFailed}
                onError={() => setPreviewFailed(true)}
                frameClassName="w-full border !rounded-none"
                aspectClassName="aspect-[16/10]"
                imageClassName="h-full w-full object-cover object-top"
              />
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setShowLicence(true)}
                aria-haspopup="dialog"
              >
                View licence
              </button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">
              {driver.hasLicenseOnFile
                ? 'Licence on file'
                : 'No licence uploaded'}
            </p>
          )}
        </div>
        <div className="space-y-3 py-5">
          <SectionTitle>Registration</SectionTitle>
          <DetailItem
            label="Registered (SAST)"
            value={formatDate(driver.createdAt)}
          />
          <DetailItem
            label="Registration origin"
            value={formatRegistrationOrigin(driver)}
          />
          <DetailItem
            label="Decision"
            value={decisionText(driver)}
          />
          {driver.approvalNotes ? (
            <DetailItem
              label="Approval notes"
              value={driver.approvalNotes}
            />
          ) : null}
          <DetailItem
            label="Last Updated"
            value={formatDate(driver.updatedAt)}
          />
        </div>
        <div className="space-y-3 py-5">
          <SectionTitle>Registration fee</SectionTitle>
          <DetailItem
            label="State"
            value={
              <span className="inline-flex flex-wrap items-center gap-2">
                <StatusPill tone={feePaid ? 'success' : 'warning'}>
                  {feePaid ? 'Paid' : 'Unpaid'}
                </StatusPill>
                {driver.registrationFeeAmountMwk != null
                  ? formatMK(driver.registrationFeeAmountMwk)
                  : null}
              </span>
            }
          />
          {driver.registrationFeePaidAt ? (
            <DetailItem
              label="Paid on"
              value={formatDate(driver.registrationFeePaidAt)}
            />
          ) : null}
          {driver.registrationFeeSettlementMode ? (
            <DetailItem
              label="Settlement"
              value={toTitleCase(
                driver.registrationFeeSettlementMode.replace(/_/g, ' '),
              )}
            />
          ) : null}
          <DetailItem
            label="Refund"
            value={refundText(driver)}
          />
          {driver.registrationFeeNotes ? (
            <DetailItem
              label="Notes"
              value={driver.registrationFeeNotes}
            />
          ) : null}
        </div>
      </BorderedPageSection>

      <BorderedPageSection padding="y">
        <SectionTitle>Corporate rides</SectionTitle>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <StatusPill tone={driver.isCorporateDriver ? 'info' : 'neutral'}>
            {driver.isCorporateDriver ? 'Corporate Enabled' : 'Standard Driver'}
          </StatusPill>
          <span className="text-muted-foreground">
            {driver.isCorporateDriver
              ? 'Can receive eligible corporate requests.'
              : isApproved
                ? 'Receives no corporate requests.'
                : 'We can enrol this driver after approval.'}
          </span>
        </div>
        {favourites.length ? (
          <div className="mt-3 max-w-3xl">
            <TableSurface>
              <StandardTable
                className="w-full table-fixed text-xs"
                resizable={false}
              >
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell className="text-left">
                      Favourite of
                    </StandardHeadCell>
                    <StandardHeadCell className="w-32 text-left">
                      Since
                    </StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {favourites.map((favourite) => (
                    <tr key={favourite.companyId}>
                      <td className={`${TABLE_CELL} break-words font-medium`}>
                        {favourite.companyName}
                      </td>
                      <td
                        className={TABLE_CELL}
                        data-sort-type="date"
                        data-sort-value={favourite.addedAt}
                      >
                        {dateOnly(favourite.addedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          </div>
        ) : isApproved ? (
          <p className="mt-2 text-xs text-muted-foreground">
            No company has marked this driver as a favourite.
          </p>
        ) : null}
      </BorderedPageSection>

      <BorderedPageSection padding="y">
        <SectionTitle>Account numbers</SectionTitle>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DetailItem
            label="Driver ID"
            value={<span className="select-all break-all">{driver.id}</span>}
            mono
          />
          <DetailItem
            label="User ID"
            value={
              <span className="select-all break-all">{driver.userId}</span>
            }
            mono
          />
        </div>
      </BorderedPageSection>

      {isEditing ? (
        <EditDriverPanel
          driver={driver}
          onClose={() => setIsEditing(false)}
          onSaved={() => {
            setIsEditing(false);
            onDone('Driver details saved.');
          }}
        />
      ) : null}
      {showLicence && driver.licenseUrl ? (
        <DocumentPreviewPortal
          documentUrl={driver.licenseUrl}
          title="Driver's licence"
          description={`${driver.fullName} · ${driver.licenseNumber}`}
          alt={`${driver.fullName}'s driver's licence`}
          downloadName={`${
            driver.fullName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || 'driver'
          }-license`}
          onClose={() => setShowLicence(false)}
        />
      ) : null}
    </>
  );
}

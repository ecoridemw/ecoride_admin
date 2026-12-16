import { useId, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { getRider } from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import { formatStatus } from '../utils/formatters';
import {
  formatAuditDate,
  getAuditChannels,
} from '../utils/rider-account-audit';
import { AdminSidePanel } from './admin-side-panel';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { DataState } from './data-state';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { ContactVerificationPill } from './rider-account-audit-summary';
import { StatusPill } from './status-pill';

type Channel = ReturnType<typeof getAuditChannels>[number];

function AuditDate({ value }: { value: string }) {
  const hasDate = value !== 'No record' && value !== 'Unavailable';
  return (
    <span
      className={
        hasDate
          ? 'font-mono text-xs text-foreground'
          : 'text-xs text-muted-foreground'
      }
    >
      {value}
    </span>
  );
}

function Verification({ channel }: { channel: Channel }) {
  return (
    <div className="space-y-1">
      <ContactVerificationPill verification={channel.verification} />
      <p className="text-xs">
        <AuditDate value={channel.verifiedAt} />
      </p>
    </div>
  );
}

function MfaSetting({ enabled }: { enabled?: boolean }) {
  return (
    <StatusPill tone={enabled === true ? 'success' : 'neutral'}>
      {booleanLabel(enabled, 'Enabled', 'Disabled')}
    </StatusPill>
  );
}

function booleanLabel(
  value: boolean | null | undefined,
  yes: string,
  no: string,
) {
  if (value === true) return yes;
  if (value === false) return no;
  return 'Unavailable';
}

function AuditSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="space-y-3"
    >
      <h3
        id={id}
        className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2"
      >
        {title}
      </h3>
      {children}
    </section>
  );
}

function AuditFields({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-2 gap-x-4 gap-y-3">{children}</dl>;
}

function AuditField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="min-w-0">
      <dt className="admin-mobile-stat-label">{label}</dt>
      <dd className="mt-0.5 admin-mobile-stat-value break-words">{children}</dd>
    </div>
  );
}

function Preference({ enabled }: { enabled?: boolean }) {
  return (
    <StatusPill tone={enabled === true ? 'success' : 'neutral'}>
      {booleanLabel(enabled, 'On', 'Off')}
    </StatusPill>
  );
}

function ChannelContact({ channel }: { channel: Channel }) {
  return (
    <p className="break-all text-xs text-muted-foreground">
      {channel.contact ??
        (channel.verification === 'No contact' ? '—' : 'Unavailable')}
    </p>
  );
}

const deletionLabels = {
  none: 'No request',
  requested: 'Pending deletion',
  anonymised: 'Anonymised',
} as const;

export function UserAccountAuditDrawer({
  riderId,
  riderName,
  loginSessionId,
  onClose,
}: {
  riderId: string;
  riderName: string;
  loginSessionId: string;
  onClose: () => void;
}) {
  const query = useQuery({
    queryKey: [
      ...adminQueryKeys.riders.byId(riderId),
      loginSessionId,
      'account-audit',
    ],
    queryFn: ({ signal }) =>
      getRider(riderId, { signal, adminLoginSessionId: loginSessionId }),
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const rider = query.data?.id === riderId ? query.data : null;
  const audit = rider?.accountAudit;
  const channels = rider && audit ? getAuditChannels(rider, audit) : [];

  return (
    <AdminSidePanel
      size="xl"
      labelledBy="user-account-audit-title"
      onClose={onClose}
    >
      <header className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
        <div className="min-w-0">
          <h2
            id="user-account-audit-title"
            className="text-base font-medium text-foreground sm:text-lg"
          >
            User account audit
          </h2>
          <p className="mt-0 text-xs text-muted-foreground">{riderName}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="admin-icon-button admin-touch-target max-sm:w-11"
          aria-label="Close user account audit"
        >
          <CloseOutlinedIcon sx={{ fontSize: 16 }} />
        </button>
      </header>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        {query.isPending || query.isFetching ? (
          <DataState
            kind="loading"
            label="Loading user account audit…"
          />
        ) : query.isError || !audit ? (
          <DataState
            kind="error"
            message={
              query.isError
                ? 'The user account audit could not be loaded.'
                : 'User account audit is unavailable.'
            }
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            <AuditSection title="Contact verification and MFA">
              <p className="text-xs text-muted-foreground">
                We show the last recorded MFA setup confirmation for this
                contact. Times are in CAT.
              </p>
              <ResponsiveDataSurface
                className="border-0 bg-transparent shadow-none"
                desktop={
                  <TableSurface>
                    <StandardTable
                      className="text-sm"
                      resizable={false}
                    >
                      <StandardTableHead>
                        <tr>
                          {[
                            'Channel',
                            'Contact verification',
                            'MFA setting',
                            'MFA confirmed',
                          ].map((label) => (
                            <StandardHeadCell
                              key={label}
                              className="text-left"
                              sortable={false}
                            >
                              {label}
                            </StandardHeadCell>
                          ))}
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {channels.map((channel) => (
                          <tr
                            key={channel.name}
                            className="hover:bg-muted/40"
                          >
                            <th
                              scope="row"
                              className="px-4 py-2 text-left align-top font-normal"
                            >
                              <p className="text-sm font-medium text-foreground">
                                {channel.name}
                              </p>
                              <ChannelContact channel={channel} />
                            </th>
                            <td className="px-4 py-2 align-top">
                              <Verification channel={channel} />
                            </td>
                            <td className="px-4 py-2 align-top">
                              <MfaSetting enabled={channel.mfaEnabled} />
                            </td>
                            <td className="px-4 py-2 align-top">
                              <AuditDate value={channel.mfaConfirmedAt} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                }
                mobile={channels.map((channel) => (
                  <article
                    key={channel.name}
                    className="admin-mobile-data-card"
                  >
                    <h4 className="text-sm font-medium text-foreground">
                      {channel.name}
                    </h4>
                    <ChannelContact channel={channel} />
                    <dl className="mt-3 grid grid-cols-2 gap-3">
                      <div>
                        <dt className="admin-mobile-stat-label">
                          Contact verification
                        </dt>
                        <dd>
                          <Verification channel={channel} />
                        </dd>
                      </div>
                      <div>
                        <dt className="admin-mobile-stat-label">MFA setting</dt>
                        <dd>
                          <MfaSetting enabled={channel.mfaEnabled} />
                        </dd>
                      </div>
                      <div className="col-span-2">
                        <dt className="admin-mobile-stat-label">
                          MFA confirmed
                        </dt>
                        <dd>
                          <AuditDate value={channel.mfaConfirmedAt} />
                        </dd>
                      </div>
                    </dl>
                  </article>
                ))}
              />
            </AuditSection>

            <div className="grid gap-5 border-t border-border pt-4 sm:grid-cols-2">
              <AuditSection title="Account">
                <AuditFields>
                  <AuditField label="Status">
                    {audit.isActive == null ? (
                      'Unavailable'
                    ) : (
                      <StatusPill
                        status={audit.isActive ? 'active' : 'inactive'}
                      />
                    )}
                  </AuditField>
                  <AuditField label="KYC status">
                    {audit.kycStatus ? (
                      <StatusPill status={audit.kycStatus} />
                    ) : (
                      'Unavailable'
                    )}
                  </AuditField>
                  <AuditField label="Account context">
                    {formatStatus(audit.accountContext, 'Unavailable')}
                  </AuditField>
                  <AuditField label="Role">
                    {formatStatus(audit.role, 'Unavailable')}
                  </AuditField>
                  <AuditField label="Corporate rider">
                    {booleanLabel(audit.isCorporate, 'Yes', 'No')}
                  </AuditField>
                  <AuditField label="Deletion state">
                    {deletionLabels[audit.deletionState] ?? 'Unavailable'}
                  </AuditField>
                  {audit.deletionState === 'requested' && (
                    <AuditField label="Deletion requested">
                      <AuditDate
                        value={formatAuditDate(audit.deletionRequestedAt)}
                      />
                    </AuditField>
                  )}
                  <AuditField label="Joined">
                    <AuditDate value={formatAuditDate(audit.createdAt)} />
                  </AuditField>
                  <AuditField label="Last updated">
                    <AuditDate value={formatAuditDate(audit.updatedAt)} />
                  </AuditField>
                </AuditFields>
              </AuditSection>
              <AuditSection title="Sign-in methods">
                <AuditFields>
                  <AuditField label="Password">
                    {booleanLabel(audit.hasPassword, 'Set', 'Not set')}
                  </AuditField>
                  <AuditField label="Linked providers">
                    {audit.linkedProviders
                      ?.map((provider) => formatStatus(provider))
                      .join(', ') ||
                      (audit.linkedProviders ? 'None' : 'Unavailable')}
                  </AuditField>
                </AuditFields>
              </AuditSection>
            </div>

            <div className="grid gap-5 border-t border-border pt-4 sm:grid-cols-2">
              <AuditSection title="Privacy and ride preferences">
                <AuditFields>
                  <AuditField label="RideHub Pass">
                    <Preference enabled={audit.rideHubPassEnabled} />
                  </AuditField>
                  <AuditField label="Share phone with driver">
                    <Preference enabled={audit.sharePhoneNumberWithDriver} />
                  </AuditField>
                  <AuditField label="Ride suggestions">
                    <Preference enabled={audit.rideSuggestionsEnabled} />
                  </AuditField>
                </AuditFields>
              </AuditSection>
              <AuditSection title="Wallet defaults">
                <AuditFields>
                  <AuditField label="Auto-apply RideHub balance">
                    <Preference enabled={audit.autoApplyRideHubBalance} />
                  </AuditField>
                  <AuditField label="Pay eligible overdrive from wallet">
                    <Preference
                      enabled={audit.settleOverdriveFromWalletWhenEligible}
                    />
                  </AuditField>
                  <AuditField label="Refunds to RideHub wallet">
                    <Preference enabled={audit.refundsToRideHubWallet} />
                  </AuditField>
                </AuditFields>
              </AuditSection>
            </div>
          </>
        )}
      </div>
    </AdminSidePanel>
  );
}

import { ContactEmail, ContactPhone } from './active-contact-details';
import { AdminSidePanel } from './admin-side-panel';
import { useRef, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import AndroidIcon from '@mui/icons-material/Android';
import AppleIcon from '@mui/icons-material/Apple';
import {
  getAdminWalletAudit,
  getRideActivity,
  getStoredAdminLoginSessionId,
  isStoredAdminLogin,
  subscribeAdminLoginChanges,
} from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import { formatDate, formatMoney } from '../utils/formatters';
import {
  normalizeRiderId,
  riderDetailsQueryOptions,
} from '../utils/rider-details-query';
import { formatAppVersion } from '../utils/version-utils';
import { MetricCard, MetricsGridFive } from './data-page-primitives';
import { DataState } from './data-state';
import { InlineNotice } from './inline-notice';
import { StatusPill } from './status-pill';
import { RiderActivityTabs } from './rider-activity-tabs';
import { ProfilePicturePortal } from './profile-picture-portal';
import { WalletAuditDrawer } from './wallet-audit-drawer';
import { UserAccountAuditDrawer } from './user-account-audit-drawer';
import { RiderAccountAuditSummary } from './rider-account-audit-summary';
import { useAuth } from '../context/auth-context';
import { hasAnyAdminTier } from '../utils/admin-access';
import { LINK_STYLE_1, TITLE_STYLE_1 } from './shared-classes-2';
import { setSelectedRiderId } from '@/utils/common-functions';

function getInitials(name: string | undefined) {
  if (!name) return '';
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function RiderDetailsDialog({
  riderId: requestedRiderId,
  onClose,
}: {
  riderId: string;
  onClose: () => void;
}) {
  const riderId = normalizeRiderId(requestedRiderId);
  const { user } = useAuth();
  const canAuditWallets = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const loginSessionId = useSyncExternalStore(
    subscribeAdminLoginChanges,
    getStoredAdminLoginSessionId,
    () => null,
  );
  const canAuditAccount =
    !!loginSessionId &&
    !!user &&
    canAuditWallets &&
    isStoredAdminLogin(loginSessionId, user.id);
  const auditScope = canAuditAccount
    ? JSON.stringify([loginSessionId, user.id, riderId])
    : null;
  const [openAuditScope, setOpenAuditScope] = useState<string | null>(null);
  if (openAuditScope !== null && openAuditScope !== auditScope) {
    setOpenAuditScope(null);
  }
  const isAccountAuditOpen =
    openAuditScope !== null && openAuditScope === auditScope;
  const [searchParams, setSearchParams] = useSearchParams();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const riderQuery = useQuery(riderDetailsQueryOptions(riderId, loginSessionId));
  const refreshRiderAudit = () => {
    void riderQuery.refetch({ cancelRefetch: true });
  };
  const openRiderAudit = () => {
    setOpenAuditScope(auditScope);
    refreshRiderAudit();
  };
  const walletQuery = useQuery({
    queryKey: adminQueryKeys.wallets.audit(riderId, {
      page: 1,
      pageSize: 1,
    }),
    queryFn: () =>
      getAdminWalletAudit(riderId, {
        page: 1,
        pageSize: 1,
      }),
    staleTime: 30_000,
  });
  const conversionQuery = useQuery({
    queryKey: [...adminQueryKeys.riders.byId(riderId), 'conversion'],
    queryFn: ({ signal }) =>
      getRideActivity({ riderId, page: 1, pageSize: 1, scope: 'all' }, signal),
    staleTime: 30_000,
  });
  const [profilePicture, setProfilePicture] = useState<{
    url: string | undefined;
    name: string | undefined;
  } | null>(null);

  const isWalletAuditOpen = searchParams.get('walletAudit') === 'true';

  const setWalletAuditOpen = (open: boolean) => {
    const nextParams = new URLSearchParams(searchParams);
    if (open) {
      if (!nextParams.has('riderId')) {
        nextParams.set('riderId', riderId);
      }
      nextParams.set('walletAudit', 'true');
    } else {
      nextParams.delete('walletAudit');
      void walletQuery.refetch();
    }
    setSearchParams(nextParams, { replace: true });
  };

  const handleClose = () => {
    if (isAccountAuditOpen) {
      setOpenAuditScope(null);
      return;
    }
    if (isWalletAuditOpen) {
      setWalletAuditOpen(false);
      return;
    }
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete('walletAudit');
    setSearchParams(nextParams, { replace: true });
    onClose();
  };

  const handleSelectRider = (id: string | null) => {
    setSelectedRiderId({
      searchParams,
      setSearchParams,
      riderId: id,
    });
  };

  if (typeof document === 'undefined') return null;

  return (
    <>
      <AdminSidePanel
        labelledBy="rider-details-title"
        onClose={handleClose}
        size="xl"
        closeDisabled={(canAuditWallets && isWalletAuditOpen) || isAccountAuditOpen}
      >
        <div
          ref={dialogRef}
          className="relative z-10 flex w-full flex-col overflow-hidden bg-card text-card-foreground min-h-full"
        >
          <div className="mt-4 flex items-start justify-between gap-2 px-4 sm:mt-5 sm:items-center sm:gap-4 sm:px-6">
            <div className="flex min-w-0 flex-row items-center justify-start gap-2">
              {riderQuery.data?.profilePictureUrl ? (
                <button
                  type="button"
                  className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full sm:h-24 sm:w-24"
                  onClick={() =>
                    setProfilePicture({
                      url: riderQuery.data?.profilePictureUrl,
                      name: riderQuery.data?.fullName,
                    })
                  }
                  aria-label={`View ${riderQuery.data?.fullName}'s profile picture`}
                >
                  <img
                    src={riderQuery.data?.profilePictureUrl}
                    alt=""
                    className="h-16 w-16 rounded-full object-cover sm:h-24 sm:w-24"
                  />
                </button>
              ) : (
                <button
                  type="button"
                  className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-muted sm:h-24 sm:w-24 text-xs font-medium text-muted-foreground"
                  onClick={() => handleSelectRider(riderQuery.data?.id ?? null)}
                  aria-label={`View ${riderQuery.data?.fullName}`}
                >
                  {getInitials(riderQuery.data?.fullName)}
                </button>
              )}
              <div className="min-w-0">
                <h2
                  id="rider-details-title"
                  className={TITLE_STYLE_1}
                >
                  {riderQuery.data?.fullName ?? 'Loading rider...'}
                </h2>
                <div className="mt-0 flex flex-col items-start gap-1 text-xs text-muted-foreground max-sm:[&_span]:[overflow-wrap:anywhere]">
                  {/* user id */}
                  <div className="flex flex-row items-start gap-1">
                    {riderQuery.data?.id && <span>{riderQuery.data?.id}</span>}
                  </div>
                  {/* user email and phone number */}
                  <div className="flex flex-row items-start gap-1 max-sm:flex-wrap max-sm:gap-y-0">
                    {riderQuery.data?.email && (
                      <span>
                        <ContactEmail email={riderQuery.data.email} />
                      </span>
                    )}
                    {riderQuery.data?.phone && <span>·</span>}
                    {riderQuery.data?.phone && (
                      <span>
                        <ContactPhone phone={riderQuery.data.phone} />
                      </span>
                    )}
                  </div>
                  {/* activity and app badges */}
                  {riderQuery.data ? (
                    <div className="flex flex-row flex-wrap items-center gap-1.5">
                      <StatusPill
                        status={
                          riderQuery.data.isActive ? 'active' : 'inactive'
                        }
                      />
                      {riderQuery.data.appVersion ||
                      riderQuery.data.platform ? (
                        <span
                          title={
                            riderQuery.data.platform
                              ? `${riderQuery.data.platform.toLowerCase() === 'ios' ? 'iOS' : 'Android'} ${riderQuery.data.appVersion ? formatAppVersion(riderQuery.data.appVersion) : ''}`.trim()
                              : `App ${riderQuery.data.appVersion ? formatAppVersion(riderQuery.data.appVersion) : '—'}`
                          }
                        >
                          <StatusPill
                            tone="neutral"
                            className="font-mono gap-1"
                          >
                            {(() => {
                              const platform =
                                riderQuery.data.platform?.toLowerCase();
                              const Icon =
                                platform === 'android'
                                  ? AndroidIcon
                                  : platform === 'ios'
                                    ? AppleIcon
                                    : null;
                              return Icon ? (
                                <Icon
                                  sx={{ fontSize: 16 }}
                                  className="text-muted-foreground"
                                  aria-label={platform}
                                />
                              ) : null;
                            })()}
                            <span>
                              {riderQuery.data.appVersion
                                ? formatAppVersion(riderQuery.data.appVersion)
                                : 'App —'}
                            </span>
                          </StatusPill>
                        </span>
                      ) : null}
                      {riderQuery.data.deviceIdentity?.displayName ? (
                        <span
                          className="min-w-0 text-xs text-muted-foreground"
                          title={
                            riderQuery.data.deviceIdentity.nameSource ===
                              'catalogue' &&
                            riderQuery.data.deviceIdentity.rawModel &&
                            riderQuery.data.deviceIdentity.rawModel !==
                              riderQuery.data.deviceIdentity.displayName
                              ? riderQuery.data.deviceIdentity.rawModel
                              : undefined
                          }
                        >
                          {riderQuery.data.deviceIdentity.displayName}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              </div>
            </div>
            <button
              ref={closeButtonRef}
              type="button"
              className="admin-icon-button max-sm:h-11 max-sm:w-11"
              onClick={handleClose}
              aria-label="Close rider details"
            >
              <CloseOutlinedIcon sx={{ fontSize: 16 }} />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto">
            {riderQuery.isLoading ? (
              <DataState
                kind="loading"
                label="Loading rider details..."
              />
            ) : riderQuery.isError && !riderQuery.data ? (
              <DataState
                kind="error"
                message="Failed to load rider details."
              />
            ) : riderQuery.data ? (
              <>
                <div className="p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span>
                      Joined:{' '}
                      <span className="font-mono text-foreground">
                        {formatDate(riderQuery.data.createdAt)}
                      </span>
                    </span>
                    <span>
                      Last ride:{' '}
                      <span className="font-mono text-foreground">
                        {formatDate(riderQuery.data.lastRideAt)}
                      </span>
                    </span>
                  </div>
                  {canAuditAccount && (
                    <RiderAccountAuditSummary
                      rider={riderQuery.data}
                      onOpen={openRiderAudit}
                      onOpenWallet={() => setWalletAuditOpen(true)}
                    />
                  )}
                  <MetricsGridFive>
                    <MetricCard
                      label="Total Rides"
                      value={riderQuery.data.totalRides.toLocaleString()}
                      note="All time"
                    />
                    <MetricCard
                      label="Total Spent"
                      value={formatMoney(riderQuery.data.totalAmountSpent)}
                      note="All time"
                    />
                    <MetricCard
                      label="Wallet Balance"
                      value={
                        walletQuery.isLoading
                          ? '…'
                          : walletQuery.isError
                            ? '—'
                            : formatMoney(
                                walletQuery.data?.totalDisplayedBalance ?? 0,
                              )
                      }
                      note={
                        walletQuery.isLoading ? (
                          'Loading balance…'
                        ) : walletQuery.isError ? (
                          'Failed to load balance'
                        ) : walletQuery.data ? (
                          <span className="block">
                            {/* <span>
                              {formatMoney(
                                walletQuery.data.rideHubAvailableBalance,
                              )}{' '}
                              spendable ·{' '}
                              {formatMoney(
                                walletQuery.data.rideHubReservedBalance,
                              )}{' '}
                              reserved
                            </span> */}
                            {canAuditWallets ? (
                              <span className={`block ${LINK_STYLE_1}`}>
                                View wallet audit →
                              </span>
                            ) : null}
                          </span>
                        ) : undefined
                      }
                      onClick={
                        canAuditWallets
                          ? () => setWalletAuditOpen(true)
                          : undefined
                      }
                    />
                    <MetricCard
                      label="Ride Requests"
                      value={
                        conversionQuery.isPending
                          ? '…'
                          : conversionQuery.isError
                            ? '—'
                            : conversionQuery.data.metrics.requestedRideCount.toLocaleString()
                      }
                      note="All time"
                    />
                    <MetricCard
                      label="Conversion Rate"
                      value={
                        conversionQuery.isPending
                          ? '…'
                          : conversionQuery.isError ||
                              conversionQuery.data.metrics
                                .conversionRatePercent == null
                            ? '—'
                            : `${conversionQuery.data.metrics.conversionRatePercent.toFixed(1)}%`
                      }
                      note={
                        conversionQuery.isPending
                          ? 'Loading conversion…'
                          : conversionQuery.isError
                            ? 'Unable to load conversion'
                            : `${conversionQuery.data.metrics.requestedRideCount} requests / ${conversionQuery.data.metrics.estimatedIntentCount} estimates`
                      }
                    />
                  </MetricsGridFive>
                  {conversionQuery.isError && (
                    <InlineNotice
                      tone="error"
                      className="mt-3"
                      action={{
                        label: 'Retry',
                        onClick: () => void conversionQuery.refetch(),
                      }}
                    >
                      Unable to load rider conversion.
                    </InlineNotice>
                  )}
                </div>

                <RiderActivityTabs
                  key={riderId}
                  riderId={riderId}
                />
              </>
            ) : null}
          </div>
        </div>
        <ProfilePicturePortal
          imageUrl={profilePicture?.url ?? null}
          alt={profilePicture?.name ?? 'Rider'}
          onClose={() => setProfilePicture(null)}
        />
      </AdminSidePanel>
      {isAccountAuditOpen && riderQuery.data && (
        <UserAccountAuditDrawer
          key={auditScope}
          rider={riderQuery.data}
          isLoading={riderQuery.isFetching || riderQuery.isPaused}
          isError={riderQuery.isError}
          onRetry={refreshRiderAudit}
          onClose={() => setOpenAuditScope(null)}
        />
      )}

      {canAuditWallets && isWalletAuditOpen ? (
        <WalletAuditDrawer
          key={riderId}
          wallet={{
            userId: riderId,
            name: riderQuery.data?.fullName ?? 'Rider',
            email: riderQuery.data?.email,
            phone: riderQuery.data?.phone,
            walletHandle: walletQuery.data?.walletHandle,
          }}
          onClose={() => setWalletAuditOpen(false)}
        />
      ) : null}
    </>
  );
}

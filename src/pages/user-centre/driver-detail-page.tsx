import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Link,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import axios from 'axios';
import { EcorideBackButtonIcon, EcorideForwardIcon } from '@/icons-barrel';
import {
  approveDriver,
  getDriver,
  getUserFacingError,
  getVehicleRequests,
  reverseDriverRejection,
} from '../../api';
import { InlineNotice, PageHeader } from '../../components';
import { ActionSnackbar } from '../../components/action-snackbar';
import { DataState } from '../../components/data-state';
import { ProfilePicturePortal } from '../../components/profile-picture-portal';
import { ScrollableTabNav } from '../../components/scrollable-tab-nav';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
} from '../../components/shared-classes-2';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { useAuth } from '../../context/auth-context';
import type { Driver } from '../../types';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { DriverAccessTab } from './driver-detail/driver-access-tab';
import {
  DRIVER_TABS,
  approvalConditions,
  canApproveNow,
  dateOnly,
  driverProblems,
  driverRights,
  driverTabFrom,
  keepSavedDriver,
  problemCount,
  rideBlock,
  withDriverTab,
  type DriverTab,
  type FailedCheck,
} from './driver-detail/driver-detail-model';
import {
  useDriverAppSettings,
  useDriverAppVersionPolicy,
  useDriverCompliance,
} from './driver-detail/driver-detail-queries';
import { RED_OUTLINE_BUTTON } from './driver-detail/driver-detail-ui';
import { DriverDevicesTab } from './driver-detail/driver-devices-tab';
import { DriverInfoTab } from './driver-detail/driver-info-tab';
import { DriverMoneyTab } from './driver-detail/driver-money-tab';
import {
  ApprovalConditions,
  DriverStateRow,
  OpenProblems,
  RegistrationRejection,
} from './driver-detail/driver-overview';
import { DriverStatsTab } from './driver-detail/driver-stats-tab';
import { DriverVehiclesTab } from './driver-detail/driver-vehicles-tab';
import { RejectDriverPanel } from './driver-detail/reject-driver-panel';

/** Previous and next driver of the list we came from; the open tab stays. */
function DriverPager({ driverId }: { driverId: string }) {
  const location = useLocation();
  const navigate = useNavigate();
  const driverIds =
    (location.state as { driverIds?: string[] } | null)?.driverIds ?? [];
  const index = driverIds.indexOf(driverId);
  if (driverIds.length < 2) return null;
  const open = (next: number) =>
    navigate(
      { pathname: `/drivers/${driverIds[next]}`, search: location.search },
      { state: { driverIds } },
    );
  return (
    <div className="mb-3 flex items-center gap-2 border-y border-border py-1 text-xs">
      <button
        type="button"
        onClick={() => open(index - 1)}
        disabled={index <= 0}
        className="admin-icon-button"
        aria-label="Previous driver"
      >
        <EcorideBackButtonIcon
          aria-hidden="true"
          sx={{ fontSize: 16 }}
        />
      </button>
      <span className="flex-1 text-center text-muted-foreground">
        Driver {index + 1} of {driverIds.length}
      </span>
      <button
        type="button"
        onClick={() => open(index + 1)}
        disabled={index === -1 || index === driverIds.length - 1}
        className="admin-icon-button"
        aria-label="Next driver"
      >
        <EcorideForwardIcon
          aria-hidden="true"
          sx={{ fontSize: 16 }}
        />
      </button>
    </div>
  );
}

function DriverPicture({ driver }: { driver: Driver }) {
  const [isOpen, setIsOpen] = useState(false);
  const size = 'h-16 w-16 rounded-full max-sm:h-11 max-sm:w-11';
  if (!driver.profilePictureUrl)
    return (
      <span
        aria-hidden="true"
        className={`flex shrink-0 items-center justify-center bg-muted text-xs font-medium text-muted-foreground ${size}`}
      >
        {driver.fullName
          .split(' ')
          .filter(Boolean)
          .slice(0, 2)
          .map((part) => part[0])
          .join('')}
      </span>
    );
  return (
    <>
      <button
        type="button"
        className={`shrink-0 overflow-hidden ${size}`}
        onClick={() => setIsOpen(true)}
        aria-label={`View ${driver.fullName}'s profile picture`}
      >
        <img
          src={driver.profilePictureUrl}
          alt=""
          className={`object-cover ${size}`}
        />
      </button>
      <ProfilePicturePortal
        imageUrl={isOpen ? driver.profilePictureUrl : null}
        alt={driver.fullName}
        onClose={() => setIsOpen(false)}
      />
    </>
  );
}

const APPROVE_FAILED = 'The driver could not be approved. Try again.';
const REVERSE_FAILED = 'The rejection could not be reversed. Try again.';

function DriverDetail({ driver }: { driver: Driver }) {
  const dialog = useAdminDialog();
  const { user } = useAuth();
  const rights = driverRights(user);
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const [toast, setToast] = useState<string | null>(null);
  const [isRejecting, setIsRejecting] = useState(false);
  const navRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const activeTab = driverTabFrom(searchParams.get('tab'));
  const setTab = (tab: DriverTab) =>
    setSearchParams((current) => withDriverTab(current, tab), {
      replace: true,
      // The pager lives in the navigation state.
      state: location.state,
    });
  /** From a problem or a link: the button we came from leaves the page, so the tab takes the focus. */
  const openTab = (tab: DriverTab) => {
    setTab(tab);
    requestAnimationFrame(() => panelRef.current?.focus());
  };
  useEffect(() => {
    // On a phone the open tab can lie outside the strip. We scroll the strip, never the page.
    const tab = navRef.current?.querySelector(
      '[role="tab"][aria-selected="true"]',
    );
    const strip = tab?.closest('.admin-scroll-fade');
    if (!tab || !strip) return;
    const tabBox = tab.getBoundingClientRect();
    const stripBox = strip.getBoundingClientRect();
    strip.scrollLeft +=
      tabBox.left + tabBox.width / 2 - stripBox.left - stripBox.width / 2;
  }, [activeTab]);

  const policy = useDriverAppVersionPolicy();
  const settings = useDriverAppSettings(driver.id);
  // Shares the approvals page cache; newest first.
  const requests = useQuery({
    queryKey: adminQueryKeys.vehicles.requestsByScope('all'),
    queryFn: () => getVehicleRequests(),
    enabled: rights.reviewVehicleRequests,
    staleTime: 30_000,
  });
  const vehicleRequest = requests.data?.find(
    (request) => request.driverId === driver.id && request.status === 'pending',
  );

  const compliance = useDriverCompliance(
    driver.id,
    rights.manage && driver.approvalStatus === 'approved',
  );
  const block = rideBlock(driver, compliance.data);
  const requestsFailed = requests.isError && !requests.data;
  const complianceFailed = compliance.isError && !compliance.data;
  const failed: FailedCheck[] = [];
  if ((policy.isError && !policy.data) || (settings.isError && !settings.data))
    failed.push('devices');
  if (requestsFailed) failed.push('requests');
  if (complianceFailed) failed.push('documents');

  const isPending = driver.approvalStatus === 'pending_approval';
  const isRejected = driver.approvalStatus === 'rejected';
  const conditions = isPending ? approvalConditions(driver) : [];
  const problems = driverProblems(driver, {
    policy: policy.data,
    settings: settings.data?.driverId === driver.id ? settings.data : undefined,
    compliance: compliance.data,
    failed,
    hasVehicleRequest: Boolean(vehicleRequest),
  });

  const refreshRegistration = () => {
    for (const queryKey of [
      ['driver', driver.id],
      adminQueryKeys.drivers.all,
      adminQueryKeys.drivers.pending,
      adminQueryKeys.stats.all,
      adminQueryKeys.shell.all,
    ])
      void queryClient.invalidateQueries({ queryKey });
  };
  // The answer can come after we moved on to the next driver: a refusal must still reach us.
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  const reportRefusal = (what: string, error: unknown, fallback: string) => {
    if (!isOpen.current)
      void dialog.alert(
        `${what} ${driver.fullName}: ${getUserFacingError(error, fallback)}`,
      );
  };
  const approve = useMutation({
    mutationFn: () => approveDriver(driver.id),
    onSuccess: (saved) => {
      keepSavedDriver(queryClient, saved);
      setToast('Driver approved.');
    },
    onError: (error) =>
      reportRefusal('We could not approve', error, APPROVE_FAILED),
    // A refusal can mean that the phone or the fee changed since we loaded the page.
    onSettled: refreshRegistration,
  });
  const reverse = useMutation({
    mutationFn: () => reverseDriverRejection(driver.id),
    onSuccess: (saved) => {
      keepSavedDriver(queryClient, saved);
      refreshRegistration();
      setToast(
        'Driver is pending review again. Registration fee and ledger records were preserved.',
      );
    },
    onError: (error) =>
      reportRefusal(
        'We could not reverse the rejection of',
        error,
        REVERSE_FAILED,
      ),
  });

  const vehicle = driver.vehicles[0];
  const since =
    driver.approvalStatus === 'approved' && driver.approvedAt
      ? `Driver since ${dateOnly(driver.approvedAt)}`
      : `Applied on ${dateOnly(driver.createdAt)}`;

  return (
    <>
      <div className="mb-4 flex min-w-0 items-start gap-3">
        <DriverPicture driver={driver} />
        <div className="min-w-0 flex-1">
          <PageHeader
            title={
              <span className="[overflow-wrap:anywhere]">
                {driver.fullName}
              </span>
            }
            subtitle={
              <span className="text-muted-foreground">
                {since}
                {vehicle
                  ? ` · ${vehicle.make} ${vehicle.model}, ${vehicle.licensePlate}`
                  : ''}
              </span>
            }
            right={
              (isPending || isRejected) && !rights.decide ? (
                <span className="text-xs text-muted-foreground">
                  Needs the right to approve drivers
                </span>
              ) : isPending ? (
                <div className="flex flex-wrap items-center gap-2 max-sm:-ml-14">
                  <button
                    type="button"
                    className="btn-green"
                    disabled={approve.isPending || !canApproveNow(conditions)}
                    onClick={async () => {
                      if (
                        await dialog.confirm(
                          'Approve this driver? They will be able to log in and accept rides.',
                        )
                      )
                        approve.mutate();
                    }}
                  >
                    {approve.isPending ? 'Approving…' : 'Approve'}
                  </button>
                  <button
                    type="button"
                    className={RED_OUTLINE_BUTTON}
                    disabled={approve.isPending}
                    onClick={() => setIsRejecting(true)}
                  >
                    Reject
                  </button>
                  {rights.scheduleBatch ? (
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() =>
                        navigate('/pending-drivers', {
                          state: { addToBatch: driver.id },
                        })
                      }
                    >
                      Add to Schedule Batch
                    </button>
                  ) : null}
                </div>
              ) : isRejected ? (
                <button
                  type="button"
                  className="btn-secondary max-sm:-ml-14"
                  disabled={reverse.isPending}
                  onClick={async () => {
                    if (
                      await dialog.confirm(
                        `Return ${driver.fullName} to pending review? Their fee, refund status and ledger owing will be preserved. Approval remains a separate action.`,
                      )
                    )
                      reverse.mutate();
                  }}
                >
                  {reverse.isPending ? 'Reversing…' : 'Reverse rejection'}
                </button>
              ) : undefined
            }
          />
        </div>
      </div>
      {approve.isError || reverse.isError ? (
        <InlineNotice
          tone="error"
          className="mb-4"
        >
          {approve.isError
            ? getUserFacingError(approve.error, APPROVE_FAILED)
            : getUserFacingError(reverse.error, REVERSE_FAILED)}
        </InlineNotice>
      ) : null}

      <DriverStateRow
        driver={driver}
        block={block}
      />

      <div
        className={
          isPending || isRejected
            ? '-mx-gutter grid xl:grid-cols-2 xl:divide-x xl:divide-border'
            : '-mx-gutter'
        }
      >
        {isPending || isRejected ? (
          <section className="min-w-0 px-gutter py-4">
            {isPending ? (
              <ApprovalConditions conditions={conditions} />
            ) : (
              <RegistrationRejection driver={driver} />
            )}
          </section>
        ) : null}
        <section
          aria-label="Open problems"
          className={`min-w-0 px-gutter py-4 ${isPending || isRejected ? 'border-t border-border xl:border-t-0' : ''}`}
        >
          <OpenProblems
            problems={problems}
            activeTab={activeTab}
            checking={
              policy.isPending ||
              settings.isPending ||
              // Both are switched off for some admins and then stay pending.
              requests.isLoading ||
              compliance.isLoading
            }
            onOpenTab={openTab}
          />
        </section>
      </div>

      <div className="-mx-gutter space-y-4 border-t border-border px-gutter pt-5">
        <div
          ref={navRef}
          className={PAGE_TAB_WRAPPER}
        >
          <ScrollableTabNav
            className={PAGE_TAB_NAV}
            ariaLabel="Driver sections"
            items={DRIVER_TABS.map((tab) => ({
              ...tab,
              count: problemCount(problems, tab.value),
            }))}
            activeValue={activeTab}
            onChange={setTab}
          />
        </div>
        <div
          ref={panelRef}
          role="tabpanel"
          tabIndex={-1}
          aria-label={DRIVER_TABS.find((tab) => tab.value === activeTab)?.label}
          className="space-y-4 outline-none"
        >
          {activeTab === 'info' ? (
            <DriverInfoTab
              driver={driver}
              rights={rights}
              onDone={setToast}
            />
          ) : null}
          {activeTab === 'stats' ? (
            <DriverStatsTab
              driver={driver}
              rights={rights}
            />
          ) : null}
          {activeTab === 'devices' ? (
            <DriverDevicesTab
              driver={driver}
              rights={rights}
              onDone={setToast}
            />
          ) : null}
          {activeTab === 'vehicles' ? (
            <DriverVehiclesTab
              driver={driver}
              rights={rights}
              vehicleRequest={vehicleRequest}
              onRetryRequests={
                requestsFailed ? () => void requests.refetch() : undefined
              }
              onDone={setToast}
            />
          ) : null}
          {activeTab === 'money' ? (
            <DriverMoneyTab
              driver={driver}
              rights={rights}
              onOpenTab={openTab}
            />
          ) : null}
          {activeTab === 'access' ? (
            <DriverAccessTab
              driver={driver}
              rights={rights}
              rideBlock={block}
              onRetryCompliance={
                complianceFailed ? () => void compliance.refetch() : undefined
              }
              onDone={setToast}
            />
          ) : null}
        </div>
      </div>

      {isRejecting ? (
        <RejectDriverPanel
          driver={driver}
          onClose={() => setIsRejecting(false)}
          onRejected={(message) => {
            setIsRejecting(false);
            setToast(message);
          }}
        />
      ) : null}
      {toast ? (
        <ActionSnackbar
          tone="success"
          title="Done"
          description={toast}
          onDismiss={() => setToast(null)}
        />
      ) : null}
    </>
  );
}

export default function DriverDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const query = useQuery({
    queryKey: ['driver', id],
    queryFn: () => getDriver(id),
    enabled: Boolean(id),
    // The phone, the fee and the documents change without a live event, and they decide what we can do here.
    refetchOnMount: 'always',
    refetchInterval: ({ state }) =>
      state.data?.approvalStatus === 'pending_approval'
        ? adminPollingTiers.standard
        : false,
  });
  const isMissing =
    axios.isAxiosError(query.error) && query.error.response?.status === 404;

  return (
    <div className="mx-auto">
      <DriverPager driverId={id} />
      {query.data && query.isError ? (
        <InlineNotice
          tone="warning"
          className="mb-4"
          action={{ label: 'Try again', onClick: () => void query.refetch() }}
        >
          We could not refresh this driver. The page can show an older state.
        </InlineNotice>
      ) : null}
      {query.data ? (
        <DriverDetail
          key={query.data.id}
          driver={query.data}
        />
      ) : isMissing || !id ? (
        <div className="space-y-2 text-center">
          <DataState
            kind="empty"
            title="Driver not found"
          />
          <Link
            to="/drivers"
            className="btn-secondary"
          >
            Back to drivers
          </Link>
        </div>
      ) : query.isError ? (
        <DataState
          kind="error"
          message="We could not load this driver."
          onRetry={() => void query.refetch()}
        />
      ) : (
        <DataState
          kind="loading"
          label="Loading driver…"
        />
      )}
    </div>
  );
}

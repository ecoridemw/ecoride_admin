import { useState, type ReactNode } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  activateDriver,
  getUserFacingError,
  sendDriverOffline,
} from '../../../api';
import {
  InlineNotice,
  PageHeader,
  RestrictDriverAccessDialog,
  StatusPill,
} from '../../../components';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../../components/data-page-primitives';
import { DeactivateDriverDialog } from '../../../components/deactivate-driver-dialog';
import { ResponsiveDataSurface } from '../../../components/responsive-data-surface';
import { RevokeAndBlockDriverDialog } from '../../../components/revoke-and-block-driver-dialog';
import { SuspendDriverDialog } from '../../../components/suspend-driver-dialog';
import { useAdminDialog } from '../../../context/admin-dialog-context';
import type { Driver } from '../../../types';
import { adminQueryKeys } from '../../../utils/admin-query';
import { formatDate } from '../../../utils/formatters';
import {
  deactivateBlock,
  inFuture,
  type DriverRights,
} from './driver-detail-model';
import {
  useDriverAppVersionPolicy,
  useDriverCurrentRides,
} from './driver-detail-queries';
import { RED_OUTLINE_BUTTON, TABLE_CELL } from './driver-detail-ui';

type AccessControl = {
  name: string;
  pill: ReactNode;
  note?: ReactNode;
  effect: string;
  action: string;
  onAction: () => void;
  danger?: boolean;
  disabled?: boolean;
  /** Why the button is closed, in place of a button that does not react. */
  blocked?: string | null;
};

const period = (from?: string | null, until?: string | null) =>
  `${from ? `Since ${formatDate(from)}, ` : ''}${until ? `until ${formatDate(until)}` : 'until we lift it'}`.replace(
    /^./,
    (letter) => letter.toUpperCase(),
  );

function Note({
  when,
  by,
  reason,
}: {
  when?: string;
  by?: string | null;
  reason?: string | null;
}) {
  return (
    <span className="mt-1 block [overflow-wrap:anywhere]">
      {when ? (
        <span className="block">
          {when}
          {by ? `, by ${by}` : ''}
        </span>
      ) : null}
      <span className="block">Reason: {reason || 'not saved'}</span>
    </span>
  );
}

export function DriverAccessTab({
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
  const [open, setOpen] = useState<
    'suspend' | 'restrict' | 'block' | 'deactivate' | null
  >(null);
  const policy = useDriverAppVersionPolicy();
  const rides = useDriverCurrentRides(driver.id);
  const rideBlock = deactivateBlock({
    rides: rides.data?.rides,
    isError: rides.isError,
  });
  const suspended = inFuture(driver.suspendedUntil);
  const restriction = driver.accessRestriction;
  const block = driver.signInBlock;
  const close = () => setOpen(null);

  const refresh = () => {
    for (const queryKey of [
      ['driver', driver.id],
      adminQueryKeys.drivers.all,
      adminQueryKeys.stats.all,
    ])
      void queryClient.invalidateQueries({ queryKey });
  };
  const sendOffline = useMutation({
    mutationFn: () => sendDriverOffline(driver.id),
    onSuccess: () => {
      refresh();
      onDone('Driver sent Offline.');
    },
  });
  const activate = useMutation({
    mutationFn: () => activateDriver(driver.id),
    onSuccess: () => {
      refresh();
      onDone('Account activated. The driver must sign in again.');
    },
  });

  const controls: AccessControl[] = [
    {
      name: 'Online state',
      pill: <StatusPill status={driver.status} />,
      effect: 'Takes the driver offline now. The account stays active.',
      action: sendOffline.isPending ? 'Sending Offline…' : 'Send Offline',
      disabled: sendOffline.isPending || driver.status === 'offline',
      onAction: async () => {
        if (
          await dialog.confirm(
            'Send this driver offline? Their account remains active and the selected presence policy controls when they can return online.',
          )
        )
          sendOffline.mutate();
      },
    },
    {
      name: 'Suspension',
      pill: suspended ? (
        <StatusPill tone="danger">Suspended</StatusPill>
      ) : (
        <StatusPill tone="success">Not suspended</StatusPill>
      ),
      note: suspended ? (
        <Note
          when={period(driver.suspendedAt, driver.suspendedUntil)}
          reason={driver.suspensionReason}
        />
      ) : null,
      effect: 'Stops new rides for a set number of days, then ends by itself.',
      action: 'Temporarily Suspend',
      disabled: suspended,
      onAction: () => setOpen('suspend'),
    },
    {
      name: 'Access restriction',
      pill: driver.isAccessRestricted ? (
        <StatusPill tone="danger">Restricted</StatusPill>
      ) : (
        <StatusPill tone="success">Unrestricted</StatusPill>
      ),
      note: driver.isAccessRestricted ? (
        <>
          <Note
            when={period(
              restriction?.restrictedAt,
              restriction?.restrictedUntil,
            )}
            by={restriction?.restrictedByEmail}
            reason={driver.restrictionReason}
          />
          {restriction?.restrictedCapabilities?.length ? (
            <span className="block">
              Blocked:{' '}
              {restriction.restrictedCapabilities
                .map((capability) => capability.replace(/_/g, ' '))
                .join(', ')}
            </span>
          ) : null}
        </>
      ) : null,
      effect: 'Blocks going online, accepting rides or payouts, as we choose.',
      action: driver.isAccessRestricted
        ? 'Lift Access Restriction'
        : 'Restrict Access',
      onAction: () => setOpen('restrict'),
    },
    {
      name: 'Sign-in',
      pill: block ? (
        <StatusPill tone="danger">Blocked</StatusPill>
      ) : (
        <StatusPill tone="success">Allowed</StatusPill>
      ),
      note: block ? (
        <Note
          when={period(block.blockedAt, block.blockedUntil)}
          reason={block.reason}
        />
      ) : null,
      effect: 'Signs the driver out and refuses a new sign-in.',
      action: block ? 'Lift Sign-in Block' : 'Revoke & Block',
      danger: !block,
      onAction: () => setOpen('block'),
    },
    {
      name: 'Account',
      pill: driver.isActive ? (
        <StatusPill tone="success">Active</StatusPill>
      ) : (
        <StatusPill tone="danger">Deactivated</StatusPill>
      ),
      note:
        !driver.isActive ||
        (driver.approvalStatus === 'approved' &&
          driver.isEligible === false) ? (
          <Note
            when={driver.isActive ? 'Not eligible for rides' : undefined}
            reason={driver.ineligibilityReason}
          />
        ) : null,
      effect: driver.isActive
        ? 'Signs the driver out of all our apps, including the Rider app, until we activate the account again.'
        : 'Lets the driver sign in again. Our server refuses it if the licence or a vehicle document has expired.',
      action: driver.isActive
        ? 'Deactivate'
        : activate.isPending
          ? 'Activating…'
          : 'Activate',
      danger: driver.isActive,
      disabled: activate.isPending,
      blocked: driver.isActive ? rideBlock : null,
      onAction: async () => {
        if (driver.isActive) {
          setOpen('deactivate');
          return;
        }
        if (
          await dialog.confirm(
            `Activate the account of ${driver.fullName}? The driver must sign in again.`,
          )
        )
          activate.mutate();
      },
    },
  ];

  const actionFor = (control: AccessControl) =>
    rights.control ? (
      <div className="space-y-1">
        <button
          type="button"
          className={control.danger ? RED_OUTLINE_BUTTON : 'btn-secondary'}
          disabled={control.disabled || Boolean(control.blocked)}
          onClick={control.onAction}
        >
          {control.action}
        </button>
        {control.blocked ? (
          <p
            role="status"
            className="whitespace-normal text-xs text-muted-foreground"
          >
            {control.blocked}
          </p>
        ) : null}
        {control.blocked && rides.isError ? (
          <button
            type="button"
            className="btn-secondary"
            onClick={() => void rides.refetch()}
          >
            Retry
          </button>
        ) : null}
      </div>
    ) : (
      <span className="text-muted-foreground">Super admin only</span>
    );

  return (
    <>
      <PageHeader
        title="Access"
        subtitle="What limits the driver now, why, since when, and until when."
      />
      {sendOffline.isError ? (
        <InlineNotice tone="error">
          Could not send the driver offline. Check whether they have an active
          ride and try again.
        </InlineNotice>
      ) : null}
      {activate.isError ? (
        <InlineNotice tone="error">
          {getUserFacingError(
            activate.error,
            'The account could not be activated. Check the licence and the vehicle documents, then try again.',
          )}
        </InlineNotice>
      ) : null}
      <ResponsiveDataSurface
        mobile={controls.map((control) => (
          <div
            key={control.name}
            className="admin-mobile-data-card"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="admin-text-body font-medium">{control.name}</p>
              {control.pill}
            </div>
            {control.note ? (
              <div className="text-xs text-foreground">{control.note}</div>
            ) : null}
            <p className="admin-mobile-stat-label mt-1">{control.effect}</p>
            <div className="mt-2 text-xs">{actionFor(control)}</div>
          </div>
        ))}
        desktop={
          <TableSurface>
            <StandardTable
              className="w-full table-fixed text-xs"
              sortMode="none"
              resizable={false}
            >
              <StandardTableHead>
                <tr>
                  {(
                    [
                      ['Control', 'w-[16%] text-left'],
                      ['State now', 'w-[32%] text-left'],
                      ['What it does', 'text-left'],
                      ['Action', 'w-[210px] text-right'],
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
                {controls.map((control) => (
                  <tr key={control.name}>
                    <td className={`${TABLE_CELL} font-medium`}>
                      {control.name}
                    </td>
                    <td className={`${TABLE_CELL} break-words`}>
                      {control.pill}
                      {control.note}
                    </td>
                    <td className={`${TABLE_CELL} text-muted-foreground`}>
                      {control.effect}
                    </td>
                    <td className={`${TABLE_CELL} text-right`}>
                      {actionFor(control)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
      {open === 'suspend' ? (
        <SuspendDriverDialog
          driverId={driver.id}
          driverName={driver.fullName}
          onClose={close}
        />
      ) : null}
      {open === 'restrict' ? (
        <RestrictDriverAccessDialog
          driverId={driver.id}
          driverName={driver.fullName}
          phoneNumber={driver.phone}
          platform={driver.platform}
          currentAppVersion={driver.appVersion}
          requiredAppVersion={policy.data?.currentVersion.trim() || undefined}
          isCurrentlyRestricted={driver.isAccessRestricted}
          existingReason={driver.restrictionReason}
          onClose={close}
          onSuccess={onDone}
        />
      ) : null}
      {open === 'block' ? (
        <RevokeAndBlockDriverDialog
          driverId={driver.id}
          driverName={driver.fullName}
          activeBlock={block}
          onClose={close}
          onSuccess={onDone}
        />
      ) : null}
      {open === 'deactivate' ? (
        <DeactivateDriverDialog
          driverId={driver.id}
          driverName={driver.fullName}
          blockedReason={rideBlock}
          onClose={close}
          onSuccess={onDone}
        />
      ) : null}
    </>
  );
}

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createCorporateGuest,
  createCorporateIncident,
  getCorporateDutyOfCare,
  getCorporateGuests,
  getCorporateManifests,
  saveCorporateManifest,
  getUserFacingError,
} from '../../api';
import {
  CorporateHelpButton,
  CorporateHelpPortal,
  DataCard,
  DataState,
  DateInputField,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  NumberInputField,
  PageHeader,
  ScrollableTabNav,
  StatusPill,
  TextInputField,
  type CorporateHelpTopic,
} from '../../components';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
} from '../../components/shared-classes-2';
import { formatDate, formatMK } from '../../utils/formatters';
import { adminPollingTiers } from '../../utils/admin-query';
import { getActionError } from '../../utils/answer-limit';

type Tab = 'guests' | 'shifts' | 'safety';
const tomorrow = () =>
  new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 16);

export default function CorporateAdminWorkforcePage() {
  const client = useQueryClient();
  const [tab, setTab] = useState<Tab>('guests');
  const [helpTopic, setHelpTopic] = useState<CorporateHelpTopic | null>(null);

  const [guest, setGuest] = useState({
    guestName: '',
    guestPhone: '',
    hostContact: '',
    pickupAddress: '',
    destinationAddress: '',
    pickupInstructions: '',
    spendCap: 50000,
    expiresAt: tomorrow(),
  });

  const [manifest, setManifest] = useState({
    name: '',
    serviceDate: tomorrow(),
    pickupWindowMinutes: 15,
    cancellationCutoffMinutes: 60,
    stopEmployeeId: '',
    stopEmployeeName: '',
    stopPickup: '',
  });

  const guests = useQuery({
    queryKey: ['corporate', 'guests'],
    queryFn: getCorporateGuests,
    staleTime: adminPollingTiers.standard,
  });

  const manifests = useQuery({
    queryKey: ['corporate', 'manifests'],
    queryFn: getCorporateManifests,
    staleTime: adminPollingTiers.standard,
    refetchInterval: 20_000,
  });

  const duty = useQuery({
    queryKey: ['corporate', 'duty-of-care'],
    queryFn: getCorporateDutyOfCare,
    refetchInterval: 20_000,
  });

  const guestMutation = useMutation({
    mutationFn: () =>
      createCorporateGuest({
        ...guest,
        expiresAt: new Date(guest.expiresAt).toISOString(),
      }),
    onSuccess: () => {
      void client.invalidateQueries({
        queryKey: ['corporate', 'guests'],
      });
      setGuest((x) => ({
        ...x,
        guestName: '',
        guestPhone: '',
      }));
    },
  });

  const manifestMutation = useMutation({
    mutationFn: () =>
      saveCorporateManifest({
        name: manifest.name,
        serviceDate: new Date(manifest.serviceDate).toISOString(),
        pickupWindowMinutes: manifest.pickupWindowMinutes,
        cancellationCutoffMinutes: manifest.cancellationCutoffMinutes,
        status: 'published',
        stops: [
          {
            corporateUserId: manifest.stopEmployeeId,
            employeeName: manifest.stopEmployeeName,
            pickupAddress: manifest.stopPickup,
            attendance: 'pending',
          },
        ],
      }),
    onSettled: () =>
      void client.invalidateQueries({
        queryKey: ['corporate', 'manifests'],
      }),
  });

  const incidentMutation = useMutation({
    mutationFn: ({ rideId }: { rideId: string }) =>
      createCorporateIncident({
        rideId,
        incidentType: 'dispatcher_escalation',
        summary: 'Company dispatcher requested a duty-of-care follow-up.',
      }),
    onSettled: () =>
      void client.invalidateQueries({
        queryKey: ['corporate', 'duty-of-care'],
      }),
  });

  const active = duty.data?.activeRides ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title="Workforce travel & safety"
        subtitle="Guest access vouchers, repeating shift transport, live trip oversight, and audited safety escalation."
        right={
          <CorporateHelpButton
            onClick={() =>
              setHelpTopic(
                tab === 'guests'
                  ? 'guest_trips'
                  : tab === 'shifts'
                    ? 'shift_manifests'
                    : 'duty_of_care',
              )
            }
            label="Workforce Guidance"
          />
        }
      />

      <MetricsGrid>
        <MetricCard
          label="Active guest links"
          value={(guests.data ?? [])
            .filter(
              (x) =>
                x.status === 'invited' && new Date(x.expiresAt) > new Date(),
            )
            .length.toLocaleString()}
          note={<span className="max-sm:hidden">time-limited access</span>}
        />
        <MetricCard
          label="Upcoming manifests"
          value={(manifests.data ?? [])
            .filter((x) => new Date(x.serviceDate) >= new Date())
            .length.toLocaleString()}
          note={
            <span className="max-sm:hidden">scheduled staff transport</span>
          }
        />
        <MetricCard
          label="Active company rides"
          value={active.length.toLocaleString()}
          note={
            <span className="max-sm:hidden">
              {active.filter((x) => x.overdue).length} need attention
            </span>
          }
        />
        <MetricCard
          label="Open incidents"
          value={(duty.data?.incidents ?? [])
            .filter((x) => x.status !== 'resolved')
            .length.toLocaleString()}
          note={<span className="max-sm:hidden">with audit history</span>}
        />
      </MetricsGrid>

      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav<Tab>
          className={PAGE_TAB_NAV}
          items={[
            { value: 'guests', label: 'Guest Vouchers' },
            { value: 'shifts', label: 'Shift Manifests' },
            { value: 'safety', label: 'Duty of Care' },
          ]}
          activeValue={tab}
          onChange={setTab}
          ariaLabel="Workforce travel sections"
        />
      </div>

      {tab === 'guests' ? (
        <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
          <DataCard>
            <div className="flex items-center justify-between gap-2 max-sm:flex-wrap max-sm:[&>h2]:w-full">
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Book for a visitor
              </h2>
              <CorporateHelpButton
                onClick={() => setHelpTopic('guest_trips')}
                label="Help"
              />
            </div>
            <p className="mt-0 text-xs text-foreground">
              The guest receives a time-limited SMS link. No permanent rider
              account is required.
            </p>
            <form
              className="mt-4 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                guestMutation.mutate();
              }}
            >
              {(
                [
                  ['guestName', 'Guest name'],
                  ['guestPhone', 'Guest phone'],
                  ['hostContact', 'Host contact'],
                  ['pickupAddress', 'Pickup address'],
                  ['destinationAddress', 'Destination address'],
                  ['pickupInstructions', 'Gate / reception instructions'],
                ] as const
              ).map(([key, label]) => (
                <TextInputField
                  key={key}
                  label={label}
                  type={key === 'guestPhone' ? 'tel' : 'text'}
                  required={key !== 'pickupInstructions'}
                  value={String(guest[key as keyof typeof guest])}
                  onChange={(value) =>
                    setGuest((current) => ({
                      ...current,
                      [key]: value,
                    }))
                  }
                />
              ))}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <NumberInputField
                  label="Spend cap (MWK)"
                  min={1}
                  value={guest.spendCap}
                  onChange={(value) =>
                    setGuest((current) => ({
                      ...current,
                      spendCap: value ?? 0,
                    }))
                  }
                />
                <DateInputField
                  label="Link expires"
                  type="datetime-local"
                  value={guest.expiresAt}
                  onChange={(value) =>
                    setGuest((x) => ({
                      ...x,
                      expiresAt: value,
                    }))
                  }
                />
              </div>
              <button
                className="btn-primary mt-1"
                disabled={guestMutation.isPending}
              >
                {guestMutation.isPending
                  ? 'Sending…'
                  : 'Create & send SMS voucher'}
              </button>
              {guestMutation.error ? (
                <InlineNotice tone="error">
                  {getUserFacingError(
                    guestMutation.error,
                    'The voucher could not be created. Try again.',
                  )}
                </InlineNotice>
              ) : null}
            </form>
          </DataCard>

          <DataCard>
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Visitor trips &amp; vouchers
            </h2>
            <div className="mt-3 divide-y divide-border">
              {(guests.data ?? []).map((x) => (
                <div
                  key={x.id}
                  className="grid gap-2 py-3 text-xs md:grid-cols-[minmax(0,1fr)_150px_130px]"
                >
                  <div className="min-w-0 break-words">
                    <p className="font-medium">
                      {x.guestName} · {x.guestPhone}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {x.pickupAddress} → {x.destinationAddress}
                    </p>
                  </div>
                  <div>
                    <p className="font-medium">{formatMK(x.spendCap)}</p>
                    <p className="text-xs text-muted-foreground">
                      until{' '}
                      <span className="font-mono">
                        {formatDate(x.expiresAt)}
                      </span>
                    </p>
                  </div>
                  <StatusPill status={x.status} />
                </div>
              ))}
            </div>
          </DataCard>
        </div>
      ) : null}

      {tab === 'shifts' ? (
        <div className="grid gap-4 xl:grid-cols-[380px_minmax(0,1fr)]">
          <DataCard>
            <div className="flex items-center justify-between gap-2 max-sm:flex-wrap max-sm:[&>h2]:w-full">
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Publish shift manifest
              </h2>
              <CorporateHelpButton
                onClick={() => setHelpTopic('shift_manifests')}
                label="Help"
              />
            </div>
            <form
              className="mt-4 grid gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                manifestMutation.mutate();
              }}
            >
              {(
                [
                  ['name', 'Shift / route name'],
                  ['stopEmployeeId', 'Employee record ID'],
                  ['stopEmployeeName', 'Employee name'],
                  ['stopPickup', 'Pickup address'],
                ] as const
              ).map(([key, label]) => (
                <TextInputField
                  key={key}
                  label={label}
                  required
                  value={String(manifest[key as keyof typeof manifest])}
                  onChange={(value) =>
                    setManifest((current) => ({
                      ...current,
                      [key]: value,
                    }))
                  }
                />
              ))}
              <DateInputField
                label="Service time"
                type="datetime-local"
                value={manifest.serviceDate}
                onChange={(value) =>
                  setManifest((x) => ({
                    ...x,
                    serviceDate: value,
                  }))
                }
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <NumberInputField
                  label="Pickup window (mins)"
                  value={manifest.pickupWindowMinutes}
                  onChange={(value) =>
                    setManifest((current) => ({
                      ...current,
                      pickupWindowMinutes: value ?? 0,
                    }))
                  }
                />
                <NumberInputField
                  label="Cancel cutoff (mins)"
                  value={manifest.cancellationCutoffMinutes}
                  onChange={(value) =>
                    setManifest((current) => ({
                      ...current,
                      cancellationCutoffMinutes: value ?? 0,
                    }))
                  }
                />
              </div>
              <button
                className="btn-primary mt-1"
                disabled={manifestMutation.isPending}
              >
                {manifestMutation.isPending
                  ? 'Publishing...'
                  : 'Publish shift manifest'}
              </button>
              {manifestMutation.isError ? (
                <InlineNotice
                  tone="error"
                  className="mt-1"
                >
                  {getActionError(
                    manifestMutation.error,
                    'The shift manifest could not be published. Try again.',
                  )}
                </InlineNotice>
              ) : null}
            </form>
          </DataCard>

          <DataCard>
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Shift schedules &amp; routes
            </h2>
            <div className="mt-3 divide-y divide-border">
              {(manifests.data ?? []).map((x) => (
                <div
                  key={x.id}
                  className="flex items-center justify-between gap-2 py-3"
                >
                  <div className="min-w-0 break-words">
                    <p className="text-xs font-medium">{x.name}</p>
                    <p className="text-xs text-muted-foreground">
                      <span className="font-mono">
                        {formatDate(x.serviceDate)}
                      </span>{' '}
                      · {x.stops.length} stops · progress stop{' '}
                      {x.currentStopIndex + 1}
                    </p>
                  </div>
                  <StatusPill status={x.status} />
                </div>
              ))}
            </div>
          </DataCard>
        </div>
      ) : null}

      {tab === 'safety' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <DataCard>
            <div className="flex items-center justify-between gap-2 max-sm:flex-wrap">
              <div className="max-sm:w-full">
                <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                  Live company rides
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Real-time locations visible to authorized company safety
                  dispatchers.
                </p>
              </div>
              <CorporateHelpButton
                onClick={() => setHelpTopic('duty_of_care')}
                label="Safety Help"
              />
            </div>

            {incidentMutation.isError ? (
              <InlineNotice
                tone="error"
                className="mt-2"
              >
                {getActionError(
                  incidentMutation.error,
                  'The incident could not be opened. Try again.',
                )}
              </InlineNotice>
            ) : null}
            <div className="mt-3 divide-y divide-border">
              {active.map((x) => (
                <div
                  key={x.id}
                  className="flex items-center justify-between gap-2 py-3"
                >
                  <div className="min-w-0 break-words">
                    <p className="text-xs font-medium">
                      {x.employee} · {x.driver ?? 'Matching driver'}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {x.status}
                      {x.latitude != null
                        ? ` · GPS: ${x.latitude.toFixed(4)}, ${x.longitude?.toFixed(4)}`
                        : ''}
                    </p>
                  </div>
                  <button
                    className={
                      x.overdue
                        ? 'btn-primary py-1 px-3 text-xs'
                        : 'btn-secondary py-1 px-3 text-xs'
                    }
                    disabled={incidentMutation.isPending}
                    onClick={() =>
                      incidentMutation.mutate({
                        rideId: x.id,
                      })
                    }
                  >
                    {x.overdue ? 'Escalate overdue' : 'Open incident'}
                  </button>
                </div>
              ))}
              {active.length === 0 && (
                <DataState
                  kind="empty"
                  title="No active company rides at this time."
                />
              )}
            </div>
          </DataCard>

          <DataCard>
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Incident workflow &amp; audit history
            </h2>
            <div className="mt-3 divide-y divide-border">
              {(duty.data?.incidents ?? []).map((x) => (
                <div
                  key={x.id}
                  className="py-3"
                >
                  <div className="flex justify-between gap-2">
                    <p className="text-xs font-medium">
                      {x.incidentType.replace(/_/g, ' ')}
                    </p>
                    <StatusPill status={x.status} />
                  </div>
                  <p className="mt-0 text-xs text-foreground">{x.summary}</p>
                </div>
              ))}
            </div>
          </DataCard>
        </div>
      ) : null}

      <CorporateHelpPortal
        topic={helpTopic}
        isOpen={Boolean(helpTopic)}
        onClose={() => setHelpTopic(null)}
      />
    </div>
  );
}

import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { normalizeServiceStatusOverview } from '../../api';
import type {
  ServiceStatusComponent,
  ServiceStatusIncident,
} from '../../types';
import {
  buildServiceStatusComponents,
  buildServiceStatusReport,
  buildServiceStatusUpdate,
  canEditServiceStatusComponents,
  emptyServiceStatusReportForm,
  formatServiceStatusRange,
  reportConfirmation,
  runServiceStatusConfirmed,
  serviceStatusErrorMessage,
  suggestedServiceStatusState,
  toServiceStatusComponentDrafts,
  updateConfirmation,
  updateSuccessNotice,
} from './service-status';

const components: ServiceStatusComponent[] = [
  {
    key: 'ride-booking',
    name: 'Ride booking',
    description: '',
    sortOrder: 1,
    isPublic: true,
    status: 'degraded',
  },
  {
    key: 'payments',
    name: 'Payments',
    description: 'Mobile money and card',
    sortOrder: 3,
    isPublic: true,
    status: 'operational',
  },
];

const incident: Pick<ServiceStatusIncident, 'kind' | 'title'> = {
  kind: 'incident',
  title: 'Slow route and fare estimates',
};

function axiosError(status: number, data: unknown): AxiosError {
  return new AxiosError('Request failed', 'ERR_BAD_RESPONSE', undefined, null, {
    status,
    statusText: '',
    data,
    headers: {},
    config: { headers: new AxiosHeaders() },
  });
}

describe('report form', () => {
  it('keeps each validation message beside its field', () => {
    const result = buildServiceStatusReport({
      ...emptyServiceStatusReportForm('maintenance'),
      title: '  ',
    });

    expect(result).toEqual({
      ok: false,
      errors: {
        title: 'Enter a public title.',
        services: 'Select at least one affected service.',
        message: 'Write the first public update.',
        schedule: 'Enter when the maintenance starts and ends.',
      },
    });
  });

  it('rejects maintenance that ends before it starts', () => {
    const result = buildServiceStatusReport({
      ...emptyServiceStatusReportForm('maintenance'),
      title: 'Payment provider upgrade',
      componentKeys: ['payments'],
      message: 'Card payments pause for an hour.',
      scheduledStart: '2026-12-23T02:00',
      scheduledEnd: '2026-12-23T01:00',
    });

    expect(result).toEqual({
      ok: false,
      errors: { schedule: 'The end must be after the start.' },
    });
  });

  it('builds a maintenance request with the maintenance impact and ISO times', () => {
    const result = buildServiceStatusReport({
      ...emptyServiceStatusReportForm('maintenance'),
      title: ' Payment provider upgrade ',
      impact: 'major_outage',
      componentKeys: ['payments'],
      message: 'Card payments pause for an hour.',
      scheduledStart: '2026-12-23T01:00',
      scheduledEnd: '2026-12-23T02:00',
    });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.request).toMatchObject({
      title: 'Payment provider upgrade',
      kind: 'maintenance',
      impact: 'maintenance',
      componentKeys: ['payments'],
    });
    expect(result.request.scheduledStart).toBe(
      new Date('2026-12-23T01:00').toISOString(),
    );
  });

  it('builds an incident request without maintenance times', () => {
    const result = buildServiceStatusReport({
      ...emptyServiceStatusReportForm('incident'),
      title: 'Delayed mobile money confirmations',
      impact: 'partial_outage',
      componentKeys: ['payments'],
      message: 'Some confirmations take up to 10 minutes.',
      scheduledStart: '2026-12-23T01:00',
    });

    expect(result).toEqual({
      ok: true,
      request: {
        title: 'Delayed mobile money confirmations',
        kind: 'incident',
        impact: 'partial_outage',
        componentKeys: ['payments'],
        message: 'Some confirmations take up to 10 minutes.',
      },
    });
  });
});

describe('update form', () => {
  it('requires a message for an ordinary update', () => {
    expect(buildServiceStatusUpdate('incident', 'monitoring', ' ')).toEqual({
      ok: false,
      error: 'Write the public update.',
    });
  });

  it('rejects a state that does not belong to the kind', () => {
    expect(buildServiceStatusUpdate('maintenance', 'resolved', 'Done')).toEqual(
      {
        ok: false,
        error: 'Choose a state for this item.',
      },
    );
  });

  it('resolves and completes with a default public message when none is written', () => {
    expect(buildServiceStatusUpdate('incident', 'resolved', '')).toEqual({
      ok: true,
      request: {
        state: 'resolved',
        message: 'This incident has been resolved.',
      },
    });
    expect(buildServiceStatusUpdate('maintenance', 'completed', '')).toEqual({
      ok: true,
      request: {
        state: 'completed',
        message: 'The scheduled maintenance is complete.',
      },
    });
  });

  it('suggests the next open state, never the closing one', () => {
    expect(
      suggestedServiceStatusState({ kind: 'incident', state: 'investigating' }),
    ).toBe('identified');
    expect(
      suggestedServiceStatusState({ kind: 'incident', state: 'monitoring' }),
    ).toBe('monitoring');
    expect(
      suggestedServiceStatusState({ kind: 'maintenance', state: 'scheduled' }),
    ).toBe('in_progress');
  });
});

describe('confirmation', () => {
  it('does not publish when the admin cancels', async () => {
    const confirm = vi.fn().mockResolvedValue(false);
    const action = vi.fn().mockResolvedValue(undefined);

    const ran = await runServiceStatusConfirmed(
      confirm,
      updateConfirmation(incident, { state: 'monitoring', message: 'Better.' }),
      action,
    );

    expect(ran).toBe(false);
    expect(action).not.toHaveBeenCalled();
    expect(confirm).toHaveBeenCalledWith(
      'This Monitoring update appears on ecoridemw.com/status under "Slow route and fare estimates": "Better."',
      { title: 'Publish Update?', confirmLabel: 'Publish Update' },
    );
  });

  it('publishes only after an explicit confirm, and passes failures on', async () => {
    const confirm = vi.fn().mockResolvedValue(true);
    const action = vi.fn().mockResolvedValue(undefined);
    const confirmation = updateConfirmation(incident, {
      state: 'resolved',
      message: 'Fixed.',
    });

    await expect(
      runServiceStatusConfirmed(confirm, confirmation, action),
    ).resolves.toBe(true);
    expect(action).toHaveBeenCalledTimes(1);

    const failing = vi.fn().mockRejectedValue(axiosError(500, ''));
    await expect(
      runServiceStatusConfirmed(confirm, confirmation, failing),
    ).rejects.toBeInstanceOf(AxiosError);
  });

  it('names the resolve and complete actions', () => {
    expect(
      updateConfirmation(incident, { state: 'resolved', message: 'Fixed.' }),
    ).toMatchObject({
      title: 'Resolve Incident?',
      confirmLabel: 'Resolve Incident',
    });
    expect(
      updateConfirmation(
        { kind: 'maintenance', title: 'Upgrade' },
        { state: 'completed', message: 'Done.' },
      ),
    ).toMatchObject({
      title: 'Complete Maintenance?',
      confirmLabel: 'Complete Maintenance',
    });
    expect(updateSuccessNotice('incident', 'resolved')).toBe(
      'Incident resolved on ecoridemw.com/status.',
    );
  });

  it('names the impact and services before publishing an incident', () => {
    expect(
      reportConfirmation(
        {
          title: 'Slow estimates',
          kind: 'incident',
          impact: 'degraded',
          componentKeys: ['payments', 'ride-booking'],
          message: 'Slow.',
        },
        components,
      ),
    ).toEqual({
      title: 'Publish Incident?',
      message:
        '"Slow estimates" appears on ecoridemw.com/status straight away as degraded performance for Ride booking, Payments.',
      confirmLabel: 'Publish Incident',
    });
  });
});

describe('error display', () => {
  const fallback = 'Could not publish the update. Try again.';

  it('shows validation detail from a 400 answer', () => {
    expect(
      serviceStatusErrorMessage(
        axiosError(400, { errors: { Message: ['Message is required.'] } }),
        fallback,
      ),
    ).toBe('Message is required.');
  });

  it('names the role boundary on a 403', () => {
    expect(serviceStatusErrorMessage(axiosError(403, ''), fallback)).toBe(
      'Your admin role cannot make this change.',
    );
  });

  it('never shows a raw exception or server page', () => {
    expect(
      serviceStatusErrorMessage(
        axiosError(500, { error: 'System.NullReferenceException at Foo()' }),
        fallback,
      ),
    ).toBe(fallback);
    expect(
      serviceStatusErrorMessage(new TypeError('x is undefined'), fallback),
    ).toBe(fallback);
  });
});

describe('super-admin gating', () => {
  it('lets only super admins edit components', () => {
    expect(canEditServiceStatusComponents({ adminRole: 'super_admin' })).toBe(
      true,
    );
    expect(canEditServiceStatusComponents({ adminRole: 'admin' })).toBe(false);
    expect(canEditServiceStatusComponents(null)).toBe(false);
  });
});

describe('components editor', () => {
  it('keeps keys and rejects blank names and fractional order', () => {
    const drafts = toServiceStatusComponentDrafts(components);
    drafts[0] = { ...drafts[0], name: ' ' };
    drafts[1] = { ...drafts[1], sortOrder: '2.5' };

    expect(buildServiceStatusComponents(drafts)).toEqual({
      ok: false,
      errors: {
        'ride-booking': 'Enter a name.',
        payments: 'Order must be a whole number.',
      },
    });
  });

  it('builds the request with trimmed values', () => {
    const drafts = toServiceStatusComponentDrafts(components);
    drafts[1] = {
      ...drafts[1],
      name: ' Payments ',
      isPublic: false,
      sortOrder: '7',
    };

    expect(buildServiceStatusComponents(drafts)).toEqual({
      ok: true,
      request: {
        components: [
          {
            key: 'ride-booking',
            name: 'Ride booking',
            description: '',
            sortOrder: 1,
            isPublic: true,
          },
          {
            key: 'payments',
            name: 'Payments',
            description: 'Mobile money and card',
            sortOrder: 7,
            isPublic: false,
          },
        ],
      },
    });
  });
});

describe('formatServiceStatusRange', () => {
  it('keeps DD-MM-YYYY and drops the repeated date on one day', () => {
    expect(
      formatServiceStatusRange('2026-12-18T14:05:00', '2026-12-18T15:20:00'),
    ).toBe('18-12-2026, 14:05:00 – 15:20:00');
    expect(
      formatServiceStatusRange('2026-12-18T23:30:00', '2026-12-19T00:30:00'),
    ).toBe('18-12-2026, 23:30:00 – 19-12-2026, 00:30:00');
  });
});

describe('normalizeServiceStatusOverview', () => {
  it('orders components and updates, and reads the public open-item pair', () => {
    const overview = normalizeServiceStatusOverview({
      components: [
        {
          key: 'payments',
          name: 'Payments',
          sortOrder: 3,
          isPublic: true,
          status: 'operational',
        },
        {
          key: 'ride-booking',
          name: 'Ride booking',
          sortOrder: 1,
          isPublic: true,
          status: 'DEGRADED',
        },
        { name: 'No key' },
      ],
      activeIncidents: [
        {
          id: 'inc-1',
          title: 'Slow estimates',
          kind: 'incident',
          impact: 'degraded',
          state: 'identified',
          affectedComponentKeys: ['ride-booking'],
          updates: [
            {
              id: 'u1',
              state: 'investigating',
              message: 'Slow.',
              createdAt: '2026-12-21T09:12:00Z',
            },
            {
              id: 'u2',
              state: 'identified',
              message: 'Found it.',
              createdAt: '2026-12-21T09:40:00Z',
            },
          ],
        },
      ],
      scheduledMaintenance: [
        { id: 'mnt-1', title: 'Upgrade', kind: 'maintenance' },
      ],
    });

    expect(overview.overall).toBe('degraded');
    expect(overview.components.map((c) => c.key)).toEqual([
      'ride-booking',
      'payments',
    ]);
    expect(overview.openIncidents.map((i) => i.id)).toEqual(['inc-1', 'mnt-1']);
    expect(overview.openIncidents[0].componentKeys).toEqual(['ride-booking']);
    expect(overview.openIncidents[0].updates.map((u) => u.id)).toEqual([
      'u2',
      'u1',
    ]);
    expect(overview.openIncidents[1]).toMatchObject({
      impact: 'maintenance',
      state: 'scheduled',
    });
    expect(overview.history).toEqual([]);
  });

  it('refuses a payload that is not an object', () => {
    expect(() => normalizeServiceStatusOverview('<html>')).toThrow(
      'Could not read the service status.',
    );
  });
});

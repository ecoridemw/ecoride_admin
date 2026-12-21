import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AdminServiceStatusOverview } from '../../types';
import { ServiceStatusPanels } from './service-status-section';
import PAGE_SOURCE from './system-configs-page.tsx?raw';

const overview: AdminServiceStatusOverview = {
  overall: 'degraded',
  components: [
    {
      key: 'ride-booking',
      name: 'Ride booking',
      description: '',
      sortOrder: 1,
      isPublic: true,
      status: 'degraded',
    },
    {
      key: 'internal-tools',
      name: 'Internal tools',
      description: '',
      sortOrder: 2,
      isPublic: false,
      status: 'operational',
    },
  ],
  openIncidents: [
    {
      id: 'inc-1',
      title: 'Slow route and fare estimates',
      kind: 'incident',
      impact: 'degraded',
      state: 'identified',
      componentKeys: ['ride-booking'],
      scheduledStart: null,
      scheduledEnd: null,
      startedAt: '2026-12-21T09:12:00Z',
      resolvedAt: null,
      createdAt: '2026-12-21T09:12:00Z',
      updates: [
        {
          id: 'u2',
          state: 'identified',
          message: 'A routing server is under heavy load.',
          createdAt: '2026-12-21T09:40:00Z',
        },
      ],
    },
    {
      id: 'mnt-1',
      title: 'Payment provider upgrade',
      kind: 'maintenance',
      impact: 'maintenance',
      state: 'scheduled',
      componentKeys: ['ride-booking'],
      scheduledStart: '2026-12-23T01:00:00Z',
      scheduledEnd: '2026-12-23T02:00:00Z',
      startedAt: null,
      resolvedAt: null,
      createdAt: '2026-12-21T10:00:00Z',
      updates: [],
    },
  ],
  history: [],
};

const render = (
  props: Partial<Parameters<typeof ServiceStatusPanels>[0]> = {},
): string =>
  renderToStaticMarkup(
    createElement(ServiceStatusPanels, {
      overview,
      canEditComponents: false,
      notice: null,
      onReport: vi.fn(),
      onUpdate: vi.fn(),
      onSaveComponents: vi.fn(),
      ...props,
    }),
  );

describe('ServiceStatusPanels', () => {
  it('shows component editing to super admins only', () => {
    const admin = render({ canEditComponents: false });
    // StandardTable keys its saved sort by the page path.
    vi.stubGlobal('window', { location: { pathname: '/system-configs' } });
    let superAdmin: string;
    try {
      superAdmin = render({ canEditComponents: true });
    } finally {
      vi.unstubAllGlobals();
    }

    expect(admin).not.toContain('Save Components');
    expect(admin).not.toContain('Name of ride-booking');
    expect(superAdmin).toContain('Save Components');
    expect(superAdmin).toContain('aria-label="Name of ride-booking"');
    expect(superAdmin).toContain('internal-tools');
  });

  it('shows public components with their derived status and the overall pill', () => {
    const markup = render();

    expect(markup).toContain('Overall: Degraded performance');
    expect(markup).toContain('status-pill-warning');
    expect(markup).toContain('href="https://ecoridemw.com/status"');
    // Hidden components stay out of the public summary.
    const summary = markup.slice(
      0,
      markup.indexOf('Open Incidents and Maintenance'),
    );
    expect(summary).not.toContain('Internal tools');
  });

  it('gives each open item its timeline and the matching close action', () => {
    const markup = render();

    expect(markup).toContain('A routing server is under heavy load.');
    expect(markup).toContain('Resolve Incident');
    expect(markup).toContain('Complete Maintenance');
    expect(markup.match(/Publish Update/g)).toHaveLength(2);
    expect(markup).toContain('aria-label="Incident state"');
    expect(markup).toContain('aria-label="Maintenance state"');
  });

  it('shows the success notice and empty states', () => {
    const markup = render({
      notice: 'Update published to ecoridemw.com/status.',
      overview: { ...overview, openIncidents: [] },
    });

    expect(markup).toContain('✓ Update published to ecoridemw.com/status.');
    expect(markup).toContain('No open incidents or maintenance');
    expect(markup).toContain('No incidents in the last 90 days');
  });
});

describe('System Configs tab', () => {
  it('adds the Service Status tab and renders the section for it', () => {
    expect(PAGE_SOURCE).toContain("| 'service_status'");
    expect(PAGE_SOURCE).toContain(
      "{ value: 'service_status', label: 'Service Status' }",
    );
    expect(PAGE_SOURCE).toContain(
      "{activeTab === 'service_status' && <ServiceStatusSection />}",
    );
  });
});

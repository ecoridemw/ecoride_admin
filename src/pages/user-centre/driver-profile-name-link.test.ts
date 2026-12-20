import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, matchPath } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import {
  DriverPanelTitle,
  DriverProfileNameLink,
} from './driver-profile-name-link';
import PAGE_SOURCE from './pending-drivers-page.tsx?raw';

const renderInRouter = (element: ReactElement): string =>
  renderToStaticMarkup(
    createElement(
      MemoryRouter,
      { initialEntries: ['/pending-approvals?tab=vehicles'] },
      element,
    ),
  );

const render = (driverId: string, fullName: string): string =>
  renderInRouter(createElement(DriverProfileNameLink, { driverId, fullName }));

const hrefOf = (markup: string): string => {
  const href = /href="([^"]*)"/.exec(markup)?.[1];
  if (!href) throw new Error('No href rendered');
  return href;
};

describe('DriverProfileNameLink', () => {
  it('renders a native anchor, so it is keyboard-focusable and activates with Enter', () => {
    const markup = render('drv-42', 'Ashley Kazembe');

    expect(markup.startsWith('<a ')).toBe(true);
    expect(markup).not.toContain('tabindex="-1"');
  });

  it('targets the driver detail route with the driver id', () => {
    const href = hrefOf(render('drv-42', 'Ashley Kazembe'));

    expect(href).toBe('/drivers/drv-42');
    // Same pattern as the `drivers/:id` route in app.tsx.
    expect(matchPath('/drivers/:id', href)?.params.id).toBe('drv-42');
  });

  it('encodes the driver id in the route', () => {
    const href = hrefOf(render('drv/42 ?x', 'Ashley Kazembe'));

    expect(href).toBe('/drivers/drv%2F42%20%3Fx');
    // One path segment, so it still matches the driver detail route.
    expect(matchPath('/drivers/:id', href)).not.toBeNull();
  });

  it('has an accessible name that names the driver and shows the name', () => {
    const markup = render('drv-42', 'Ashley Kazembe');

    expect(markup).not.toContain('aria-label');
    expect(markup).toContain(
      '>Ashley Kazembe<span class="sr-only"> (open driver profile)</span></a>',
    );
  });
});

describe('DriverPanelTitle', () => {
  const renderTitle = (
    driver: { id?: string; fullName?: string } | undefined,
    requestedDriverId = 'drv-requested',
  ): string =>
    renderInRouter(
      createElement(DriverPanelTitle, { driver, requestedDriverId }),
    );

  it('shows the loading label and no link until the driver loads', () => {
    expect(renderTitle(undefined)).toBe('Loading driver...');
    expect(renderTitle({ id: 'drv-1' })).toBe('Loading driver...');
  });

  it('links the loaded driver name to the loaded driver id', () => {
    const markup = renderTitle({ id: 'drv-1', fullName: 'Ashley Kazembe' });

    expect(hrefOf(markup)).toBe('/drivers/drv-1');
    expect(markup).toContain('>Ashley Kazembe<span class="sr-only">');
  });

  it('falls back to the requested driver id when the loaded driver has none', () => {
    const markup = renderTitle({ fullName: 'Ashley Kazembe' });

    expect(hrefOf(markup)).toBe('/drivers/drv-requested');
  });

  it('is the accessible title of the driver context panel', () => {
    const page = PAGE_SOURCE.replace(/\s+/g, ' ');

    expect(page).toContain("labelledBy={panelTitleId + '-6'}");
    expect(page).toContain(
      "title={ <span id={panelTitleId + '-6'}> <DriverPanelTitle driver={contextDriver} requestedDriverId={contextDriverId} /> </span> }",
    );
  });
});

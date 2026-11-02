import type { User } from '../types';
import { isCorporatePortal } from '../config/portal-scope';
import { getPrimaryAdminRole } from '../utils/admin-access';

export const PAGE_TOUR_ROUTE_MANIFEST = [
  { pageId: 'dashboard', canonicalPath: '/', aliases: [] },
  {
    pageId: 'account',
    canonicalPath: '/account',
    aliases: [],
  },
  {
    pageId: 'messages',
    canonicalPath: '/messages',
    aliases: [],
  },
  {
    pageId: 'grant-admin',
    canonicalPath: '/grant-admin',
    aliases: [],
  },
  {
    pageId: 'calendar',
    canonicalPath: '/calendar',
    aliases: [],
  },
  {
    pageId: 'pending-approvals',
    canonicalPath: '/pending-approvals',
    aliases: ['/vehicle-requests'],
  },
  {
    pageId: 'drivers-directory',
    canonicalPath: '/drivers',
    aliases: ['/drivers/deactivated'],
  },
  {
    pageId: 'driver-register',
    canonicalPath: '/drivers/new',
    aliases: [],
  },
  {
    pageId: 'driver-detail',
    canonicalPath: '/drivers/:id',
    aliases: [],
  },
  {
    pageId: 'driver-live-tracking',
    canonicalPath: '/drivers/:id/live-tracking',
    aliases: [],
  },
  {
    pageId: 'riders-directory',
    canonicalPath: '/riders',
    aliases: [],
  },
  {
    pageId: 'rides-activity',
    canonicalPath: '/rides-activity',
    aliases: [],
  },
  {
    pageId: 'finances',
    canonicalPath: '/finances',
    aliases: [],
  },
  {
    pageId: 'transactions',
    canonicalPath: '/finances/transactions',
    aliases: ['/finances/payments'],
  },
  {
    pageId: 'disbursements',
    canonicalPath: '/finances/disbursements',
    aliases: [],
  },
  {
    pageId: 'wallet-audit',
    canonicalPath: '/admin/wallets',
    aliases: [],
  },
  {
    pageId: 'promotions',
    canonicalPath: '/promotions',
    aliases: [],
  },
  {
    pageId: 'rewards',
    canonicalPath: '/rewards',
    aliases: [],
  },
  {
    pageId: 'referrals',
    canonicalPath: '/referrals',
    aliases: [],
  },
  {
    pageId: 'marketing-showcases',
    canonicalPath: '/marketing-showcases',
    aliases: [],
  },
  {
    pageId: 'fleets',
    canonicalPath: '/fleets',
    aliases: [],
  },
  {
    pageId: 'corporate-program',
    canonicalPath: '/corporate',
    aliases: [],
  },
  {
    pageId: 'corporate-company-detail',
    canonicalPath: '/corporate/:companyId',
    aliases: [],
  },
  {
    pageId: 'criticality',
    canonicalPath: '/criticality',
    aliases: [],
  },
  {
    pageId: 'fare-disputes',
    canonicalPath: '/fare-disputes',
    aliases: ['/fare-disputes/new'],
  },
  {
    pageId: 'fare-dispute-guide',
    canonicalPath: '/fare-disputes/guide',
    aliases: [],
  },
  {
    pageId: 'fare-dispute-detail',
    canonicalPath: '/fare-disputes/:caseId',
    aliases: [],
  },
  {
    pageId: 'super-admin',
    canonicalPath: '/super-admin',
    aliases: [],
  },
  {
    pageId: 'system-configs',
    canonicalPath: '/system-configs',
    aliases: [],
  },
  {
    pageId: 'external-balances',
    canonicalPath: '/external-balances',
    aliases: [],
  },
  {
    pageId: 'admin-actions',
    canonicalPath: '/admin-actions',
    aliases: [],
  },
  {
    pageId: 'company-profile',
    canonicalPath: '/company-detail',
    aliases: ['/company-profile'],
  },
  {
    pageId: 'company-rides',
    canonicalPath: '/company-rides',
    aliases: [],
  },
  {
    pageId: 'company-spending',
    canonicalPath: '/company-spending',
    aliases: [],
  },
  {
    pageId: 'company-employees',
    canonicalPath: '/company-employees',
    aliases: [],
  },
  {
    pageId: 'company-drivers',
    canonicalPath: '/company-drivers',
    aliases: [],
  },
  {
    pageId: 'company-policies',
    canonicalPath: '/company-policies',
    aliases: ['/company-budgets', '/company-approvals'],
  },
  {
    pageId: 'company-billing',
    canonicalPath: '/company-billing',
    aliases: [],
  },
] as const;

export type PageTourPageId =
  (typeof PAGE_TOUR_ROUTE_MANIFEST)[number]['pageId'];

export type PageTourTarget =
  | string
  | { current: HTMLElement | null }
  | (() => HTMLElement | null);

export interface PageTourStepDefinition {
  id: string;
  target: PageTourTarget;
  title: string;
  content: string;
  placement?:
    | 'top'
    | 'bottom'
    | 'left'
    | 'right'
    | 'top-start'
    | 'top-end'
    | 'bottom-start'
    | 'bottom-end'
    | 'left-start'
    | 'left-end'
    | 'right-start'
    | 'right-end';
}

export interface PageTourDefinition {
  pageId: PageTourPageId;
  tourId: string;
  revision: number;
  steps: PageTourStepDefinition[];
}

const PAGE_HEADER = '[data-tour="page-header"]';
const PAGE_METRICS = '[data-tour="page-metrics"]';
const PAGE_TABS = '[data-tour="page-tabs"]';
const PAGE_FILTERS = '[data-tour="page-filters"]';
const PAGE_TABLE = '[data-tour="page-table"]';
const PAGE_DATA = '[data-tour="page-data"]';
const PAGE_PRIMARY_ACTION =
  '[data-tour="page-primary-action"]';
const PAGE_CONTENT = '[data-tour="page-content"]';

function firstAvailableTarget(
  ...selectors: string[]
): () => HTMLElement | null {
  return () => {
    if (typeof document === 'undefined') return null;
    for (const selector of selectors) {
      const element = document.querySelector(selector);
      if (
        element instanceof HTMLElement &&
        element.getClientRects().length &&
        getComputedStyle(element).visibility !== 'hidden'
      )
        return element;
    }
    return null;
  };
}

function step(
  pageId: string,
  id: string,
  target: PageTourTarget,
  title: string,
  content: string,
  placement: PageTourStepDefinition['placement'] = 'bottom',
): PageTourStepDefinition {
  return {
    id: `${pageId}.${id}`,
    target,
    title,
    content,
    placement,
  };
}

function definition(
  pageId: PageTourPageId,
  steps: PageTourStepDefinition[],
  variant: string = pageId,
): PageTourDefinition {
  return {
    pageId,
    tourId: `ecoride.${variant}.v1`,
    revision: 1,
    steps,
  };
}

function dashboardDefinition(
  user: User,
): PageTourDefinition {
  const role = getPrimaryAdminRole(user);
  if (isCorporatePortal || role === 'corporate_admin') {
    return definition(
      'dashboard',
      [
        step(
          'dashboard-corporate',
          'welcome',
          PAGE_HEADER,
          'Your corporate dashboard',
          'This dashboard summarises company rides, spending, available credit, and items that need attention.',
        ),
        step(
          'dashboard-corporate',
          'period',
          firstAvailableTarget(
            PAGE_PRIMARY_ACTION,
            PAGE_FILTERS,
            PAGE_HEADER,
          ),
          'Reporting period',
          'Change the reporting period here. Corporate pages share the selected period so figures stay comparable.',
        ),
        step(
          'dashboard-corporate',
          'metrics',
          firstAvailableTarget(
            PAGE_METRICS,
            PAGE_DATA,
            PAGE_CONTENT,
          ),
          'Company health at a glance',
          'Review ride volume, spend, credit position, trends, and outstanding operational attention.',
        ),
        step(
          'dashboard-corporate',
          'workspace',
          firstAvailableTarget(
            PAGE_TABLE,
            PAGE_DATA,
            PAGE_CONTENT,
          ),
          'Drill into activity',
          'Use the detailed sections to investigate department use, recent rides, and policy exceptions.',
        ),
      ],
      'dashboard.corporate',
    );
  }
  if (role === 'fleet_manager') {
    return definition(
      'dashboard',
      [
        step(
          'dashboard-fleet',
          'welcome',
          PAGE_HEADER,
          'Your fleet dashboard',
          'This workspace summarises fleet performance, pending work, and recent ride activity.',
        ),
        step(
          'dashboard-fleet',
          'summary',
          firstAvailableTarget(
            PAGE_METRICS,
            PAGE_DATA,
            PAGE_CONTENT,
          ),
          'Fleet status',
          'Use the headline figures to spot driver, vehicle, and ride issues that need attention.',
        ),
        step(
          'dashboard-fleet',
          'activity',
          firstAvailableTarget(
            PAGE_TABLE,
            PAGE_DATA,
            PAGE_CONTENT,
          ),
          'Recent operations',
          'Review the current week, month, pending items, and recent rides from this workspace.',
        ),
      ],
      'dashboard.fleet',
    );
  }
  return definition(
    'dashboard',
    [
      step(
        'dashboard-operations',
        'welcome',
        PAGE_HEADER,
        'Operations dashboard',
        'This is the live overview of driver activity, earnings, approvals, registrations, and ride performance.',
      ),
      step(
        'dashboard-operations',
        'metrics',
        firstAvailableTarget(
          PAGE_METRICS,
          PAGE_DATA,
          PAGE_CONTENT,
        ),
        'Operational health',
        'Use the headline cards and time-window controls to compare today with recent performance. Select a card or its View pill to open the matching rides, finance, or driver page.',
      ),
      step(
        'dashboard-operations',
        'analysis',
        firstAvailableTarget(
          '#dashboard-live-map',
          '#table-dashboard-rides',
          PAGE_TABLE,
          PAGE_DATA,
          PAGE_CONTENT,
        ),
        'Maps, trends, and activity',
        'Move through the charts, live map, promotional analysis, and ride activity to investigate changes.',
      ),
    ],
    'dashboard.operations',
  );
}

const DEFINITIONS: Record<
  Exclude<PageTourPageId, 'dashboard'>,
  PageTourDefinition
> = {
  account: definition('account', [
    step(
      'account',
      'welcome',
      PAGE_HEADER,
      'Account settings',
      'Manage your administrator profile, security settings, recovery options, and contact details here.',
    ),
    step(
      'account',
      'profile',
      firstAvailableTarget(
        '#account-first-name',
        'form',
        '.card',
        PAGE_CONTENT,
      ),
      'Profile and identity',
      'Keep your name and profile picture current so privileged activity remains attributable.',
    ),
    step(
      'account',
      'security',
      firstAvailableTarget(
        '#account-current-password',
        '#account-reset-password',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Password and recovery',
      'Change your password or use the verified in-session recovery flow when required.',
    ),
    step(
      'account',
      'contact',
      firstAvailableTarget(
        '#account-contact-value',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Verified contact details',
      'Email and phone changes can require OTP verification before they become active.',
    ),
  ]),
  messages: definition('messages', [
    step(
      'messages',
      'welcome',
      PAGE_HEADER,
      'Messages and alerts',
      'Review persisted admin messages and live operational notifications in one place.',
    ),
    step(
      'messages',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Find the right message',
      'Search and filter by read state, source, or message details to focus the queue.',
    ),
    step(
      'messages',
      'table',
      firstAvailableTarget(
        '#table-admin-messages',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Message queue',
      'Open a message for context and mark individual or all unread items as read.',
    ),
  ]),
  'grant-admin': definition('grant-admin', [
    step(
      'grant-admin',
      'welcome',
      PAGE_HEADER,
      'Grant administrator access',
      'Use this privileged workflow to create or link an administrator account.',
    ),
    step(
      'grant-admin',
      'form',
      firstAvailableTarget(
        '#table-granted-admin-accounts',
        'form',
        PAGE_CONTENT,
      ),
      'Role and identity',
      'Choose the correct admin tier and provide the required fleet or company association. Review linked identities carefully.',
    ),
    step(
      'grant-admin',
      'verification',
      firstAvailableTarget(
        '#grant-admin-otp-title',
        '#table-granted-admin-accounts',
        PAGE_CONTENT,
      ),
      'Verified grant',
      'High-impact grants may require an OTP. Confirm the preview before completing access delegation.',
    ),
  ]),
  calendar: definition('calendar', [
    step(
      'calendar',
      'welcome',
      PAGE_HEADER,
      'Verification calendar',
      'Coordinate inspections and internal admin tasks from this shared schedule.',
    ),
    step(
      'calendar',
      'actions',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        'a[href*="pending-approvals"]',
        PAGE_CONTENT,
      ),
      'Create and review work',
      'Create an inspection or task, or jump directly to the vehicle review queue.',
    ),
    step(
      'calendar',
      'views',
      firstAvailableTarget(
        PAGE_TABS,
        PAGE_FILTERS,
        PAGE_CONTENT,
      ),
      'Views and filters',
      'Switch calendar views, search loaded events, and filter the queue by status.',
    ),
    step(
      'calendar',
      'schedule',
      firstAvailableTarget('.fc', PAGE_DATA, PAGE_CONTENT),
      'Interactive schedule',
      'Open events for detail. Where permitted, drag scheduled items to update their timing.',
    ),
  ]),
  'pending-approvals': definition('pending-approvals', [
    step(
      'pending-approvals',
      'welcome',
      PAGE_HEADER,
      'Pending approvals',
      'This queue brings together driver accounts, compliance documents, corporate enrolment, and vehicle requests.',
    ),
    step(
      'pending-approvals',
      'tabs',
      firstAvailableTarget(PAGE_TABS, PAGE_CONTENT),
      'Choose an approval queue',
      'Use the tabs and badges to move between approval types without leaving the page.',
    ),
    step(
      'pending-approvals',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        '#pending-approvals-from-date',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Narrow the review set',
      'Search and date filters help isolate the records that require action.',
    ),
    step(
      'pending-approvals',
      'actions',
      firstAvailableTarget(
        '#table-pending-driver-approvals',
        '#table-pending-document-approvals',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Review before acting',
      'Open record details before approving, rejecting, or scheduling an inspection. Bulk actions affect every selected record.',
    ),
  ]),
  'drivers-directory': definition('drivers-directory', [
    step(
      'drivers-directory',
      'welcome',
      PAGE_HEADER,
      'Driver operations',
      'Monitor onboarding, availability, compliance, app versions, and account health.',
    ),
    step(
      'drivers-directory',
      'metrics',
      firstAvailableTarget(PAGE_METRICS, PAGE_CONTENT),
      'Driver health',
      'The headline figures show active, online, pending, on-trip, and flagged drivers.',
    ),
    step(
      'drivers-directory',
      'filters',
      firstAvailableTarget(
        PAGE_TABS,
        PAGE_FILTERS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Views and filters',
      'Switch lifecycle views and filter by status, corporate eligibility, app version, or access restriction.',
    ),
    step(
      'drivers-directory',
      'directory',
      firstAvailableTarget(
        '#table-drivers-directory',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Driver directory',
      'Open a driver for full detail. Selection enables carefully scoped bulk communication actions.',
    ),
  ]),
  'driver-register': definition('driver-register', [
    step(
      'driver-register',
      'welcome',
      PAGE_HEADER,
      'Register a driver',
      'Complete every required identity, licence, vehicle, fee, and compliance section before submission.',
    ),
    step(
      'driver-register',
      'identity',
      firstAvailableTarget(
        'form .card',
        'form',
        PAGE_CONTENT,
      ),
      'Personal information',
      'Enter verified contact and identity details. Formatting helpers normalise common fields.',
    ),
    step(
      'driver-register',
      'licence',
      firstAvailableTarget(
        '#licenseExpiry',
        '#licenseFileInput',
        'form',
        PAGE_CONTENT,
      ),
      'Licence evidence',
      'Record licence validity and attach an accepted image or PDF when required.',
    ),
    step(
      'driver-register',
      'vehicle',
      firstAvailableTarget(
        '#vehicleYear',
        '#cofNumber',
        '#insuranceNumber',
        'form',
        PAGE_CONTENT,
      ),
      'Vehicle and compliance',
      'Complete vehicle, certificate of fitness, and insurance information before registering.',
    ),
  ]),
  'driver-detail': definition('driver-detail', [
    step(
      'driver-detail',
      'welcome',
      PAGE_HEADER,
      'Driver profile',
      'This page combines verification status, operational controls, financial context, and vehicles for one driver.',
    ),
    step(
      'driver-detail',
      'status',
      firstAvailableTarget(PAGE_HEADER, PAGE_CONTENT),
      'Status and approvals',
      'Read every status badge before approving, restricting, deactivating, or triggering a payout.',
    ),
    step(
      'driver-detail',
      'profile',
      firstAvailableTarget(
        '#account-first-name',
        '.card',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Profile and compliance',
      'Review personal information, licence validity, performance, access controls, and app-version intelligence.',
    ),
    step(
      'driver-detail',
      'vehicles',
      firstAvailableTarget(
        '#table-driver-vehicles',
        PAGE_TABLE,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Vehicles',
      'Inspect linked vehicles and their compliance documents before adding or changing records.',
    ),
  ]),
  'driver-live-tracking': definition(
    'driver-live-tracking',
    [
      step(
        'driver-live-tracking',
        'welcome',
        PAGE_HEADER,
        'Live driver tracking',
        'Follow the latest privileged location snapshot, connection state, and active-ride context for this driver.',
      ),
      step(
        'driver-live-tracking',
        'controls',
        firstAvailableTarget(
          PAGE_PRIMARY_ACTION,
          PAGE_HEADER,
          PAGE_CONTENT,
        ),
        'Tracking controls',
        'Pause or resume automatic map following, and resync when you need a fresh server snapshot.',
      ),
      step(
        'driver-live-tracking',
        'map',
        firstAvailableTarget(
          '#driver-live-tracking-map',
          PAGE_DATA,
          PAGE_CONTENT,
        ),
        'Location and route context',
        'Use the map and breadcrumbs to understand recent movement without treating an old location as live.',
      ),
      step(
        'driver-live-tracking',
        'state',
        firstAvailableTarget(
          '#driver-live-tracking-state',
          PAGE_DATA,
          PAGE_CONTENT,
        ),
        'Operational state',
        'Review location age, reporting source, driver status, and active-ride context together.',
      ),
    ],
  ),
  'riders-directory': definition('riders-directory', [
    step(
      'riders-directory',
      'welcome',
      PAGE_HEADER,
      'Rider operations',
      'Review consumer account activity, lifecycle state, spend, and ride frequency.',
    ),
    step(
      'riders-directory',
      'metrics',
      firstAvailableTarget(PAGE_METRICS, PAGE_CONTENT),
      'Rider summary',
      'These figures summarise accounts and the activity visible in the current page.',
    ),
    step(
      'riders-directory',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Search and sort',
      'Find riders by identity, filter account state, and sort by joining date, activity, or spend.',
    ),
    step(
      'riders-directory',
      'directory',
      firstAvailableTarget(
        '#table-riders-directory',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Rider directory',
      'Open a rider for ride history and account context; row actions provide available administrative operations.',
    ),
  ]),
  'rides-activity': definition('rides-activity', [
    step(
      'rides-activity',
      'welcome',
      PAGE_HEADER,
      'Ride activity',
      'Monitor normal, fast, or corporate rides within the active time window.',
    ),
    step(
      'rides-activity',
      'metrics',
      firstAvailableTarget(PAGE_METRICS, PAGE_CONTENT),
      'Current activity',
      'Headline totals show spend and loaded in-progress or completed rides.',
    ),
    step(
      'rides-activity',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Filter the monitoring window',
      'Change status, dates, and search terms without creating a different page guide.',
    ),
    step(
      'rides-activity',
      'table',
      firstAvailableTarget(
        '#table-rides-activity-log',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Inspect each ride',
      'Expand rows for route context and use row actions for permitted investigations or corrections.',
    ),
  ]),
  finances: definition('finances', [
    step(
      'finances',
      'welcome',
      PAGE_HEADER,
      'Financial oversight',
      'Track revenue, payouts, fees, and ledger movement across the selected reporting window.',
    ),
    step(
      'finances',
      'period',
      '#finance-period',
      'Choose the reporting period',
      'The period controls headline figures, charts and ledger results. Check the dates before comparing totals.',
    ),
    step(
      'finances',
      'metrics',
      firstAvailableTarget(
        PAGE_METRICS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Financial health',
      'Use headline metrics to identify balances, revenue movement, and payout exposure.',
    ),
    step(
      'finances',
      'analysis',
      firstAvailableTarget(
        '#finance-overview-chart',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Charts and composition',
      'Compare revenue and disbursements, then review how earnings are composed.',
    ),
    step(
      'finances',
      'category',
      '#finance-ledger-category',
      'Choose the ledger category',
      'Switch between ride payments, driver positions and other financial activity. Each category has its own filters.',
    ),
    step(
      'finances',
      'search',
      '#finance-ledger-filters',
      'Find the underlying entries',
      'Search recent transactions and filter the selected category before opening a driver ledger.',
    ),
    step(
      'finances',
      'ledger',
      firstAvailableTarget(
        '#table-finance-overview',
        '#finance-ledger .admin-mobile-data-card',
        '#finance-ledger',
      ),
      'Ledger drill-down',
      'Open a driver ledger for payout history and the ride transactions behind a position.',
    ),
    step(
      'finances',
      'columns',
      firstAvailableTarget(
        '#table-finance-overview thead th:last-child',
        '#finance-ledger .admin-mobile-data-card',
        '#finance-ledger',
      ),
      'Read the full ledger',
      'Review amount, status and payment method. Wide tables scroll horizontally; mobile cards show the same record details.',
    ),
    step(
      'finances',
      'pagination',
      '#finance-ledger-pagination',
      'Continue through the ledger',
      'Check the result count and move between pages without changing the selected period or filters.',
    ),
  ]),
  transactions: definition('transactions', [
    step(
      'transactions',
      'welcome',
      PAGE_HEADER,
      'All transactions',
      'This ledger includes every financial intent and movement, even when no ride was completed.',
    ),
    step(
      'transactions',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Find a transaction',
      'Search customer or provider references and filter by intent, status, or ordering.',
    ),
    step(
      'transactions',
      'table',
      firstAvailableTarget(
        '#table-all-transactions',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Trace fulfilment',
      'Review amount, status, fulfilment, provider reference, and linked criticality case together.',
    ),
    step(
      'transactions',
      'columns',
      firstAvailableTarget(
        '#table-all-transactions thead th:last-child',
        '#transactions-workspace',
      ),
      'References and fulfilment',
      'Follow provider references and linked criticality cases. Scroll across the table to inspect every column before deciding on an action.',
    ),
    step(
      'transactions',
      'pages',
      firstAvailableTarget(
        '#transactions-pagination',
        '#transactions-workspace',
      ),
      'Review more results',
      'Use the page controls beneath the table to inspect the remaining transactions. Sorting and filters apply across the result set.',
    ),
  ]),
  disbursements: definition('disbursements', [
    step(
      'disbursements',
      'welcome',
      PAGE_HEADER,
      'Driver disbursements',
      'Run, reconcile, and audit automated or manual driver payouts from this finance workspace.',
    ),
    step(
      'disbursements',
      'workspace',
      firstAvailableTarget(
        PAGE_TABS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Choose the finance view',
      'Move between driver positions, disbursements, batches, imports, and review queues.',
    ),
    step(
      'disbursements',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Scope the ledger',
      'Use the available filters before selecting records or starting a payout operation.',
    ),
    step(
      'disbursements',
      'audit',
      firstAvailableTarget(
        PAGE_TABLE,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Preview before mutation',
      'Review calculated amounts, references, and audit context before any privileged payout action.',
    ),
    step(
      'disbursements',
      'columns',
      firstAvailableTarget(
        '[data-tour="page-table"] thead th:last-child',
        PAGE_FILTERS,
        PAGE_CONTENT,
      ),
      'Inspect payout details',
      'Check statuses and references across the full table. Execution and retry actions remain subject to your existing permissions.',
    ),
  ]),
  'wallet-audit': definition('wallet-audit', [
    step(
      'wallet-audit',
      'welcome',
      PAGE_HEADER,
      'Wallet audit',
      'Search wallet handles and reconcile spendable balances, reservations, and ledger history.',
    ),
    step(
      'wallet-audit',
      'search',
      firstAvailableTarget(
        '#wallet-audit-search',
        PAGE_FILTERS,
        PAGE_CONTENT,
      ),
      'Find a wallet',
      'Search by the supported user or wallet identifiers; avoid relying on display names alone.',
    ),
    step(
      'wallet-audit',
      'results',
      firstAvailableTarget(
        '#table-wallet-search-results',
        PAGE_TABLE,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Inspect results',
      'Open a result to compare current balances with the complete underlying ledger.',
    ),
  ]),
  promotions: definition('promotions', [
    step(
      'promotions',
      'welcome',
      PAGE_HEADER,
      'Promotions and discounts',
      'Create, schedule, target, activate, and audit promotional programmes.',
    ),
    step(
      'promotions',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        '#promotions-from-date',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Filter the catalogue',
      'Use status, dates, and search controls to find active or historical promotions.',
    ),
    step(
      'promotions',
      'table',
      firstAvailableTarget(
        '#table-promotions-list',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Promotion lifecycle',
      'Open row actions to inspect, edit, activate, deactivate, or delete according to your permissions.',
    ),
    step(
      'promotions',
      'create',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Author carefully',
      'New promotions can target riders and send notifications. Review audience and activation options before saving.',
    ),
  ]),
  rewards: definition('rewards', [
    step(
      'rewards',
      'welcome',
      PAGE_HEADER,
      'Rewards',
      'Manage signup rewards, selected rider awards and raffles.',
    ),
    step(
      'rewards',
      'table',
      firstAvailableTarget(
        '#table-special-rewards-list',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Review a reward',
      'Open a reward to inspect recipients, allocation reviews and available actions.',
    ),
    step(
      'rewards',
      'create',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Create a reward',
      'Set the prize, audience and dates, then review the recipients before verification.',
    ),
  ]),
  referrals: definition('referrals', [
    step(
      'referrals',
      'welcome',
      PAGE_HEADER,
      'Referral tracking',
      'Review referral codes, referrers, invited riders and the rewards already credited.',
    ),
    step(
      'referrals',
      'metrics',
      PAGE_METRICS,
      'All-time referral totals',
      'These totals cover every referral, independently of table filters and pagination.',
    ),
    step(
      'referrals',
      'filters',
      firstAvailableTarget(PAGE_FILTERS, PAGE_CONTENT),
      'Find referrals',
      'Search names, codes, phones or wallet handles and filter by status and referral date.',
    ),
    step(
      'referrals',
      'table',
      firstAvailableTarget(
        '#table-referrals-list',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Audit a referral',
      'Sort and page through records, then open details to inspect reward amounts and credit timing.',
    ),
  ]),
  'marketing-showcases': definition('marketing-showcases', [
    step(
      'marketing-showcases',
      'welcome',
      PAGE_HEADER,
      'Marketing showcases',
      'Publish targeted Rider carousel content without requiring an app release.',
    ),
    step(
      'marketing-showcases',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Search and segment',
      'Use filters to review showcase status, placement, and audience coverage.',
    ),
    step(
      'marketing-showcases',
      'table',
      firstAvailableTarget(
        '#table-marketing-showcases',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Publishing catalogue',
      'Inspect preview, targeting, schedule, priority, and lifecycle actions for each item.',
    ),
    step(
      'marketing-showcases',
      'editor',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Create a showcase',
      'Prepare imagery and audience rules, then review the preview before publishing.',
    ),
  ]),
  fleets: definition('fleets', [
    step(
      'fleets',
      'welcome',
      PAGE_HEADER,
      'Fleet management',
      'Manage fleet organisations, assigned drivers, vehicles, and operational status.',
    ),
    step(
      'fleets',
      'summary',
      firstAvailableTarget(
        PAGE_METRICS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Fleet summary',
      'Use the available totals and filters to understand the active fleet population.',
    ),
    step(
      'fleets',
      'directory',
      firstAvailableTarget(
        '#table-fleets-directory',
        PAGE_TABLE,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Fleet directory',
      'Open a fleet for its details and use row actions for permitted lifecycle changes.',
    ),
    step(
      'fleets',
      'create',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Create and assign',
      'Use the fleet editor to capture the organisation before assigning drivers or vehicles.',
    ),
  ]),
  'corporate-program': definition('corporate-program', [
    step(
      'corporate-program',
      'welcome',
      PAGE_HEADER,
      'Corporate programme',
      'Manage corporate clients, employee riders, policy configuration, and account onboarding.',
    ),
    step(
      'corporate-program',
      'summary',
      firstAvailableTarget(
        PAGE_METRICS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Programme health',
      'Review company counts, status, and employee participation before opening a client.',
    ),
    step(
      'corporate-program',
      'directory',
      firstAvailableTarget(
        '#table-corporate-companies',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Company directory',
      'Open a company to manage profile, billing, drivers, policy, invoices, and payment reconciliation.',
    ),
    step(
      'corporate-program',
      'onboarding',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        '#company-admin-onboarding-title',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Onboard corporate accounts',
      'Company creation and employee imports affect tenant-scoped access. Review every association before saving.',
    ),
  ]),
  'corporate-company-detail': definition(
    'corporate-company-detail',
    [
      step(
        'corporate-company-detail',
        'welcome',
        PAGE_HEADER,
        'Corporate account',
        'This platform-admin view combines company identity, policy, drivers, artwork, billing, and reconciliation.',
      ),
      step(
        'corporate-company-detail',
        'profile',
        firstAvailableTarget(
          '#table-corporate-company-profile',
          PAGE_DATA,
          PAGE_CONTENT,
        ),
        'Company profile and artwork',
        'Maintain authoritative client details and the artwork presented in the Rider corporate hub.',
      ),
      step(
        'corporate-company-detail',
        'billing',
        firstAvailableTarget(
          '#table-corporate-invoices',
          PAGE_TABLE,
          PAGE_DATA,
          PAGE_CONTENT,
        ),
        'Billing documents',
        'Review invoices and digital logbooks for the selected reporting period.',
      ),
      step(
        'corporate-company-detail',
        'reconciliation',
        firstAvailableTarget(
          '#table-corporate-payment-reconciliation',
          '#table-corporate-travel-policy',
          PAGE_DATA,
          PAGE_CONTENT,
        ),
        'Policy and reconciliation',
        'Only cleared payments reduce balances. Review policy and rate changes before saving.',
      ),
    ],
  ),
  'fare-disputes': definition('fare-disputes', [
    step(
      'fare-disputes',
      'welcome',
      PAGE_HEADER,
      'Fare disputes',
      'Every rider fare complaint lives here, from first review to closure.',
    ),
    step(
      'fare-disputes',
      'metrics',
      PAGE_METRICS,
      'Dispute workload and money',
      'Open disputes, time to resolve, and how much was refunded to riders or recovered from drivers.',
    ),
    step(
      'fare-disputes',
      'guide',
      PAGE_PRIMARY_ACTION,
      'Learn the five steps',
      'Learn more opens a step-by-step guide with screenshots: check evidence, record your review, refund the rider, recover from the driver, then resolve.',
    ),
    step(
      'fare-disputes',
      'stages',
      PAGE_TABS,
      'Open and resolved',
      'Switch between disputes still needing work and those already closed.',
    ),
    step(
      'fare-disputes',
      'cases',
      firstAvailableTarget(
        '#table-fare-disputes',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Disputes and the people on them',
      'Each dispute lists its rider, driver, who opened it, its owner and every admin who worked on it. Select one to work it on its own page.',
    ),
  ]),
  'fare-dispute-guide': definition('fare-dispute-guide', [
    step(
      'fare-dispute-guide',
      'steps',
      '[data-tour="fare-dispute-guide-steps"]',
      'Pick a step',
      'The guide follows a dispute from evidence to closure. Select any step to read about it.',
    ),
    step(
      'fare-dispute-guide',
      'screenshot',
      '[data-tour="fare-dispute-guide-screenshot"]',
      'Where it happens',
      'The screenshot shows the part of the dispute page for this step. Select it to enlarge it.',
    ),
    step(
      'fare-dispute-guide',
      'text',
      '[data-tour="fare-dispute-guide-text"]',
      'What to do and check',
      'What the step is for, what to check, and anything that needs a super administrator.',
    ),
  ]),
  'fare-dispute-detail': definition('fare-dispute-detail', [
    step(
      'fare-dispute-detail',
      'summary',
      PAGE_DATA,
      'Complaint and status',
      'The complaint type, the amount the rider reported and the current resolution.',
    ),
    step(
      'fare-dispute-detail',
      'actors',
      '[data-tour="fare-dispute-actors"]',
      'People on this dispute',
      'The rider, driver, who opened the dispute, its owner and every admin who has worked on it.',
    ),
    step(
      'fare-dispute-detail',
      'steps',
      '[data-tour="case-review-steps"]',
      'Review steps',
      'Select any step to work on it. The form below always acts on the selected step, so a recorded step is never overwritten by accident.',
    ),
    step(
      'fare-dispute-detail',
      'evidence',
      '[data-tour="fare-dispute-evidence"]',
      'Ride evidence',
      'Compare the booked fare with what was charged and collected before choosing a remedy.',
    ),
    step(
      'fare-dispute-detail',
      'review',
      '[data-tour="fare-dispute-review"]',
      'Review and refund',
      'Record review steps, refund an overcharge to the wallet or source, and resolve when money has settled.',
    ),
    step(
      'fare-dispute-detail',
      'payouts',
      '[data-tour="fare-dispute-payouts"]',
      'Recover from the driver',
      'Reverse a payout that included the overcharge. The driver then owes the amount, and the reversal is recorded on this case.',
    ),
  ]),
  criticality: definition('criticality', [
    step(
      'criticality',
      'welcome',
      PAGE_HEADER,
      'Criticality centre',
      'Triage and resolve high-impact operational cases with an auditable workflow.',
    ),
    step(
      'criticality',
      'detectors',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_FILTERS,
        PAGE_CONTENT,
      ),
      'Detect and filter',
      'Run detectors when authorised, then filter cases by severity, status, assignment, or search terms.',
    ),
    step(
      'criticality',
      'status',
      PAGE_TABS,
      'Choose the case stage',
      'Move between case stages to distinguish new work, investigations, verification and resolved cases.',
    ),
    step(
      'criticality',
      'filters',
      '#criticality-filters',
      'Narrow the queue',
      'Search a case or customer, then choose severity and sort order to prioritise the cases that need attention.',
    ),
    step(
      'criticality',
      'cases',
      firstAvailableTarget(
        '#table-criticality-cases',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Case queue',
      'Open a case to review evidence and move it through remedy, communication, verification, and closure.',
    ),
    step(
      'criticality',
      'audit',
      firstAvailableTarget(
        '#table-criticality-cases thead th:last-child',
        '#table-criticality-cases',
        PAGE_CONTENT,
      ),
      'Preserve the audit trail',
      'Record decisions and outcomes in the case timeline rather than resolving issues outside the workflow.',
    ),
  ]),
  'super-admin': definition('super-admin', [
    step(
      'super-admin',
      'welcome',
      PAGE_HEADER,
      'Super admin directory',
      'Inspect administrator accounts and manage delegated approval privileges.',
    ),
    step(
      'super-admin',
      'tabs',
      firstAvailableTarget(PAGE_TABS, PAGE_CONTENT),
      'Administrator tiers',
      'Switch between normal, fleet, and corporate administrator populations.',
    ),
    step(
      'super-admin',
      'filters',
      firstAvailableTarget(
        PAGE_FILTERS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Find an administrator',
      'Search and filter by role before opening a record.',
    ),
    step(
      'super-admin',
      'table',
      firstAvailableTarget(
        '#table-super-admin-users',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Review privileges',
      'Use row actions to inspect details or edit narrowly scoped approval privileges.',
    ),
  ]),
  'external-balances': definition('external-balances', [
    step(
      'external-balances',
      'welcome',
      PAGE_HEADER,
      'External balances',
      'Check provider balances, allowances and monitored usage in one place.',
    ),
    step(
      'external-balances',
      'refresh',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_HEADER,
      ),
      'Refresh provider data',
      'Refresh the balances when you need a new provider check. Each resource shows its checked time and availability.',
    ),
    step(
      'external-balances',
      'metrics',
      PAGE_METRICS,
      'Provider summary',
      'Read the email allowance, prepaid SMS balance and Google services reporting usage.',
    ),
    step(
      'external-balances',
      'resources',
      firstAvailableTarget(PAGE_TABLE, PAGE_DATA),
      'Compare periods and scope',
      'Read usage alongside its period and quota scope. SMS usage covers this month; remaining messages and days are estimates at MWK 25/message beside the actual wallet balance.',
    ),
    step(
      'external-balances',
      'status',
      firstAvailableTarget(
        '[data-tour="page-table"] thead th:last-child',
        PAGE_TABLE,
      ),
      'Check freshness',
      'Use each row’s status and checked time before relying on a balance or allowance.',
    ),
  ]),
  'admin-actions': definition('admin-actions', [
    step(
      'admin-actions',
      'welcome',
      PAGE_HEADER,
      'Admin actions',
      'Every administrator action is listed here, newest first, including older history.',
    ),
    step(
      'admin-actions',
      'filters',
      firstAvailableTarget(PAGE_FILTERS, PAGE_DATA),
      'Narrow the log',
      'Filter by entity and period, or search by action, comment, admin name, email or an ID.',
    ),
    step(
      'admin-actions',
      'table',
      firstAvailableTarget(PAGE_TABLE, PAGE_DATA),
      'Expand an action',
      'Open a row to see the entity state before the action, the recorded changes, the actor and any attachments.',
    ),
  ]),
  'system-configs': definition('system-configs', [
    step(
      'system-configs',
      'welcome',
      PAGE_HEADER,
      'System configurations',
      'This privileged surface controls platform settings, pricing, payments, app versions, and map limits.',
    ),
    step(
      'system-configs',
      'tabs',
      firstAvailableTarget(PAGE_TABS, PAGE_CONTENT),
      'Configuration domains',
      'Move between general settings, pricing, corporate billing, mobile money, app-version policy, and map limits.',
    ),
    step(
      'system-configs',
      'workspace',
      firstAvailableTarget(
        '#table-system-configs-keys',
        PAGE_TABLE,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Database-backed settings',
      'Inspect effective source, data type, activity state, and changelog before editing or staging deletion.',
    ),
    step(
      'system-configs',
      'audit',
      firstAvailableTarget(
        '#table-system-configs-audit',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Audit every change',
      'Pricing and configuration changes affect live platform behaviour. Confirm values and preserve their changelog.',
    ),
  ]),
  'company-profile': definition('company-profile', [
    step(
      'company-profile',
      'welcome',
      PAGE_HEADER,
      'Company profile',
      'Review your company identity, corporate hub presentation, billing setup, and account documents.',
    ),
    step(
      'company-profile',
      'profile',
      firstAvailableTarget(
        '#table-corporate-company-profile',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Company identity',
      'Keep company and corporate hub details accurate for employees and administrators.',
    ),
    step(
      'company-profile',
      'billing',
      firstAvailableTarget(
        '#table-corporate-invoices',
        PAGE_TABLE,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Invoices and logbooks',
      'Download issued documents and review the balances attached to each invoice.',
    ),
    step(
      'company-profile',
      'payments',
      firstAvailableTarget(
        '#table-corporate-payment-reconciliation',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Payment reconciliation',
      'Submitted payments remain pending until Ecoride verifies and clears them.',
    ),
  ]),
  'company-rides': definition('company-rides', [
    step(
      'company-rides',
      'welcome',
      PAGE_HEADER,
      'Corporate ride history',
      'Review company ride activity for the shared reporting period.',
    ),
    step(
      'company-rides',
      'period',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_FILTERS,
        PAGE_CONTENT,
      ),
      'Period and policy context',
      'Change the reporting window and use policy guidance when reviewing unusual activity.',
    ),
    step(
      'company-rides',
      'summary',
      firstAvailableTarget(
        PAGE_METRICS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Ride summary',
      'Compare total, completed, active, cancelled, and spend figures before drilling down.',
    ),
    step(
      'company-rides',
      'history',
      firstAvailableTarget(
        '#table-corporate-ride-history',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Ride records',
      'Expand a row for route context and export records only when authorised.',
    ),
  ]),
  'company-spending': definition('company-spending', [
    step(
      'company-spending',
      'welcome',
      PAGE_HEADER,
      'Department spending',
      'Compare cost, utilisation, and period-over-period movement by department.',
    ),
    step(
      'company-spending',
      'period',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_FILTERS,
        PAGE_CONTENT,
      ),
      'Reporting window',
      'Use the shared period controls so spending comparisons match other corporate pages.',
    ),
    step(
      'company-spending',
      'comparison',
      firstAvailableTarget(
        PAGE_METRICS,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Spend comparison',
      'Review changes and select a department to inspect its detail.',
    ),
    step(
      'company-spending',
      'table',
      firstAvailableTarget(
        '#table-corporate-department-spending',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Department ledger',
      'Use the table to compare ride volume, spend, distance, and budget context.',
    ),
  ]),
  'company-employees': definition('company-employees', [
    step(
      'company-employees',
      'welcome',
      PAGE_HEADER,
      'Employee roster',
      'Manage company eligibility, account linkage, departments, and corporate ride access.',
    ),
    step(
      'company-employees',
      'actions',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_FILTERS,
        PAGE_CONTENT,
      ),
      'Add or import employees',
      'Use manual editing for individual records and the roster import for controlled bulk changes.',
    ),
    step(
      'company-employees',
      'roster',
      firstAvailableTarget(
        '#table-corporate-employees-list',
        PAGE_TABLE,
        PAGE_CONTENT,
      ),
      'Roster records',
      'Review linkage, department, status, and ride eligibility before editing an employee.',
    ),
    step(
      'company-employees',
      'history',
      firstAvailableTarget(PAGE_DATA, PAGE_CONTENT),
      'Import history',
      'Use import results to identify rejected rows and confirm what changed.',
    ),
  ]),
  'company-drivers': definition('company-drivers', [
    step(
      'company-drivers',
      'welcome',
      PAGE_HEADER,
      'Your corporate drivers',
      'Review drivers Ecoride assigned or made eligible to serve your company.',
    ),
    step(
      'company-drivers',
      'directory',
      firstAvailableTarget(
        '#table-corporate-preferred-drivers',
        PAGE_TABLE,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Driver eligibility',
      'Check driver and vehicle context before relying on preferred corporate assignment.',
    ),
    step(
      'company-drivers',
      'dispatch',
      firstAvailableTarget(PAGE_DATA, PAGE_CONTENT),
      'How preference works',
      'Eligible company drivers receive corporate requests before the wider enrolled corporate pool when available.',
    ),
  ]),
  'company-policies': definition('company-policies', [
    step(
      'company-policies',
      'welcome',
      PAGE_HEADER,
      'Policies and cost controls',
      'Configure the rules that govern corporate ride eligibility and spending.',
    ),
    step(
      'company-policies',
      'policy',
      firstAvailableTarget(
        '#table-corporate-travel-policy',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Travel policy',
      'Set ride types, time windows, fare and distance limits, surge caps, and approval thresholds.',
    ),
    step(
      'company-policies',
      'cost-centres',
      firstAvailableTarget(
        '#table-corporate-cost-centres',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Cost centres and projects',
      'Create active codes that employees and finance teams can use for allocation.',
    ),
    step(
      'company-policies',
      'budgets',
      firstAvailableTarget(
        '#table-corporate-budgets',
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Budgets and approvals',
      'Define warning or hard-stop limits, then review pending exceptions before deciding.',
    ),
  ]),
  'company-billing': definition('company-billing', [
    step(
      'company-billing',
      'welcome',
      PAGE_HEADER,
      'Finance and reconciliation',
      'Review invoices, logbooks, payments, balance, and sustainability estimates in Malawi kwacha.',
    ),
    step(
      'company-billing',
      'period',
      firstAvailableTarget(
        PAGE_PRIMARY_ACTION,
        PAGE_FILTERS,
        PAGE_CONTENT,
      ),
      'Shared reporting period',
      'Change the period to align finance documents with corporate ride and spending reports.',
    ),
    step(
      'company-billing',
      'invoices',
      firstAvailableTarget(
        '#table-corporate-finance-invoices',
        PAGE_TABLE,
        PAGE_DATA,
        PAGE_CONTENT,
      ),
      'Invoices and logbooks',
      'Download issued documents and use the exact invoice number when making a transfer.',
    ),
    step(
      'company-billing',
      'payments',
      firstAvailableTarget(PAGE_DATA, PAGE_CONTENT),
      'Payments and sustainability',
      'Recorded transfers stay pending until verified; sustainability figures use the same reporting window.',
    ),
  ]),
};

function matchesDynamicPath(
  pathname: string,
  pattern:
    | '/drivers/:id'
    | '/drivers/:id/live-tracking'
    | '/corporate/:companyId',
): boolean {
  if (pattern === '/drivers/:id/live-tracking') {
    const prefix = '/drivers/';
    const suffix = pathname.slice(prefix.length);
    const segments = suffix.split('/');
    return (
      pathname.startsWith(prefix) &&
      segments.length === 2 &&
      segments[0].length > 0 &&
      segments[1] === 'live-tracking'
    );
  }
  const prefix =
    pattern === '/drivers/:id'
      ? '/drivers/'
      : '/corporate/';
  const suffix = pathname.slice(prefix.length);
  return (
    pathname.startsWith(prefix) &&
    suffix.length > 0 &&
    !suffix.includes('/')
  );
}

export function resolvePageTour(
  pathname: string,
  user: User,
): PageTourDefinition | null {
  if (pathname === '/') return dashboardDefinition(user);
  if (pathname === '/drivers/new')
    return DEFINITIONS['driver-register'];
  if (pathname === '/drivers/deactivated')
    return DEFINITIONS['drivers-directory'];
  if (
    matchesDynamicPath(
      pathname,
      '/drivers/:id/live-tracking',
    )
  )
    return DEFINITIONS['driver-live-tracking'];
  if (matchesDynamicPath(pathname, '/drivers/:id'))
    return DEFINITIONS['driver-detail'];
  if (matchesDynamicPath(pathname, '/corporate/:companyId'))
    return DEFINITIONS['corporate-company-detail'];
  if (
    pathname.startsWith('/fare-disputes/') &&
    pathname !== '/fare-disputes/new' &&
    pathname !== '/fare-disputes/guide' &&
    !pathname.slice('/fare-disputes/'.length).includes('/')
  )
    return DEFINITIONS['fare-dispute-detail'];

  for (const route of PAGE_TOUR_ROUTE_MANIFEST) {
    if (
      route.pageId === 'dashboard' ||
      route.canonicalPath.includes(':')
    )
      continue;
    const aliases: readonly string[] = route.aliases;
    if (
      pathname === route.canonicalPath ||
      aliases.includes(pathname)
    ) {
      return DEFINITIONS[route.pageId];
    }
  }
  return null;
}

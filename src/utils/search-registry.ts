import { hasAdminTier } from './admin-access';

export type SearchCategory = 'page' | 'table';
export type PortalScopeType = 'all' | 'operations' | 'corporate';

export interface SearchItem {
  id: string;
  title: string;
  description: string;
  category: SearchCategory;
  path: string;
  targetElementId?: string;
  portalScope: PortalScopeType;
  superAdminOnly?: boolean;
  keywords: string[];
}

export const SEARCH_REGISTRY: SearchItem[] = [
  // ==========================================
  // PAGES INDEX - OPERATIONS & CORPORATE
  // ==========================================
  {
    id: 'page-dashboard',
    title: 'Dashboard Overview',
    description:
      'Real-time logistics metrics, live operations status, and driver activity.',
    category: 'page',
    path: '/',
    portalScope: 'all',
    keywords: [
      'dashboard',
      'home',
      'overview',
      'metrics',
      'stats',
      'analytics',
      'live',
    ],
  },
  {
    id: 'page-live-chat',
    title: 'Live Chat',
    description: 'Message other admins in real time.',
    category: 'page',
    path: '/live-chat',
    portalScope: 'operations',
    keywords: [
      'live chat',
      'chat',
      'admin chat',
      'conversations',
      'direct messages',
    ],
  },
  {
    id: 'page-drivers',
    title: 'Drivers Directory',
    description:
      'Manage active drivers, compliance ratings, and driver profile details.',
    category: 'page',
    path: '/drivers',
    portalScope: 'operations',
    keywords: [
      'drivers',
      'directory',
      'driver list',
      'compliance',
      'ratings',
      'active drivers',
    ],
  },
  {
    id: 'page-pending-drivers',
    title: 'Pending Driver Registrations',
    description:
      'Approve new driver registrations, background checks, and identity submissions.',
    category: 'page',
    path: '/pending-approvals?tab=drivers',
    portalScope: 'operations',
    keywords: [
      'pending',
      'approvals',
      'registrations',
      'driver applications',
      'onboarding',
    ],
  },
  {
    id: 'page-pending-documents',
    title: 'Pending Document Approvals',
    description:
      'Review and verify driver licenses, insurance policies, and COF documents.',
    category: 'page',
    path: '/pending-approvals?tab=documents',
    portalScope: 'operations',
    keywords: [
      'documents',
      'verification',
      'license',
      'insurance',
      'compliance',
      'cof',
    ],
  },
  {
    id: 'page-pending-vehicles',
    title: 'Pending Vehicle Requests',
    description:
      'Approve vehicle additions and replacement requests submitted by fleet managers.',
    category: 'page',
    path: '/pending-approvals?tab=vehicles',
    portalScope: 'operations',
    keywords: [
      'vehicles',
      'approvals',
      'fleet vehicles',
      'car approval',
      'inspection',
    ],
  },
  {
    id: 'page-deactivated-drivers',
    title: 'Deactivated Drivers Log',
    description:
      'View suspended or deactivated driver accounts and reinstatement options.',
    category: 'page',
    path: '/deactivated-drivers',
    portalScope: 'operations',
    keywords: ['deactivated', 'suspended', 'blocked drivers', 'reinstatement'],
  },
  {
    id: 'page-grant-admin',
    title: 'Grant Admin Access & Roles',
    description:
      'Assign administrative roles, fleet manager permissions, and corporate access.',
    category: 'page',
    path: '/grant-admin',
    portalScope: 'operations',
    keywords: [
      'grant admin',
      'roles',
      'permissions',
      'super admin',
      'fleet manager',
      'corporate admin',
    ],
  },
  {
    id: 'page-riders',
    title: 'Riders Directory',
    description:
      'Rider profiles, trip counts, referral handles, and customer support history.',
    category: 'page',
    path: '/riders',
    portalScope: 'operations',
    keywords: [
      'riders',
      'customers',
      'passengers',
      'accounts',
      'user directory',
    ],
  },
  {
    id: 'page-rides-activity',
    title: 'Rides Activity Log',
    description:
      'Monitor live trips, completed rides, dispatch statuses, and trip routes.',
    category: 'page',
    path: '/rides-activity',
    portalScope: 'operations',
    keywords: [
      'rides',
      'trips',
      'activity',
      'live rides',
      'completed rides',
      'dispatch',
    ],
  },
  {
    id: 'page-regular-rides',
    title: 'Normal & Fast Rides Activity',
    description:
      'Regular ridesharing and instant fast dispatch trip activity log.',
    category: 'page',
    path: '/rides-activity?scope=regular',
    portalScope: 'operations',
    keywords: ['normal rides', 'fast rides', 'regular trips', 'on-demand'],
  },
  {
    id: 'page-corporate-rides-log',
    title: 'Corporate Rides Activity Log',
    description:
      'System-wide corporate employee trips, cost centre allocations, and billing notes.',
    category: 'page',
    path: '/rides-activity?scope=corporate',
    portalScope: 'operations',
    keywords: [
      'corporate rides',
      'b2b trips',
      'company rides',
      'business travel',
    ],
  },
  {
    id: 'page-rides-calendar',
    title: 'Rides Calendar & Scheduling',
    description:
      'Dispatch calendar, scheduled shift pickups, and recurring rides matrix.',
    category: 'page',
    path: '/rides-calendar',
    portalScope: 'operations',
    keywords: [
      'calendar',
      'schedule',
      'shift pickups',
      'dispatch schedule',
      'booking matrix',
    ],
  },
  {
    id: 'page-finances',
    title: 'Finances & Revenue Control',
    description:
      'Financial ledger, driver earnings, net entitlements, and disbursement management.',
    category: 'page',
    path: '/finances',
    portalScope: 'operations',
    keywords: [
      'finances',
      'revenue',
      'disbursements',
      'payouts',
      'ledger',
      'earnings',
      'money',
    ],
  },
  {
    id: 'page-financial-positions',
    title: 'Driver Financial Positions',
    description:
      'Cash collected vs entitled balance breakdown for all platform drivers.',
    category: 'page',
    path: '/finances?tab=financial-positions',
    portalScope: 'operations',
    keywords: [
      'financial positions',
      'cash collected',
      'driver balances',
      'entitlements',
    ],
  },
  {
    id: 'page-disbursements',
    title: 'Driver Disbursements',
    description:
      'Bank payouts, mobile money disbursements, and payment references.',
    category: 'page',
    path: '/finances?tab=disbursements',
    portalScope: 'operations',
    keywords: [
      'disbursements',
      'payouts',
      'bank transfer',
      'mobile money',
      'settlements',
    ],
  },
  {
    id: 'page-all-transactions',
    title: 'All System Transactions',
    description:
      'Complete audit log of ride payments, refunds, wallet debits, and adjustments.',
    category: 'page',
    path: '/finances/transactions',
    portalScope: 'operations',
    keywords: [
      'transactions',
      'audit log',
      'payments',
      'refunds',
      'ledger entries',
    ],
  },
  {
    id: 'page-wallet-audit',
    title: 'Wallet Audit & Handles',
    description:
      'P2P wallet transfer audit, ECO handles search, and user wallet balances.',
    category: 'page',
    path: '/wallet-audit',
    portalScope: 'operations',
    keywords: [
      'wallet',
      'p2p transfers',
      'eco handles',
      'audit',
      'balances',
      'wallet search',
    ],
  },
  {
    id: 'page-promotions',
    title: 'Promotions & Promo Codes',
    description:
      'Create discount codes, referral bonuses, and promotional campaign rules.',
    category: 'page',
    path: '/promotions',
    portalScope: 'operations',
    keywords: [
      'promotions',
      'promo codes',
      'discounts',
      'vouchers',
      'campaigns',
      'referrals',
    ],
  },
  {
    id: 'page-driver-promotions',
    title: 'Driver Promotions',
    description: 'Manage campaigns and rewards for drivers.',
    category: 'page',
    path: '/driver-promotions',
    portalScope: 'operations',
    superAdminOnly: true,
    keywords: ['driver promotions', 'driver campaigns', 'short rides champion', 'most rides'],
  },
  {
    id: 'page-rewards',
    title: 'Rewards',
    description:
      'Manage signup rewards, rider awards, raffles and allocation reviews.',
    category: 'page',
    path: '/rewards',
    portalScope: 'operations',
    keywords: [
      'special rewards',
      'signup rewards',
      'raffles',
      'allocations',
      'ride credit',
    ],
  },
  {
    id: 'page-referrals',
    title: 'Referrals',
    description:
      'Track referral codes, referrers, referred riders and credited rewards.',
    category: 'page',
    path: '/referrals',
    portalScope: 'operations',
    keywords: ['referrals', 'referrer', 'invites', 'referral rewards'],
  },
  {
    id: 'table-referrals-list',
    title: 'Referrals Table',
    description: 'Search and audit all referral events and reward amounts.',
    category: 'table',
    path: '/referrals',
    targetElementId: 'table-referrals-list',
    portalScope: 'operations',
    keywords: ['referrals', 'codes', 'rewards', 'credited', 'pending'],
  },
  {
    id: 'page-marketing-showcases',
    title: 'Marketing Showcases',
    description:
      'Hot-swap Rider App marketing cards, banner graphics, and showcase CTAs.',
    category: 'page',
    path: '/marketing-showcases',
    portalScope: 'operations',
    keywords: [
      'marketing showcases',
      'banners',
      'cards',
      'rider app hero',
      'showcase',
    ],
  },
  {
    id: 'page-fleets',
    title: 'Fleets Directory',
    description:
      'Fleet partner organizations, vehicle quotas, and fleet manager allocations.',
    category: 'page',
    path: '/fleets',
    portalScope: 'operations',
    keywords: ['fleets', 'fleet partners', 'vehicle quotas', 'fleet managers'],
  },
  {
    id: 'page-places',
    title: 'All places',
    description:
      'Places that riders asked for, with our names for them and places without a name.',
    category: 'page',
    path: '/places',
    portalScope: 'operations',
    keywords: ['places', 'place names', 'without a name', 'pickups', 'map'],
  },
  {
    id: 'page-corporate',
    title: 'Corporate Accounts Directory',
    description:
      'Manage enterprise clients, corporate billing terms, and credit limits.',
    category: 'page',
    path: '/corporate',
    portalScope: 'operations',
    keywords: [
      'corporate',
      'enterprise',
      'companies',
      'corporate accounts',
      'b2b',
    ],
  },
  {
    id: 'page-super-admin',
    title: 'Super Admin Control',
    description:
      'Platform security controls, system administrator identities, and audit trails.',
    category: 'page',
    path: '/super-admin',
    portalScope: 'operations',
    keywords: [
      'super admin',
      'security',
      'admin keys',
      'system control',
      'privileges',
    ],
  },
  {
    id: 'page-system-configs',
    title: 'System Configurations & Limits',
    description:
      'Live dynamic pricing settings, GCP Maps quotas, and driver app version policy.',
    category: 'page',
    path: '/system-configs',
    portalScope: 'operations',
    keywords: [
      'system configs',
      'pricing factors',
      'gcp limits',
      'driver version policy',
      'settings',
    ],
  },
  {
    id: 'page-messages',
    title: 'System Messages',
    description:
      'System notifications, admin alerts, and recorded API and client errors.',
    category: 'page',
    path: '/messages/system',
    portalScope: 'all',
    keywords: ['messages', 'notifications', 'inbox', 'system', 'alerts'],
  },
  {
    id: 'page-marketing-messages',
    title: 'Marketing Messages',
    description:
      'Sent custom messages to drivers and riders, with delivery history.',
    category: 'page',
    path: '/messages/marketing',
    portalScope: 'operations',
    keywords: [
      'marketing messages',
      'sent messages',
      'compose message',
      'sms',
      'broadcasts',
      'campaigns',
    ],
  },
  {
    id: 'page-admin-actions',
    title: 'Admin Actions',
    description:
      'Log of every administrator action with prior entity state, actor, comments and attachments.',
    category: 'page',
    path: '/admin-actions',
    portalScope: 'operations',
    keywords: [
      'admin actions',
      'audit log',
      'audit trail',
      'history',
      'who changed',
    ],
  },
  {
    id: 'page-external-balances',
    title: 'External Balances',
    description:
      'Resend email allowances, Google Maps quotas and SMS wallet credit.',
    category: 'page',
    path: '/external-balances',
    portalScope: 'operations',
    keywords: [
      'resend',
      'emails',
      'quotas',
      'balance',
      'maps',
      'places',
      'routes',
      'africas talking',
    ],
  },
  {
    id: 'page-criticality-centre',
    title: 'Critical Incidents & Escalations',
    description:
      'Safety incidents, emergency SOS alerts, and critical dispute resolution.',
    category: 'page',
    path: '/criticality-centre',
    portalScope: 'operations',
    keywords: [
      'criticality',
      'safety',
      'sos',
      'incidents',
      'escalations',
      'emergencies',
    ],
  },
  {
    id: 'page-account-settings',
    title: 'Account Settings & Profile',
    description:
      'Personal admin credentials, password updates, and profile picture portal.',
    category: 'page',
    path: '/account',
    portalScope: 'all',
    keywords: ['account', 'profile', 'password', 'credentials', 'avatar'],
  },

  // Corporate Portal Pages
  {
    id: 'page-corporate-profile',
    title: 'Company Profile & Hub Artwork',
    description:
      'Manage company branding, Rider app hub decoration artwork, and contact info.',
    category: 'page',
    path: '/company-detail',
    portalScope: 'corporate',
    keywords: [
      'company profile',
      'branding',
      'hub artwork',
      'decoration image',
      'corporate info',
    ],
  },
  {
    id: 'page-corporate-rides',
    title: 'Company Ride History',
    description:
      'Filterable log of all employee rides, cost centres, and trip receipts.',
    category: 'page',
    path: '/company-rides',
    portalScope: 'corporate',
    keywords: [
      'company rides',
      'ride history',
      'employee trips',
      'cost centre',
      'receipts',
    ],
  },
  {
    id: 'page-corporate-spending',
    title: 'Departmental Spending Breakdown',
    description:
      'Monthly expenditure analytics grouped by department and cost centre.',
    category: 'page',
    path: '/company-spending',
    portalScope: 'corporate',
    keywords: [
      'spending',
      'departmental spending',
      'analytics',
      'budget breakdown',
      'expenses',
    ],
  },
  {
    id: 'page-corporate-employees',
    title: 'Corporate Employees Roster',
    description:
      'Add, import, and manage employee accounts, allowance caps, and access.',
    category: 'page',
    path: '/company-employees',
    portalScope: 'corporate',
    keywords: ['employees', 'staff', 'allowance caps', 'roster', 'workforce'],
  },
  {
    id: 'page-corporate-drivers',
    title: 'Preferred Drivers Pool',
    description:
      'Dedicated drivers allocated to service company corporate rides.',
    category: 'page',
    path: '/company-drivers',
    portalScope: 'corporate',
    keywords: [
      'preferred drivers',
      'allocated drivers',
      'dispatch pool',
      'company drivers',
    ],
  },
  {
    id: 'page-corporate-policies',
    title: 'Corporate Policies & Budgets',
    description:
      'Configure ride policies, cost centres, budgets, and approval thresholds.',
    category: 'page',
    path: '/company-policies',
    portalScope: 'corporate',
    keywords: ['policies', 'budgets', 'cost centres', 'approvals', 'rules'],
  },
  {
    id: 'page-corporate-billing',
    title: 'Corporate Billing & Invoices',
    description:
      'Monthly billing summaries, digital logbook downloads, and invoice payments.',
    category: 'page',
    path: '/company-billing',
    portalScope: 'corporate',
    keywords: [
      'billing',
      'invoices',
      'logbooks',
      'payments',
      'financial reports',
    ],
  },

  // ==========================================
  // TABLES & DATA SURFACES INDEX (WITH SEARCH KEYS)
  // ==========================================

  // Finances Page Tables
  {
    id: 'table-finance-overview',
    title: 'Finances Summary Table',
    description:
      'Revenue summary, gross fare, net entitled balance, and mature payouts.',
    category: 'table',
    path: '/finances',
    targetElementId: 'table-finance-overview',
    portalScope: 'operations',
    keywords: [
      'finances summary',
      'revenue summary',
      'gross fare',
      'net entitled',
      'finance table',
    ],
  },
  {
    id: 'table-driver-financial-positions',
    title: 'Driver Financial Positions Table',
    description:
      'Driver cash collections, platform commission dues, and entitled balances.',
    category: 'table',
    path: '/finances?tab=financial-positions',
    targetElementId: 'table-driver-financial-positions',
    portalScope: 'operations',
    keywords: [
      'driver financial positions',
      'cash collected',
      'driver balances',
      'commission dues',
    ],
  },
  {
    id: 'table-driver-disbursements',
    title: 'Driver Disbursements Table',
    description:
      'Bank payouts, mobile money disbursements, and clearance references.',
    category: 'table',
    path: '/finances?tab=disbursements',
    targetElementId: 'table-driver-disbursements',
    portalScope: 'operations',
    keywords: [
      'driver disbursements',
      'payouts table',
      'settlement log',
      'bank transfers',
    ],
  },

  // Wallet Audit Tables
  {
    id: 'table-wallet-search-results',
    title: 'User Wallets Directory Table',
    description:
      'User handles, wallet balance audit, and account status indicators.',
    category: 'table',
    path: '/wallet-audit',
    targetElementId: 'table-wallet-search-results',
    portalScope: 'operations',
    keywords: [
      'user wallets',
      'wallets directory',
      'handle search',
      'wallet balances',
    ],
  },
  {
    id: 'table-wallet-ledger-audit',
    title: 'Wallet Transaction Audit Ledger Table',
    description: 'Read-only log of P2P transfers, top-ups, and wallet debits.',
    category: 'table',
    path: '/wallet-audit',
    targetElementId: 'table-wallet-ledger-audit',
    portalScope: 'operations',
    keywords: [
      'wallet audit ledger',
      'p2p transactions',
      'top-up log',
      'transfer ledger',
    ],
  },

  // All Transactions Table
  {
    id: 'table-all-transactions',
    title: 'All System Transactions Table',
    description:
      'System-wide ledger of payments, refunds, and corporate allocations.',
    category: 'table',
    path: '/finances/transactions',
    targetElementId: 'table-all-transactions',
    portalScope: 'operations',
    keywords: [
      'all transactions',
      'transaction log',
      'system ledger',
      'payment history',
    ],
  },

  // Drivers Directory Table
  {
    id: 'table-drivers-directory',
    title: 'Drivers Directory Table',
    description:
      'Registered drivers, ratings, vehicle info, and compliance statuses.',
    category: 'table',
    path: '/drivers',
    targetElementId: 'table-drivers-directory',
    portalScope: 'operations',
    keywords: [
      'drivers directory',
      'drivers table',
      'active drivers',
      'driver list',
    ],
  },

  // Approvals Tables
  {
    id: 'table-pending-driver-approvals',
    title: 'Pending Driver Registrations Table',
    description:
      'Newly registered driver accounts requiring background check and approval.',
    category: 'table',
    path: '/pending-approvals?tab=drivers',
    targetElementId: 'table-pending-driver-approvals',
    portalScope: 'operations',
    keywords: [
      'pending driver approvals',
      'driver applications',
      'registration approvals',
    ],
  },
  {
    id: 'table-pending-document-approvals',
    title: 'Pending Document Approvals Table',
    description:
      'Driver license, insurance policies, and COF documents awaiting review.',
    category: 'table',
    path: '/pending-approvals?tab=documents',
    targetElementId: 'table-pending-document-approvals',
    portalScope: 'operations',
    keywords: [
      'pending document approvals',
      'licenses',
      'insurance',
      'cof documents',
    ],
  },
  {
    id: 'table-vehicle-approvals',
    title: 'Pending Vehicle Requests Table',
    description:
      'Vehicle addition and replacement requests submitted by fleet managers.',
    category: 'table',
    path: '/pending-approvals?tab=vehicles',
    targetElementId: 'table-vehicle-approvals',
    portalScope: 'operations',
    keywords: ['pending vehicle requests', 'vehicle approvals', 'fleet cars'],
  },

  // Deactivated Drivers Table
  {
    id: 'table-deactivated-drivers',
    title: 'Deactivated Drivers Log Table',
    description:
      'Deactivated or suspended driver accounts with suspension reasons.',
    category: 'table',
    path: '/deactivated-drivers',
    targetElementId: 'table-deactivated-drivers',
    portalScope: 'operations',
    keywords: [
      'deactivated drivers table',
      'suspended drivers',
      'blocked accounts',
    ],
  },

  // Grant Admin Table
  {
    id: 'table-granted-admin-accounts',
    title: 'Administrative Roles & Grants Table',
    description:
      'Listing of administrative accounts, access tiers, and grant history.',
    category: 'table',
    path: '/grant-admin',
    targetElementId: 'table-granted-admin-accounts',
    portalScope: 'operations',
    keywords: [
      'admin grants table',
      'administrative roles',
      'granted accounts',
      'privileges',
    ],
  },

  // Riders Directory Table
  {
    id: 'table-riders-directory',
    title: 'Riders Directory Table',
    description:
      'Registered riders, trip totals, referral codes, and status pills.',
    category: 'table',
    path: '/riders',
    targetElementId: 'table-riders-directory',
    portalScope: 'operations',
    keywords: [
      'riders directory',
      'riders table',
      'passengers list',
      'rider accounts',
    ],
  },

  // Rides Activity Table
  {
    id: 'table-rides-activity-log',
    title: 'Rides Activity Log Table',
    description:
      'Live and historical trips across regular, fast, and corporate rides.',
    category: 'table',
    path: '/rides-activity',
    targetElementId: 'table-rides-activity-log',
    portalScope: 'operations',
    keywords: [
      'rides activity log',
      'trips table',
      'live rides log',
      'ride history',
    ],
  },

  // Dispatch Calendar Table
  {
    id: 'table-calendar-scheduled-rides',
    title: 'Scheduled Rides Matrix Table',
    description:
      'Scheduled shift pickups, recurring trips, and assigned driver matrix.',
    category: 'table',
    path: '/rides-calendar',
    targetElementId: 'table-calendar-scheduled-rides',
    portalScope: 'operations',
    keywords: [
      'scheduled rides table',
      'dispatch calendar',
      'shift pickups',
      'booking schedule',
    ],
  },

  // Promotions Tables
  {
    id: 'table-promotions-list',
    title: 'Promotions Management Table',
    description:
      'Active and archived promo codes, discount rates, and validity rules.',
    category: 'table',
    path: '/promotions',
    targetElementId: 'table-promotions-list',
    portalScope: 'operations',
    keywords: [
      'promotions list',
      'promo codes table',
      'discounts table',
      'vouchers',
    ],
  },
  {
    id: 'table-promo-redemptions',
    title: 'Promotion Redemptions Table',
    description:
      'Rider promo redemptions history and promotional discount expenditures.',
    category: 'table',
    path: '/promotions',
    targetElementId: 'table-promo-redemptions',
    portalScope: 'operations',
    keywords: [
      'promo redemptions table',
      'redemption history',
      'discount spending',
    ],
  },

  // Marketing Showcases Table
  {
    id: 'table-marketing-showcases',
    title: 'Marketing Showcases Table',
    description:
      'Hero marketing cards, dynamic scales, artwork URLs, and CTA targets.',
    category: 'table',
    path: '/marketing-showcases',
    targetElementId: 'table-marketing-showcases',
    portalScope: 'operations',
    keywords: [
      'marketing showcases table',
      'marketing cards',
      'showcase banners',
    ],
  },

  // Fleets Directory Table
  {
    id: 'table-fleets-directory',
    title: 'Fleet Operators Table',
    description:
      'Fleet partner companies, vehicle quotas, and fleet manager contacts.',
    category: 'table',
    path: '/fleets',
    targetElementId: 'table-fleets-directory',
    portalScope: 'operations',
    keywords: ['fleets directory table', 'fleet partners', 'fleet operators'],
  },

  // All places Table
  {
    id: 'table-places',
    title: 'All places Table',
    description:
      'Requested places with their city, requests, different riders and state.',
    category: 'table',
    path: '/places',
    targetElementId: 'table-places',
    portalScope: 'operations',
    keywords: ['places table', 'place names', 'suggested names', 'hidden'],
  },

  // Corporate Companies Directory Table
  {
    id: 'table-corporate-companies',
    title: 'Corporate Companies Directory Table',
    description:
      'Enterprise client accounts, billing cycles, employee counts, and credit limits.',
    category: 'table',
    path: '/corporate',
    targetElementId: 'table-corporate-companies',
    portalScope: 'operations',
    keywords: [
      'corporate companies table',
      'enterprise accounts',
      'company list',
    ],
  },

  // Corporate Company Detail Tables
  {
    id: 'table-corporate-invoices',
    title: 'Corporate Invoices Table',
    description:
      'Immutable billing invoices, period ride counts, distance, and balance due.',
    category: 'table',
    path: '/corporate/:companyId',
    targetElementId: 'table-corporate-invoices',
    portalScope: 'all',
    keywords: [
      'corporate invoices table',
      'invoices',
      'billing documents',
      'logbooks',
    ],
  },
  {
    id: 'table-corporate-payment-reconciliation',
    title: 'Corporate Payment Reconciliation Table',
    description:
      'Corporate bank payments, transaction references, allocation credit, and clearance.',
    category: 'table',
    path: '/corporate/:companyId',
    targetElementId: 'table-corporate-payment-reconciliation',
    portalScope: 'all',
    keywords: [
      'payment reconciliation table',
      'bank payments',
      'clearance',
      'reconciliation',
    ],
  },
  {
    id: 'table-corporate-allocated-drivers',
    title: 'Allocated Corporate Drivers Table',
    description:
      'Dispatch pool of preferred drivers assigned to service corporate rides.',
    category: 'table',
    path: '/corporate/:companyId',
    targetElementId: 'table-corporate-allocated-drivers',
    portalScope: 'all',
    keywords: ['allocated drivers table', 'preferred drivers', 'dispatch pool'],
  },
  {
    id: 'table-corporate-travel-policy',
    title: 'Travel Policy & Billing Rates Table',
    description:
      'Custom per-kilometer billing rates, VAT settings, and maximum fare caps.',
    category: 'table',
    path: '/corporate/:companyId',
    targetElementId: 'table-corporate-travel-policy',
    portalScope: 'all',
    keywords: ['travel policy table', 'billing rates', 'vat rate', 'fare caps'],
  },

  // Corporate Admin Portal Tables
  {
    id: 'table-corporate-recent-rides',
    title: 'Recent Corporate Rides Table',
    description: 'Latest employee trips billed to the corporate account.',
    category: 'table',
    path: '/',
    targetElementId: 'table-corporate-recent-rides',
    portalScope: 'corporate',
    keywords: [
      'recent corporate rides',
      'latest employee trips',
      'dashboard rides table',
    ],
  },
  {
    id: 'table-corporate-ride-history',
    title: 'Corporate Ride History Table',
    description:
      'Detailed record of employee trips, cost centres, ride purposes, and fares.',
    category: 'table',
    path: '/company-rides',
    targetElementId: 'table-corporate-ride-history',
    portalScope: 'corporate',
    keywords: [
      'corporate ride history',
      'employee rides table',
      'trip receipts',
    ],
  },
  {
    id: 'table-corporate-finance-invoices',
    title: 'Corporate Billed Invoices Table',
    description:
      'Monthly company invoices, digital logbook downloads, and payment statuses.',
    category: 'table',
    path: '/company-billing',
    targetElementId: 'table-corporate-finance-invoices',
    portalScope: 'corporate',
    keywords: [
      'corporate billed invoices',
      'billing invoices table',
      'logbook downloads',
    ],
  },
  {
    id: 'table-corporate-employees-list',
    title: 'Corporate Employees Table',
    description:
      'Registered corporate riders, allowance limits, departments, and activation toggles.',
    category: 'table',
    path: '/company-employees',
    targetElementId: 'table-corporate-employees-list',
    portalScope: 'corporate',
    keywords: [
      'corporate employees table',
      'staff list',
      'employee allowances',
    ],
  },
  {
    id: 'table-corporate-preferred-drivers',
    title: 'Corporate Preferred Drivers Table',
    description: 'Assigned drivers eligible to serve corporate trips.',
    category: 'table',
    path: '/company-drivers',
    targetElementId: 'table-corporate-preferred-drivers',
    portalScope: 'corporate',
    keywords: [
      'corporate preferred drivers',
      'eligible drivers table',
      'allocated pool',
    ],
  },
  {
    id: 'table-corporate-department-spending',
    title: 'Departmental Spending Table',
    description:
      'Monthly ride spend breakdown grouped by cost centre and department.',
    category: 'table',
    path: '/company-spending',
    targetElementId: 'table-corporate-department-spending',
    portalScope: 'corporate',
    keywords: [
      'departmental spending table',
      'cost centre spending',
      'budget breakdown',
    ],
  },
  {
    id: 'table-corporate-cost-centres',
    title: 'Corporate Cost Centres Table',
    description: 'Registered cost centres, project codes, and accounting tags.',
    category: 'table',
    path: '/company-policies',
    targetElementId: 'table-corporate-cost-centres',
    portalScope: 'corporate',
    keywords: [
      'corporate cost centres table',
      'accounting codes',
      'project codes',
    ],
  },
  {
    id: 'table-corporate-budgets',
    title: 'Corporate Budgets Table',
    description:
      'Departmental budget caps, spending limits, and enforcement modes.',
    category: 'table',
    path: '/company-policies',
    targetElementId: 'table-corporate-budgets',
    portalScope: 'corporate',
    keywords: ['corporate budgets table', 'budget caps', 'spending limits'],
  },
  {
    id: 'table-corporate-approvals',
    title: 'Corporate Trip Approvals Table',
    description: 'Pending and decided trip authorization requests.',
    category: 'table',
    path: '/company-policies',
    targetElementId: 'table-corporate-approvals',
    portalScope: 'corporate',
    keywords: [
      'corporate trip approvals',
      'approval requests table',
      'ride approvals',
    ],
  },
  {
    id: 'table-corporate-shift-manifests',
    title: 'Shift Transport Manifests Table',
    description:
      'Scheduled employee shift pickups, stops, and driver assignments.',
    category: 'table',
    path: '/company-workforce',
    targetElementId: 'table-corporate-shift-manifests',
    portalScope: 'corporate',
    keywords: [
      'shift transport manifests',
      'employee shuttle table',
      'workforce pickups',
    ],
  },
  {
    id: 'table-corporate-guest-trips',
    title: 'Guest Ride Links Table',
    description:
      'Generated guest dispatch passes, spend caps, and pickup instructions.',
    category: 'table',
    path: '/company-workforce',
    targetElementId: 'table-corporate-guest-trips',
    portalScope: 'corporate',
    keywords: ['guest ride links', 'guest trips table', 'visitor passes'],
  },

  // System Configs & Super Admin Tables
  {
    id: 'table-system-configs-keys',
    title: 'System Configuration Keys Table',
    description:
      'Live system key-value configuration overrides, dynamic pricing factors, and feature flags.',
    category: 'table',
    path: '/system-configs',
    targetElementId: 'table-system-configs-keys',
    portalScope: 'operations',
    keywords: [
      'system configuration keys',
      'pricing settings',
      'gcp limits',
      'config table',
    ],
  },
  {
    id: 'table-system-configs-audit',
    title: 'System Configurations Audit Log Table',
    description:
      'Administrative configuration mutation timeline and audit records.',
    category: 'table',
    path: '/system-configs',
    targetElementId: 'table-system-configs-audit',
    portalScope: 'operations',
    keywords: [
      'system configs audit',
      'configuration timeline',
      'mutation log',
    ],
  },
  {
    id: 'table-super-admin-users',
    title: 'System Administrator Accounts Table',
    description:
      'Platform super-admin credentials, privileged roles, and access logs.',
    category: 'table',
    path: '/super-admin',
    targetElementId: 'table-super-admin-users',
    portalScope: 'operations',
    keywords: [
      'super admin users',
      'administrator accounts',
      'system roles table',
    ],
  },
  {
    id: 'table-admin-messages',
    title: 'System Messages Log Table',
    description: 'System notification logs and unread alerts.',
    category: 'table',
    path: '/messages/system',
    targetElementId: 'table-admin-messages',
    portalScope: 'all',
    keywords: ['admin messages log', 'notifications table', 'system alerts'],
  },
  {
    id: 'table-admin-sent-messages',
    title: 'Marketing Messages Sent Table',
    description: 'Sent custom messages with recipient and delivery counts.',
    category: 'table',
    path: '/messages/marketing?tab=sent',
    targetElementId: 'table-admin-sent-messages',
    portalScope: 'operations',
    keywords: ['sent messages table', 'campaigns', 'delivery history'],
  },
  {
    id: 'table-criticality-cases',
    title: 'Critical Incidents & Escalations Table',
    description:
      'Active emergency alerts, driver safety reports, and resolution statuses.',
    category: 'table',
    path: '/criticality-centre',
    targetElementId: 'table-criticality-cases',
    portalScope: 'operations',
    keywords: [
      'criticality cases table',
      'safety incidents',
      'emergency sos log',
    ],
  },
];

export function getSearchItems(
  isCorporate: boolean,
  user?: Parameters<typeof hasAdminTier>[0],
): SearchItem[] {
  const currentScope: PortalScopeType = isCorporate
    ? 'corporate'
    : 'operations';
  return SEARCH_REGISTRY.filter(
    (item) =>
      (item.portalScope === 'all' || item.portalScope === currentScope) &&
      (!item.superAdminOnly || hasAdminTier(user, 'super_admin')),
  );
}

export function highlightAndScrollToTable(targetElementId: string): void {
  let attempts = 0;
  const maxAttempts = 15;

  const attemptScroll = () => {
    const element = document.getElementById(targetElementId);
    if (element) {
      element.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
      element.classList.remove('search-target-highlight');
      // Trigger reflow to restart animation
      void element.offsetWidth;
      element.classList.add('search-target-highlight');

      setTimeout(() => {
        element.classList.remove('search-target-highlight');
      }, 2600);
    } else if (attempts < maxAttempts) {
      attempts++;
      setTimeout(attemptScroll, 120);
    }
  };

  attemptScroll();
}

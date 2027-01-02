import axios from 'axios';

const hotspotVisualizations = ['hotspots', 'visualization'] as const;

export const adminPollingTiers = {
  realtime: 15_000,
  frequent: 30_000,
  queue: 45_000,
  standard: 60_000,
  slow: 5 * 60_000,
} as const;

export function shouldRetryAdminQuery(
  failureCount: number,
  error: unknown,
): boolean {
  if (
    failureCount >= 1 ||
    !axios.isAxiosError(error) ||
    axios.isCancel(error)
  ) {
    return false;
  }

  if (!error.response) {
    return true;
  }

  return error.response.status === 408 || error.response.status === 429;
}

export const adminQueryKeys = {
  analytics: {
    all: ['adminAnalytics'] as const,
    catalogue: ['adminAnalytics', 'catalogue'] as const,
    table: (execution: unknown) =>
      ['adminAnalytics', 'table', execution] as const,
    graph: (execution: unknown, key: string) =>
      ['adminAnalytics', 'graph', execution, key] as const,
    exports: (page: number, pageSize: number) =>
      ['adminAnalytics', 'exports', page, pageSize] as const,
  },
  adminActions: {
    all: ['adminActions'] as const,
    list: (query: unknown) => ['adminActions', query] as const,
  },
  rideActivity: {
    all: ['adminRidesActivity'] as const,
    list: (query: unknown) => ['adminRidesActivity', query] as const,
    liveLocations: (rideIds: readonly string[]) =>
      ['adminRidesActivity', 'liveLocations', rideIds] as const,
    speedLog: (rideId: string) =>
      ['adminRidesActivity', 'speedLog', rideId] as const,
    passengers: (rideId: string) =>
      ['adminRidesActivity', 'passengers', rideId] as const,
    restorePreview: (rideId: string) =>
      ['adminRidesActivity', 'restorePreview', rideId] as const,
  },
  shell: {
    all: ['adminShell'] as const,
    summary: ['adminShell', 'summary'] as const,
    pendingApprovals: ['adminShell', 'pendingApprovals'] as const,
    pendingDocuments: ['adminShell', 'pendingDocuments'] as const,
    pendingCorporateRequests: [
      'adminShell',
      'pendingCorporateRequests',
    ] as const,
    pendingVehicleRequests: ['adminShell', 'pendingVehicleRequests'] as const,
    upcomingCalendar: ['adminShell', 'upcomingCalendar'] as const,
  },
  stats: {
    all: ['adminStats'] as const,
  },
  drivers: {
    all: ['drivers'] as const,
    leaderboard: (period: string) =>
      ['drivers', 'leaderboard', period] as const,
    list: (query: unknown) => ['drivers', query] as const,
    byId: (id: string | undefined) => ['driver', id] as const,
    mapLocations: (query: unknown) =>
      ['drivers', 'mapLocations', query] as const,
    trackingSnapshot: (id: string | undefined) =>
      ['drivers', 'trackingSnapshot', id] as const,
    appSettings: (id: string | undefined) =>
      ['drivers', 'appSettings', id] as const,
    pending: ['pendingDrivers'] as const,
    pendingCount: ['pendingDriversCount'] as const,
  },
  riders: {
    all: ['riders'] as const,
    list: (query: unknown) => ['riders', query] as const,
    byId: (id: string | null | undefined) => ['rider', id] as const,
  },
  compliance: {
    pendingDocuments: ['pendingDocuments'] as const,
    pendingDocumentsCount: ['pendingDocumentsCount'] as const,
  },
  corporate: {
    overview: (actorId: string, companyId: string, query: unknown) =>
      ['adminCompany', actorId, companyId, 'overview', query] as const,
    health: (actorId: string, companyId: string, query: unknown) =>
      ['adminCompany', actorId, companyId, 'health', query] as const,
    requests: ['corporateDriverRequests'] as const,
    requestsByStatus: (status: string) =>
      ['corporateDriverRequests', status] as const,
    pendingRequestsCount: ['corporateDriverRequestsCount', 'pending'] as const,
  },
  vehicles: {
    register: ['vehicleRegister'] as const,
    registerPage: (params: unknown) => ['vehicleRegister', params] as const,
    activity: (id: string) => ['vehicleActivity', id] as const,
    activityPage: (id: string, pages: unknown) =>
      ['vehicleActivity', id, pages] as const,
    requests: ['vehicleRequests'] as const,
    requestsByScope: (scope: string) => ['vehicleRequests', scope] as const,
  },
  dashboard: {
    liveRides: ['adminLiveRides'] as const,
    mapPositions: (limit: number, liveOnly: boolean) =>
      ['adminRideMapPositions', limit, liveOnly] as const,
    pulse: ['adminPulse'] as const,
    growthFinance: (days: number) => ['adminGrowthFinance', days] as const,
    promoStats: (days: number) => ['adminPromoStats', days] as const,
    charts: (days: number) => ['adminCharts', days] as const,
  },
  hotspots: {
    all: ['hotspots'] as const,
    visualizations: hotspotVisualizations,
    visualization: (params: unknown) =>
      [...hotspotVisualizations, params] as const,
    previousVisualization: (params: unknown) =>
      [...hotspotVisualizations, 'previous-period', params] as const,
    summary: (params?: unknown) =>
      ['hotspots', 'summary', params ?? null] as const,
  },
  configs: {
    system: ['systemConfigs'] as const,
    pricing: ['pricingRules'] as const,
    catalogue: ['configCatalogue'] as const,
    paymentProviders: ['paymentProviders'] as const,
    smsProviders: ['smsProviders'] as const,
    systemChangelog: (key: string | null) =>
      ['systemConfigChangelog', key] as const,
    pricingChangelog: (id: string | null) =>
      ['pricingRuleChangelog', id] as const,
    driverAppVersionPolicy: ['driverAppVersionPolicy'] as const,
    serviceStatus: ['serviceStatus'] as const,
    serverLoad: (range: string) => ['serverLoad', range] as const,
    mapsLimits: ['googleMapsLimits'] as const,
    resendUsage: ['resendUsage'] as const,
    singleSystem: (key: string) => ['systemConfig', key] as const,
  },
  places: {
    lists: ['adminPlaces', 'list'] as const,
    list: (query: unknown) => ['adminPlaces', 'list', query] as const,
    detail: (id: string, scope: unknown) =>
      ['adminPlaces', 'detail', id, scope] as const,
  },
  vehicleShares: {
    all: ['vehicleShareReviews'] as const,
    list: (actorId: string | undefined, params: unknown) =>
      ['vehicleShareReviews', actorId, params] as const,
  },
  approvalAssignments: {
    all: ['approvalAssignments'] as const,
    list: (kind: string) => ['approvalAssignments', 'list', kind] as const,
    actors: (kind: string) => ['approvalAssignments', 'actors', kind] as const,
  },
  documents: {
    link: (slug: string) => ['adminDocumentLink', slug] as const,
  },
  messages: {
    all: ['adminMessages'] as const,
    list: (limit: number, offset: number) =>
      ['adminMessages', 'list', limit, offset] as const,
    unreadCount: ['adminMessages', 'unreadCount'] as const,
    summary: ['adminMessages', 'summary'] as const,
    smsActivity: (month: string) =>
      ['adminMessages', 'smsActivity', month] as const,
    providerBalance: ['adminMessages', 'providerBalance'] as const,
    campaigns: (page: number, pageSize: number) =>
      ['adminMessages', 'campaigns', page, pageSize] as const,
    campaign: (campaignId: string | null) =>
      ['adminMessages', 'campaign', campaignId] as const,
    campaignPreview: (params: unknown) =>
      ['adminMessageCampaignPreview', params] as const,
    routes: ['adminMessages', 'routes'] as const,
    recipients: (
      audience: string,
      search: string,
      includeInactive: boolean,
      page: number,
    ) =>
      [
        'adminMessages',
        'recipients',
        audience,
        search,
        includeInactive,
        page,
      ] as const,
  },
  externalBalances: {
    alerts: ['adminExternalBalances', 'alerts'] as const,
  },
  liveChat: {
    all: ['adminLiveChat'] as const,
    directory: ['adminLiveChat', 'directory'] as const,
    conversations: ['adminLiveChat', 'conversations'] as const,
    allMessages: ['adminLiveChat', 'messages'] as const,
    messages: (conversationId: string | null) =>
      ['adminLiveChat', 'messages', conversationId] as const,
    pushPublicKey: ['adminLiveChat', 'pushPublicKey'] as const,
  },
  finances: {
    overview: (fromUtc: string | undefined, toUtc: string | undefined) =>
      ['financeOverview', fromUtc, toUtc] as const,
    ledger: (
      category: string,
      filter: string | undefined,
      fromUtc: string | undefined,
      toUtc: string | undefined,
      page: number,
    ) =>
      ['adminFinanceLedger', category, filter, fromUtc, toUtc, page] as const,
    driverDetail: (
      reference: string | null | undefined,
      fromUtc: string | undefined,
      toUtc: string | undefined,
    ) => ['driverLedgerDetail', reference, fromUtc, toUtc] as const,
  },
  wallets: {
    all: ['adminWallets'] as const,
    search: (query: unknown) => ['adminWallets', 'search', query] as const,
    audit: (userId: string | null, filters: unknown) =>
      ['adminWallets', 'audit', userId, filters] as const,
  },
  calendar: {
    all: ['adminCalendar'] as const,
    companyTasks: (actorId: string, companyId: string) =>
      ['adminCalendar', 'companyTasks', actorId, companyId] as const,
    range: (fromDate: string, toDate: string, status: string) =>
      ['adminCalendar', 'range', fromDate, toDate, status] as const,
    window: (fromDate: string, toDate: string) =>
      ['adminCalendar', 'window', fromDate, toDate] as const,
    upcoming: (limit: number) => ['adminCalendar', 'upcoming', limit] as const,
    meeting: (meetingId: string) =>
      ['adminCalendar', 'meeting', meetingId] as const,
    task: (taskId: string) => ['adminCalendar', 'task', taskId] as const,
    pendingDrivers: ['adminCalendar', 'pendingDrivers'] as const,
    assignableAdmins: ['adminCalendar', 'assignableAdmins'] as const,
  },
  corporateAdmin: {
    profile: ['corporateAdmin', 'profile'] as const,
    stats: ['corporateStats'] as const,
    companies: ['companies'] as const,
    companyUsers: (companyId: string) => ['companyUsers', companyId] as const,
    csvImports: (companyId: string) => ['csvImports', companyId] as const,
    overview: (query: unknown) =>
      ['corporateAdmin', 'overview', query] as const,
    rides: (query: unknown) => ['corporateAdmin', 'rides', query] as const,
    employees: (query: unknown) =>
      ['corporateAdmin', 'employees', query] as const,
    spending: (query: unknown) =>
      ['corporateAdmin', 'spending', query] as const,
    drivers: (query: unknown) => ['corporateAdmin', 'drivers', query] as const,
    allocatedDrivers: ['corporateAdmin', 'allocatedDrivers'] as const,
    policy: ['corporateAdmin', 'policy'] as const,
    costCentres: ['corporateAdmin', 'costCentres'] as const,
    budgets: ['corporateAdmin', 'budgets'] as const,
    approvals: (status: string) =>
      ['corporateAdmin', 'approvals', status] as const,
    billing: ['corporateAdmin', 'billing'] as const,
    billingRange: (query: unknown) =>
      ['corporateAdmin', 'billing', query] as const,
    sustainability: ['corporateAdmin', 'sustainability'] as const,
    sustainabilityRange: (query: unknown) =>
      ['corporateAdmin', 'sustainability', query] as const,
    anomalies: (status: string) =>
      ['corporateAdmin', 'anomalies', status] as const,
  },
} as const;

/**
 * By default the library holds an action back while the browser is offline and sends it by itself when the network
 * returns. Nobody expects a deactivation or a payout then, so an action fails at once instead.
 */
export const adminMutationDefaults = { networkMode: 'always' } as const;

export const adminPollingTiers = {
  realtime: 15_000,
  frequent: 30_000,
  queue: 45_000,
  standard: 60_000,
  slow: 5 * 60_000,
} as const;

export const adminQueryKeys = {
  shell: {
    all: ['adminShell'] as const,
    pendingApprovals: ['adminShell', 'pendingApprovals'] as const,
    pendingDocuments: ['adminShell', 'pendingDocuments'] as const,
    pendingCorporateRequests: ['adminShell', 'pendingCorporateRequests'] as const,
    pendingVehicleRequests: ['adminShell', 'pendingVehicleRequests'] as const,
    upcomingCalendar: ['adminShell', 'upcomingCalendar'] as const,
  },
  stats: {
    all: ['adminStats'] as const,
  },
  drivers: {
    all: ['drivers'] as const,
    list: (query: unknown) => ['drivers', query] as const,
    byId: (id: string | undefined) => ['driver', id] as const,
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
    requests: ['corporateDriverRequests'] as const,
    requestsByStatus: (status: string) => ['corporateDriverRequests', status] as const,
    pendingRequestsCount: ['corporateDriverRequestsCount', 'pending'] as const,
  },
  vehicles: {
    requests: ['vehicleRequests'] as const,
    requestsByScope: (scope: string) => ['vehicleRequests', scope] as const,
  },
  dashboard: {
    liveRides: ['adminLiveRides'] as const,
    mapPositions: (limit: number, liveOnly: boolean) => ['adminRideMapPositions', limit, liveOnly] as const,
    pulse: ['adminPulse'] as const,
    growthFinance: (days: number) => ['adminGrowthFinance', days] as const,
    promoStats: (days: number) => ['adminPromoStats', days] as const,
    charts: (days: number) => ['adminCharts', days] as const,
  },
  configs: {
    system: ['systemConfigs'] as const,
    pricing: ['pricingRules'] as const,
    catalogue: ['configCatalogue'] as const,
    paymentProviders: ['paymentProviders'] as const,
    systemChangelog: (key: string | null) => ['systemConfigChangelog', key] as const,
    pricingChangelog: (id: string | null) => ['pricingRuleChangelog', id] as const,
    singleSystem: (key: string) => ['systemConfig', key] as const,
  },
  messages: {
    all: ['adminMessages'] as const,
    list: (limit: number, offset: number) => ['adminMessages', 'list', limit, offset] as const,
    unreadCount: ['adminMessages', 'unreadCount'] as const,
  },
  finances: {
    overview: (fromUtc: string | undefined, toUtc: string | undefined) => ['financeOverview', fromUtc, toUtc] as const,
    ledger: (category: string, filter: string | undefined, fromUtc: string | undefined, toUtc: string | undefined, page: number) => ['adminFinanceLedger', category, filter, fromUtc, toUtc, page] as const,
    driverDetail: (reference: string | null | undefined, fromUtc: string | undefined, toUtc: string | undefined) => ['driverLedgerDetail', reference, fromUtc, toUtc] as const,
  },
  calendar: {
    all: ['adminCalendar'] as const,
    range: (fromDate: string, toDate: string, status: string) => ['adminCalendar', 'range', fromDate, toDate, status] as const,
    window: (fromDate: string, toDate: string) => ['adminCalendar', 'window', fromDate, toDate] as const,
    upcoming: (limit: number) => ['adminCalendar', 'upcoming', limit] as const,
    meeting: (meetingId: string) => ['adminCalendar', 'meeting', meetingId] as const,
    task: (taskId: string) => ['adminCalendar', 'task', taskId] as const,
    pendingDrivers: ['adminCalendar', 'pendingDrivers'] as const,
    assignableAdmins: ['adminCalendar', 'assignableAdmins'] as const,
  },
  corporateAdmin: {
    stats: ['corporateStats'] as const,
    companies: ['companies'] as const,
    companyUsers: (companyId: string) => ['companyUsers', companyId] as const,
    csvImports: (companyId: string) => ['csvImports', companyId] as const,
  },
} as const;

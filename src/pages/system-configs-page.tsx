import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createPortal } from 'react-dom';
import {
  ConfigChangelogEntry,
  ConfirmSystemChangesRequest,
  CreateUpdatePricingRuleDto,
  CreateUpdateSystemConfigurationDto,
  PendingPricingRuleChange,
  PendingSystemConfigurationChange,
  PricingRule,
  SystemConfiguration,
  confirmSystemChanges,
  getConfigCatalogue,
  getPaymentProviders,
  getPricingRuleChangelog,
  getPricingRules,
  getSystemConfigurationChangelog,
  getSystemConfigurations,
  setPaymentProviderActive,
} from '../api';
import { DateInputField, ResponsiveDataSurface, ScrollableTabNav, SelectorMenu, type ScrollableTabNavItem } from '../components';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { adminQueryKeys } from '../utils/admin-query';

type TabType = 'configs' | 'pricing' | 'mobile_money';
type ChangelogTarget = { type: 'config'; key: string; title: string } | { type: 'pricing'; id: string; title: string };

type LocalPendingPricingChange = PendingPricingRuleChange & { localKey: string };

const RIDE_TYPE_LABELS: Record<string, string> = {
  ecoride_fast: 'Ecoride Fast',
  ecoride_luxury: 'Ecoride Luxury',
};

const pricingRideTypeOptions = Object.entries(RIDE_TYPE_LABELS).map(([value, label]) => ({ value, label }));

function validateConfigValue(dataType: string, value: string): string | null {
  if (dataType === 'bool' && value !== 'true' && value !== 'false') {
    return 'Boolean values must be either true or false.';
  }

  if (dataType === 'int') {
    const parsed = Number(value);
    if (!Number.isInteger(parsed)) {
      return 'Integer values must be whole numbers.';
    }
  }

  if (dataType === 'decimal') {
    const parsed = Number(value);
    if (Number.isNaN(parsed)) {
      return 'Decimal values must be numeric.';
    }
  }

  return null;
}

function ConfigValueInput({
  dataType,
  value,
  onChange,
}: {
  dataType: string;
  value: string;
  onChange: (nextValue: string) => void;
}) {
  if (dataType === 'bool') {
    return (
      <select
        aria-label="Configuration value"
        className="input-corporate"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="true">true</option>
        <option value="false">false</option>
      </select>
    );
  }

  if (dataType === 'int') {
    return (
      <input
        aria-label="Configuration value"
        type="number"
        step="1"
        className="input-corporate"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    );
  }

  if (dataType === 'decimal') {
    return (
      <input
        aria-label="Configuration value"
        type="number"
        step="0.01"
        className="input-corporate"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        required
      />
    );
  }

  return (
    <input
      aria-label="Configuration value"
      type="text"
      className="input-corporate"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      required
    />
  );
}

function pendingBadge(operation: 'create' | 'update' | 'delete') {
  if (operation === 'create') return 'bg-blue-100 text-blue-800';
  if (operation === 'delete') return 'bg-red-100 text-red-800';
  return 'bg-orange-100 text-orange-800';
}

function formatChangelogLine(entry: ConfigChangelogEntry) {
  const oldVal = entry.oldValue ?? '—';
  const newVal = entry.newValue ?? '—';
  return `${entry.action.toUpperCase()}: ${oldVal} -> ${newVal}`;
}

export default function SystemConfigsPage() {
  const queryClient = useQueryClient();
  const pricingRideTypeMenu = useDropdownMenu();
  const configKeyMenu = useDropdownMenu();

  const [activeTab, setActiveTab] = useState<TabType>('configs');
  const [sendEmailNotification, setSendEmailNotification] = useState(false);

  const [isConfigModalOpen, setIsConfigModalOpen] = useState(false);
  const [editingConfig, setEditingConfig] = useState<SystemConfiguration | null>(null);
  const [configFormError, setConfigFormError] = useState('');
  const [configForm, setConfigForm] = useState<CreateUpdateSystemConfigurationDto>({
    key: '',
    value: '',
    description: '',
    dataType: 'string',
    isActive: true,
  });

  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<PricingRule | null>(null);
  const [pricingForm, setPricingForm] = useState<CreateUpdatePricingRuleDto>({
    rideType: 'ecoride_fast',
    baseFare: 1500,
    perKmRate: 750,
    perMinuteRate: 150,
    minimumFare: 3500,
    surgeMultiplier: 1.0,
    luxuryMarkupPercent: 65,
    isActive: true,
    effectiveFrom: null,
    effectiveUntil: null,
  });

  const [pendingConfigChanges, setPendingConfigChanges] = useState<PendingSystemConfigurationChange[]>([]);
  const [pendingPricingChanges, setPendingPricingChanges] = useState<LocalPendingPricingChange[]>([]);

  const [changelogTarget, setChangelogTarget] = useState<ChangelogTarget | null>(null);

  const { data: configs = [], isLoading: configsLoading } = useQuery({
    queryKey: adminQueryKeys.configs.system,
    queryFn: getSystemConfigurations,
  });

  const { data: pricingRules = [], isLoading: pricingLoading } = useQuery({
    queryKey: adminQueryKeys.configs.pricing,
    queryFn: getPricingRules,
  });

  const { data: configCatalogue = [], isLoading: configCatalogueLoading } = useQuery({
    queryKey: adminQueryKeys.configs.catalogue,
    queryFn: getConfigCatalogue,
  });

  const { data: paymentProviders = [], isLoading: paymentProvidersLoading } = useQuery({
    queryKey: adminQueryKeys.configs.paymentProviders,
    queryFn: getPaymentProviders,
  });

  const { data: configChangelog = [], isLoading: configChangelogLoading } = useQuery({
    queryKey: adminQueryKeys.configs.systemChangelog(changelogTarget?.type === 'config' ? changelogTarget.key : null),
    queryFn: () => getSystemConfigurationChangelog((changelogTarget as { type: 'config'; key: string }).key),
    enabled: !!changelogTarget && changelogTarget.type === 'config',
  });

  const { data: pricingChangelog = [], isLoading: pricingChangelogLoading } = useQuery({
    queryKey: adminQueryKeys.configs.pricingChangelog(changelogTarget?.type === 'pricing' ? changelogTarget.id : null),
    queryFn: () => getPricingRuleChangelog((changelogTarget as { type: 'pricing'; id: string }).id),
    enabled: !!changelogTarget && changelogTarget.type === 'pricing',
  });

  const tabs: ScrollableTabNavItem<TabType>[] = [
    { value: 'configs', label: 'General Settings', count: configs.length },
    { value: 'pricing', label: 'Pricing Rules', count: pricingRules.length },
    { value: 'mobile_money', label: 'Mobile Money Settings', count: paymentProviders.length },
  ];

  const configCatalogueOptions = configCatalogue.map((entry) => ({
    value: entry.key,
    label: `${entry.category} · ${entry.label}`,
    description: `${entry.key} · ${entry.dataType} · default ${entry.defaultValue}`,
  }));

  const selectedCatalogueEntry = configCatalogue.find((entry) => entry.key === configForm.key) ?? null;

  const confirmChangesMutation = useMutation({
    mutationFn: (payload: ConfirmSystemChangesRequest) => confirmSystemChanges(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.configs.system });
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.configs.pricing });
      setPendingConfigChanges([]);
      setPendingPricingChanges([]);
      setSendEmailNotification(false);
    },
  });

  const toggleProviderMutation = useMutation({
    mutationFn: ({ code, isActive }: { code: string; isActive: boolean }) => setPaymentProviderActive(code, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: adminQueryKeys.configs.paymentProviders });
    },
  });

  const resetConfigForm = () => {
    setEditingConfig(null);
    setConfigFormError('');
    setConfigForm({ key: '', value: '', description: '', dataType: 'string', isActive: true });
  };

  const resetPricingForm = () => {
    setEditingRule(null);
    setPricingForm({
      rideType: 'ecoride_fast',
      baseFare: 1500,
      perKmRate: 750,
      perMinuteRate: 150,
      minimumFare: 3500,
      surgeMultiplier: 1.0,
      luxuryMarkupPercent: 65,
      isActive: true,
      effectiveFrom: null,
      effectiveUntil: null,
    });
  };

  const upsertPendingConfigChange = (nextChange: PendingSystemConfigurationChange) => {
    setPendingConfigChanges((current) => {
      const withoutKey = current.filter((change) => change.key !== nextChange.key);
      return [...withoutKey, nextChange];
    });
  };

  const upsertPendingPricingChange = (nextChange: LocalPendingPricingChange) => {
    setPendingPricingChanges((current) => {
      const withoutKey = current.filter((change) => change.localKey !== nextChange.localKey);
      return [...withoutKey, nextChange];
    });
  };

  const handleSubmitConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setConfigFormError('');

    if (!configForm.key.trim()) {
      setConfigFormError('Select a configuration key before staging.');
      return;
    }

    const validationError = validateConfigValue(configForm.dataType, configForm.value.trim());
    if (validationError) {
      setConfigFormError(validationError);
      return;
    }

    const operation: PendingSystemConfigurationChange['operation'] = editingConfig ? 'update' : 'create';
    upsertPendingConfigChange({
      operation,
      key: configForm.key.trim(),
      value: configForm.value.trim(),
      description: configForm.description.trim(),
      dataType: configForm.dataType,
      isActive: configForm.isActive,
      expectedUpdatedAt: editingConfig?.updatedAt,
    });

    setIsConfigModalOpen(false);
    resetConfigForm();
  };

  const handleSubmitPricing = (e: React.FormEvent) => {
    e.preventDefault();

    const localKey = editingRule?.id ?? `create:${Date.now()}`;
    upsertPendingPricingChange({
      localKey,
      operation: editingRule ? 'update' : 'create',
      id: editingRule?.id,
      rideType: pricingForm.rideType,
      baseFare: pricingForm.baseFare,
      perKmRate: pricingForm.perKmRate,
      perMinuteRate: pricingForm.perMinuteRate,
      minimumFare: pricingForm.minimumFare,
      surgeMultiplier: pricingForm.surgeMultiplier,
      luxuryMarkupPercent: pricingForm.luxuryMarkupPercent,
      isActive: pricingForm.isActive,
      effectiveFrom: pricingForm.effectiveFrom ?? null,
      effectiveUntil: pricingForm.effectiveUntil ?? null,
      expectedUpdatedAt: editingRule?.updatedAt,
    });

    setIsPricingModalOpen(false);
    resetPricingForm();
  };

  const handleStageConfigDelete = (config: SystemConfiguration) => {
    upsertPendingConfigChange({
      operation: 'delete',
      key: config.key,
      expectedUpdatedAt: config.updatedAt,
    });
  };

  const handleStagePricingDelete = (rule: PricingRule) => {
    upsertPendingPricingChange({
      localKey: rule.id,
      operation: 'delete',
      id: rule.id,
      rideType: rule.rideType,
      baseFare: rule.baseFare,
      perKmRate: rule.perKmRate,
      perMinuteRate: rule.perMinuteRate,
      minimumFare: rule.minimumFare,
      surgeMultiplier: rule.surgeMultiplier,
      luxuryMarkupPercent: rule.luxuryMarkupPercent,
      isActive: rule.isActive,
      effectiveFrom: rule.effectiveFrom,
      effectiveUntil: rule.effectiveUntil,
      expectedUpdatedAt: rule.updatedAt,
    });
  };

  const confirmPendingChanges = () => {
    if (pendingConfigChanges.length === 0 && pendingPricingChanges.length === 0) {
      return;
    }

    const payload: ConfirmSystemChangesRequest = {
      configChanges: pendingConfigChanges,
      pricingRuleChanges: pendingPricingChanges.map(({ localKey: _localKey, ...rest }) => rest as PendingPricingRuleChange),
      sendEmailNotification,
    };

    confirmChangesMutation.mutate(payload);
  };

  // Function which is const (i.e. can;t be runtime changed in signature) uses useMemo from react
  // Use memo 'memoises' a value for a changed dependency
  const displayConfigs = useMemo(() => {
    // Declare by key to store a mapped object
    // new Map each config to an array built like this:
    // key: config.key, value: { shallow spread (shallow copied the original config object) => config.value, description: config.description, dataType: config.dataType, isActive: config.isActive, createdAt: config.createdAt, updatedAt: config.updatedAt, pendingOperation: null or any 3 of valid values }
    const byKey = new Map(configs.map((c) => [c.key, { ...c, pendingOperation: null as null | 'create' | 'update' | 'delete' }]));

    // Loop through the pending changes and apply them to the byKey map
    for (const pending of pendingConfigChanges) {
      if (pending.operation === 'create') {
        byKey.set(pending.key, {
          id: `pending:${pending.key}`,
          key: pending.key,
          value: pending.value ?? '',
          description: pending.description ?? '',
          dataType: pending.dataType ?? 'string',
          isActive: pending.isActive ?? true,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          pendingOperation: 'create',
        });
        continue;
      }

      const current = byKey.get(pending.key);
      if (!current) continue;

      if (pending.operation === 'delete') {
        byKey.set(pending.key, { ...current, pendingOperation: 'delete' });
      } else {
        byKey.set(pending.key, {
          ...current,
          value: pending.value ?? current.value,
          description: pending.description ?? current.description,
          dataType: pending.dataType ?? current.dataType,
          isActive: pending.isActive ?? current.isActive,
          pendingOperation: 'update',
        });
      }
    }

    return Array.from(byKey.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [configs, pendingConfigChanges]);

  const displayPricingRules = useMemo(() => {
    const byId = new Map(pricingRules.map((r) => [r.id, { ...r, pendingOperation: null as null | 'create' | 'update' | 'delete' }]));

    for (const pending of pendingPricingChanges) {
      if (pending.operation === 'create') {
        byId.set(pending.localKey, {
          id: pending.localKey,
          rideType: pending.rideType,
          baseFare: pending.baseFare,
          perKmRate: pending.perKmRate,
          perMinuteRate: pending.perMinuteRate,
          minimumFare: pending.minimumFare,
          surgeMultiplier: pending.surgeMultiplier,
          luxuryMarkupPercent: pending.luxuryMarkupPercent,
          isActive: pending.isActive,
          effectiveFrom: pending.effectiveFrom ?? new Date().toISOString(),
          effectiveUntil: pending.effectiveUntil ?? null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          pendingOperation: 'create',
        });
        continue;
      }

      const existing = byId.get(pending.localKey);
      if (!existing) continue;

      if (pending.operation === 'delete') {
        byId.set(pending.localKey, { ...existing, pendingOperation: 'delete' });
      } else {
        byId.set(pending.localKey, {
          ...existing,
          rideType: pending.rideType,
          baseFare: pending.baseFare,
          perKmRate: pending.perKmRate,
          perMinuteRate: pending.perMinuteRate,
          minimumFare: pending.minimumFare,
          surgeMultiplier: pending.surgeMultiplier,
          luxuryMarkupPercent: pending.luxuryMarkupPercent,
          isActive: pending.isActive,
          effectiveFrom: pending.effectiveFrom ?? existing.effectiveFrom,
          effectiveUntil: pending.effectiveUntil ?? existing.effectiveUntil,
          pendingOperation: 'update',
        });
      }
    }

    return Array.from(byId.values());
  }, [pricingRules, pendingPricingChanges]);

  const pendingTotal = pendingConfigChanges.length + pendingPricingChanges.length;
  const changelogEntries = changelogTarget?.type === 'config' ? configChangelog : pricingChangelog;
  const changelogLoading = changelogTarget?.type === 'config' ? configChangelogLoading : pricingChangelogLoading;

  return (
    <div className="p-0">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h1 className="ecoride-header">System Configurations</h1>
          <p className="text-xs text-gray-600">Manage system-wide settings and pricing rules</p>
        </div>
        <div className="flex flex-col items-end gap-3">
        </div>
      </div>

      {/* <div className="mb-4 rounded-2xl border border-slate-200 bg-white/80 px-4 py-3 text-xs text-slate-600 shadow-sm">
        AdminHub notifications are always sent after a successful confirmation. Email is optional and defaults to off.
      </div> */}

      {confirmChangesMutation.isError ? (
        <div className="mb-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          Failed to confirm pending changes.
        </div>
      ) : null}

      {confirmChangesMutation.isSuccess && confirmChangesMutation.data ? (
        <div className="mb-3 rounded-md border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
          Applied {confirmChangesMutation.data.appliedSummaries.length} staged change{confirmChangesMutation.data.appliedSummaries.length === 1 ? '' : 's'}.
          {confirmChangesMutation.data.adminHubNotificationSent ? ' Admin notification sent.' : ' Admin notification could not be sent.'}
          {confirmChangesMutation.data.emailNotificationRequested
            ? confirmChangesMutation.data.emailNotificationSent
              ? ` Email sent to ${confirmChangesMutation.data.emailRecipients.length} recipient${confirmChangesMutation.data.emailRecipients.length === 1 ? '' : 's'}.`
              : ' Email was requested but not sent.'
            : ' Email not requested.'}
        </div>
      ) : null}

      {confirmChangesMutation.data?.conflictCount ? (
        <div className="mb-3 rounded-md border border-orange-200 bg-orange-50 px-3 py-2 text-xs text-orange-700">
          {confirmChangesMutation.data.conflicts.join(' | ')}
        </div>
      ) : null}

      <ScrollableTabNav className="mb-4" items={tabs} activeValue={activeTab} onChange={setActiveTab} />

      {activeTab === 'configs' && (
        <div>
          <div className="mb-4 flex justify-between items-center">
            <button
              onClick={() => {
                resetConfigForm();
                setIsConfigModalOpen(true);
              }}
              className="btn-blue inline-flex items-center gap-2 px-4 h-8 text-xs font-semibold"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Add Configuration
            </button>
            {/* Confirmations */}
            <div className="flex justify-end items-center gap-2">
              {/* <label className="flex items-center gap-3 rounded-full border border-teal-200 bg-teal-50/80 px-3 py-2 text-xs font-semibold text-teal-900">
                <input
                  type="checkbox"
                  checked={sendEmailNotification}
                  onChange={(event) => setSendEmailNotification(event.target.checked)}
                  className="h-4 w-4"
                />
                <span>Send confirmation email</span>
              </label> */}
              <span className="px-3 py-1 text-xs font-bold text-gray-700">Pending Changes: {pendingTotal}</span>
              <button
                type="button"
                onClick={confirmPendingChanges}
                disabled={pendingTotal === 0 || confirmChangesMutation.isPending}
                className="btn-green disabled:opacity-50"
              >
                {confirmChangesMutation.isPending ? 'Confirming...' : 'Confirm Changes'}
              </button>
            </div>
          </div>

          {configsLoading ? (
            <p>Loading configurations...</p>
          ) : (
            // ResponsiveDataSurface is a custom component that takes care of rendering a table on desktop and a card layout on mobile. It accepts two props: 'mobile' and 'desktop', which are the respective JSX elements to render for each view.
            <ResponsiveDataSurface
              mobile={displayConfigs.map((config) => (
                <div key={config.id} className="admin-mobile-data-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">{config.key}</p>
                      <p className="mt-1 break-words text-2xl md:text-xs lg:text-xs xl-text-xs sm:text-xs font-bold text-gray-500">{config.value}</p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${config.isActive ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                        {config.isActive ? 'Active' : 'Inactive'}
                      </span>
                      {config.pendingOperation ? (
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${pendingBadge(config.pendingOperation)}`}>
                          Pending {config.pendingOperation}
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {config.description ? <p className="mt-3 text-xs text-gray-500">{config.description}</p> : null}

                  <div className="mt-4 flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                    <button
                      onClick={() => setChangelogTarget({ type: 'config', key: config.key, title: config.key })}
                      className="admin-icon-button text-gray-600 hover:text-gray-900"
                      title="Changelog"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => {
                        setEditingConfig(config);
                        setConfigForm({
                          key: config.key,
                          value: config.value,
                          description: config.description,
                          dataType: config.dataType,
                          isActive: config.isActive,
                        });
                        setIsConfigModalOpen(true);
                      }}
                      className="admin-icon-button text-blue-600 hover:text-blue-900"
                      title="Edit"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => handleStageConfigDelete(config)}
                      className="admin-icon-button text-red-600 hover:text-red-900"
                      title="Stage Delete"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                      </svg>
                    </button>
                  </div>
                </div>
              ))}
              desktop={
                <div className="overflow-x-auto">
                  <table className="min-w-full rounded-lg">
                    <thead className="bg-teal-600/80 text-white">
                      <tr>
                        <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Key</th>
                        <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Value</th>
                        <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Description</th>
                        <th className="px-4 py-2 text-left text-xs font-semibold uppercase tracking-[0.16em]">Status</th>
                        <th className="px-4 py-2 text-right text-xs font-semibold uppercase tracking-[0.16em]">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-200 bg-white">
                      {displayConfigs.map((config) => (
                        <tr key={config.id}>
                          <td className="p-4 whitespace-nowrap text-xs font-medium text-gray-900">{config.key}</td>
                          <td className="p-4 whitespace-nowrap text-xs text-gray-500">{config.value}</td>
                          <td className="p-4 whitespace-normal text-xs text-gray-500">{config.description}</td>
                          {/* Status pill */}
                          <td className="p-4 whitespace-nowrap text-xs">
                            <div className="flex items-center gap-2">
                              <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${config.isActive ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                                {config.isActive ? 'Active' : 'Inactive'}
                              </span>
                              {config.pendingOperation ? (
                                <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${pendingBadge(config.pendingOperation)}`}>
                                  Pending {config.pendingOperation}
                                </span>
                              ) : null}
                            </div>
                          </td>
                          <td className="flex justify-end gap-4 whitespace-nowrap p-4 text-right text-xs font-semibold">
                            <button
                              onClick={() => setChangelogTarget({ type: 'config', key: config.key, title: config.key })}
                              className="text-gray-600 hover:text-gray-900"
                              title="Changelog"
                            >
                              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                              </svg>
                            </button>
                            <button
                              onClick={() => {
                                setEditingConfig(config);
                                setConfigForm({
                                  key: config.key,
                                  value: config.value,
                                  description: config.description,
                                  dataType: config.dataType,
                                  isActive: config.isActive,
                                });
                                setIsConfigModalOpen(true);
                              }}
                              className="text-blue-600 hover:text-blue-900"
                              title="Edit"
                            >
                              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                              </svg>
                            </button>
                            <button onClick={() => handleStageConfigDelete(config)} className="text-red-600 hover:text-red-900" title="Stage Delete">
                              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              }
            />
          )}
        </div>
      )}

      {activeTab === 'pricing' && (
        <div>
          <div className="mb-4 flex items-center justify-between gap-3">
            <button
              onClick={() => {
                resetPricingForm();
                setIsPricingModalOpen(true);
              }}
              className="btn-blue inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold"
            >
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
              </svg>
              Add Pricing Rule
            </button>

            <div className="flex items-center gap-2">
              <span className="px-3 py-1 text-xs font-bold text-gray-700">Pending Changes: {pendingTotal}</span>
              <button
                type="button"
                onClick={confirmPendingChanges}
                disabled={pendingTotal === 0 || confirmChangesMutation.isPending}
                className="btn-green disabled:opacity-50"
              >
                {confirmChangesMutation.isPending ? 'Confirming...' : 'Confirm Changes'}
              </button>
            </div>
          </div>

          {pricingLoading ? (
            <p>Loading pricing rules...</p>
          ) : !displayPricingRules.length ? (
            <div className="rounded-lg bg-white p-8 text-center shadow">
              <p className="text-gray-500">No pricing rules configured yet.</p>
              <p className="mt-1 text-xs text-gray-400">Add a pricing rule to set base fare, per km rate, etc.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {displayPricingRules.map((rule) => (
                <div key={rule.id} className={`rounded-lg border-l-4 bg-white p-5 shadow ${rule.isActive ? 'border-green-500' : 'border-gray-300'}`}>
                  <div className="mb-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <h3 className="text-sm font-semibold text-gray-900">{RIDE_TYPE_LABELS[rule.rideType] || rule.rideType}</h3>
                      <span className={`rounded-full px-2.5 py-0.5 text-xs ${rule.isActive ? 'bg-green-100 font-semibold text-green-800' : 'bg-yellow-100 text-yellow-700'}`}>
                        {rule.isActive ? 'Active' : 'Inactive'}
                      </span>
                      {rule.pendingOperation ? (
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${pendingBadge(rule.pendingOperation)}`}>
                          Pending {rule.pendingOperation}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-4">
                      {!rule.id.startsWith('create:') ? (
                        <button
                          onClick={() => setChangelogTarget({ type: 'pricing', id: rule.id, title: RIDE_TYPE_LABELS[rule.rideType] || rule.rideType })}
                          className="text-gray-600 hover:text-gray-900 text-sm font-medium"
                        >
                          Changelog
                        </button>
                      ) : null}
                      <button
                        onClick={() => {
                          setEditingRule(rule as PricingRule);
                          setPricingForm({
                            rideType: rule.rideType,
                            baseFare: rule.baseFare,
                            perKmRate: rule.perKmRate,
                            perMinuteRate: rule.perMinuteRate,
                            minimumFare: rule.minimumFare,
                            surgeMultiplier: rule.surgeMultiplier,
                            luxuryMarkupPercent: rule.luxuryMarkupPercent,
                            isActive: rule.isActive,
                            effectiveFrom: rule.effectiveFrom ? rule.effectiveFrom.split('T')[0] : null,
                            effectiveUntil: rule.effectiveUntil ? rule.effectiveUntil.split('T')[0] : null,
                          });
                          setIsPricingModalOpen(true);
                        }}
                        className="text-sm font-medium text-indigo-600 hover:text-indigo-900"
                      >
                        Edit
                      </button>
                      <button onClick={() => handleStagePricingDelete(rule as PricingRule)} className="text-sm font-medium text-red-600 hover:text-red-900">
                        Delete
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Base Fare</p><p className="text-sm font-bold text-gray-900">MWK {rule.baseFare.toLocaleString()}</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Per Km Rate</p><p className="text-sm font-bold text-gray-900">MWK {rule.perKmRate.toLocaleString()}</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Per Minute Rate</p><p className="text-sm font-bold text-gray-900">MWK {rule.perMinuteRate.toLocaleString()}</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Minimum Fare</p><p className="text-sm font-bold text-gray-900">MWK {rule.minimumFare.toLocaleString()}</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Surge Multiplier</p><p className="text-sm font-bold text-gray-900">{rule.surgeMultiplier}x</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Luxury Markup</p><p className="text-sm font-bold text-gray-900">{rule.luxuryMarkupPercent}%</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Effective From</p><p className="text-sm font-medium text-gray-900">{new Date(rule.effectiveFrom).toLocaleDateString()}</p></div>
                    <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs uppercase tracking-wide text-gray-500">Effective Until</p><p className="text-sm font-medium text-gray-900">{rule.effectiveUntil ? new Date(rule.effectiveUntil).toLocaleDateString() : 'No end date'}</p></div>
                  </div>

                  <p className="mt-3 text-xs text-gray-400">Last updated: {new Date(rule.updatedAt).toLocaleString()}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'mobile_money' && (
        <div className="space-y-4">
          <div className="p-0">
            <h2 className="text-base font-semibold text-gray-900">Mobile Money Providers</h2>
            <p className="mt-0 text-xs text-gray-500">Enable or disable supported mobile money operators used for rider payments and collections.</p>
          </div>

          <div className="border-none rounded-[8px]">
            <div className="flex items-center justify-between bg-teal-600/80 px-4 py-2">
              <div className="text-xs font-semibold uppercase tracking-[0.16em] text-white">Provider Activation</div>
              {toggleProviderMutation.isPending ? <div className="text-xs text-gray-500">Updating…</div> : null}
            </div>

            {paymentProvidersLoading ? (
              <div className="p-4 text-sm text-gray-600">Loading mobile money providers…</div>
            ) : !paymentProviders.length ? (
              <div className="p-8 text-center"><p className="text-sm text-gray-500">No mobile money providers found.</p></div>
            ) : (
              <div className="divide-y divide-gray-100">
                {paymentProviders.map((provider) => (
                  <div key={provider.code} className="flex items-center justify-between gap-4 p-4">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-gray-900">{provider.name}</div>
                      <div className="mt-1 text-xs text-gray-500">code: {provider.code} • prefix: {provider.phonePrefix} • operator: {provider.operatorId}</div>
                    </div>
                    <label className="flex items-center gap-3">
                      <span className={`text-xs font-medium ${provider.isActive ? 'text-green-700' : 'text-gray-500'}`}>{provider.isActive ? 'Active' : 'Inactive'}</span>
                      <input
                        type="checkbox"
                        checked={provider.isActive}
                        onChange={(event) => toggleProviderMutation.mutate({ code: provider.code, isActive: event.target.checked })}
                        aria-label={`Toggle ${provider.name} active`}
                      />
                    </label>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {isConfigModalOpen && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setIsConfigModalOpen(false)}>
          <div className="relative w-full max-w-xl max-h-[90dvh] overflow-y-auto rounded-xl bg-white text-left shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <form onSubmit={handleSubmitConfig}>
              <div className="bg-white p-4 sm:p-5">
                <h3 className="mb-2 text-base font-semibold text-gray-900">{editingConfig ? 'Edit Configuration' : 'Add Configuration'}</h3>
                {configFormError ? <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{configFormError}</div> : null}
                <div className="mb-4">
                  <label className="mb-2 block text-xs font-semibold text-gray-700">Key</label>
                  {editingConfig ? (
                    <input aria-label="Configuration key" type="text" className="input-corporate" value={configForm.key} required disabled />
                  ) : (
                    <SelectorMenu
                      menuRef={configKeyMenu.menuRef}
                      isOpen={configKeyMenu.isOpen}
                      selectedLabel={selectedCatalogueEntry ? `${selectedCatalogueEntry.category} · ${selectedCatalogueEntry.label}` : (configCatalogueLoading ? 'Loading configuration catalogue...' : 'Select a configuration key')}
                      options={configCatalogueOptions}
                      onToggle={configKeyMenu.toggleMenu}
                      onSelect={(value) => {
                        const entry = configCatalogue.find((item) => item.key === value);
                        if (entry) {
                          setConfigFormError('');
                          setConfigForm((current) => ({
                            ...current,
                            key: entry.key,
                            description: entry.description,
                            dataType: entry.dataType,
                            value: editingConfig ? current.value : entry.defaultValue,
                          }));
                        }
                        configKeyMenu.closeMenu();
                      }}
                      showDescriptions
                      wrapperClassName="w-full"
                      menuClassName="max-h-72 overflow-y-auto"
                      disabled={configCatalogueLoading || configCatalogueOptions.length === 0}
                    />
                  )}
                </div>
                <div className="mb-4">
                  <label className="mb-2 block text-xs font-semibold text-gray-700">Value</label>
                  <ConfigValueInput dataType={configForm.dataType} value={configForm.value} onChange={(value) => setConfigForm({ ...configForm, value })} />
                </div>
                <div className="mb-4">
                  <label className="mb-2 block text-xs font-semibold text-gray-700">Description</label>
                  <input
                    aria-label="Configuration description"
                    type="text"
                    className="input-corporate"
                    value={configForm.description}
                    onChange={(e) => setConfigForm({ ...configForm, description: e.target.value })}
                    required
                  />
                </div>
                <div className="mb-4">
                  <label className="mb-2 block text-xs font-semibold text-gray-700">Data Type</label>
                  <input aria-label="Configuration data type" type="text" className="input-corporate" value={configForm.dataType} disabled />
                </div>
                <div className="flex items-center">
                  <input
                    aria-label="Configuration active"
                    type="checkbox"
                    className="mr-2 leading-tight"
                    checked={configForm.isActive}
                    onChange={(e) => setConfigForm({ ...configForm, isActive: e.target.checked })}
                  />
                  <label className="text-xs font-bold text-gray-700">Active</label>
                </div>
              </div>
              <div className="flex gap-3 bg-gray-50 px-4 py-4 sm:flex-row-reverse sm:px-5">
                <button type="submit" className="btn-green">Stage</button>
                <button type="button" onClick={() => setIsConfigModalOpen(false)} className="btn-outline">Cancel</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {isPricingModalOpen && createPortal(
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setIsPricingModalOpen(false)}>
          <div className="relative w-full max-w-2xl max-h-[90dvh] overflow-y-auto rounded-xl bg-white text-left shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <form onSubmit={handleSubmitPricing}>
              <div className="bg-white p-4 sm:p-5">
                <h3 className="mb-4 text-base font-semibold text-gray-900">{editingRule ? 'Edit Pricing Rule' : 'Add Pricing Rule'}</h3>

                <div className="mb-4">
                  <label className="mb-2 block text-xs font-bold text-gray-700">Ride Type</label>
                  <SelectorMenu
                    menuRef={pricingRideTypeMenu.menuRef}
                    isOpen={pricingRideTypeMenu.isOpen}
                    selectedLabel={RIDE_TYPE_LABELS[pricingForm.rideType] ?? 'Ecoride Fast'}
                    options={pricingRideTypeOptions}
                    onToggle={pricingRideTypeMenu.toggleMenu}
                    onSelect={(value) => {
                      setPricingForm({ ...pricingForm, rideType: value });
                      pricingRideTypeMenu.closeMenu();
                    }}
                    wrapperClassName="w-full"
                  />
                </div>

                <div className="mb-4 grid grid-cols-2 gap-4">
                  <div><label className="mb-2 block text-xs font-bold text-gray-700">Base Fare (MWK)</label><input aria-label="Base fare" type="number" className="input-corporate" value={pricingForm.baseFare} onChange={(e) => setPricingForm({ ...pricingForm, baseFare: parseFloat(e.target.value) || 0 })} required /></div>
                  <div><label className="mb-2 block text-xs font-bold text-gray-700">Per KM Rate (MWK)</label><input aria-label="Per kilometre rate" type="number" step="0.01" className="input-corporate" value={pricingForm.perKmRate} onChange={(e) => setPricingForm({ ...pricingForm, perKmRate: parseFloat(e.target.value) || 0 })} required /></div>
                  <div><label className="mb-2 block text-xs font-bold text-gray-700">Per Minute Rate (MWK)</label><input aria-label="Per minute rate" type="number" step="0.01" className="input-corporate" value={pricingForm.perMinuteRate} onChange={(e) => setPricingForm({ ...pricingForm, perMinuteRate: parseFloat(e.target.value) || 0 })} required /></div>
                  <div><label className="mb-2 block text-xs font-bold text-gray-700">Minimum Fare (MWK)</label><input aria-label="Minimum fare" type="number" step="0.01" className="input-corporate" value={pricingForm.minimumFare} onChange={(e) => setPricingForm({ ...pricingForm, minimumFare: parseFloat(e.target.value) || 0 })} required /></div>
                  <div><label className="mb-2 block text-xs font-bold text-gray-700">Surge Multiplier</label><input aria-label="Surge multiplier" type="number" step="0.01" className="input-corporate" value={pricingForm.surgeMultiplier} onChange={(e) => setPricingForm({ ...pricingForm, surgeMultiplier: parseFloat(e.target.value) || 1 })} required /></div>
                  <div><label className="mb-2 block text-xs font-bold text-gray-700">Luxury Markup %</label><input aria-label="Luxury markup percent" type="number" step="0.01" className="input-corporate" value={pricingForm.luxuryMarkupPercent} onChange={(e) => setPricingForm({ ...pricingForm, luxuryMarkupPercent: parseFloat(e.target.value) || 0 })} required /></div>
                </div>

                <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <DateInputField
                    label="Effective From"
                    value={pricingForm.effectiveFrom || ''}
                    onChange={(value) => setPricingForm({ ...pricingForm, effectiveFrom: value || null })}
                    helperText="Leave blank for immediate effect"
                    labelClassName="mb-2 text-xs font-bold text-gray-700"
                    inputClassName="input-corporate"
                  />
                  <DateInputField
                    label="Effective Until"
                    value={pricingForm.effectiveUntil || ''}
                    onChange={(value) => setPricingForm({ ...pricingForm, effectiveUntil: value || null })}
                    helperText="Leave blank for no end date"
                    labelClassName="mb-2 text-xs font-bold text-gray-700"
                    inputClassName="input-corporate"
                  />
                </div>

                <div className="mb-4 flex items-center">
                  <input
                    aria-label="Pricing rule active"
                    type="checkbox"
                    className="mr-2 leading-tight"
                    checked={pricingForm.isActive}
                    onChange={(e) => setPricingForm({ ...pricingForm, isActive: e.target.checked })}
                  />
                  <label className="text-xs font-bold text-gray-700">Active</label>
                </div>
              </div>

              <div className="bg-gray-50 px-4 pb-4 pt-2 sm:flex sm:flex-row-reverse">
                <button type="submit" className="w-full rounded-md border border-transparent bg-blue-600 px-4 py-2 text-sm font-medium text-white shadow-sm hover:bg-blue-700 sm:ml-3 sm:w-auto sm:text-xs">Stage</button>
                <button type="button" onClick={() => setIsPricingModalOpen(false)} className="mt-3 w-full rounded-md border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50 sm:ml-3 sm:mt-0 sm:w-auto sm:text-xs">Cancel</button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {changelogTarget && createPortal(
        <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm" onClick={() => setChangelogTarget(null)}>
          <div className="relative w-full max-w-2xl max-h-[85dvh] overflow-hidden rounded-xl bg-white shadow-2xl" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-200 px-5 py-3">
              <h3 className="text-sm font-semibold text-gray-900">Changelog: {changelogTarget.title}</h3>
              <button className="text-sm text-gray-600 hover:text-gray-900" onClick={() => setChangelogTarget(null)}>Close</button>
            </div>
            <div className="max-h-[70dvh] overflow-y-auto p-5">
              {changelogLoading ? (
                <p className="text-sm text-gray-600">Loading changelog...</p>
              ) : changelogEntries.length === 0 ? (
                <p className="text-sm text-gray-500">No changelog entries found.</p>
              ) : (
                <div className="space-y-3">
                  {changelogEntries.map((entry) => (
                    <div key={entry.auditId} className="">
                      <div className="flex items-center justify-between text-xs text-gray-500">
                        <span>{entry.actorName || entry.actorEmail || 'system'}</span>
                        <span>{new Date(entry.createdAt).toLocaleString()}</span>
                      </div>
                      <p className="mt-2 text-xs font-semibold text-gray-900">{entry.description || formatChangelogLine(entry)}</p>
                      <p className="mt-1 text-xs text-gray-600">{formatChangelogLine(entry)}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

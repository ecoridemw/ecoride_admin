import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ConfigCatalogueEntry,
  SystemConfiguration,
  CreateUpdateSystemConfigurationDto,
  getConfigCatalogue,
  getSystemConfigurations,
  createSystemConfiguration,
  updateSystemConfiguration,
  deleteSystemConfiguration,
  PricingRule,
  CreateUpdatePricingRuleDto,
  getPricingRules,
  createPricingRule,
  updatePricingRule,
  deletePricingRule,
  getPaymentProviders,
  setPaymentProviderActive,
} from '../api';
import { DateInputField, ResponsiveDataSurface, ScrollableTabNav, SelectorMenu, type ScrollableTabNavItem } from '../components';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';

type TabType = 'configs' | 'pricing' | 'mobile_money';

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

export default function SystemConfigsPage() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState<TabType>('configs');
  const pricingRideTypeMenu = useDropdownMenu();
  const configKeyMenu = useDropdownMenu();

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

  const { data: configs, isLoading: configsLoading } = useQuery({
    queryKey: ['systemConfigs'],
    queryFn: getSystemConfigurations,
  });

  const { data: configCatalogue = [], isLoading: configCatalogueLoading } = useQuery({
    queryKey: ['configCatalogue'],
    queryFn: getConfigCatalogue,
  });

  const { data: pricingRules, isLoading: pricingLoading } = useQuery({
    queryKey: ['pricingRules'],
    queryFn: getPricingRules,
  });

  const { data: paymentProviders, isLoading: paymentProvidersLoading } = useQuery({
    queryKey: ['paymentProviders'],
    queryFn: getPaymentProviders,
  });

  const tabs: ScrollableTabNavItem<TabType>[] = [
    {
      value: 'configs',
      label: 'General Settings',
      count: configs?.length ?? 0,
    },
    {
      value: 'pricing',
      label: 'Pricing Rules',
      count: pricingRules?.length ?? 0,
    },
    {
      value: 'mobile_money',
      label: 'Mobile Money Settings',
      count: paymentProviders?.length ?? 0,
    },
  ];

  const selectedCatalogueEntry = configCatalogue.find((entry) => entry.key === configForm.key) ?? null;
  const configCatalogueOptions = configCatalogue.map((entry) => ({
    value: entry.key,
    label: `${entry.category} · ${entry.label}`,
    description: `${entry.key} · ${entry.dataType} · default ${entry.defaultValue}`,
  }));

  // ── Config mutations ──
  const createConfigMutation = useMutation({
    mutationFn: createSystemConfiguration,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['systemConfigs'] });
      setIsConfigModalOpen(false);
      resetConfigForm();
    },
  });

  const updateConfigMutation = useMutation({
    mutationFn: ({ key, dto }: { key: string; dto: CreateUpdateSystemConfigurationDto }) =>
      updateSystemConfiguration(key, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['systemConfigs'] });
      setIsConfigModalOpen(false);
      resetConfigForm();
    },
  });

  const deleteConfigMutation = useMutation({
    mutationFn: deleteSystemConfiguration,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['systemConfigs'] }),
  });

  // ── Pricing mutations ──
  const createPricingMutation = useMutation({
    mutationFn: createPricingRule,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pricingRules'] });
      setIsPricingModalOpen(false);
      resetPricingForm();
    },
  });

  const updatePricingMutation = useMutation({
    mutationFn: ({ id, dto }: { id: string; dto: CreateUpdatePricingRuleDto }) =>
      updatePricingRule(id, dto),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pricingRules'] });
      setIsPricingModalOpen(false);
      resetPricingForm();
    },
  });

  const deletePricingMutation = useMutation({
    mutationFn: deletePricingRule,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['pricingRules'] }),
  });

  const toggleProviderMutation = useMutation({
    mutationFn: ({ code, isActive }: { code: string; isActive: boolean }) => setPaymentProviderActive(code, isActive),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['paymentProviders'] });
    },
  });

  // ── Form helpers ──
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

  const handleEditConfig = (config: SystemConfiguration) => {
    setEditingConfig(config);
    setConfigFormError('');
    setConfigForm({
      key: config.key,
      value: config.value,
      description: config.description,
      dataType: config.dataType,
      isActive: config.isActive,
    });
    setIsConfigModalOpen(true);
  };

  const handleEditPricing = (rule: PricingRule) => {
    setEditingRule(rule);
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
  };

  const handleSubmitConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setConfigFormError('');

    if (!configForm.key.trim()) {
      setConfigFormError('Select a configuration key before saving.');
      return;
    }

    const validationError = validateConfigValue(configForm.dataType, configForm.value.trim());
    if (validationError) {
      setConfigFormError(validationError);
      return;
    }

    const dto = {
      ...configForm,
      value: configForm.value.trim(),
      description: configForm.description.trim(),
    };

    if (editingConfig) {
      updateConfigMutation.mutate({ key: editingConfig.key, dto });
    } else {
      createConfigMutation.mutate(dto);
    }
  };

  const applyCatalogueEntry = (entry: ConfigCatalogueEntry) => {
    setConfigFormError('');
    setConfigForm((current) => ({
      ...current,
      key: entry.key,
      description: entry.description,
      dataType: entry.dataType,
      value: editingConfig ? current.value : entry.defaultValue,
    }));
  };

  const handleSubmitPricing = (e: React.FormEvent) => {
    e.preventDefault();
    const dto: CreateUpdatePricingRuleDto = {
      ...pricingForm,
      effectiveFrom: pricingForm.effectiveFrom || null,
      effectiveUntil: pricingForm.effectiveUntil || null,
    };
    if (editingRule) {
      updatePricingMutation.mutate({ id: editingRule.id, dto });
    } else {
      createPricingMutation.mutate(dto);
    }
  };

  return (
    <div className="p-0">
      <div className="flex justify-between items-center mb-4">
        <div>
          <h1 className="ecoride-header">
            System Configurations</h1>
          <p className="text-xs text-gray-600">
            Manage system-wide settings and pricing rules
          </p>
        </div>
      </div>

      {/* Tabs */}
      <ScrollableTabNav
        className="mb-2"
        items={tabs}
        activeValue={activeTab}
        onChange={setActiveTab}
      />

      {/* ──────────── TAB 1: GENERAL SETTINGS ──────────── */}
      {activeTab === 'configs' && (
        <div>
          <div className="flex justify-start mb-4">
            <button
              onClick={() => { resetConfigForm(); setIsConfigModalOpen(true); }}
              className="btn-blue px-4 py-2 text-xs font-semibold inline-flex items-center gap-2"
            >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
              Add Configuration
            </button>
          </div>

          {configsLoading ? (
            <p>Loading configurations...</p>
          ) : (
            <ResponsiveDataSurface
              mobile={configs?.map((config) => (
                <div key={config.id} className="admin-mobile-data-card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-gray-900">{config.key}</p>
                      <p className="mt-1 text-xs text-gray-500 break-words">{config.value}</p>
                    </div>
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${config.isActive ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'}`}>
                      {config.isActive ? 'Active' : 'Inactive'}
                    </span>
                  </div>

                  {config.description ? (
                    <p className="mt-3 text-xs text-gray-500">{config.description}</p>
                  ) : null}

                  <div className="mt-4 flex items-center justify-end gap-2 border-t border-gray-100 pt-3">
                    <button
                      onClick={() => handleEditConfig(config)}
                      className="admin-icon-button text-blue-600 hover:text-blue-900"
                      title="Edit"
                    >
                      <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                      </svg>
                    </button>
                    <button
                      onClick={() => {
                        if (window.confirm(`Delete "${config.key}"?`)) {
                          deleteConfigMutation.mutate(config.key);
                        }
                      }}
                      className="admin-icon-button text-red-600 hover:text-red-900"
                      title="Delete"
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
                <table className="min-w-full rounded-lg divide-y divide-gray-200">
                  <thead className="bg-gray-100 dark:bg-gray-900 dark:text-white/60">
                    <tr>
                      <th className="px-4 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Key</th>
                      <th className="px-4 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Value</th>
                      <th className="px-4 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Description</th>
                      <th className="px-4 py-4 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Status</th>
                      <th className="px-4 py-4 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-200">
                    {configs?.map((config) => (
                      <tr key={config.id}>
                        <td className="p-4 whitespace-nowrap text-xs font-medium text-gray-900">{config.key}</td>
                        <td className="p-4 whitespace-nowrap text-xs text-gray-500">{config.value}</td>
                        <td className="p-4 whitespace-normal text-xs text-gray-500">{config.description}</td>
                        <td className="p-4 whitespace-nowrap text-xs">
                          <span className={`px-2.5 py-0.5 inline-flex text-xs leading-5 font-semibold rounded-full ${
                            config.isActive ? 'bg-green-100 text-green-700' : 'bg-yellow-100 text-yellow-700'
                          }`}>
                            {config.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="p-4 whitespace-nowrap text-right text-xs font-semibold gap-4 flex justify-end">
                          <button
                            onClick={() => handleEditConfig(config)}
                            className="text-blue-600 hover:text-blue-900"
                            title="Edit"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                            </svg>
                          </button>
                          <button
                            onClick={() => { 
                              if (window.confirm(`Delete "${config.key}"?`)) 
                              deleteConfigMutation.mutate(config.key); 
                            }} 
                            className="text-red-600 hover:text-red-900"
                            title="Delete"
                          >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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

      {/* ──────────── TAB 2: PRICING RULES ──────────── */}
      {activeTab === 'pricing' && (
        <div>
          <div className="flex justify-start mb-4">
            <button
              onClick={() => { resetPricingForm(); setIsPricingModalOpen(true); }}
              className="btn-blue px-4 py-2 text-xs font-semibold inline-flex items-center gap-2"
            >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
            </svg>
              Add Pricing Rule
            </button>
          </div>

          {pricingLoading ? (
            <p>Loading pricing rules...</p>
          ) : !pricingRules?.length ? (
            <div className="bg-white rounded-lg shadow p-8 text-center">
              <p className="text-gray-500">No pricing rules configured yet.</p>
              <p className="text-gray-400 text-xs mt-1">Add a pricing rule to set base fare, per km rate, etc.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {pricingRules.map((rule) => (
                <div key={rule.id} className={`bg-white rounded-lg shadow p-5 border-l-4 ${rule.isActive ? 'border-green-500' : 'border-gray-300'}`}>
                  <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <h3 className="text-sm font-semibold text-gray-900">
                        {RIDE_TYPE_LABELS[rule.rideType] || rule.rideType}
                      </h3>
                      <span className={`px-2.5 py-0.5 text-xs rounded-full ${
                        rule.isActive ? 'bg-green-100 text-green-700 font-semibold' : 'bg-yellow-100 text-yellow-700'
                      }`}>
                        {rule.isActive ? 'Active' : 'Inactive'}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <button 
                        onClick={() => handleEditPricing(rule)} 
                        className="text-indigo-600 hover:text-indigo-900 text-sm font-medium">
                          Edit
                      </button>
                      <button
                        onClick={() => { if (window.confirm('Delete this pricing rule?')) deletePricingMutation.mutate(rule.id); }}
                        className="text-red-600 hover:text-red-900 text-sm font-medium">
                          Delete
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Base Fare</p>
                      <p className="text-sm font-bold text-gray-900">MWK {rule.baseFare.toLocaleString()}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Per Km Rate</p>
                      <p className="text-sm font-bold text-gray-900">MWK {rule.perKmRate.toLocaleString()}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Per Minute Rate</p>
                      <p className="text-sm font-bold text-gray-900">MWK {rule.perMinuteRate.toLocaleString()}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Minimum Fare</p>
                      <p className="text-sm font-bold text-gray-900">MWK {rule.minimumFare.toLocaleString()}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Surge Multiplier</p>
                      <p className="text-sm font-bold text-gray-900">{rule.surgeMultiplier}x</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Luxury Markup</p>
                      <p className="text-sm font-bold text-gray-900">{rule.luxuryMarkupPercent}%</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Effective From</p>
                      <p className="text-sm font-medium text-gray-900">{new Date(rule.effectiveFrom).toLocaleDateString()}</p>
                    </div>
                    <div className="bg-gray-50 rounded-lg p-3">
                      <p className="text-xs text-gray-500 uppercase tracking-wide">Effective Until</p>
                      <p className="text-sm font-medium text-gray-900">{rule.effectiveUntil ? new Date(rule.effectiveUntil).toLocaleDateString() : 'No end date'}</p>
                    </div>
                  </div>

                  <p className="text-xs text-gray-400 mt-3">
                    Last updated: {new Date(rule.updatedAt).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ──────────── TAB 3: MOBILE MONEY SETTINGS ──────────── */}
      {activeTab === 'mobile_money' && (
        <div className="space-y-4">
          <div className="admin-panel p-4">
            <h2 className="text-base font-semibold text-gray-900">Mobile Money Providers</h2>
            <p className="mt-1 text-xs text-gray-500">
              Enable or disable supported mobile money operators used for rider payments and collections.
            </p>
          </div>

          <div className="admin-table-shell">
            <div className="p-4 border-b border-gray-200 flex items-center justify-between">
              <div className="font-semibold">Provider Activation</div>
              {toggleProviderMutation.isPending ? <div className="text-xs text-gray-500">Updating…</div> : null}
            </div>

            {paymentProvidersLoading ? (
              <div className="p-4 text-sm text-gray-600">Loading mobile money providers…</div>
            ) : !paymentProviders?.length ? (
              <div className="p-8 text-center">
                <p className="text-sm text-gray-500">No mobile money providers found.</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {paymentProviders.map((provider) => (
                  <div key={provider.code} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="font-medium text-gray-900 truncate">{provider.name}</div>
                      <div className="mt-1 text-xs text-gray-500">
                        code: {provider.code} • prefix: {provider.phonePrefix} • operator: {provider.operatorId}
                      </div>
                    </div>
                    <label className="flex items-center gap-3">
                      <span className={`text-xs font-medium ${provider.isActive ? 'text-green-700' : 'text-gray-500'}`}>
                        {provider.isActive ? 'Active' : 'Inactive'}
                      </span>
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

      {/* ──────────── CONFIG MODAL ──────────── */}
      {isConfigModalOpen && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setIsConfigModalOpen(false)}
        >
          <div
            className="relative w-full max-w-xl overflow-y-auto rounded-xl bg-white text-left shadow-2xl max-h-[90dvh]"
            onClick={(event) => event.stopPropagation()}
          >
            <form onSubmit={handleSubmitConfig}>
              <div className="bg-white p-4 sm:p-5">
                  <h3 className="text-base font-semibold text-gray-900 mb-2">
                    {editingConfig ? 'Edit Configuration' : 'Add Configuration'}
                  </h3>
                  {configFormError ? (
                    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {configFormError}
                    </div>
                  ) : null}
                  <div className="mb-4">
                    <label className="block text-gray-700 text-xs font-semibold mb-2">Key</label>
                    {editingConfig ? (
                      <input
                        aria-label="Configuration key"
                        type="text"
                        className="input-corporate"
                        value={configForm.key}
                        required
                        disabled
                      />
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
                            applyCatalogueEntry(entry);
                          }
                          configKeyMenu.closeMenu();
                        }}
                        showDescriptions
                        wrapperClassName="w-full"
                        menuClassName="max-h-72 overflow-y-auto"
                        disabled={configCatalogueLoading || configCatalogueOptions.length === 0}
                      />
                    )}
                    {selectedCatalogueEntry ? (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-gray-600">
                        <span className="rounded-full bg-gray-100 px-2 py-1 font-semibold text-gray-700">
                          Layer: {selectedCatalogueEntry.layer === 'db' ? 'DB' : 'appsettings'}
                        </span>
                        <span className="rounded-full bg-gray-100 px-2 py-1 font-semibold text-gray-700">
                          Type: {selectedCatalogueEntry.dataType}
                        </span>
                        <span className="rounded-full bg-gray-100 px-2 py-1 font-semibold text-gray-700">
                          Default: {selectedCatalogueEntry.defaultValue}
                        </span>
                      </div>
                    ) : null}
                  </div>
                  <div className="mb-4">
                    <label className="block text-gray-700 text-xs font-semibold mb-2">Value</label>
                    <ConfigValueInput
                      dataType={configForm.dataType}
                      value={configForm.value}
                      onChange={(value) => setConfigForm({ ...configForm, value })}
                    />
                  </div>
                  <div className="mb-4">
                    <label className="block text-gray-700 text-xs font-semibold mb-2">Description</label>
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
                    <label className="block text-gray-700 text-xs font-semibold mb-2">Data Type</label>
                    <input
                      aria-label="Configuration data type"
                      type="text"
                      className="input-corporate"
                      value={configForm.dataType}
                      disabled
                    />
                  </div>
                  <div className="flex items-center">
                    <input
                      aria-label="Configuration active"
                      type="checkbox"
                      className="mr-2 leading-tight"
                      checked={configForm.isActive}
                      onChange={(e) => setConfigForm({ ...configForm, isActive: e.target.checked })}
                    />
                    <label className="text-xs text-gray-700 font-bold">Active</label>
                  </div>
                </div>
                <div className="flex gap-3 bg-gray-50 px-4 py-4 sm:flex-row-reverse sm:px-5">
                  <button type="submit" className="btn-green">
                    Save
                  </button>
                  <button type="button" onClick={() => setIsConfigModalOpen(false)} className="btn-outline">
                    Cancel
                  </button>
                </div>
            </form>
          </div>
        </div>
      )}

      {/* ──────────── PRICING MODAL ──────────── */}
      {isPricingModalOpen && (
        <div
          className="fixed inset-0 z-[200] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          onClick={() => setIsPricingModalOpen(false)}
        >
          <div
            className="relative w-full max-w-2xl overflow-y-auto rounded-xl bg-white text-left shadow-2xl max-h-[90dvh]"
            onClick={(event) => event.stopPropagation()}
          >
            <form onSubmit={handleSubmitPricing}>
              <div className="bg-white p-4 sm:p-5">
                  <h3 className="text-base font-semibold text-gray-900 mb-4">
                    {editingRule ? 'Edit Pricing Rule' : 'Add Pricing Rule'}
                  </h3>

                  {/* Ride Type */}
                  <div className="mb-4">
                    <label className="block text-gray-700 text-xs font-bold mb-2">Ride Type</label>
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

                  {/* Fare fields in 2-column grid */}
                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div>
                      <label className="block text-gray-700 text-xs font-bold mb-2">Base Fare (MWK)</label>
                      <input
                        aria-label="Base fare"
                        type="number"
                        className="shadow appearance-none border rounded w-full p-2 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        value={pricingForm.baseFare}
                        onChange={(e) => setPricingForm({ ...pricingForm, baseFare: parseFloat(e.target.value) || 0 })}
                        required
                      />
                      <p className="text-xs text-gray-400 mt-1">Fixed fee charged per ride</p>
                    </div>
                    <div>
                      <label className="block text-gray-700 text-xs font-bold mb-2">Per KM Rate (MWK)</label>
                      <input
                        aria-label="Per kilometre rate"
                        type="number"
                        step="0.01"
                        className="shadow appearance-none border rounded w-full p-2 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        value={pricingForm.perKmRate}
                        onChange={(e) => setPricingForm({ ...pricingForm, perKmRate: parseFloat(e.target.value) || 0 })}
                        required
                      />
                      <p className="text-xs text-gray-400 mt-1">Amount charged per kilometre</p>
                    </div>
                    <div>
                      <label className="block text-gray-700 text-xs font-bold mb-2">Per Minute Rate (MWK)</label>
                      <input
                        aria-label="Per minute rate"
                        type="number"
                        step="0.01"
                        className="shadow appearance-none border rounded w-full p-2 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        value={pricingForm.perMinuteRate}
                        onChange={(e) => setPricingForm({ ...pricingForm, perMinuteRate: parseFloat(e.target.value) || 0 })}
                        required
                      />
                      <p className="text-xs text-gray-400 mt-1">Amount charged per minute of ride</p>
                    </div>
                    <div>
                      <label className="block text-gray-700 text-xs font-bold mb-2">Minimum Fare (MWK)</label>
                      <input
                        aria-label="Minimum fare"
                        type="number"
                        step="0.01"
                        className="shadow appearance-none border rounded w-full p-2 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        value={pricingForm.minimumFare}
                        onChange={(e) => setPricingForm({ ...pricingForm, minimumFare: parseFloat(e.target.value) || 0 })}
                        required
                      />
                      <p className="text-xs text-gray-400 mt-1">Lowest fare a ride can cost</p>
                    </div>
                    <div>
                      <label className="block text-gray-700 text-xs font-bold mb-2">Surge Multiplier</label>
                      <input
                        aria-label="Surge multiplier"
                        type="number"
                        step="0.01"
                        className="shadow appearance-none border rounded w-full p-2 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        value={pricingForm.surgeMultiplier}
                        onChange={(e) => setPricingForm({ ...pricingForm, surgeMultiplier: parseFloat(e.target.value) || 1 })}
                        required
                      />
                      <p className="text-xs text-gray-400 mt-1">1.0 = no surge, 1.5 = 50% increase</p>
                    </div>
                    <div>
                      <label className="block text-gray-700 text-xs font-bold mb-2">Luxury Markup %</label>
                      <input
                        aria-label="Luxury markup percent"
                        type="number"
                        step="0.01"
                        className="shadow appearance-none border rounded w-full p-2 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                        value={pricingForm.luxuryMarkupPercent}
                        onChange={(e) => setPricingForm({ ...pricingForm, luxuryMarkupPercent: parseFloat(e.target.value) || 0 })}
                        required
                      />
                      <p className="text-xs text-gray-400 mt-1">Extra % added for luxury rides</p>
                    </div>
                  </div>

                  {/* Effective dates */}
                  <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <DateInputField
                      label="Effective From"
                      value={pricingForm.effectiveFrom || ''}
                      onChange={(value) => setPricingForm({ ...pricingForm, effectiveFrom: value || null })}
                      helperText="Leave blank for immediate effect"
                      labelClassName="text-gray-700 text-xs font-bold mb-2"
                      inputClassName="shadow appearance-none border rounded w-full p-2 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
                    />
                    <DateInputField
                      label="Effective Until"
                      value={pricingForm.effectiveUntil || ''}
                      onChange={(value) => setPricingForm({ ...pricingForm, effectiveUntil: value || null })}
                      helperText="Leave blank for no end date"
                      labelClassName="text-gray-700 text-xs font-bold mb-2"
                      inputClassName="shadow appearance-none border rounded w-full p-2 text-gray-700 leading-tight focus:outline-none focus:shadow-outline"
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
                    <label className="text-xs text-gray-700 font-bold">Active</label>
                  </div>

                  {/* Pricing formula preview */}
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-3">
                    <p className="text-xs font-semibold text-blue-800 mb-1">📐 Fare Formula Preview</p>
                    <p className="text-xs text-blue-700 font-mono">
                      fare = ({pricingForm.baseFare} + {pricingForm.perKmRate} × km + {pricingForm.perMinuteRate} × min) × {pricingForm.surgeMultiplier}
                    </p>
                    <p className="text-xs text-blue-600 mt-1">
                      Example 10km / 20min ride: <strong>MWK {Math.round((pricingForm.baseFare + pricingForm.perKmRate * 10 + pricingForm.perMinuteRate * 20) * pricingForm.surgeMultiplier).toLocaleString()}</strong>
                    </p>
                  </div>
                </div>

                <div className="bg-gray-50 px-4 pt-2 pb-4 sm:flex sm:flex-row-reverse">
                  <button type="submit" className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-blue-600 text-sm font-medium text-white hover:bg-blue-700 sm:ml-3 sm:w-auto sm:text-xs">
                    {editingRule ? 'Update' : 'Create'}
                  </button>
                  <button type="button" onClick={() => setIsPricingModalOpen(false)} className="mt-3 w-full inline-flex justify-center rounded-md border border-gray-300 shadow-sm px-4 py-2 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-xs">
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
      )}
    </div>
  );
}

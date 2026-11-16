import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getAdminCorporateTravelPolicy,
  getCompanies,
  getEcorideBankAccounts,
  saveAdminCorporateTravelPolicy,
  saveEcorideBankAccount,
} from '../api';
import type { CorporatePolicy, EcorideBankAccount } from '../types';
import {
  DataCard,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from './data-page-primitives';
import { DataSelector } from './data-selector';
import { ResponsiveDataSurface } from './responsive-data-surface';
import {
  CheckboxField,
  NumberInputField,
  TextInputField,
} from './form-controls';
import { StatusPill } from './status-pill';

const defaultPolicy: CorporatePolicy = {
  allowedRideTypes: [],
  pickupZones: [],
  destinationZones: [],
  allowedDays: [1, 2, 3, 4, 5],
  allowAirport: true,
  allowIntercity: true,
  allowAfterHours: true,
  allowWeekends: true,
  enablePerRideDetails: false,
  requireCostCentre: false,
  requireProjectCode: false,
  requireRidePurpose: false,
  vatRate: 0.175,
  isActive: true,
};

const emptyBank = (): Omit<EcorideBankAccount, 'id' | 'updatedAt'> & {
  id?: string;
} => ({
  bankName: '',
  branchName: '',
  accountName: '',
  accountNumber: '',
  currency: 'MWK',
  isActive: true,
  isDefault: false,
  displayOrder: 0,
});

export function CorporateBillingSettings() {
  const queryClient = useQueryClient();
  const [companyId, setCompanyId] = useState('');
  const [policy, setPolicy] = useState(defaultPolicy);
  const [bankForm, setBankForm] = useState(emptyBank);
  const companies = useQuery({
    queryKey: ['companies'],
    queryFn: getCompanies,
  });
  const banks = useQuery({
    queryKey: ['ecorideBankAccounts'],
    queryFn: () => getEcorideBankAccounts(true),
  });
  const policyQuery = useQuery({
    queryKey: ['adminCorporatePolicy', companyId],
    queryFn: () => getAdminCorporateTravelPolicy(companyId),
    enabled: Boolean(companyId),
  });

  useEffect(() => {
    if (!companyId && companies.data?.[0]) setCompanyId(companies.data[0].id);
  }, [companies.data, companyId]);
  useEffect(() => {
    setPolicy(
      policyQuery.data
        ? {
            ...policyQuery.data,
            enablePerRideDetails:
              policyQuery.data.enablePerRideDetails ?? false,
          }
        : defaultPolicy,
    );
  }, [policyQuery.data, companyId]);

  const policyMutation = useMutation({
    mutationFn: () => saveAdminCorporateTravelPolicy(companyId, policy),
    onSuccess: (saved) => {
      setPolicy({
        ...saved,
        enablePerRideDetails: saved.enablePerRideDetails ?? false,
      });
      void queryClient.invalidateQueries({
        queryKey: ['adminCorporatePolicy', companyId],
      });
    },
  });
  const bankMutation = useMutation({
    mutationFn: () => saveEcorideBankAccount(bankForm),
    onSuccess: () => {
      setBankForm(emptyBank());
      void queryClient.invalidateQueries({
        queryKey: ['ecorideBankAccounts'],
      });
    },
  });
  const settingsError =
    policyMutation.error ??
    bankMutation.error ??
    policyQuery.error ??
    banks.error;

  return (
    <div className="grid gap-10 max-sm:gap-4 xl:grid-cols-2">
      {settingsError ? (
        <p
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0 max-sm:text-xs xl:col-span-2"
          role="alert"
        >
          {settingsError.message ||
            'Corporate billing settings could not be updated.'}
        </p>
      ) : null}
      <DataCard>
        <div className="border-t border-border -mx-gutter px-gutter pt-4">
          <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
            Per-company travel and invoice policy
          </h2>
          <p className="mt-0 text-xs text-muted-foreground">
            The company rates override standard pricing. Leave rates blank to
            use default Ecoride Luxury rates.
          </p>
        </div>
        <DataSelector
          label="Corporate company"
          value={companyId}
          onChange={setCompanyId}
          options={(companies.data ?? []).map((company) => ({
            value: company.id,
            label: `${company.companyName} · ${company.companyCode}`,
          }))}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <NumberInputField
            label="Base fare (MWK)"
            value={policy.baseFare ?? policy.billingBaseFare}
            onChange={(value) =>
              setPolicy((current) => ({
                ...current,
                baseFare: value,
                billingBaseFare: value,
              }))
            }
            min={0}
            step="0.01"
            placeholder="Default Luxury Base Fare"
          />
          <NumberInputField
            label="Billing rate per km (MWK)"
            value={policy.billingPerKilometreRate}
            onChange={(value) =>
              setPolicy((current) => ({
                ...current,
                billingPerKilometreRate: value,
              }))
            }
            min={0.01}
            step="0.01"
            placeholder="Default Per-KM Rate"
          />
          <NumberInputField
            label="VAT rate"
            value={policy.vatRate}
            onChange={(value) =>
              setPolicy((current) => ({
                ...current,
                vatRate: value ?? 0.175,
              }))
            }
            min={0}
            max={1}
            step="0.001"
          />
          <NumberInputField
            label="Maximum fare (MWK)"
            value={policy.maximumFare}
            onChange={(value) =>
              setPolicy((current) => ({
                ...current,
                maximumFare: value,
              }))
            }
            placeholder="No Max Fare Limit"
          />
          <NumberInputField
            label="Maximum distance (km)"
            value={policy.maximumDistanceKm}
            onChange={(value) =>
              setPolicy((current) => ({
                ...current,
                maximumDistanceKm: value,
              }))
            }
            placeholder="No Distance Limit"
          />
        </div>
        <div className="flex flex-wrap items-center gap-4 max-sm:gap-2">
          <CheckboxField
            label="Policy active"
            checked={policy.isActive}
            onChange={(checked) =>
              setPolicy((current) => ({
                ...current,
                isActive: checked,
              }))
            }
          />
          <CheckboxField
            label="Enable per-ride details"
            checked={policy.enablePerRideDetails}
            onChange={(checked) =>
              setPolicy((current) => ({
                ...current,
                enablePerRideDetails: checked,
              }))
            }
          />
        </div>
        <div className="flex flex-wrap items-center gap-4 max-sm:gap-2">
          <button
            type="button"
            className="btn-primary"
            disabled={!companyId || policyMutation.isPending}
            onClick={() => policyMutation.mutate()}
          >
            Save company policy
          </button>
          <button
            type="button"
            className="btn-outline text-xs"
            disabled={!companyId || policyMutation.isPending}
            onClick={() =>
              setPolicy((current) => ({
                ...current,
                baseFare: undefined,
                billingBaseFare: undefined,
                billingPerKilometreRate: undefined,
                maximumFare: undefined,
                maximumDistanceKm: undefined,
              }))
            }
          >
            Clear custom rates
          </button>
        </div>
      </DataCard>

      <DataCard>
        <div className="border-t border-border -mx-gutter px-gutter pt-4">
          <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
            Ecoride bank accounts
          </h2>
          <p className="mt-0 text-xs text-muted-foreground">
            Active accounts appear on corporate invoices and payment
            instructions. Full numbers are visible only to administrators.
          </p>
        </div>
        <ResponsiveDataSurface
          className="border-0 bg-transparent shadow-none"
          mobile={(banks.data ?? []).map((account) => (
            <div
              key={account.id}
              className="admin-mobile-data-card"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-xs font-medium text-foreground">
                    {account.bankName}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {account.branchName}
                    {account.isDefault ? ' · Default' : ''}
                  </p>
                </div>
                <StatusPill status={account.isActive ? 'active' : 'inactive'} />
              </div>
              <p className="mt-1 break-words text-xs text-foreground">
                {account.accountName}
              </p>
              <p className="break-all font-mono text-xs text-muted-foreground">
                {account.accountNumber}
              </p>
              <button
                type="button"
                className="btn-outline mt-2"
                onClick={() =>
                  setBankForm({
                    id: account.id,
                    bankName: account.bankName,
                    branchName: account.branchName,
                    accountName: account.accountName,
                    accountNumber: account.accountNumber,
                    currency: account.currency,
                    isActive: account.isActive,
                    isDefault: account.isDefault,
                    displayOrder: account.displayOrder,
                  })
                }
              >
                Edit
              </button>
            </div>
          ))}
          desktop={
            <TableSurface>
              <StandardTable className="w-full min-w-[620px] text-sm">
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell>Bank</StandardHeadCell>
                    <StandardHeadCell>Branch</StandardHeadCell>
                    <StandardHeadCell>Account</StandardHeadCell>
                    <StandardHeadCell>Status</StandardHeadCell>
                    <StandardHeadCell>Action</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {banks.data?.map((account) => (
                    <tr key={account.id}>
                      <td className="px-4 py-2 font-medium">
                        {account.bankName}
                        {account.isDefault ? (
                          <p className="text-xs text-primary">Default</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-2 text-xs">
                        {account.branchName}
                      </td>
                      <td className="px-4 py-2">
                        <p className="text-xs">{account.accountName}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {account.accountNumber}
                        </p>
                      </td>
                      <td className="px-4 py-2">
                        <StatusPill
                          status={account.isActive ? 'active' : 'inactive'}
                        />
                      </td>
                      <td className="px-4 py-2">
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() =>
                            setBankForm({
                              id: account.id,
                              bankName: account.bankName,
                              branchName: account.branchName,
                              accountName: account.accountName,
                              accountNumber: account.accountNumber,
                              currency: account.currency,
                              isActive: account.isActive,
                              isDefault: account.isDefault,
                              displayOrder: account.displayOrder,
                            })
                          }
                        >
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextInputField
            label="Bank name"
            value={bankForm.bankName}
            onChange={(value) =>
              setBankForm((current) => ({
                ...current,
                bankName: value,
              }))
            }
          />
          <TextInputField
            label="Branch"
            value={bankForm.branchName}
            onChange={(value) =>
              setBankForm((current) => ({
                ...current,
                branchName: value,
              }))
            }
          />
          <TextInputField
            label="Account name"
            value={bankForm.accountName}
            onChange={(value) =>
              setBankForm((current) => ({
                ...current,
                accountName: value,
              }))
            }
          />
          <TextInputField
            label="Account number"
            value={bankForm.accountNumber}
            onChange={(value) =>
              setBankForm((current) => ({
                ...current,
                accountNumber: value,
              }))
            }
          />
          <NumberInputField
            label="Display order"
            value={bankForm.displayOrder}
            onChange={(value) =>
              setBankForm((current) => ({
                ...current,
                displayOrder: value ?? 0,
              }))
            }
          />
          <div className="flex flex-wrap items-end gap-4 pb-2 max-sm:gap-2">
            <CheckboxField
              label="Active"
              checked={bankForm.isActive}
              onChange={(checked) =>
                setBankForm((current) => ({
                  ...current,
                  isActive: checked,
                }))
              }
            />
            <CheckboxField
              label="Default"
              checked={bankForm.isDefault}
              onChange={(checked) =>
                setBankForm((current) => ({
                  ...current,
                  isDefault: checked,
                }))
              }
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-4 max-sm:gap-2">
          <button
            type="button"
            className="btn-primary"
            disabled={
              !bankForm.bankName.trim() ||
              !bankForm.accountName.trim() ||
              !bankForm.accountNumber.trim() ||
              bankMutation.isPending
            }
            onClick={() => bankMutation.mutate()}
          >
            {bankForm.id ? 'Update bank account' : 'Add bank account'}
          </button>
          {bankForm.id ? (
            <button
              type="button"
              className="btn-outline"
              onClick={() => setBankForm(emptyBank())}
            >
              Cancel edit
            </button>
          ) : null}
        </div>
      </DataCard>
    </div>
  );
}

import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import {
  createAdminCorporateInvoice,
  downloadAdminCorporateDigitalLogbook,
  downloadAdminCorporateInvoice,
  getAdminCorporateAllocatedDrivers,
  getAdminCorporateBillingSummary,
  getAdminCorporateDriverCandidates,
  getAdminCorporateTravelPolicy,
  getCompanies,
  recordAdminCorporatePayment,
  reconcileAdminCorporatePayment,
  replaceAdminCorporateAllocatedDrivers,
  saveAdminCorporateTravelPolicy,
} from '../../api';
import {
  DataCard,
  CheckboxField,
  DateInputField,
  DataSelector,
  MetricCard,
  MetricsGrid,
  NumberInputField,
  PageHeader,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
  TextAreaField,
  TextInputField,
} from '../../components';
import type { CorporatePolicy } from '../../types';
import { formatDate, formatMoney } from '../../utils/formatters';
import { getCorporatePeriodQuery } from '../../utils/corporate-reporting';

type OperationForm = 'invoice' | 'payment' | null;

const defaultPolicy: CorporatePolicy = {
  allowedRideTypes: [], pickupZones: [], destinationZones: [], allowedDays: [1, 2, 3, 4, 5],
  allowAirport: true, allowIntercity: true, allowAfterHours: true, allowWeekends: true,
  requireCostCentre: false, requireProjectCode: false, requireRidePurpose: false,
  vatRate: 0.175, isActive: true,
};

export default function CorporateCompanyDetailPage() {
  const { companyId = '' } = useParams();
  const queryClient = useQueryClient();
  const initialPeriod = getCorporatePeriodQuery('this_month');
  const [from, setFrom] = useState(initialPeriod.from ?? '');
  const [to, setTo] = useState(initialPeriod.to ?? '');
  const [operation, setOperation] = useState<OperationForm>(null);
  const [invoiceBankId, setInvoiceBankId] = useState('');
  const [invoiceDueAt, setInvoiceDueAt] = useState('');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [paymentBankId, setPaymentBankId] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentAmount, setPaymentAmount] = useState<number>();
  const [paymentPaidAt, setPaymentPaidAt] = useState(new Date().toISOString().slice(0, 16));
  const [paymentNotes, setPaymentNotes] = useState('');
  const [driverSearch, setDriverSearch] = useState('');
  const [selectedDriverIds, setSelectedDriverIds] = useState<string[]>([]);
  const [policy, setPolicy] = useState<CorporatePolicy>(defaultPolicy);

  const companies = useQuery({ queryKey: ['companies'], queryFn: getCompanies });
  const company = companies.data?.find((item) => item.id === companyId);
  const summary = useQuery({
    queryKey: ['adminCorporateBilling', companyId, from, to],
    queryFn: () => getAdminCorporateBillingSummary(companyId, from, to),
    enabled: Boolean(companyId && from && to),
  });
  const allocated = useQuery({
    queryKey: ['adminCorporateAllocatedDrivers', companyId],
    queryFn: () => getAdminCorporateAllocatedDrivers(companyId),
    enabled: Boolean(companyId),
  });
  const candidates = useQuery({
    queryKey: ['adminCorporateDriverCandidates', companyId, driverSearch],
    queryFn: () => getAdminCorporateDriverCandidates(companyId, driverSearch || undefined),
    enabled: Boolean(companyId),
  });
  const policyQuery = useQuery({
    queryKey: ['adminCorporatePolicy', companyId],
    queryFn: () => getAdminCorporateTravelPolicy(companyId),
    enabled: Boolean(companyId),
  });

  useEffect(() => {
    if (allocated.data) setSelectedDriverIds(allocated.data.map((driver) => driver.driverId));
  }, [allocated.data]);
  useEffect(() => {
    if (policyQuery.data) setPolicy(policyQuery.data);
  }, [policyQuery.data]);
  useEffect(() => {
    const defaultAccount = summary.data?.bankAccounts.find((account) => account.isDefault) ?? summary.data?.bankAccounts[0];
    if (!defaultAccount) return;
    setInvoiceBankId((current) => current || defaultAccount.id);
    setPaymentBankId((current) => current || defaultAccount.id);
  }, [summary.data]);

  const refreshFinance = () => queryClient.invalidateQueries({ queryKey: ['adminCorporateBilling', companyId] });
  const invoiceMutation = useMutation({
    mutationFn: () => createAdminCorporateInvoice(companyId, { periodStart: from, periodEnd: to, bankAccountId: invoiceBankId, dueAt: invoiceDueAt ? new Date(`${invoiceDueAt}T23:59:59`).toISOString() : undefined, notes: invoiceNotes || undefined }),
    onSuccess: () => { setOperation(null); setInvoiceNotes(''); void refreshFinance(); },
  });
  const paymentMutation = useMutation({
    mutationFn: () => recordAdminCorporatePayment(companyId, { bankAccountId: paymentBankId, transactionReference: paymentReference.trim(), amount: paymentAmount ?? 0, paidAt: new Date(paymentPaidAt).toISOString(), notes: paymentNotes || undefined }),
    onSuccess: () => { setOperation(null); setPaymentReference(''); setPaymentAmount(undefined); setPaymentNotes(''); void refreshFinance(); },
  });
  const reconcileMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'cleared' | 'rejected' }) => reconcileAdminCorporatePayment(id, status),
    onSuccess: refreshFinance,
  });
  const driversMutation = useMutation({
    mutationFn: () => replaceAdminCorporateAllocatedDrivers(companyId, selectedDriverIds),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['adminCorporateAllocatedDrivers', companyId] }),
  });
  const policyMutation = useMutation({
    mutationFn: () => saveAdminCorporateTravelPolicy(companyId, policy),
    onSuccess: (saved) => { setPolicy(saved); void queryClient.invalidateQueries({ queryKey: ['adminCorporatePolicy', companyId] }); },
  });

  const driverOptions = useMemo(() => candidates.data ?? [], [candidates.data]);
  const operationError = invoiceMutation.error ?? paymentMutation.error ?? reconcileMutation.error
    ?? driversMutation.error ?? policyMutation.error ?? summary.error;
  if (!companyId) return <p className="text-sm text-red-700">Company id is missing.</p>;

  return (
    <div className="space-y-0">
      <PageHeader title={company?.companyName ?? 'Corporate account'} subtitle={`${company?.companyCode ?? ''} · Billing, policy, driver allocation, invoices, logbooks, and payment reconciliation.`} right={<Link to="/corporate" className="btn-secondary">Back to companies</Link>} />

      {operationError ? <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">{operationError.message || 'The corporate operation could not be completed.'}</p> : null}

      <DataCard>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="grid gap-2 sm:grid-cols-2"><DateInputField label="Period start" value={from} onChange={setFrom} /><DateInputField label="Period end" value={to} onChange={setTo} min={from} /></div>
          <div className="flex gap-2"><button type="button" className="btn-secondary" onClick={() => setOperation('payment')}>Record payment</button><button type="button" className="btn-primary" onClick={() => setOperation('invoice')}>Issue invoice & logbook</button></div>
        </div>
      </DataCard>

      <MetricsGrid><MetricCard label="Amount owed" value={formatMoney(summary.data?.outstandingBalance ?? 0, 'MWK')} /><MetricCard label="Pending payments" value={formatMoney(summary.data?.pendingPaymentsAmount ?? 0, 'MWK')} /><MetricCard label="Cleared payments" value={formatMoney(summary.data?.clearedPaymentsAmount ?? 0, 'MWK')} note={`${formatMoney(summary.data?.unappliedCredit ?? 0, 'MWK')} unapplied credit`} /><MetricCard label="Allocated drivers" value={(allocated.data?.length ?? 0).toLocaleString()} /></MetricsGrid>

      {operation && <DataCard>
        <div className="flex items-start justify-between"><div><h2 className="text-sm font-semibold">{operation === 'invoice' ? 'Issue invoice and digital logbook' : 'Record corporate bank payment'}</h2><p className="mt-1 text-xs text-muted-foreground">{operation === 'invoice' ? 'Completed rides in the selected period are snapshotted once and cannot be invoiced twice.' : 'The transfer remains pending until an administrator clears it.'}</p></div><button type="button" className="btn-outline" onClick={() => setOperation(null)}>Close</button></div>
        {operation === 'invoice' ? <div className="grid gap-3 md:grid-cols-2"><DataSelector label="Ecoride bank account" value={invoiceBankId} onChange={setInvoiceBankId} options={(summary.data?.bankAccounts ?? []).map((account) => ({ value: account.id, label: `${account.bankName} · ${account.accountNumber}` }))} /><DateInputField label="Payment due date" value={invoiceDueAt} onChange={setInvoiceDueAt} min={to} /><TextAreaField label="Invoice notes" value={invoiceNotes} onChange={setInvoiceNotes} rows={2} containerClassName="md:col-span-2" /><div className="md:col-span-2"><button type="button" className="btn-primary" disabled={!invoiceBankId || !from || !to || invoiceMutation.isPending} onClick={() => invoiceMutation.mutate()}>{invoiceMutation.isPending ? 'Issuing…' : 'Issue invoice'}</button></div></div> : <div className="grid gap-3 md:grid-cols-2"><DataSelector label="Receiving bank account" value={paymentBankId} onChange={setPaymentBankId} options={(summary.data?.bankAccounts ?? []).map((account) => ({ value: account.id, label: `${account.bankName} · ${account.accountNumber}` }))} /><TextInputField label="Transaction reference" value={paymentReference} onChange={setPaymentReference} /><NumberInputField label="Amount (MWK)" value={paymentAmount} onChange={setPaymentAmount} min={0.01} step="0.01" /><DateInputField type="datetime-local" label="Payment date and time" value={paymentPaidAt} onChange={setPaymentPaidAt} /><TextAreaField label="Notes" value={paymentNotes} onChange={setPaymentNotes} rows={2} containerClassName="md:col-span-2" /><div className="md:col-span-2"><button type="button" className="btn-primary" disabled={!paymentBankId || !paymentReference.trim() || !paymentAmount || paymentMutation.isPending} onClick={() => paymentMutation.mutate()}>{paymentMutation.isPending ? 'Recording…' : 'Record pending payment'}</button></div></div>}
      </DataCard>}

      <DataCard><div><h2 className="text-sm font-semibold">Invoices</h2><p className="mt-1 text-xs text-muted-foreground">Immutable billing documents for the selected period.</p></div><TableSurface><StandardTable className="w-full min-w-[980px] text-sm"><StandardTableHead><tr><StandardHeadCell>Invoice</StandardHeadCell><StandardHeadCell>Period</StandardHeadCell><StandardHeadCell className="text-right">Rides</StandardHeadCell><StandardHeadCell className="text-right">Distance</StandardHeadCell><StandardHeadCell className="text-right">Total</StandardHeadCell><StandardHeadCell className="text-right">Balance</StandardHeadCell><StandardHeadCell>Status</StandardHeadCell><StandardHeadCell>Documents</StandardHeadCell></tr></StandardTableHead><tbody className="divide-y divide-border">{summary.data?.invoices.map((invoice) => <tr key={invoice.id}><td className="px-4 py-2 font-semibold">{invoice.invoiceNumber}</td><td className="px-4 py-2 text-xs font-mono">{formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}</td><td className="px-4 py-2 text-right">{invoice.rideCount}</td><td className="px-4 py-2 text-right">{invoice.totalDistanceKm.toFixed(1)} km</td><td className="px-4 py-2 text-right">{formatMoney(invoice.total, 'MWK')}</td><td className="px-4 py-2 text-right font-semibold">{formatMoney(invoice.balanceDue, 'MWK')}</td><td className="px-4 py-2"><StatusPill status={invoice.status}>{invoice.status}</StatusPill></td><td className="px-4 py-2"><div className="flex gap-2"><button type="button" className="btn-outline" onClick={() => void downloadAdminCorporateInvoice(companyId, invoice.id, invoice.invoiceNumber)}>Invoice</button><button type="button" className="btn-outline" onClick={() => void downloadAdminCorporateDigitalLogbook(companyId, invoice.id, invoice.invoiceNumber)}>Logbook</button></div></td></tr>)}</tbody></StandardTable></TableSurface></DataCard>

      <DataCard><div><h2 className="text-sm font-semibold">Payment reconciliation</h2><p className="mt-1 text-xs text-muted-foreground">Only cleared payments reduce invoice balances and the company amount owed.</p></div><TableSurface><StandardTable className="w-full min-w-[920px] text-sm"><StandardTableHead><tr><StandardHeadCell>Paid</StandardHeadCell><StandardHeadCell>Reference</StandardHeadCell><StandardHeadCell>Bank</StandardHeadCell><StandardHeadCell className="text-right">Amount</StandardHeadCell><StandardHeadCell>Status</StandardHeadCell><StandardHeadCell>Allocation</StandardHeadCell><StandardHeadCell>Reconcile</StandardHeadCell></tr></StandardTableHead><tbody className="divide-y divide-border">{summary.data?.payments.map((payment) => <tr key={payment.id}><td className="px-4 py-2 text-xs font-mono">{formatDate(payment.paidAt, { mode: 'dateTime' })}</td><td className="px-4 py-2 font-mono text-xs">{payment.transactionReference}</td><td className="px-4 py-2 text-xs">{payment.bankName}</td><td className="px-4 py-2 text-right font-semibold">{formatMoney(payment.amount, 'MWK')}</td><td className="px-4 py-2"><StatusPill status={payment.status}>{payment.status}</StatusPill></td><td className="px-4 py-2 text-xs">{payment.allocations.map((item) => item.invoiceNumber).join(', ') || 'Oldest invoices on clearance'}</td><td className="px-4 py-2">{payment.status === 'pending' ? <div className="flex gap-2"><button type="button" className="btn-primary" disabled={reconcileMutation.isPending} onClick={() => reconcileMutation.mutate({ id: payment.id, status: 'cleared' })}>Clear</button><button type="button" className="btn-outline" disabled={reconcileMutation.isPending} onClick={() => reconcileMutation.mutate({ id: payment.id, status: 'rejected' })}>Reject</button></div> : '—'}</td></tr>)}</tbody></StandardTable></TableSurface></DataCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <DataCard><div><h2 className="text-sm font-semibold">Travel policy & billing rate</h2><p className="mt-1 text-xs text-muted-foreground">A blank rate uses the active luxury per-kilometre rate. VAT is stored as a decimal (17.5% = 0.175).</p></div><div className="grid gap-3 sm:grid-cols-2"><NumberInputField label="Company rate per km (MWK)" value={policy.billingPerKilometreRate} onChange={(value) => setPolicy((current) => ({ ...current, billingPerKilometreRate: value }))} min={0.01} step="0.01" /><NumberInputField label="VAT rate" value={policy.vatRate} onChange={(value) => setPolicy((current) => ({ ...current, vatRate: value ?? 0.175 }))} min={0} max={1} step="0.001" /><NumberInputField label="Maximum fare (MWK)" value={policy.maximumFare} onChange={(value) => setPolicy((current) => ({ ...current, maximumFare: value }))} /><NumberInputField label="Maximum distance (km)" value={policy.maximumDistanceKm} onChange={(value) => setPolicy((current) => ({ ...current, maximumDistanceKm: value }))} /><CheckboxField label="Policy active" checked={policy.isActive} onChange={(checked) => setPolicy((current) => ({ ...current, isActive: checked }))} /><div className="sm:col-span-2"><button type="button" className="btn-primary" disabled={policyMutation.isPending} onClick={() => policyMutation.mutate()}>Save policy</button></div></div></DataCard>

        <DataCard><div><h2 className="text-sm font-semibold">Allocated drivers</h2><p className="mt-1 text-xs text-muted-foreground">This is the complete dispatch pool for this company; replacing it changes who can receive or accept corporate rides.</p></div><TextInputField label="Search eligible corporate drivers" value={driverSearch} onChange={setDriverSearch} placeholder="Driver name" /><div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-border p-2">{driverOptions.map((driver) => <CheckboxField key={driver.driverId} className="justify-between rounded p-2 hover:bg-muted" label={<><span className="font-semibold">{driver.fullName}</span><span className="ml-2 text-muted-foreground">{driver.rating.toFixed(1)} · {driver.complianceStatus}</span></>} checked={selectedDriverIds.includes(driver.driverId)} onChange={(checked) => setSelectedDriverIds((current) => checked ? [...new Set([...current, driver.driverId])] : current.filter((id) => id !== driver.driverId))} />)}</div><div className="flex items-center justify-between"><p className="text-xs text-muted-foreground">{selectedDriverIds.length} selected</p><button type="button" className="btn-primary" disabled={driversMutation.isPending} onClick={() => driversMutation.mutate()}>Save allocation</button></div></DataCard>
      </div>
    </div>
  );
}

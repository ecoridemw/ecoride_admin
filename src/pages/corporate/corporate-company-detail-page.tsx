import { useEffect, useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useParams } from 'react-router-dom';
import { useAuth } from '../../context/auth-context';
import { isCorporatePortal } from '../../config/portal-scope';
import { hasAnyAdminTier } from '../../utils/admin-access';
import {
  createAdminCorporateInvoice,
  deleteCompanyHubDecoration,
  // downloadAdminCorporateDigitalLogbook,
  // downloadAdminCorporateInvoice,
  // downloadCorporateDigitalLogbook,
  // downloadCorporateInvoice,
  getAdminCorporateBillingSummary,
  getAdminCorporateTravelPolicy,
  getCompanies,
  getCompany,
  getCorporateBilling,
  getCorporatePolicy,
  recordAdminCorporatePayment,
  reconcileAdminCorporatePayment,
  saveAdminCorporateTravelPolicy,
  saveCorporatePolicy,
  uploadCompanyHubDecoration,
  getUserFacingError,
} from '../../api';
import {
  BorderedPageSection,
  DataCard,
  HiddenFileInput,
  InlineNotice,
  PageHeader,
} from '../../components';
import { MarketingShowcaseImageCropDialog } from '../../components/marketing-showcase-image-crop-dialog';
import { CorporateDriverAssignmentsCard } from '../../components/corporate-driver-assignments-card';
import { CorporateAccountHealthSection } from '../../components/corporate-account-health-section';
import {
  prepareMarketingImageSource,
  type MarketingImageSource,
  type ProcessedMarketingImage,
} from '../../utils/marketing-showcase-image';
import { analyzeCorporateHubArtwork } from '../../utils/corporate-hub-artwork';
import type {
  Company,
  CorporateHubArtworkTextTones,
  CorporateHubTextTone,
  CorporatePolicy,
} from '../../types';
// import { formatDate, formatMoney } from '../../utils/formatters';
import { formatMK } from '../../utils/formatters';
import { getCorporatePeriodQuery } from '../../utils/corporate-reporting';

type OperationForm = 'invoice' | 'payment' | null;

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

const riderTextColor = (tone: CorporateHubTextTone | undefined) =>
  tone === 'dark' ? '#141414' : '#ffffff';

const riderTextScrim = (tone: CorporateHubTextTone | undefined) =>
  tone === 'dark'
    ? 'linear-gradient(90deg, rgba(255,255,255,0.38), rgba(255,255,255,0))'
    : 'linear-gradient(90deg, rgba(0,0,0,0.38), rgba(0,0,0,0))';

export default function CorporateCompanyDetailPage() {
  const { companyId: routeCompanyId = '' } = useParams();
  const { user } = useAuth();
  const activeCompanyId = routeCompanyId || user?.companyId || '';

  const queryClient = useQueryClient();
  const initialPeriod = getCorporatePeriodQuery('this_month');
  const [from] = useState(initialPeriod.from ?? '');
  const [to] = useState(initialPeriod.to ?? '');
  const [, setOperation] = useState<OperationForm>(null);
  const [invoiceBankId, setInvoiceBankId] = useState('');
  const [invoiceDueAt] = useState('');
  const [invoiceNotes, setInvoiceNotes] = useState('');
  const [paymentBankId, setPaymentBankId] = useState('');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentAmount, setPaymentAmount] = useState<number>();
  const [paymentPaidAt] = useState(new Date().toISOString().slice(0, 16));
  const [paymentNotes, setPaymentNotes] = useState('');
  const [policy, setPolicy] = useState<CorporatePolicy>(defaultPolicy);

  // Decoration artwork state & crop dialog
  const [cropSource, setCropSource] = useState<MarketingImageSource | null>(
    null,
  );
  const [imageError, setImageError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isPlatformAdmin =
    !isCorporatePortal && hasAnyAdminTier(user, ['admin', 'super_admin']);

  const companies = useQuery({
    queryKey: ['companies'],
    queryFn: getCompanies,
    enabled: isPlatformAdmin,
  });
  const singleCompany = useQuery({
    queryKey: ['company', activeCompanyId],
    queryFn: () => getCompany(activeCompanyId),
    enabled: Boolean(activeCompanyId),
  });

  const company: Company | undefined = useMemo(() => {
    return (
      singleCompany.data ??
      companies.data?.find((item) => item.id === activeCompanyId)
    );
  }, [companies.data, singleCompany.data, activeCompanyId]);

  const summary = useQuery({
    queryKey: [
      'corporateBillingSummary',
      activeCompanyId,
      from,
      to,
      isPlatformAdmin,
    ],
    queryFn: () =>
      isPlatformAdmin
        ? getAdminCorporateBillingSummary(activeCompanyId, from, to)
        : getCorporateBilling(from, to),
    enabled: Boolean(activeCompanyId && from && to),
  });
  const policyQuery = useQuery({
    queryKey: ['corporatePolicy', activeCompanyId, isPlatformAdmin],
    queryFn: () =>
      isPlatformAdmin
        ? getAdminCorporateTravelPolicy(activeCompanyId)
        : getCorporatePolicy(),
    enabled: Boolean(activeCompanyId),
  });

  useEffect(() => {
    if (policyQuery.data) {
      setPolicy({
        ...policyQuery.data,
        enablePerRideDetails: policyQuery.data.enablePerRideDetails ?? false,
      });
    }
  }, [policyQuery.data]);
  useEffect(() => {
    const defaultAccount =
      summary.data?.bankAccounts.find((account) => account.isDefault) ??
      summary.data?.bankAccounts[0];
    if (!defaultAccount) return;
    setInvoiceBankId((current) => current || defaultAccount.id);
    setPaymentBankId((current) => current || defaultAccount.id);
  }, [summary.data]);

  const refreshCompanyData = () => {
    void queryClient.invalidateQueries({
      queryKey: ['companies'],
    });
    void queryClient.invalidateQueries({
      queryKey: ['company', activeCompanyId],
    });
  };
  const refreshFinance = () => {
    void queryClient.invalidateQueries({
      queryKey: ['corporateBillingSummary'],
    });
    void queryClient.invalidateQueries({
      queryKey: ['adminCorporateBilling'],
    });
  };

  const invoiceMutation = useMutation({
    mutationFn: () =>
      createAdminCorporateInvoice(activeCompanyId, {
        periodStart: from,
        periodEnd: to,
        bankAccountId: invoiceBankId,
        dueAt: invoiceDueAt
          ? new Date(`${invoiceDueAt}T23:59:59`).toISOString()
          : undefined,
        notes: invoiceNotes || undefined,
      }),
    onSuccess: () => {
      setOperation(null);
      setInvoiceNotes('');
      void refreshFinance();
    },
  });
  const paymentMutation = useMutation({
    mutationFn: () =>
      recordAdminCorporatePayment(activeCompanyId, {
        bankAccountId: paymentBankId,
        transactionReference: paymentReference.trim(),
        amount: paymentAmount ?? 0,
        paidAt: new Date(paymentPaidAt).toISOString(),
        notes: paymentNotes || undefined,
      }),
    onSuccess: () => {
      setOperation(null);
      setPaymentReference('');
      setPaymentAmount(undefined);
      setPaymentNotes('');
      void refreshFinance();
    },
  });
  const reconcileMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: 'cleared' | 'rejected';
    }) => reconcileAdminCorporatePayment(id, status),
    onSuccess: refreshFinance,
  });
  const policyMutation = useMutation({
    mutationFn: () =>
      isPlatformAdmin
        ? saveAdminCorporateTravelPolicy(activeCompanyId, policy)
        : saveCorporatePolicy(policy),
    onSuccess: (saved) => {
      setPolicy({
        ...saved,
        enablePerRideDetails: saved.enablePerRideDetails ?? false,
      });
      void queryClient.invalidateQueries({
        queryKey: ['corporatePolicy'],
      });
      void queryClient.invalidateQueries({
        queryKey: ['adminCorporatePolicy', activeCompanyId],
      });
    },
  });

  const uploadDecorationMutation = useMutation({
    mutationFn: ({
      file,
      tones,
    }: {
      file: File;
      tones: CorporateHubArtworkTextTones;
    }) => uploadCompanyHubDecoration(activeCompanyId, file, tones),
    onSuccess: () => {
      setCropSource(null);
      setImageError('');
      refreshCompanyData();
    },
    onError: (err) => {
      setImageError(
        getUserFacingError(err, 'Failed to upload decoration artwork.'),
      );
    },
  });

  const deleteDecorationMutation = useMutation({
    mutationFn: () => deleteCompanyHubDecoration(activeCompanyId),
    onSuccess: () => {
      setImageError('');
      refreshCompanyData();
    },
    onError: (err) => {
      setImageError(
        getUserFacingError(err, 'Failed to delete decoration artwork.'),
      );
    },
  });

  const handleDecorationFile = async (file: File) => {
    try {
      setImageError('');
      const source = await prepareMarketingImageSource(file);
      setCropSource(source);
    } catch (err) {
      setImageError(getUserFacingError(err, 'Failed to read image file.'));
    }
  };

  const acceptCroppedImage = async (processed: ProcessedMarketingImage) => {
    const tones = await analyzeCorporateHubArtwork(processed.file);
    await uploadDecorationMutation.mutateAsync({
      file: processed.file,
      tones,
    });
  };

  const operationError =
    invoiceMutation.error ??
    paymentMutation.error ??
    reconcileMutation.error ??
    policyMutation.error ??
    summary.error;

  if (!activeCompanyId)
    return (
      <InlineNotice tone="error">
        Company id is missing or unassigned.
      </InlineNotice>
    );

  return (
    <div className="space-y-4">
      <PageHeader
        title={company?.companyName ?? 'Corporate Account'}
        subtitle={`${company?.companyCode ?? ''} · Billing, policy, driver allocation, hub artwork, invoices, logbooks, and payment reconciliation.`}
      />

      {operationError ? (
        <InlineNotice tone="error">
          {getUserFacingError(
            operationError,
            'The corporate operation could not be completed.',
          )}
        </InlineNotice>
      ) : null}
      {imageError ? (
        <InlineNotice tone="error">{imageError}</InlineNotice>
      ) : null}

      {isPlatformAdmin && company?.id === activeCompanyId ? (
        <CorporateAccountHealthSection
          key={`${user?.id}:${activeCompanyId}`}
          companyId={activeCompanyId}
          companyName={company.companyName}
          billing={summary.data}
          billingUnavailable={summary.isError}
        />
      ) : null}

      {/* Corporate Hub Decoration Artwork Card */}
      <BorderedPageSection className="mt-4">
        <DataCard>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
                Rider App Corporate Hub Decoration Artwork
              </h2>
              <p className="mt-0 text-xs text-foreground">
                Hot-swap the custom 2:1 decoration artwork displayed in the
                Ecoride Rider App when employees access your Corporate Hub.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {company?.hubDecorationUrl && (
                <button
                  type="button"
                  className="btn-outline text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20"
                  disabled={deleteDecorationMutation.isPending}
                  onClick={() => deleteDecorationMutation.mutate()}
                >
                  {deleteDecorationMutation.isPending
                    ? 'Clearing…'
                    : 'Clear Custom Artwork'}
                </button>
              )}
              <button
                type="button"
                className="btn-primary"
                disabled={uploadDecorationMutation.isPending}
                onClick={() => fileInputRef.current?.click()}
              >
                {uploadDecorationMutation.isPending
                  ? 'Uploading…'
                  : 'Upload Decoration Image'}
              </button>
              <HiddenFileInput
                ref={fileInputRef}
                accept="image/jpeg,image/png,image/webp"
                onFile={handleDecorationFile}
              />
            </div>
          </div>

          {/* Live Rider App Hub Preview */}
          <div className="mt-0 overflow-hidden rounded-xl border-none border-border bg-card py-0 shadow-0">
            {/* <div className="flex items-center justify-start gap-4 pb-3">
            <span className="text-xs font-medium text-foreground">
              Live Rider App Hub Preview
            </span>
            <span className="rounded-full bg-teal-500/10 px-2.5 py-0.5 text-[10px] font-medium text-teal-600 dark:bg-teal-500/20 dark:text-teal-400">
              {company?.hubDecorationUrl ? 'Custom Artwork Active' : 'Default Corporate Theme'}
            </span>
          </div> */}

            <div
              className="relative aspect-[2/1] w-full max-w-xl overflow-hidden rounded-[24px] bg-gradient-to-r from-slate-900 via-teal-950 to-slate-900 p-6 text-white shadow-md"
              style={
                company?.hubDecorationUrl
                  ? {
                      backgroundImage: `url("${company.hubDecorationUrl}")`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }
                  : undefined
              }
            >
              {!company?.hubDecorationUrl ? (
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/40 to-black/10" />
              ) : null}

              <div className="relative z-10 flex h-full flex-col justify-between">
                <div className="flex items-center justify-between">
                  <h3
                    className="min-w-0 flex-1 py-1 pr-12 text-lg font-medium"
                    style={{
                      color: riderTextColor(
                        company?.hubDecorationHeaderTextTone,
                      ),
                      background: company?.hubDecorationUrl
                        ? riderTextScrim(company.hubDecorationHeaderTextTone)
                        : undefined,
                    }}
                  >
                    {company?.companyName || 'Corporate Client'}
                  </h3>
                  <span className="rounded-full bg-white/90 px-3 py-1 text-xs font-medium text-blue-600 shadow-sm">
                    Company Billed
                  </span>
                </div>

                <div
                  className="w-3/5 py-1 pr-12"
                  style={{
                    color: riderTextColor(company?.hubDecorationMetricTextTone),
                    background: company?.hubDecorationUrl
                      ? riderTextScrim(company.hubDecorationMetricTextTone)
                      : undefined,
                  }}
                >
                  <p className="text-xs font-medium uppercase tracking-wide opacity-90">
                    Amount spent
                  </p>
                  <p className="text-xl font-medium">
                    {formatMK(company?.totalSpend ?? 0)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </DataCard>
      </BorderedPageSection>

      {isPlatformAdmin ? (
        <CorporateDriverAssignmentsCard companyId={activeCompanyId} />
      ) : null}

      {/* <DataCard>
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <DateInputField
              label="Period start"
              value={from}
              onChange={setFrom}
            />
            <DateInputField
              label="Period end"
              value={to}
              onChange={setTo}
              min={from}
            />
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setOperation('payment')}
            >
              Record payment
            </button>
            <button
              type="button"
              className="btn-primary"
              onClick={() => setOperation('invoice')}
            >
              Issue invoice & logbook
            </button>
          </div>
        </div>
      </DataCard>

      <MetricsGrid>
        <MetricCard
          label="Amount owed"
          value={formatMoney(summary.data?.outstandingBalance ?? 0, 'MWK')}
        />
        <MetricCard
          label="Pending payments"
          value={formatMoney(summary.data?.pendingPaymentsAmount ?? 0, 'MWK')}
        />
        <MetricCard
          label="Cleared payments"
          value={formatMoney(summary.data?.clearedPaymentsAmount ?? 0, 'MWK')}
          note={`${formatMoney(summary.data?.unappliedCredit ?? 0, 'MWK')} unapplied credit`}
        />
        <MetricCard
          label="Allocated drivers"
          value={(allocated.data?.length ?? 0).toLocaleString()}
        />
      </MetricsGrid>

      {operation && (
        <DataCard>
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-sm font-medium">
                {operation === 'invoice'
                  ? 'Issue invoice and digital logbook'
                  : 'Record corporate bank payment'}
              </h2>
              <p className="mt-0 text-xs text-foreground">
                {operation === 'invoice'
                  ? 'Completed rides in the selected period are snapshotted once and cannot be invoiced twice.'
                  : 'The transfer remains pending until an administrator clears it.'}
              </p>
            </div>
            <button
              type="button"
              className="btn-outline"
              onClick={() => setOperation(null)}
            >
              Close
            </button>
          </div>
          {operation === 'invoice' ? (
            <div className="grid gap-2 md:grid-cols-2">
              <DataSelector
                label="Ecoride bank account"
                value={invoiceBankId}
                onChange={setInvoiceBankId}
                options={(summary.data?.bankAccounts ?? []).map((account) => ({
                  value: account.id,
                  label: `${account.bankName} · ${account.accountNumber}`,
                }))}
              />
              <DateInputField
                label="Payment due date"
                value={invoiceDueAt}
                onChange={setInvoiceDueAt}
                min={to}
              />
              <TextAreaField
                label="Invoice notes"
                value={invoiceNotes}
                onChange={setInvoiceNotes}
                rows={2}
                containerClassName="md:col-span-2"
              />
              <div className="md:col-span-2">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    !invoiceBankId || !from || !to || invoiceMutation.isPending
                  }
                  onClick={() => invoiceMutation.mutate()}
                >
                  {invoiceMutation.isPending ? 'Issuing…' : 'Issue invoice'}
                </button>
              </div>
            </div>
          ) : (
            <div className="grid gap-2 md:grid-cols-2">
              <DataSelector
                label="Receiving bank account"
                value={paymentBankId}
                onChange={setPaymentBankId}
                options={(summary.data?.bankAccounts ?? []).map((account) => ({
                  value: account.id,
                  label: `${account.bankName} · ${account.accountNumber}`,
                }))}
              />
              <TextInputField
                label="Transaction reference"
                value={paymentReference}
                onChange={setPaymentReference}
              />
              <NumberInputField
                label="Amount (MWK)"
                value={paymentAmount}
                onChange={setPaymentAmount}
                min={0.01}
                step="0.01"
              />
              <DateInputField
                type="datetime-local"
                label="Payment date and time"
                value={paymentPaidAt}
                onChange={setPaymentPaidAt}
              />
              <TextAreaField
                label="Notes"
                value={paymentNotes}
                onChange={setPaymentNotes}
                rows={2}
                containerClassName="md:col-span-2"
              />
              <div className="md:col-span-2">
                <button
                  type="button"
                  className="btn-primary"
                  disabled={
                    !paymentBankId ||
                    !paymentReference.trim() ||
                    !paymentAmount ||
                    paymentMutation.isPending
                  }
                  onClick={() => paymentMutation.mutate()}
                >
                  {paymentMutation.isPending
                    ? 'Recording…'
                    : 'Record pending payment'}
                </button>
              </div>
            </div>
          )}
        </DataCard>
      )}

      <DataCard>
        <div>
          <h2 className="text-sm font-medium">Invoices</h2>
          <p className="mt-0 text-xs text-foreground">
            Immutable billing documents for the selected period.
          </p>
        </div>
        <TableSurface id="table-corporate-invoices">
          <StandardTable className="w-full min-w-[980px] text-sm">
            <StandardTableHead>
              <tr>
                <StandardHeadCell>Invoice</StandardHeadCell>
                <StandardHeadCell>Period</StandardHeadCell>
                <StandardHeadCell className="text-right">Rides</StandardHeadCell>
                <StandardHeadCell className="text-right">Distance</StandardHeadCell>
                <StandardHeadCell className="text-right">Total</StandardHeadCell>
                <StandardHeadCell className="text-right">Balance</StandardHeadCell>
                <StandardHeadCell>Status</StandardHeadCell>
                <StandardHeadCell>Documents</StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody className="divide-y divide-border">
              {summary.data?.invoices.map((invoice) => (
                <tr key={invoice.id}>
                  <td className="px-4 py-2 font-medium">{invoice.invoiceNumber}</td>
                  <td className="px-4 py-2 text-xs font-mono">
                    {formatDate(invoice.periodStart)} –{' '}
                    {formatDate(invoice.periodEnd)}
                  </td>
                  <td className="px-4 py-2 text-right">{invoice.rideCount}</td>
                  <td className="px-4 py-2 text-right">
                    {invoice.totalDistanceKm.toFixed(1)} km
                  </td>
                  <td className="px-4 py-2 text-right">
                    {formatMoney(invoice.total, 'MWK')}
                  </td>
                  <td className="px-4 py-2 text-right font-medium">
                    {formatMoney(invoice.balanceDue, 'MWK')}
                  </td>
                  <td className="px-4 py-2">
                    <StatusPill status={invoice.status}>
                      {invoice.status}
                    </StatusPill>
                  </td>
                  <td className="px-4 py-2">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() =>
                          void (isPlatformAdmin
                            ? downloadAdminCorporateInvoice(
                                activeCompanyId,
                                invoice.id,
                                invoice.invoiceNumber,
                              )
                            : downloadCorporateInvoice(
                                invoice.id,
                                invoice.invoiceNumber,
                              ))
                        }
                      >
                        Invoice
                      </button>
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() =>
                          void (isPlatformAdmin
                            ? downloadAdminCorporateDigitalLogbook(
                                activeCompanyId,
                                invoice.id,
                                invoice.invoiceNumber,
                              )
                            : downloadCorporateDigitalLogbook(
                                invoice.id,
                                invoice.invoiceNumber,
                              ))
                        }
                      >
                        Logbook
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      </DataCard>

      <DataCard>
        <div>
          <h2 className="text-sm font-medium">Payment reconciliation</h2>
          <p className="mt-0 text-xs text-foreground">
            Only cleared payments reduce invoice balances and the company amount
            owed.
          </p>
        </div>
        <TableSurface id="table-corporate-payment-reconciliation">
          <StandardTable className="w-full min-w-[920px] text-sm">
            <StandardTableHead>
              <tr>
                <StandardHeadCell>Paid</StandardHeadCell>
                <StandardHeadCell>Reference</StandardHeadCell>
                <StandardHeadCell>Bank</StandardHeadCell>
                <StandardHeadCell className="text-right">Amount</StandardHeadCell>
                <StandardHeadCell>Status</StandardHeadCell>
                <StandardHeadCell>Allocation</StandardHeadCell>
                <StandardHeadCell>Reconcile</StandardHeadCell>
              </tr>
            </StandardTableHead>
            <tbody className="divide-y divide-border">
              {summary.data?.payments.map((payment) => (
                <tr key={payment.id}>
                  <td className="px-4 py-2 text-xs font-mono">
                    {formatDate(payment.paidAt, { mode: 'dateTime' })}
                  </td>
                  <td className="px-4 py-2 font-mono text-xs">
                    {payment.transactionReference}
                  </td>
                  <td className="px-4 py-2 text-xs">{payment.bankName}</td>
                  <td className="px-4 py-2 text-right font-medium">
                    {formatMoney(payment.amount, 'MWK')}
                  </td>
                  <td className="px-4 py-2">
                    <StatusPill status={payment.status}>
                      {payment.status}
                    </StatusPill>
                  </td>
                  <td className="px-4 py-2 text-xs">
                    {payment.allocations
                      .map((item) => item.invoiceNumber)
                      .join(', ') || 'Oldest invoices on clearance'}
                  </td>
                  <td className="px-4 py-2">
                    {payment.status === 'pending' ? (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          className="btn-primary"
                          disabled={reconcileMutation.isPending}
                          onClick={() =>
                            reconcileMutation.mutate({
                              id: payment.id,
                              status: 'cleared',
                            })
                          }
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          className="btn-outline"
                          disabled={reconcileMutation.isPending}
                          onClick={() =>
                            reconcileMutation.mutate({
                              id: payment.id,
                              status: 'rejected',
                            })
                          }
                        >
                          Reject
                        </button>
                      </div>
                    ) : (
                      '—'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </StandardTable>
        </TableSurface>
      </DataCard>

      <div className="grid gap-4 xl:grid-cols-2">
        <DataCard id="table-corporate-travel-policy">
          <div>
            <h2 className="text-sm font-medium">Travel policy & billing rate</h2>
            <p className="mt-0 text-xs text-foreground">
              A blank rate uses the active luxury per-kilometre rate. VAT is stored
              as a decimal (17.5% = 0.175).
            </p>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <NumberInputField
              label="Company rate per km (MWK)"
              value={policy.billingPerKilometreRate}
              onChange={(value) =>
                setPolicy((current) => ({
                  ...current,
                  billingPerKilometreRate: value,
                }))
              }
              min={0.01}
              step="0.01"
            />
            <NumberInputField
              label="VAT rate"
              value={policy.vatRate}
              onChange={(value) =>
                setPolicy((current) => ({ ...current, vatRate: value ?? 0.175 }))
              }
              min={0}
              max={1}
              step="0.001"
            />
            <NumberInputField
              label="Maximum fare (MWK)"
              value={policy.maximumFare}
              onChange={(value) =>
                setPolicy((current) => ({ ...current, maximumFare: value }))
              }
            />
            <NumberInputField
              label="Maximum distance (km)"
              value={policy.maximumDistanceKm}
              onChange={(value) =>
                setPolicy((current) => ({ ...current, maximumDistanceKm: value }))
              }
            />
            <CheckboxField
              label="Policy active"
              checked={policy.isActive}
              onChange={(checked) =>
                setPolicy((current) => ({ ...current, isActive: checked }))
              }
            />
            <div className="sm:col-span-2">
              <button
                type="button"
                className="btn-primary"
                disabled={policyMutation.isPending}
                onClick={() => policyMutation.mutate()}
              >
                Save policy
              </button>
            </div>
          </div>
        </DataCard>

        <DataCard>
          <div>
            <h2 className="text-sm font-medium">Allocated drivers</h2>
            <p className="mt-0 text-xs text-foreground">
              This is the complete dispatch pool for this company; replacing it
              changes who can receive or accept corporate rides.
            </p>
          </div>
          <TextInputField
            label="Search eligible corporate drivers"
            value={driverSearch}
            onChange={setDriverSearch}
            placeholder="Driver name"
          />
          <div className="max-h-72 space-y-1 overflow-y-auto rounded-md border border-border p-2">
            {driverOptions.map((driver) => (
              <CheckboxField
                key={driver.driverId}
                className="justify-between rounded p-2 hover:bg-muted"
                label={
                  <>
                    <span className="font-medium">{driver.fullName}</span>
                    <span className="ml-2 text-muted-foreground">
                      {driver.rating.toFixed(1)} · {driver.complianceStatus}
                    </span>
                  </>
                }
                checked={selectedDriverIds.includes(driver.driverId)}
                onChange={(checked) =>
                  setSelectedDriverIds((current) =>
                    checked
                      ? [...new Set([...current, driver.driverId])]
                      : current.filter((id) => id !== driver.driverId),
                  )
                }
              />
            ))}
          </div>
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              {selectedDriverIds.length} selected
            </p>
            <button
              type="button"
              className="btn-primary"
              disabled={driversMutation.isPending}
              onClick={() => driversMutation.mutate()}
            >
              Save allocation
            </button>
          </div>
        </DataCard>
      </div> */}

      {cropSource ? (
        <MarketingShowcaseImageCropDialog
          source={cropSource}
          onCancel={() => setCropSource(null)}
          onConfirm={acceptCroppedImage}
        />
      ) : null}
    </div>
  );
}

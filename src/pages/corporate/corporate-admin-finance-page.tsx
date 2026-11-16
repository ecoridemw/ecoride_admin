import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  downloadCorporateAccountingExport,
  downloadCorporateDigitalLogbook,
  downloadCorporateInvoice,
  getCorporateAnomalies,
  getCorporateBilling,
  // getCorporateSustainability,
  reviewCorporateAnomaly,
} from '../../api';
import {
  CorporatePeriodControls,
  DataCard,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { useCorporateReportingPeriod } from '../../context/corporate-reporting-context';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { formatDate, formatMoney } from '../../utils/formatters';

function paymentTone(
  status: string,
): 'success' | 'danger' | 'warning' | 'info' {
  if (status === 'cleared' || status === 'paid') return 'success';
  if (status === 'rejected' || status === 'overdue') return 'danger';
  if (status === 'pending') return 'warning';
  return 'info';
}

export default function CorporateAdminFinancePage() {
  const queryClient = useQueryClient();
  const {
    preset,
    query: period,
    setPreset,
    setQuery,
  } = useCorporateReportingPeriod();
  const billing = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.billingRange(period),
    queryFn: () => getCorporateBilling(period.from, period.to),
    staleTime: adminPollingTiers.standard,
  });
  // const sustainability = useQuery({
  //   queryKey: adminQueryKeys.corporateAdmin.sustainabilityRange(period),
  //   queryFn: () => getCorporateSustainability(period.from, period.to),
  //   staleTime: adminPollingTiers.slow,
  // });
  const anomalies = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.anomalies('open'),
    queryFn: () => getCorporateAnomalies('open'),
  });
  const review = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: 'reviewed' | 'dismissed' | 'escalated';
    }) => reviewCorporateAnomaly(id, status),
    onSuccess: () =>
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.anomalies('open'),
      }),
  });

  const data = billing.data;

  return (
    <div className="space-y-4">
      <PageHeader
        title="Finance & Reconciliation"
        subtitle="Issued invoices, digital logbooks, payment evidence, clearing status, and the company balance in Malawi kwacha."
        right={
          <CorporatePeriodControls
            query={period}
            preset={preset}
            onPresetChange={setPreset}
            onQueryChange={setQuery}
          />
        }
      />

      {billing.error ? (
        <p
          className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 max-sm:!rounded-none max-sm:!shadow-none max-sm:border-0 max-sm:bg-transparent max-sm:px-0 max-sm:py-0 max-sm:text-xs"
          role="alert"
        >
          Unable to load the corporate finance ledger. Refresh the page or
          contact Ecoride operations.
        </p>
      ) : null}

      <MetricsGrid>
        <MetricCard
          label="Amount owed"
          value={formatMoney(data?.outstandingBalance ?? 0, 'MWK')}
          note={<span className="max-sm:hidden">open invoice balances</span>}
        />
        <MetricCard
          label="Pending verification"
          value={formatMoney(data?.pendingPaymentsAmount ?? 0, 'MWK')}
          note={
            <span className="max-sm:hidden">
              {data?.paymentsMade ?? 0} payments made
            </span>
          }
        />
        <MetricCard
          label="Payments cleared"
          value={formatMoney(data?.clearedPaymentsAmount ?? 0, 'MWK')}
          note={
            <span className="max-sm:hidden">{`${data?.paymentsCleared ?? 0} verified · ${formatMoney(data?.unappliedCredit ?? 0, 'MWK')} unapplied`}</span>
          }
        />
        <MetricCard
          label="Available credit"
          value={
            data?.creditLimit == null
              ? 'Unlimited'
              : formatMoney(data.availableCredit, 'MWK')
          }
          note={
            <span className="max-sm:hidden">{`Billing cycle: ${data?.billingCycle ?? '—'}`}</span>
          }
        />
      </MetricsGrid>

      <DataCard>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 max-sm:w-full">
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Invoices and digital logbooks
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Each invoice is paired with a landscape A4 ride logbook for its
              fixed billing period.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              void downloadCorporateAccountingExport(period.from, period.to)
            }
          >
            Export accounting CSV
          </button>
        </div>
        {(data?.invoices.length ?? 0) === 0 && !billing.isLoading ? (
          <p className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground max-sm:!rounded-none max-sm:border-0 max-sm:px-0 max-sm:text-xs">
            No invoices were issued for this period.
          </p>
        ) : (
          <ResponsiveDataSurface
            className="border-0 bg-transparent shadow-none"
            mobile={(data?.invoices ?? []).map((invoice) => (
              <div
                key={invoice.id}
                className="admin-mobile-data-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-xs font-medium text-foreground">
                      {invoice.invoiceNumber}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {invoice.rideCount} completed rides ·{' '}
                      {invoice.totalDistanceKm.toFixed(1)} km
                    </p>
                  </div>
                  <StatusPill tone={paymentTone(invoice.status)}>
                    {invoice.status}
                  </StatusPill>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Total</p>
                    <p className="admin-mobile-stat-value font-medium">
                      {formatMoney(invoice.total, 'MWK')}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Balance due</p>
                    <p className="admin-mobile-stat-value font-medium">
                      {formatMoney(invoice.balanceDue, 'MWK')}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Period</p>
                    <p className="admin-mobile-stat-value font-mono">
                      {formatDate(invoice.periodStart)} –{' '}
                      {formatDate(invoice.periodEnd)}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="admin-mobile-stat-label">Rate / km · VAT</p>
                    <p className="admin-mobile-stat-value">
                      {formatMoney(invoice.perKilometreRate, 'MWK')} ·{' '}
                      {formatMoney(invoice.vatAmount, 'MWK')}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() =>
                      void downloadCorporateInvoice(
                        invoice.id,
                        invoice.invoiceNumber,
                      )
                    }
                  >
                    Invoice PDF
                  </button>
                  <button
                    type="button"
                    className="btn-outline"
                    onClick={() =>
                      void downloadCorporateDigitalLogbook(
                        invoice.id,
                        invoice.invoiceNumber,
                      )
                    }
                  >
                    Logbook
                  </button>
                </div>
              </div>
            ))}
            desktop={
              <TableSurface id="table-corporate-finance-invoices">
                <StandardTable className="w-full min-w-[1080px] text-sm">
                  <StandardTableHead>
                    <tr>
                      <StandardHeadCell>Invoice</StandardHeadCell>
                      <StandardHeadCell>Period</StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Distance
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Rate / km
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        VAT
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Total
                      </StandardHeadCell>
                      <StandardHeadCell className="text-right">
                        Balance due
                      </StandardHeadCell>
                      <StandardHeadCell>Status</StandardHeadCell>
                      <StandardHeadCell>Documents</StandardHeadCell>
                    </tr>
                  </StandardTableHead>
                  <tbody className="divide-y divide-border">
                    {data?.invoices.map((invoice) => (
                      <tr
                        key={invoice.id}
                        className="hover:bg-muted/40"
                      >
                        <td className="px-4 py-2">
                          <p className="font-medium">{invoice.invoiceNumber}</p>
                          <p className="text-xs text-muted-foreground">
                            {invoice.rideCount} completed rides
                          </p>
                        </td>
                        <td
                          data-sort-type="date"
                          data-sort-value={invoice.periodStart ?? ''}
                          className="px-4 py-2 text-xs font-mono"
                        >
                          {formatDate(invoice.periodStart)} –{' '}
                          {formatDate(invoice.periodEnd)}
                        </td>
                        <td className="px-4 py-2 text-right">
                          {invoice.totalDistanceKm.toFixed(1)} km
                        </td>
                        <td className="px-4 py-2 text-right">
                          {formatMoney(invoice.perKilometreRate, 'MWK')}
                        </td>
                        <td className="px-4 py-2 text-right">
                          {formatMoney(invoice.vatAmount, 'MWK')}
                        </td>
                        <td className="px-4 py-2 text-right font-medium">
                          {formatMoney(invoice.total, 'MWK')}
                        </td>
                        <td className="px-4 py-2 text-right font-medium">
                          {formatMoney(invoice.balanceDue, 'MWK')}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill tone={paymentTone(invoice.status)}>
                            {invoice.status}
                          </StatusPill>
                        </td>
                        <td className="px-4 py-2">
                          <div className="flex gap-2">
                            <button
                              type="button"
                              className="btn-outline"
                              onClick={() =>
                                void downloadCorporateInvoice(
                                  invoice.id,
                                  invoice.invoiceNumber,
                                )
                              }
                            >
                              Invoice PDF
                            </button>
                            <button
                              type="button"
                              className="btn-outline"
                              onClick={() =>
                                void downloadCorporateDigitalLogbook(
                                  invoice.id,
                                  invoice.invoiceNumber,
                                )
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
            }
          />
        )}
      </DataCard>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.8fr)]">
        <DataCard>
          <div>
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Payment ledger
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Recorded transfers remain pending until Ecoride verifies and
              clears them.
            </p>
          </div>
          {(data?.payments.length ?? 0) === 0 ? (
            <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground max-sm:!rounded-none max-sm:border-0 max-sm:px-0 max-sm:text-xs">
              No payments recorded for this period.
            </p>
          ) : (
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobile={(data?.payments ?? []).map((payment) => {
                const unapplied = Math.max(
                  0,
                  payment.amount -
                    payment.allocations.reduce(
                      (sum, allocation) => sum + allocation.amount,
                      0,
                    ),
                );
                return (
                  <div
                    key={payment.id}
                    className="admin-mobile-data-card"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="break-all font-mono text-xs font-medium text-foreground">
                          {payment.transactionReference}
                        </p>
                        <p className="text-xs font-mono text-muted-foreground">
                          {formatDate(payment.paidAt, {
                            mode: 'dateTime',
                          })}
                        </p>
                      </div>
                      <StatusPill tone={paymentTone(payment.status)}>
                        {payment.status}
                      </StatusPill>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Amount</p>
                        <p className="admin-mobile-stat-value font-medium">
                          {formatMoney(payment.amount, 'MWK')}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <p className="admin-mobile-stat-label">Bank</p>
                        <p className="admin-mobile-stat-value break-words">
                          {payment.bankName}
                        </p>
                        <p className="admin-mobile-stat-label break-all">
                          {payment.maskedAccountNumber}
                        </p>
                      </div>
                      <div className="col-span-2 min-w-0">
                        <p className="admin-mobile-stat-label">Applied to</p>
                        <p className="admin-mobile-stat-value break-words">
                          {payment.allocations
                            .map((allocation) => allocation.invoiceNumber)
                            .join(', ') || 'No invoice allocation'}
                          {unapplied > 0
                            ? ` · ${formatMoney(unapplied, 'MWK')} unapplied`
                            : ''}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
              desktop={
                <TableSurface>
                  <StandardTable className="w-full min-w-[760px] text-sm">
                    <StandardTableHead>
                      <tr>
                        <StandardHeadCell>Paid</StandardHeadCell>
                        <StandardHeadCell>Reference</StandardHeadCell>
                        <StandardHeadCell>Bank</StandardHeadCell>
                        <StandardHeadCell className="text-right">
                          Amount
                        </StandardHeadCell>
                        <StandardHeadCell>Status</StandardHeadCell>
                        <StandardHeadCell>Applied to</StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {data?.payments.map((payment) => {
                        const unapplied = Math.max(
                          0,
                          payment.amount -
                            payment.allocations.reduce(
                              (sum, allocation) => sum + allocation.amount,
                              0,
                            ),
                        );
                        return (
                          <tr key={payment.id}>
                            <td
                              data-sort-type="date"
                              data-sort-value={payment.paidAt ?? ''}
                              className="px-4 py-2 text-xs font-mono"
                            >
                              {formatDate(payment.paidAt, {
                                mode: 'dateTime',
                              })}
                            </td>
                            <td className="px-4 py-2 font-mono text-xs">
                              {payment.transactionReference}
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {payment.bankName}
                              <br />
                              <span className="text-muted-foreground">
                                {payment.maskedAccountNumber}
                              </span>
                            </td>
                            <td className="px-4 py-2 text-right font-medium">
                              {formatMoney(payment.amount, 'MWK')}
                            </td>
                            <td className="px-4 py-2">
                              <StatusPill tone={paymentTone(payment.status)}>
                                {payment.status}
                              </StatusPill>
                            </td>
                            <td className="px-4 py-2 text-xs">
                              {payment.allocations
                                .map((allocation) => allocation.invoiceNumber)
                                .join(', ') || 'No invoice allocation'}
                              {unapplied > 0
                                ? ` · ${formatMoney(unapplied, 'MWK')} unapplied`
                                : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
          )}
        </DataCard>

        <DataCard>
          <div>
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Payment instructions
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Use the exact invoice number as the transfer reference.
            </p>
          </div>
          <div className="space-y-3 max-sm:divide-y max-sm:divide-border max-sm:space-y-0">
            {data?.bankAccounts.map((account) => (
              <dl
                key={account.id}
                className="rounded-md border border-border p-3 text-xs max-sm:!rounded-none max-sm:border-0 max-sm:px-0"
              >
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">Bank</dt>
                  <dd className="font-medium text-right">{account.bankName}</dd>
                </div>
                <div className="mt-2 flex justify-between gap-2">
                  <dt className="text-muted-foreground">Branch</dt>
                  <dd className="text-right">{account.branchName}</dd>
                </div>
                <div className="mt-2 flex justify-between gap-2">
                  <dt className="text-muted-foreground">Account name</dt>
                  <dd className="text-right">{account.accountName}</dd>
                </div>
                <div className="mt-2 flex justify-between gap-2">
                  <dt className="text-muted-foreground">Account</dt>
                  <dd className="font-mono text-right">
                    {account.accountNumber}
                  </dd>
                </div>
              </dl>
            ))}
          </div>
        </DataCard>
      </div>

      {/* <DataCard>
        <div><h2 className="text-sm font-medium text-foreground">Sustainability estimate</h2><p className="mt-0 text-xs text-foreground">Reporting follows the same shared date period.</p></div>
        <MetricsGrid><MetricCard label="Completed rides" value={(sustainability.data?.completedRides ?? 0).toLocaleString()} /><MetricCard label="Distance" value={`${(sustainability.data?.distanceKm ?? 0).toFixed(1)} km`} /><MetricCard label="Estimated emissions" value={`${(sustainability.data?.estimatedKgCo2 ?? 0).toFixed(1)} kg CO₂`} /><MetricCard label="Estimated avoided" value={`${(sustainability.data?.estimatedAvoidedKgCo2 ?? 0).toFixed(1)} kg CO₂`} /></MetricsGrid>
        <p className="text-xs text-muted-foreground">{sustainability.data?.methodology}</p>
      </DataCard> */}

      <DataCard>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
              Anomaly review
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Signals need a human decision and are not automatic fraud
              findings.
            </p>
          </div>
          <StatusPill tone="warning">
            {anomalies.data?.length ?? 0} open
          </StatusPill>
        </div>
        <div className="divide-y divide-border">
          {anomalies.data?.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-2 py-3 md:flex-row md:items-center"
            >
              <div>
                <p className="text-sm font-medium max-sm:text-xs">
                  {item.summary}
                </p>
                <p className="mt-0 text-xs text-foreground">
                  {item.anomalyType.replace(/_/g, ' ')} · risk {item.riskScore}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn-outline"
                  disabled={review.isPending}
                  onClick={() =>
                    review.mutate({
                      id: item.id,
                      status: 'dismissed',
                    })
                  }
                >
                  Dismiss
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={review.isPending}
                  onClick={() =>
                    review.mutate({
                      id: item.id,
                      status: 'reviewed',
                    })
                  }
                >
                  Reviewed
                </button>
                <button
                  type="button"
                  className="btn-primary"
                  disabled={review.isPending}
                  onClick={() =>
                    review.mutate({
                      id: item.id,
                      status: 'escalated',
                    })
                  }
                >
                  Escalate
                </button>
              </div>
            </div>
          ))}
        </div>
      </DataCard>
    </div>
  );
}

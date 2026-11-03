import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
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
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TableSurface,
} from '../../components';
import { useCorporateReportingPeriod } from '../../context/corporate-reporting-context';
import {
  adminPollingTiers,
  adminQueryKeys,
} from '../../utils/admin-query';
import {
  formatDate,
  formatMoney,
} from '../../utils/formatters';

function paymentTone(
  status: string,
): 'success' | 'danger' | 'warning' | 'info' {
  if (status === 'cleared' || status === 'paid')
    return 'success';
  if (status === 'rejected' || status === 'overdue')
    return 'danger';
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
    queryKey:
      adminQueryKeys.corporateAdmin.billingRange(period),
    queryFn: () =>
      getCorporateBilling(period.from, period.to),
    staleTime: adminPollingTiers.standard,
  });
  // const sustainability = useQuery({
  //   queryKey: adminQueryKeys.corporateAdmin.sustainabilityRange(period),
  //   queryFn: () => getCorporateSustainability(period.from, period.to),
  //   staleTime: adminPollingTiers.slow,
  // });
  const anomalies = useQuery({
    queryKey:
      adminQueryKeys.corporateAdmin.anomalies('open'),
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
        queryKey:
          adminQueryKeys.corporateAdmin.anomalies('open'),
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
        <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          Unable to load the corporate finance ledger.
          Refresh the page or contact Ecoride operations.
        </p>
      ) : null}

      <MetricsGrid>
        <MetricCard
          label="Amount owed"
          value={formatMoney(
            data?.outstandingBalance ?? 0,
            'MWK',
          )}
          note="open invoice balances"
        />
        <MetricCard
          label="Pending verification"
          value={formatMoney(
            data?.pendingPaymentsAmount ?? 0,
            'MWK',
          )}
          note={`${data?.paymentsMade ?? 0} payments made`}
        />
        <MetricCard
          label="Payments cleared"
          value={formatMoney(
            data?.clearedPaymentsAmount ?? 0,
            'MWK',
          )}
          note={`${data?.paymentsCleared ?? 0} verified · ${formatMoney(data?.unappliedCredit ?? 0, 'MWK')} unapplied`}
        />
        <MetricCard
          label="Available credit"
          value={
            data?.creditLimit == null
              ? 'Unlimited'
              : formatMoney(data.availableCredit, 'MWK')
          }
          note={`Billing cycle: ${data?.billingCycle ?? '—'}`}
        />
      </MetricsGrid>

      <DataCard>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Invoices and digital logbooks
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Each invoice is paired with a landscape A4
              ride logbook for its fixed billing period.
            </p>
          </div>
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              void downloadCorporateAccountingExport(
                period.from,
                period.to,
              )
            }
          >
            Export accounting CSV
          </button>
        </div>
        {(data?.invoices.length ?? 0) === 0 &&
        !billing.isLoading ? (
          <p className="rounded-md border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
            No invoices were issued for this period.
          </p>
        ) : (
          <TableSurface id="table-corporate-finance-invoices">
            <StandardTable className="w-full min-w-[1080px] text-sm">
              <StandardTableHead>
                <tr>
                  <StandardHeadCell>
                    Invoice
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Period
                  </StandardHeadCell>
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
                  <StandardHeadCell>
                    Status
                  </StandardHeadCell>
                  <StandardHeadCell>
                    Documents
                  </StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {data?.invoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    className="hover:bg-muted/40"
                  >
                    <td className="px-4 py-2">
                      <p className="font-semibold">
                        {invoice.invoiceNumber}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {invoice.rideCount} completed rides
                      </p>
                    </td>
                    <td
                      data-sort-type="date"
                      data-sort-value={
                        invoice.periodStart ?? ''
                      }
                      className="px-4 py-2 text-xs font-mono"
                    >
                      {formatDate(invoice.periodStart)} –{' '}
                      {formatDate(invoice.periodEnd)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {invoice.totalDistanceKm.toFixed(1)}{' '}
                      km
                    </td>
                    <td className="px-4 py-2 text-right">
                      {formatMoney(
                        invoice.perKilometreRate,
                        'MWK',
                      )}
                    </td>
                    <td className="px-4 py-2 text-right">
                      {formatMoney(
                        invoice.vatAmount,
                        'MWK',
                      )}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold">
                      {formatMoney(invoice.total, 'MWK')}
                    </td>
                    <td className="px-4 py-2 text-right font-semibold">
                      {formatMoney(
                        invoice.balanceDue,
                        'MWK',
                      )}
                    </td>
                    <td className="px-4 py-2">
                      <StatusPill
                        tone={paymentTone(invoice.status)}
                      >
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
        )}
      </DataCard>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,0.8fr)]">
        <DataCard>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Payment ledger
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Recorded transfers remain pending until
              Ecoride verifies and clears them.
            </p>
          </div>
          {(data?.payments.length ?? 0) === 0 ? (
            <p className="rounded-md border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
              No payments recorded for this period.
            </p>
          ) : (
            <TableSurface>
              <StandardTable className="w-full min-w-[760px] text-sm">
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell>
                      Paid
                    </StandardHeadCell>
                    <StandardHeadCell>
                      Reference
                    </StandardHeadCell>
                    <StandardHeadCell>
                      Bank
                    </StandardHeadCell>
                    <StandardHeadCell className="text-right">
                      Amount
                    </StandardHeadCell>
                    <StandardHeadCell>
                      Status
                    </StandardHeadCell>
                    <StandardHeadCell>
                      Applied to
                    </StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {data?.payments.map((payment) => {
                    const unapplied = Math.max(
                      0,
                      payment.amount -
                        payment.allocations.reduce(
                          (sum, allocation) =>
                            sum + allocation.amount,
                          0,
                        ),
                    );
                    return (
                      <tr key={payment.id}>
                        <td
                          data-sort-type="date"
                          data-sort-value={
                            payment.paidAt ?? ''
                          }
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
                        <td className="px-4 py-2 text-right font-semibold">
                          {formatMoney(
                            payment.amount,
                            'MWK',
                          )}
                        </td>
                        <td className="px-4 py-2">
                          <StatusPill
                            tone={paymentTone(
                              payment.status,
                            )}
                          >
                            {payment.status}
                          </StatusPill>
                        </td>
                        <td className="px-4 py-2 text-xs">
                          {payment.allocations
                            .map(
                              (allocation) =>
                                allocation.invoiceNumber,
                            )
                            .join(', ') ||
                            'No invoice allocation'}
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
          )}
        </DataCard>

        <DataCard>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Payment instructions
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Use the exact invoice number as the transfer
              reference.
            </p>
          </div>
          <div className="space-y-3">
            {data?.bankAccounts.map((account) => (
              <dl
                key={account.id}
                className="rounded-md border border-border p-3 text-xs"
              >
                <div className="flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    Bank
                  </dt>
                  <dd className="font-semibold text-right">
                    {account.bankName}
                  </dd>
                </div>
                <div className="mt-2 flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    Branch
                  </dt>
                  <dd className="text-right">
                    {account.branchName}
                  </dd>
                </div>
                <div className="mt-2 flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    Account name
                  </dt>
                  <dd className="text-right">
                    {account.accountName}
                  </dd>
                </div>
                <div className="mt-2 flex justify-between gap-2">
                  <dt className="text-muted-foreground">
                    Account
                  </dt>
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
        <div><h2 className="text-sm font-semibold text-foreground">Sustainability estimate</h2><p className="mt-0 text-xs text-foreground">Reporting follows the same shared date period.</p></div>
        <MetricsGrid><MetricCard label="Completed rides" value={(sustainability.data?.completedRides ?? 0).toLocaleString()} /><MetricCard label="Distance" value={`${(sustainability.data?.distanceKm ?? 0).toFixed(1)} km`} /><MetricCard label="Estimated emissions" value={`${(sustainability.data?.estimatedKgCo2 ?? 0).toFixed(1)} kg CO₂`} /><MetricCard label="Estimated avoided" value={`${(sustainability.data?.estimatedAvoidedKgCo2 ?? 0).toFixed(1)} kg CO₂`} /></MetricsGrid>
        <p className="text-xs text-muted-foreground">{sustainability.data?.methodology}</p>
      </DataCard> */}

      <DataCard>
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Anomaly review
            </h2>
            <p className="mt-0 text-xs text-foreground">
              Signals need a human decision and are not
              automatic fraud findings.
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
                <p className="text-sm font-medium">
                  {item.summary}
                </p>
                <p className="mt-0 text-xs text-foreground">
                  {item.anomalyType.replace(/_/g, ' ')} ·
                  risk {item.riskScore}
                </p>
              </div>
              <div className="flex gap-2">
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

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { PageHeader, StatusPill } from "../components";
import {
  downloadCorporateAccountingExport,
  getCorporateAnomalies,
  getCorporateBilling,
  getCorporateSustainability,
  reviewCorporateAnomaly,
} from "../api";
import { adminQueryKeys } from "../utils/admin-query";
import { formatDate } from "../utils/formatters";

const money = new Intl.NumberFormat("en-MW", {
  style: "currency",
  currency: "MWK",
  maximumFractionDigits: 0,
});

export default function CorporateAdminFinancePage() {
  const client = useQueryClient();
  const billing = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.billing,
    queryFn: getCorporateBilling,
  });
  const sustainability = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.sustainability,
    queryFn: () => getCorporateSustainability(),
  });
  const anomalies = useQuery({
    queryKey: adminQueryKeys.corporateAdmin.anomalies("open"),
    queryFn: () => getCorporateAnomalies("open"),
  });
  const review = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: "reviewed" | "dismissed" | "escalated";
    }) => reviewCorporateAnomaly(id, status),
    onSuccess: () =>
      void client.invalidateQueries({
        queryKey: adminQueryKeys.corporateAdmin.anomalies("open"),
      }),
  });
  const data = billing.data;
  return (
    <div className="space-y-6">
      <PageHeader
        title="Billing & enterprise reporting"
        subtitle="Credit position, invoices, accounting exports, sustainability estimates, and human anomaly review."
      />
      <section className="grid gap-4 md:grid-cols-3">
        <Metric
          label="Credit limit"
          value={
            data?.creditLimit
              ? money.format(data.creditLimit)
              : "Not configured"
          }
        />
        <Metric
          label="Current balance"
          value={money.format(data?.currentBalance ?? 0)}
        />
        <Metric
          label="Available credit"
          value={money.format(data?.availableCredit ?? 0)}
        />
      </section>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Invoices & reconciliation</h2>
            <p className="text-sm text-muted-foreground">
              Billing cycle: {data?.billingCycle ?? "—"}
            </p>
          </div>
          <button
            className="btn-primary"
            onClick={() => void downloadCorporateAccountingExport()}
          >
            Export accounting CSV
          </button>
        </div>
      <div className="admin-table-surface mt-4 overflow-x-auto">
        <table className="standard-data-table w-full table-fixed text-left text-sm">
            <thead>
              <tr className="border-b border-border">
                <th className="py-2">Invoice</th>
                <th>Period</th>
                <th>Total</th>
                <th>Status</th>
                <th>Due</th>
              </tr>
            </thead>
            <tbody>
              {data?.invoices.map((invoice) => (
                <tr key={invoice.id} className="border-b border-border/60">
                  <td className="py-3 font-medium">{invoice.invoiceNumber}</td>
                  <td className="text-xs font-mono">
                    {formatDate(invoice.periodStart)} – {formatDate(invoice.periodEnd)}
                  </td>
                  <td>{money.format(invoice.total)}</td>
                  <td>
                    <StatusPill
                      tone={
                        invoice.status === "paid"
                          ? "success"
                          : invoice.status === "overdue"
                            ? "danger"
                            : "info"
                      }
                    >
                      {invoice.status}
                    </StatusPill>
                  </td>
                  <td className="text-xs font-mono">
                    {formatDate(invoice.dueAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!billing.isLoading && data?.invoices.length === 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            No invoices have been issued yet.
          </p>
        )}
      </section>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <h2 className="font-semibold">Sustainability estimate</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-4">
          <Metric
            label="Completed rides"
            value={`${sustainability.data?.completedRides ?? 0}`}
          />
          <Metric
            label="Distance"
            value={`${(sustainability.data?.distanceKm ?? 0).toFixed(1)} km`}
          />
          <Metric
            label="Estimated emissions"
            value={`${(sustainability.data?.estimatedKgCo2 ?? 0).toFixed(1)} kg CO₂`}
          />
          <Metric
            label="Estimated avoided"
            value={`${(sustainability.data?.estimatedAvoidedKgCo2 ?? 0).toFixed(1)} kg CO₂`}
          />
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          {sustainability.data?.methodology}
        </p>
      </section>
      <section className="rounded-2xl border border-border bg-card p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-semibold">Anomaly review</h2>
            <p className="text-sm text-muted-foreground">
              Signals require human review and are not automatic fraud findings.
            </p>
          </div>
          <span className="rounded-full bg-muted px-3 py-1 text-sm">
            {anomalies.data?.length ?? 0}
          </span>
        </div>
        <div className="mt-4 divide-y divide-border">
          {anomalies.data?.map((item) => (
            <div
              key={item.id}
              className="flex flex-col justify-between gap-3 py-4 md:flex-row md:items-center"
            >
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-medium">{item.summary}</p>
                  <StatusPill
                    tone={item.riskScore >= 75 ? "danger" : "warning"}
                  >
                    Risk {item.riskScore}
                  </StatusPill>
                </div>
                <p className="text-xs text-muted-foreground">
                  {item.anomalyType.replace(/_/g, " ")} ·{" "}
                  <span className="font-mono">{formatDate(item.createdAt)}</span>
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  className="btn-secondary"
                  onClick={() =>
                    review.mutate({ id: item.id, status: "dismissed" })
                  }
                >
                  Dismiss
                </button>
                <button
                  className="btn-secondary"
                  onClick={() =>
                    review.mutate({ id: item.id, status: "reviewed" })
                  }
                >
                  Reviewed
                </button>
                <button
                  className="btn-primary"
                  onClick={() =>
                    review.mutate({ id: item.id, status: "escalated" })
                  }
                >
                  Escalate
                </button>
              </div>
            </div>
          ))}
        </div>
        {!anomalies.isLoading && anomalies.data?.length === 0 && (
          <p className="mt-4 text-sm text-muted-foreground">
            No open anomaly signals.
          </p>
        )}
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {label}
      </p>
      <p className="mt-2 text-xl font-semibold">{value}</p>
    </div>
  );
}

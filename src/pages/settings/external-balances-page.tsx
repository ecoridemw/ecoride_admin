import { loadMonthlySmsUsage, smsMonthWindow } from './external-sms-usage';
import { useQuery } from '@tanstack/react-query';
import RefreshOutlinedIcon from '@mui/icons-material/RefreshOutlined';
import {
  getAfricasTalkingBalance,
  getGoogleMapsPlatformLimits,
  getResendUsage,
} from '../../api';
import {
  DataCard,
  DataCardHeader,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  StatusPill,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from '../../components';
import { useAuth } from '../../context/auth-context';
import { hasAnyAdminTier } from '../../utils/admin-access';
import { adminQueryKeys } from '../../utils/admin-query';
import { formatDate } from '../../utils/formatters';
import {
  buildExternalBalanceRows,
  type ExternalBalanceRow,
} from './external-balances-data';

export default function ExternalBalancesPage() {
  const { user } = useAuth();
  const enabled = hasAnyAdminTier(user, ['admin', 'super_admin']);
  const options = {
    enabled,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  } as const;
  const resend = useQuery({
    ...options,
    queryKey: adminQueryKeys.configs.resendUsage,
    queryFn: ({ signal }) => getResendUsage(true, signal),
  });
  const maps = useQuery({
    ...options,
    queryKey: adminQueryKeys.configs.mapsLimits,
    queryFn: ({ signal }) => getGoogleMapsPlatformLimits(true, signal),
  });
  const sms = useQuery({
    ...options,
    queryKey: adminQueryKeys.messages.providerBalance,
    queryFn: () => getAfricasTalkingBalance(true),
  });
  const smsUsage = useQuery({
    ...options,
    queryKey: adminQueryKeys.messages.smsActivity(smsMonthWindow().fromUtc),
    queryFn: ({ signal }) => loadMonthlySmsUsage(signal),
  });
  if (!enabled)
    return (
      <InlineNotice tone="error">
        External balances are available to administrators only.
      </InlineNotice>
    );
  const rows = buildExternalBalanceRows(
    resend.data,
    maps.data,
    sms.data,
    smsUsage.data,
  );
  const queries = {
    Resend: resend,
    'Google Maps': maps,
    "Africa's Talking": sms,
  };
  const fetching =
    smsUsage.isFetching ||
    Object.values(queries).some((query) => query.isFetching);
  const status = (row: ExternalBalanceRow) =>
    queries[row.provider].isError
      ? 'Refresh failed'
      : queries[row.provider].isPending
        ? 'Loading'
        : row.status;
  const badge = (row: ExternalBalanceRow) => (
    <StatusPill status={status(row)}>{status(row)}</StatusPill>
  );
  const monthly = resend.data?.quotas.find(
    (quota) =>
      quota.resource === 'Emails' && quota.period === 'Current billing period',
  );
  return (
    <div className="space-y-5">
      <PageHeader
        title="External Balances"
        subtitle="Provider balances, plan allowances and Google Maps usage."
        right={
          <button
            className="btn-secondary"
            disabled={fetching}
            onClick={() => {
              void resend.refetch();
              void maps.refetch();
              void sms.refetch();
              void smsUsage.refetch();
            }}
          >
            <RefreshOutlinedIcon sx={{ fontSize: 16 }} />
            {fetching ? 'Refreshing…' : 'Refresh balances'}
          </button>
        }
      />
      <MetricsGrid>
        <MetricCard
          label="Email allowance remaining"
          value={
            resend.isError
              ? 'Unavailable'
              : (monthly?.remaining?.toLocaleString() ?? '—')
          }
          note={
            <span className="max-sm:hidden">Current Resend billing period</span>
          }
        />
        <MetricCard
          label="SMS wallet balance"
          value={
            !sms.isError && sms.data?.isLive && sms.data.status === 'active'
              ? sms.data.balance
              : '—'
          }
          note={<span className="max-sm:hidden">Africa’s Talking</span>}
        />
        <MetricCard
          label="Google services reporting usage"
          value={
            maps.isError
              ? 'Unavailable'
              : maps.data?.dataStatus
                ? (maps.data.usage?.filter((item) => item.requests != null)
                    .length ?? 0)
                : '—'
          }
          note={
            <span className="max-sm:hidden">
              Monitoring samples · last 24 hours
            </span>
          }
        />
        <MetricCard
          label="Providers with live data"
          value={
            [
              resend.data?.status === 'live' && !resend.isError,
              maps.data?.dataStatus &&
                maps.data.dataStatus !== 'unavailable' &&
                !maps.isError,
              sms.data?.isLive && sms.data.status === 'active' && !sms.isError,
            ].filter(Boolean).length + ' / 3'
          }
          note={
            <span className="max-sm:hidden">
              Refresh to check provider availability
            </span>
          }
        />
      </MetricsGrid>
      <DataCard>
        <DataCardHeader>
          <h2 className="admin-text-section max-sm:border-b max-sm:border-border max-sm:pb-2">
            Quotas & balances
          </h2>
          <p className="text-xs text-muted-foreground">
            Resources with unknown usage are hidden. Google usage covers the
            last 24 hours; each quota shows its own period and scope. Remaining
            requests cannot be calculated from these different windows. Places
            counts cover the service; autocomplete quotas appear where Google
            reports them.
          </p>
        </DataCardHeader>
        <ResponsiveDataSurface
          mobile={rows.map((row) => (
            <article
              key={row.id}
              className="admin-mobile-data-card"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="admin-mobile-stat-label">{row.provider}</p>
                  <h3 className="break-words text-xs font-medium text-foreground">
                    {row.resource}
                  </h3>
                </div>
                {badge(row)}
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-2">
                <div className="min-w-0">
                  <dt className="admin-mobile-stat-label">Usage</dt>
                  <dd className="admin-mobile-stat-value break-words font-medium">
                    {row.used}
                  </dd>
                  {row.usageDetail && (
                    <dd className="admin-mobile-stat-label break-words">
                      {row.usageDetail}
                    </dd>
                  )}
                </div>
                <div className="min-w-0">
                  <dt className="admin-mobile-stat-label">
                    Remaining / balance
                  </dt>
                  <dd className="admin-mobile-stat-value break-words font-medium">
                    {row.remaining}
                  </dd>
                  {row.remainingDetail && (
                    <dd className="admin-mobile-stat-label break-words">
                      {row.remainingDetail}
                    </dd>
                  )}
                </div>
                <div className="col-span-2 min-w-0">
                  <dt className="admin-mobile-stat-label">Quota</dt>
                  <dd className="admin-mobile-stat-value whitespace-pre-line break-words">
                    {row.quota}
                  </dd>
                </div>
              </dl>
              <p className="admin-mobile-stat-label mt-2">{row.period}</p>
              <p className="admin-mobile-stat-label">{row.note}</p>
              <p className="admin-mobile-stat-label">
                {row.checkedAt
                  ? `Checked ${formatDate(row.checkedAt)}`
                  : 'Awaiting provider data'}
              </p>
            </article>
          ))}
          desktop={
            <TableSurface>
              <StandardTable>
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell>Provider / resource</StandardHeadCell>
                    <StandardHeadCell numeric>Usage</StandardHeadCell>
                    <StandardHeadCell>Quota / period / scope</StandardHeadCell>
                    <StandardHeadCell numeric>
                      Remaining / balance
                    </StandardHeadCell>
                    <StandardHeadCell>Status / checked</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {rows.map((row) => (
                    <tr
                      key={row.id}
                      className="align-top"
                    >
                      <td className="px-4 py-3 text-xs">
                        <p className="font-medium">{row.resource}</p>
                        <p className="text-xs text-muted-foreground">
                          {row.provider}
                        </p>
                        <p className="mt-1 max-w-xs text-xs text-muted-foreground">
                          {row.note}
                        </p>
                      </td>
                      <td className={`px-4 py-3 text-xs ${TABLE_NUMERIC_CELL}`}>
                        {row.used}
                        {row.usageDetail && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {row.usageDetail}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-muted-foreground">
                          {row.period}
                        </p>
                      </td>
                      <td className="max-w-sm whitespace-pre-line break-words px-4 py-3 text-xs">
                        {row.quota}
                      </td>
                      <td className={`px-4 py-3 text-xs ${TABLE_NUMERIC_CELL}`}>
                        {row.remaining}
                        {row.remainingDetail && (
                          <p className="mt-1 text-xs text-muted-foreground">
                            {row.remainingDetail}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {badge(row)}
                        <p className="mt-2 text-xs text-muted-foreground">
                          {row.checkedAt ? formatDate(row.checkedAt) : '—'}
                        </p>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
          }
        />
      </DataCard>
      <div
        className="space-y-2 text-xs text-muted-foreground"
        aria-live="polite"
      >
        {Object.entries(queries)
          .filter(([, query]) => query.isError)
          .map(([name]) => (
            <InlineNotice
              tone="error"
              key={name}
            >
              {name}: refresh failed. Any retained values are from the last
              successful check.
            </InlineNotice>
          ))}
        {smsUsage.isError && (
          <InlineNotice tone="error">
            SMS usage: refresh failed. Any retained count and estimates are from
            the last successful check.
          </InlineNotice>
        )}
        {resend.data?.message && <p>Resend: {resend.data.message}</p>}
        {maps.data?.issues?.map((issue, index) => (
          <p key={index}>
            Google Maps · {issue.scope}: {issue.message}
          </p>
        ))}
        <p>
          Google figures may arrive several minutes late and are not billing
          totals. Provider credentials stay on the server.
        </p>
      </div>
    </div>
  );
}

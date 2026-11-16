import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getMarketingShowcaseImpressions } from '../api';
import {
  DataPagination,
  DataState,
  InlineNotice,
  StandardTable,
  StandardTableHead,
  StandardHeadCell,
  TABLE_NUMERIC_CELL,
  TableSurface,
} from './index';
import { DetailItem } from './detail-item';
import { ResponsiveDataSurface } from './responsive-data-surface';
import { formatDate, showcasePlacementLabel } from '../utils/formatters';
import type { ShowcaseMeasurementScope } from '../types';

function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-foreground">{title}</p>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {children}
      </div>
    </div>
  );
}

export function MarketingShowcaseImpressionsPanel({
  cardId,
  scope,
}: {
  cardId: string;
  scope: ShowcaseMeasurementScope;
}) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const query = useQuery({
    queryKey: ['marketingShowcaseImpressions', cardId, scope, page, pageSize],
    queryFn: ({ signal }) =>
      getMarketingShowcaseImpressions(
        cardId,
        { ...scope, page, pageSize },
        signal,
      ),
    refetchInterval: 60_000,
  });
  const data = query.data;
  const metrics = data?.metrics;
  const totalPages = Math.max(1, Math.ceil((data?.totalCount ?? 0) / pageSize));
  return (
    <div className="space-y-5 bg-background/80 p-4 max-sm:px-0">
      <DetailSection title="Received measurements">
        <DetailItem
          label="Impressions"
          value={metrics?.impressions.toLocaleString() ?? '—'}
        />
        <DetailItem
          label="Unique viewers"
          value={metrics?.uniqueViewers.toLocaleString() ?? '—'}
        />
        <DetailItem
          label="Interactions"
          value={metrics?.interactions.toLocaleString() ?? '—'}
        />
        <DetailItem
          label="CTR"
          value={metrics ? `${metrics.ctrPercent.toFixed(2)}%` : '—'}
        />
        <DetailItem
          label="Visible time"
          value={
            metrics
              ? `${(metrics.visibleMilliseconds / 1000).toLocaleString()} seconds`
              : '—'
          }
        />
        <DetailItem
          label="Actions opened"
          value={metrics?.actionsOpened.toLocaleString() ?? '—'}
        />
        <DetailItem
          label="Actions failed"
          value={metrics?.actionsFailed.toLocaleString() ?? '—'}
        />
        <DetailItem
          label="Last received"
          value={formatDate(metrics?.lastReceivedAt)}
        />
      </DetailSection>
      <p className="text-xs text-muted-foreground">
        An impression requires at least 50% visibility for one continuous
        second, once per creative and placement in a foreground session. CTR
        counts qualified impressions with an interaction. Older Rider releases
        and past displays are unmeasured; background uploads can arrive later.
      </p>
      {query.isPending ? (
        <DataState
          kind="loading"
          label="Loading impressions"
        />
      ) : null}
      {query.isError ? (
        <InlineNotice
          tone="error"
          action={{ label: 'Retry', onClick: () => void query.refetch() }}
        >
          Impressions could not be loaded. Please try again.
        </InlineNotice>
      ) : null}
      {data ? (
        <>
          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">
              Daily activity · Malawi time
            </p>
            <TableSurface>
              <StandardTable>
                <StandardTableHead>
                  <tr>
                    <StandardHeadCell>Day</StandardHeadCell>
                    <StandardHeadCell numeric>Impressions</StandardHeadCell>
                    <StandardHeadCell numeric>Interactions</StandardHeadCell>
                  </tr>
                </StandardTableHead>
                <tbody className="divide-y divide-border">
                  {data.daily.map((day) => (
                    <tr key={day.date}>
                      <td className="p-3 text-xs font-mono">
                        {formatDate(day.date, { mode: 'date' })}
                      </td>
                      <td className={`p-3 text-xs ${TABLE_NUMERIC_CELL}`}>
                        {day.impressions.toLocaleString()}
                      </td>
                      <td className={`p-3 text-xs ${TABLE_NUMERIC_CELL}`}>
                        {day.interactions.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </StandardTable>
            </TableSurface>
            {data.daily.length === 0 ? (
              <DataState
                kind="empty"
                title="No measurements received for this period."
              />
            ) : null}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-medium text-foreground">
              Impression details
            </p>
            <ResponsiveDataSurface
              className="border-0 bg-transparent shadow-none"
              mobile={data.items.map((item) => (
                <div
                  key={item.exposureId}
                  className="admin-mobile-data-card"
                >
                  <p className="break-words text-xs font-medium text-foreground">
                    {item.heroText}
                  </p>
                  <p className="break-all font-mono text-xs text-muted-foreground">
                    {item.revision}
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Observed</p>
                      <p className="admin-mobile-stat-value font-mono">
                        {formatDate(item.occurredAt)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Received</p>
                      <p className="admin-mobile-stat-value font-mono">
                        {formatDate(item.receivedAt)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">Placement</p>
                      <p className="admin-mobile-stat-value">
                        {showcasePlacementLabel(item.placement)}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">
                        Visible time · Interactions
                      </p>
                      <p className="admin-mobile-stat-value">
                        {(item.visibleMilliseconds / 1000).toLocaleString()}s ·{' '}
                        {item.interactions.toLocaleString()}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">
                        Sponsor at display
                      </p>
                      <p className="admin-mobile-stat-value break-words">
                        {item.sponsorName ?? 'No sponsor'}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="admin-mobile-stat-label">
                        Company audience at display
                      </p>
                      <p className="admin-mobile-stat-value break-all font-mono">
                        {item.audienceCompanyIds.join(', ') ||
                          'No company membership'}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
              desktop={
                <TableSurface>
                  <StandardTable className="min-w-[1200px]">
                    <StandardTableHead>
                      <tr>
                        {[
                          'Observed',
                          'Received',
                          'Creative / revision',
                          'Sponsor at display',
                          'Company audience at display',
                          'Placement',
                        ].map((label) => (
                          <StandardHeadCell key={label}>
                            {label}
                          </StandardHeadCell>
                        ))}
                        <StandardHeadCell numeric>
                          Visible time
                        </StandardHeadCell>
                        <StandardHeadCell numeric>
                          Interactions
                        </StandardHeadCell>
                      </tr>
                    </StandardTableHead>
                    <tbody className="divide-y divide-border">
                      {data.items.map((item) => (
                        <tr key={item.exposureId}>
                          <td className="p-3 text-xs font-mono">
                            {formatDate(item.occurredAt)}
                          </td>
                          <td className="p-3 text-xs font-mono">
                            {formatDate(item.receivedAt)}
                          </td>
                          <td className="p-3 text-xs">
                            <p>{item.heroText}</p>
                            <p className="text-muted-foreground font-mono">
                              {item.revision}
                            </p>
                          </td>
                          <td className="p-3 text-xs">
                            {item.sponsorName ?? 'No sponsor'}
                          </td>
                          <td className="p-3 text-xs font-mono">
                            {item.audienceCompanyIds.join(', ') ||
                              'No company membership'}
                          </td>
                          <td className="p-3 text-xs">
                            {showcasePlacementLabel(item.placement)}
                          </td>
                          <td className={`p-3 text-xs ${TABLE_NUMERIC_CELL}`}>
                            {(item.visibleMilliseconds / 1000).toLocaleString()}
                            s
                          </td>
                          <td className={`p-3 text-xs ${TABLE_NUMERIC_CELL}`}>
                            {item.interactions.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </StandardTable>
                </TableSurface>
              }
            />
            {data.items.length === 0 ? (
              <DataState
                kind="empty"
                title="No qualified impressions received for this period."
              />
            ) : null}
          </div>
          <DataPagination
            page={page}
            totalPages={totalPages}
            canPrev={page > 1}
            canNext={page < totalPages}
            onPrev={() => setPage((p) => p - 1)}
            onNext={() => setPage((p) => p + 1)}
            pageSize={pageSize}
            onPageSizeChange={(size) => {
              setPageSize(size);
              setPage(1);
            }}
            summary={`${data.totalCount.toLocaleString()} qualified impressions`}
          />
        </>
      ) : null}
    </div>
  );
}

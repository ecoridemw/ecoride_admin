import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  analyticsError,
  downloadAnalyticsExport,
  getAnalyticsCatalogue,
  getAnalyticsExports,
  getPromotionPerformancePreset,
  queryAnalytics,
  queueAnalyticsExport,
  type AnalyticsDefinition,
  type AnalyticsExport,
  type AnalyticsGraph,
  type AnalyticsRow,
} from '../../analytics-api';
import {
  getCreationDrafts,
  saveCreationDraft,
  type CreationDraft,
} from '../../creation-drafts-api';
import { useAdminDialog } from '../../context/admin-dialog-context';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../../utils/admin-query';
import {
  analyticsCell,
  analyticsKey,
  analyticsOutputKeys,
  analyticsPeriodFromSelection,
  analyticsPeriodToSelection,
  analyticsScope,
  isAnalyticsDefinition,
  newAnalyticsDefinition,
  visibleAnalyticsKeys,
} from '../../utils/analytics';
import { createRequestId } from '../../utils/request-id';
import { formatDate } from '../../utils/formatters';
import {
  AdminPeriodSelector,
  DataCard,
  DataCardHeader,
  DataPagination,
  DataSelector,
  DataState,
  InlineNotice,
  MetricCard,
  MetricsGrid,
  PageHeader,
  ResponsiveDataSurface,
  ScrollableTabNav,
  StandardColumnPicker,
  StandardColumnTable,
  type StandardColumn,
  StatusPill,
  TABLE_NUMERIC_CELL,
  TextInputField,
} from '../../components';
import { CreationDrafts } from '../../components/creation-drafts';
import {
  PAGE_TAB_NAV,
  PAGE_TAB_WRAPPER,
} from '../../components/shared-classes-2';
import {
  AnalyticsGraphView,
  type AnalyticsExecution,
} from '../../components/analytics-graph';
import {
  AnalyticsGraphEditor,
  AnalyticsReportEditor,
} from '../../components/analytics-report-editor';

type HubTab = 'analytics' | 'drafts' | 'exports';
const tabs: Array<{ value: HubTab; label: string }> = [
  { value: 'analytics', label: 'Analytics' },
  { value: 'drafts', label: 'Shared drafts' },
  { value: 'exports', label: 'Exports' },
];

export default function AnalyticsPage() {
  const [params] = useSearchParams();
  const presetName = params.get('preset');
  const promotionId = params.get('promotionId') ?? '';
  const presetFrom = params.get('fromUtc');
  const presetTo = params.get('toUtc');
  const presetKey = JSON.stringify([
    presetName,
    promotionId,
    presetFrom,
    presetTo,
  ]);
  const presetQuery = useQuery({
    queryKey: [...adminQueryKeys.analytics.all, 'preset', presetKey],
    queryFn: ({ signal }) =>
      getPromotionPerformancePreset(promotionId, presetFrom, presetTo, signal),
    enabled: presetName === 'promotion-performance' && !!promotionId,
    retry: shouldRetryAdminQuery,
  });
  const handledPreset = useRef<string>();
  const client = useQueryClient();
  const dialog = useAdminDialog();
  const [tab, setTab] = useState<HubTab>('analytics');
  const [definition, setDefinition] = useState<AnalyticsDefinition>(() =>
    newAnalyticsDefinition(),
  );
  const [title, setTitle] = useState('Drivers analytics');
  const [draftId, setDraftId] = useState(createRequestId);
  const [saved, setSaved] = useState<CreationDraft<AnalyticsDefinition> | null>(
    null,
  );
  const [execution, setExecution] = useState<AnalyticsExecution | null>(null);
  const generation = useRef(0);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [exportsPage, setExportsPage] = useState(1);
  const [editorOpen, setEditorOpen] = useState(false);
  const [graphEditor, setGraphEditor] = useState<AnalyticsGraph | null>(null);
  const [operationBusy, setBusy] = useState(false);
  const busy =
    operationBusy ||
    (presetName === 'promotion-performance' &&
      !!promotionId &&
      presetQuery.isFetching);
  const working = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const exportIntent = useRef<{
    key: string;
    requestId: string;
  } | null>(null);
  const catalogue = useQuery({
    queryKey: adminQueryKeys.analytics.catalogue,
    queryFn: ({ signal }) => getAnalyticsCatalogue(signal),
    retry: shouldRetryAdminQuery,
  });
  const preview = useQuery({
    queryKey: adminQueryKeys.analytics.table({
      execution,
      page,
      pageSize,
    }),
    queryFn: ({ signal }) =>
      execution
        ? queryAnalytics(
            execution.draftId,
            execution.revision,
            page,
            pageSize,
            signal,
          )
        : Promise.reject(new Error('No execution selected.')),
    enabled: tab === 'analytics' && execution !== null,
    refetchOnWindowFocus: false,
    retry: shouldRetryAdminQuery,
  });
  const exportsQuery = useQuery({
    queryKey: adminQueryKeys.analytics.exports(exportsPage, 50),
    queryFn: ({ signal }) => getAnalyticsExports(exportsPage, 50, signal),
    enabled: tab === 'exports',
    refetchInterval: tab === 'exports' ? adminPollingTiers.realtime : false,
    retry: shouldRetryAdminQuery,
  });
  const defaultTitle = `${catalogue.data?.datasets.find((dataset) => dataset.key === definition.dataset)?.label ?? 'Drivers'} analytics`;
  const dirty = saved
    ? saved.title !== title ||
      JSON.stringify(saved.payload) !== JSON.stringify(definition)
    : title !== defaultTitle ||
      JSON.stringify(definition) !==
        JSON.stringify(newAnalyticsDefinition(definition.dataset));
  const currentPresetState = useRef({ dirty });
  currentPresetState.current = { dirty };
  const activePresetKey = useRef(presetKey);
  activePresetKey.current = presetKey;
  const applyPerformancePreset = (
    preset: NonNullable<typeof presetQuery.data>,
    key: string,
  ) => {
    handledPreset.current = key;
    if (!isAnalyticsDefinition(preset.definition)) {
      setError(
        'This report preset version is unsupported. Your report has been kept.',
      );
      return;
    }
    setDefinition(preset.definition);
    setTitle(preset.title);
    setSaved(null);
    setDraftId(createRequestId());
    setExecution(null);
    generation.current++;
    setPage(1);
    setTab('analytics');
    setError('');
    setNotice(
      'Promotion performance preset opened. Review and explicitly save it as a new shared draft.',
    );
  };
  const openPerformancePreset = async () => {
    if (busy || !presetQuery.isSuccess) return;
    const key = presetKey;
    const preset = presetQuery.data;
    if (
      dirty &&
      !(await dialog.confirm(
        'Replace the unsaved report settings with this promotion performance preset?',
        {
          title: 'Open performance report',
          confirmLabel: 'Open preset',
        },
      ))
    ) {
      handledPreset.current = key;
      setNotice(
        'The performance preset was not opened. Your report has been kept.',
      );
      return;
    }
    if (activePresetKey.current === key) applyPerformancePreset(preset, key);
  };
  useEffect(() => {
    if (!presetName || handledPreset.current === presetKey || operationBusy)
      return;
    if (presetName !== 'promotion-performance' || !promotionId) {
      handledPreset.current = presetKey;
      setError(
        'This report preset link is unsupported or incomplete. Your report has been kept.',
      );
      return;
    }
    if (presetQuery.isError) {
      setError(analyticsError(presetQuery.error));
      return;
    }
    if (!presetQuery.data) return;
    if (!currentPresetState.current.dirty)
      applyPerformancePreset(presetQuery.data, presetKey);
    else
      setNotice(
        'A promotion performance preset is ready. Open it to replace the unsaved report settings.',
      );
  }, [presetKey, presetQuery.data, presetQuery.error, operationBusy]);
  const outputKeys = visibleAnalyticsKeys(definition);
  const result = execution ? preview.data : undefined;
  // Same column choice as StandardColumnTable, so the phone rows show what the table shows.
  const previewColumns = result
    ? (() => {
        const visible = outputKeys.flatMap((key) => {
          const column = result.columns.find((item) => item.key === key);
          return column ? [column] : [];
        });
        return visible.length ? visible : result.columns.slice(0, 1);
      })()
    : [];
  const run = async (action: () => Promise<void>): Promise<boolean> => {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await action();
      return true;
    } catch (failure) {
      setError(analyticsError(failure));
      return false;
    } finally {
      working.current = false;
      setBusy(false);
    }
  };
  const persist = async (next: AnalyticsDefinition, copy = false) => {
    setDefinition(next);
    if (
      !copy &&
      saved &&
      saved.title === title &&
      JSON.stringify(saved.payload) === JSON.stringify(next)
    )
      return saved;
    setExecution(null);
    const id = copy ? createRequestId() : draftId;
    const name = copy ? `${title.slice(0, 113)} (copy)` : title;
    const row = await saveCreationDraft(
      'analytics',
      id,
      name || 'Untitled analytics',
      next,
      copy ? 0 : (saved?.revision ?? 0),
    );
    setSaved(row);
    setDraftId(row.id);
    setTitle(row.title);
    void client.invalidateQueries({
      queryKey: ['adminCreationDrafts', 'analytics'],
    });
    return row;
  };
  const save = (next: AnalyticsDefinition, generate: boolean, copy = false) =>
    run(async () => {
      const row = await persist(next, copy);
      if (generate) {
        setPage(1);
        setExecution({
          draftId: row.id,
          revision: row.revision,
          generation: ++generation.current,
        });
        setTab('analytics');
      } else setNotice(`Shared draft saved · revision ${row.revision}.`);
    });
  const exportFile = (format: 'csv' | 'xlsx', graphKey?: string) =>
    void run(async () => {
      const row = await persist(definition);
      const key = `${row.id}:${row.revision}:${format}:${graphKey ?? ''}`;
      if (exportIntent.current?.key !== key)
        exportIntent.current = {
          key,
          requestId: createRequestId(),
        };
      const job = await queueAnalyticsExport({
        requestId: exportIntent.current.requestId,
        draftId: row.id,
        revision: row.revision,
        format,
        graphKey,
      });
      exportIntent.current = null;
      setTab('exports');
      setExportsPage(1);
      setNotice(
        job.status === 'ready'
          ? `Export ready: ${job.title}. Download it below.`
          : job.status === 'failed' || job.status === 'expired'
            ? `Export ${job.status}: ${job.title}. Review its details below.`
            : `Export queued: ${job.title}. Progress and downloads appear below.`,
      );
      void client.invalidateQueries({
        queryKey: ['adminAnalytics', 'exports'],
      });
    });

  const openExportReport = async (job: AnalyticsExport) => {
    await run(async () => {
      const drafts = await getCreationDrafts<unknown>('analytics');
      const draft = drafts.find((d) => d.id === job.draftId);
      if (!draft || !isAnalyticsDefinition(draft.payload)) {
        setError('The shared draft for this export is no longer available.');
        return;
      }
      await openDraft(draft);
    });
  };

  const openDraft = async (draft: CreationDraft<unknown>) => {
    if (draft.kind !== 'analytics' || !isAnalyticsDefinition(draft.payload)) {
      setError(
        'This draft version is unsupported. Your current report has been kept.',
      );
      return;
    }
    if (
      dirty &&
      !(await dialog.confirm(
        'Replace the unsaved report settings with this shared draft?',
        {
          title: 'Open shared draft',
          confirmLabel: 'Open draft',
        },
      ))
    )
      return;
    const next = { ...draft, payload: draft.payload };
    setSaved(next);
    setDraftId(draft.id);
    setTitle(draft.title);
    setDefinition(draft.payload);
    setPage(1);
    setError('');
    setNotice('');
    setTab('analytics');
    setExecution({
      draftId: draft.id,
      revision: draft.revision,
      generation: ++generation.current,
    });
  };
  const newReport = async (dataset = definition.dataset) => {
    if (
      dirty &&
      !(await dialog.confirm(
        'Start a new report and discard the unsaved settings?',
        {
          title: 'New analytics report',
          confirmLabel: 'Start new report',
        },
      ))
    )
      return;
    setDefinition(newAnalyticsDefinition(dataset));
    setSaved(null);
    setDraftId(createRequestId());
    setTitle(
      `${catalogue.data?.datasets.find((d) => d.key === dataset)?.label ?? dataset} analytics`,
    );
    setExecution(null);
    setPage(1);
    setTab('analytics');
    setError('');
    setNotice('');
  };
  const reload = async () => {
    if (
      !saved ||
      (dirty &&
        !(await dialog.confirm(
          'Reload the shared version and discard the unsaved settings?',
          {
            title: 'Reload shared draft',
            confirmLabel: 'Reload',
          },
        )))
    )
      return;
    await run(async () => {
      const latest = (await getCreationDrafts<unknown>('analytics')).find(
        (draft) => draft.id === saved.id,
      );
      if (!latest || !isAnalyticsDefinition(latest.payload)) {
        setError(
          'This shared draft is unavailable or uses an unsupported version. Save your current settings as a copy.',
        );
        return;
      }
      const row = { ...latest, payload: latest.payload };
      setSaved(row);
      setDefinition(row.payload);
      setTitle(row.title);
      setDraftId(row.id);
      setPage(1);
      setExecution({
        draftId: row.id,
        revision: row.revision,
        generation: ++generation.current,
      });
    });
  };
  const addGraph = () => {
    if (
      !catalogue.data ||
      definition.graphs.length >= catalogue.data.limits.maxGraphs
    )
      return;
    const field = catalogue.data.datasets
      .find((d) => d.key === definition.dataset)
      ?.fields.find(
        (f) =>
          f.dataType === 'number' &&
          !f.identity &&
          f.grains.includes('summary') &&
          f.key !== 'entities',
      );
    setGraphEditor({
      key: analyticsKey('graph'),
      title: 'Activity over time',
      type: 'line',
      width: 'full',
      groupings: [
        {
          key: 'period',
          field: 'activity_at',
          bucket: 'day',
        },
      ],
      columns: [
        {
          key: field?.key ?? 'entities',
          field: field?.key ?? 'entities',
          aggregation: field?.aggregations.includes('sum')
            ? 'sum'
            : 'distinct_count',
        },
      ],
      formulas: [],
      useReportResultFilter: false,
    });
  };
  const saveGraph = async (graph: AnalyticsGraph, generate: boolean) => {
    const next = {
      ...definition,
      graphs: definition.graphs.some((g) => g.key === graph.key)
        ? definition.graphs.map((g) => (g.key === graph.key ? graph : g))
        : [...definition.graphs, graph],
    };
    const success = await save(next, generate);
    if (success && !generate) setGraphEditor(graph);
    return success;
  };
  const removeGraph = async (graph: AnalyticsGraph) => {
    if (
      await dialog.confirm(`Remove “${graph.title}” from the shared report?`, {
        title: 'Remove graph',
        confirmLabel: 'Remove graph',
      })
    )
      await save(
        {
          ...definition,
          graphs: definition.graphs.filter((g) => g.key !== graph.key),
        },
        true,
      );
  };

  const exportColumns: StandardColumn<AnalyticsExport>[] = [
    {
      key: 'title',
      label: 'Report',
      render: (job) => (
        <div>
          <p className="font-medium">{job.title}</p>
          <p className="text-xs text-muted-foreground">
            {job.format.toUpperCase()} · revision {job.revision}
            {job.graphKey ? ' · graph data' : ''}
          </p>
          {job.error && (
            <p className="mt-1 text-xs text-destructive">{job.error}</p>
          )}
        </div>
      ),
    },
    {
      key: 'status',
      label: 'Status',
      render: (job) => (
        <StatusPill
          status={job.status}
          tone={
            job.status === 'ready'
              ? 'success'
              : job.status === 'running' || job.status === 'queued'
                ? 'info'
                : undefined
          }
        />
      ),
    },
    {
      key: 'progress',
      label: 'Rows',
      headerClassName: '!text-right',
      cellClassName: TABLE_NUMERIC_CELL,
      render: (job) => (
        <span className="tabular-nums">
          {job.rowsWritten.toLocaleString()}
          {job.totalRows == null ? '' : ` / ${job.totalRows.toLocaleString()}`}
        </span>
      ),
    },
    {
      key: 'generated',
      label: 'Snapshot / Created',
      render: (job) => (
        <span className="text-xs">
          {formatDate(job.snapshotAt || job.createdAt)}
        </span>
      ),
    },
    {
      key: 'retention',
      label: 'Availability',
      render: (job) => (
        <div className="text-xs">
          {job.status === 'expired'
            ? `Expired${job.expiredAt ? ` ${formatDate(job.expiredAt, { mode: 'date' })}` : ''}`
            : job.status === 'failed'
              ? 'Unavailable'
              : job.persistenceMode === 'permanent'
                ? 'Kept indefinitely'
                : job.effectiveExpiresAt
                  ? `Until ${formatDate(job.effectiveExpiresAt, { mode: 'date' })}`
                  : 'Expiry set after generation'}
          {!!job.warnings?.length && (
            <details className="mt-1">
              <summary className="cursor-pointer text-muted-foreground">
                Notes
              </summary>
              <ul>
                {job.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      ),
    },
    {
      key: 'actions',
      label: 'Actions',
      render: (job) => (
        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void openExportReport(job)}
          >
            Open report
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy || job.status !== 'ready'}
            onClick={() => void run(() => downloadAnalyticsExport(job.id))}
          >
            Download
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className={PAGE_TAB_WRAPPER}>
        <ScrollableTabNav
          className={PAGE_TAB_NAV}
          items={tabs}
          activeValue={tab}
          onChange={setTab}
          ariaLabel="Analytics hub"
        />
      </div>
      <PageHeader
        title="Analytics"
        subtitle="Generate shared reports, preview the full scope in tables and graphs, and export CSV or XLSX."
        right={
          <button
            type="button"
            className="btn-green"
            disabled={busy}
            onClick={() => void newReport()}
          >
            New report
          </button>
        }
      />
      <MetricsGrid>
        <MetricCard
          label="Matching rows"
          value={result?.total.toLocaleString() ?? '—'}
          note={result ? 'Full query result' : 'Generate a preview'}
        />
        <MetricCard
          label="Visible columns"
          value={`${outputKeys.length}/${analyticsOutputKeys(definition).length}`}
          note="Used for table and exports"
        />
        <MetricCard
          label="Configured graphs"
          value={definition.graphs.length}
          note="Full width or two per row"
        />
        <MetricCard
          label="Shared revision"
          value={saved?.revision ?? 'Unsaved'}
          note={
            !saved
              ? 'Save to share this report'
              : dirty
                ? 'Unsaved changes'
                : 'Reusable by platform admins'
          }
        />
      </MetricsGrid>
      {notice && <InlineNotice tone="success">{notice}</InlineNotice>}
      {presetName === 'promotion-performance' &&
        !!promotionId &&
        presetQuery.isPending && (
          <p
            role="status"
            className="text-xs text-muted-foreground"
          >
            Loading promotion performance preset…
          </p>
        )}
      {presetName === 'promotion-performance' && presetQuery.isError && (
        <button
          className="btn-secondary"
          disabled={busy}
          onClick={() => void presetQuery.refetch()}
        >
          Retry performance preset
        </button>
      )}
      {presetQuery.isSuccess &&
        handledPreset.current !== presetKey &&
        dirty && (
          <button
            className="btn-secondary"
            disabled={busy}
            onClick={() => void openPerformancePreset()}
          >
            Open performance preset
          </button>
        )}
      {error && (
        <div
          role="alert"
          className="space-y-2 text-xs text-destructive"
        >
          <p>{error}</p>
          <div className="flex flex-wrap gap-2">
            {saved && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => void reload()}
              >
                Reload shared version
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              disabled={busy}
              onClick={() => void save(definition, false, true)}
            >
              Save as copy
            </button>
          </div>
        </div>
      )}
      {tab === 'drafts' && (
        <CreationDrafts<unknown>
          kind="analytics"
          onOpen={(draft) => void openDraft(draft)}
          emptyMessage="No analytics drafts yet. Configure a report and save it to share its definition with other platform administrators."
        />
      )}
      {tab === 'analytics' && (
        <DataCard>
          {catalogue.isPending ? (
            <p
              role="status"
              className="p-6 text-xs text-muted-foreground"
            >
              Loading analytics fields…
            </p>
          ) : catalogue.isError ? (
            <p
              role="alert"
              className="text-xs text-destructive"
            >
              {analyticsError(catalogue.error)}{' '}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void catalogue.refetch()}
              >
                Retry
              </button>
            </p>
          ) : (
            <>
              <DataCardHeader>
                <fieldset
                  disabled={busy}
                  className="grid grid-cols-1 items-end gap-2 max-sm:min-w-0 md:grid-cols-2 xl:grid-cols-[180px_minmax(180px,1fr)_auto_auto]"
                >
                  <DataSelector
                    label="Data source"
                    value={definition.dataset}
                    options={catalogue.data.datasets.map((dataset) => ({
                      value: dataset.key,
                      label: dataset.label,
                    }))}
                    onChange={(key) => {
                      const dataset = catalogue.data.datasets.find(
                        (d) => d.key === key,
                      );
                      if (dataset && dataset.key !== definition.dataset)
                        void newReport(dataset.key);
                    }}
                  />
                  <TextInputField
                    label="Report name"
                    value={title}
                    onChange={setTitle}
                    maxLength={120}
                    placeholder="Name this report"
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setError('');
                      setEditorOpen(true);
                    }}
                  >
                    Configure analytics
                  </button>
                  <button
                    type="button"
                    className="btn-green"
                    onClick={() => void save(definition, true)}
                  >
                    {busy ? 'Saving…' : 'Generate preview'}
                  </button>
                </fieldset>
                <fieldset
                  disabled={busy}
                  className="max-sm:min-w-0"
                >
                  <AdminPeriodSelector
                    label="Analytics activity"
                    value={analyticsPeriodToSelection(definition.period)}
                    onChange={(selection) => {
                      setDefinition({
                        ...definition,
                        period: analyticsPeriodFromSelection(selection),
                      });
                      setExecution(null);
                      setPage(1);
                    }}
                  />
                </fieldset>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => void save(definition, false)}
                  >
                    Save draft
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => void save(definition, false, true)}
                  >
                    Save as copy
                  </button>
                  <StandardColumnPicker
                    columns={analyticsOutputKeys(definition).map((output) => ({
                      ...output,
                      label:
                        definition.columns.find((c) => c.key === output.key)
                          ?.label ||
                        catalogue.data.datasets
                          .find((d) => d.key === definition.dataset)
                          ?.fields.find(
                            (f) =>
                              f.key ===
                              definition.columns.find(
                                (c) => c.key === output.key,
                              )?.field,
                          )?.label ||
                        output.label,
                    }))}
                    visibleKeys={outputKeys}
                    onChange={(visibleColumns) =>
                      setDefinition({
                        ...definition,
                        visibleColumns,
                      })
                    }
                    disabled={busy}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => exportFile('csv')}
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => exportFile('xlsx')}
                  >
                    Export XLSX
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={
                      busy ||
                      definition.graphs.length >=
                        catalogue.data.limits.maxGraphs
                    }
                    onClick={addGraph}
                  >
                    Add graph
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  {saved
                    ? `${saved.title} · revision ${saved.revision}${dirty ? ' · unsaved changes' : ''}`
                    : 'New report · not saved'}{' '}
                  ·{' '}
                  {
                    catalogue.data.datasets.find(
                      (dataset) => dataset.key === definition.dataset,
                    )?.description
                  }
                </p>
              </DataCardHeader>
              {!execution ? (
                <DataState
                  kind="empty"
                  title="Configure fields, filters or calculations, then generate a preview."
                  description="Each request saves the report definition for other platform administrators."
                />
              ) : preview.isPending ? (
                <DataState
                  kind="loading"
                  label="Generating analytics preview…"
                />
              ) : preview.isError ? (
                <p
                  role="alert"
                  className="text-xs text-destructive"
                >
                  {analyticsError(preview.error)}{' '}
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => void preview.refetch()}
                  >
                    Retry
                  </button>
                </p>
              ) : (
                result && (
                  <>
                    <p className="text-xs text-muted-foreground">
                      {analyticsScope(result.period)} · Generated{' '}
                      {formatDate(result.generatedAt)} ·{' '}
                      {result.total.toLocaleString()} matching rows
                    </p>
                    {!!result.warnings.length && (
                      <ul className="space-y-1 text-xs text-muted-foreground">
                        {result.warnings.map((warning) => (
                          <li key={warning}>{warning}</li>
                        ))}
                      </ul>
                    )}
                    <ResponsiveDataSurface
                      mobile={
                        result.rows.length ? (
                          result.rows.map((row, index) => {
                            const [first, ...others] = previewColumns;
                            return (
                              <div
                                key={String(row._row_key ?? `${page}:${index}`)}
                                className="admin-mobile-data-card"
                              >
                                <p className="admin-mobile-stat-label">
                                  {first.label}
                                  {first.unit ? ` (${first.unit})` : ''}
                                </p>
                                <p className="admin-mobile-stat-value break-words font-medium">
                                  {analyticsCell(row[first.key], first)}
                                </p>
                                {others.length > 0 && (
                                  <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
                                    {others.map((column) => (
                                      <div
                                        key={column.key}
                                        className="min-w-0"
                                      >
                                        <p className="admin-mobile-stat-label">
                                          {column.label}
                                          {column.unit
                                            ? ` (${column.unit})`
                                            : ''}
                                        </p>
                                        <p className="admin-mobile-stat-value break-words">
                                          {analyticsCell(
                                            row[column.key],
                                            column,
                                          )}
                                        </p>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        ) : (
                          <p className="py-4 text-center text-xs text-muted-foreground">
                            No matching data. Adjust the period, filters or
                            zero-activity setting.
                          </p>
                        )
                      }
                      desktop={
                        <StandardColumnTable<AnalyticsRow>
                          id="table-analytics-preview"
                          columns={result.columns.map((column) => ({
                            key: column.key,
                            label: `${column.label}${column.unit ? ` (${column.unit})` : ''}`,
                            headerClassName:
                              column.dataType === 'number' ? 'text-right' : '',
                            cellClassName:
                              column.dataType === 'number'
                                ? 'text-right tabular-nums'
                                : '',
                            render: (row) => (
                              <span
                                title={
                                  row[column.key] == null
                                    ? (column.nullReason ?? undefined)
                                    : undefined
                                }
                              >
                                {analyticsCell(row[column.key], column)}
                              </span>
                            ),
                          }))}
                          rows={result.rows}
                          visibleKeys={outputKeys}
                          rowKey={(row, index) =>
                            String(row._row_key ?? `${page}:${index}`)
                          }
                          sort={
                            definition.sort[0]
                              ? {
                                  key: definition.sort[0].key,
                                  direction:
                                    definition.sort[0].direction === 'asc'
                                      ? 'ascending'
                                      : 'descending',
                                }
                              : undefined
                          }
                          onSortChange={(sort) =>
                            void save(
                              {
                                ...definition,
                                sort: [
                                  {
                                    key: sort.key,
                                    direction:
                                      sort.direction === 'ascending'
                                        ? 'asc'
                                        : 'desc',
                                  },
                                ],
                              },
                              true,
                            )
                          }
                          emptyMessage="No matching data. Adjust the period, filters or zero-activity setting."
                        />
                      }
                    />
                    <DataPagination
                      page={page}
                      pageSize={pageSize}
                      totalCount={result.total}
                      totalPages={Math.max(
                        1,
                        Math.ceil(result.total / pageSize),
                      )}
                      canPrev={page > 1}
                      canNext={page * pageSize < result.total}
                      onPrev={() => setPage((current) => current - 1)}
                      onNext={() => setPage((current) => current + 1)}
                      onPageSizeChange={(size) => {
                        setPageSize(size);
                        setPage(1);
                      }}
                      summary={
                        result.total === 0 ? 'No matching rows' : undefined
                      }
                    />
                  </>
                )
              )}
              {execution && definition.graphs.length > 0 && (
                <div
                  className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2"
                  aria-label="Embedded analytics graphs"
                >
                  {definition.graphs.map((graph) => (
                    <AnalyticsGraphView
                      key={graph.key}
                      definition={definition}
                      graph={graph}
                      execution={execution}
                      disabled={busy}
                      onEdit={() => {
                        setError('');
                        setGraphEditor(graph);
                      }}
                      onRemove={() => void removeGraph(graph)}
                      onExport={(format) => exportFile(format, graph.key)}
                    />
                  ))}
                </div>
              )}
              {!execution && definition.graphs.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm max-sm:text-xs font-medium">
                    Configured graphs
                  </h3>
                  {definition.graphs.map((graph) => (
                    <div
                      key={graph.key}
                      className="flex flex-wrap items-center justify-between gap-2 border-b border-border py-2"
                    >
                      <span className="text-sm max-sm:text-xs">
                        {graph.title} ·{' '}
                        {graph.width === 'full' ? 'Full width' : 'Half width'}
                      </span>
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy}
                        onClick={() => setGraphEditor(graph)}
                      >
                        Edit graph
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </DataCard>
      )}
      {tab === 'exports' && (
        <DataCard>
          <DataCardHeader>
            <p className="text-xs text-muted-foreground">
              Files are held in private object storage. Availability follows the
              current Analytics settings in System Configuration.
            </p>
          </DataCardHeader>
          {exportsQuery.isPending ? (
            <p
              role="status"
              className="p-6 text-xs text-muted-foreground"
            >
              Loading exports…
            </p>
          ) : exportsQuery.isError ? (
            <p
              role="alert"
              className="text-xs text-destructive"
            >
              {analyticsError(exportsQuery.error)}{' '}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => void exportsQuery.refetch()}
              >
                Retry
              </button>
            </p>
          ) : (
            <>
              <ResponsiveDataSurface
                mobile={
                  exportsQuery.data.items.length ? (
                    exportsQuery.data.items.map((job) => {
                      const [first, ...others] = exportColumns.filter(
                        (column) => column.key !== 'actions',
                      );
                      return (
                        <div
                          key={job.id}
                          className="admin-mobile-data-card"
                        >
                          <div className="text-xs">{first.render(job)}</div>
                          <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3">
                            {others.map((column) => (
                              <div
                                key={column.key}
                                className="min-w-0"
                              >
                                <p className="admin-mobile-stat-label">
                                  {column.label}
                                </p>
                                <div className="admin-mobile-stat-value break-words">
                                  {column.render(job)}
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="mt-3">
                            {exportColumns
                              .find((column) => column.key === 'actions')
                              ?.render(job)}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p className="py-4 text-center text-xs text-muted-foreground">
                      No exports yet. Generate CSV or XLSX from a saved
                      analytics report.
                    </p>
                  )
                }
                desktop={
                  <StandardColumnTable<AnalyticsExport>
                    className="[&_th]:text-left"
                    rows={exportsQuery.data.items}
                    visibleKeys={[
                      'title',
                      'status',
                      'progress',
                      'generated',
                      'retention',
                      'actions',
                    ]}
                    rowKey={(job) => job.id}
                    sortMode="none"
                    id="table-analytics-exports"
                    emptyMessage="No exports yet. Generate CSV or XLSX from a saved analytics report."
                    columns={exportColumns}
                  />
                }
              />
              <DataPagination
                page={exportsPage}
                totalPages={Math.max(
                  1,
                  Math.ceil(exportsQuery.data.total / 50),
                )}
                canPrev={exportsPage > 1}
                canNext={exportsPage * 50 < exportsQuery.data.total}
                onPrev={() => setExportsPage((current) => current - 1)}
                onNext={() => setExportsPage((current) => current + 1)}
              />
            </>
          )}
        </DataCard>
      )}
      {editorOpen && catalogue.data && (
        <AnalyticsReportEditor
          catalogue={catalogue.data}
          definition={definition}
          busy={busy}
          error={error}
          onClose={() => setEditorOpen(false)}
          onSave={save}
        />
      )}
      {graphEditor && catalogue.data && (
        <AnalyticsGraphEditor
          key={graphEditor.key}
          catalogue={catalogue.data}
          definition={definition}
          graph={graphEditor}
          busy={busy}
          error={error}
          onClose={() => setGraphEditor(null)}
          onSave={saveGraph}
        />
      )}
    </div>
  );
}

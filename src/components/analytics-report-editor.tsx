import { useId, useState } from 'react';
import type {
  AnalyticsCatalogue,
  AnalyticsDefinition,
  AnalyticsGraph,
} from '../analytics-api';
import { useAdminDialog } from '../context/admin-dialog-context';
import {
  ANALYTICS_ACTIVITY_PERIOD_FIELD,
  analyticsColumnOutputType,
  analyticsFieldOptions,
  analyticsKey,
  analyticsOperatorsForType,
  analyticsOutputKeys,
  analyticsPeriodFieldWarning,
  analyticsPeriodFromSelection,
  analyticsPeriodToSelection,
  analyticsUsesRideDateBasis,
  visibleAnalyticsKeys,
} from '../utils/analytics';
import { AdminSidePanel } from './admin-side-panel';
import { FieldHelpButton } from './field-help-button';
import { AdminPeriodSelector } from './admin-period-selector';
import { DataSelector } from './data-selector';
import { InputControl, TextInputField } from './form-controls';
import { ScrollableTabNav } from './scrollable-tab-nav';
import {
  AnalyticsColumnControls,
  AnalyticsFilterControls,
  AnalyticsFormulaControls,
  AnalyticsGroupingControls,
} from './analytics-controls';
import { PANEL_BOTTOM_STYLE, SUBTITLE_STYLE_3 } from './shared-classes-2';

type EditorTab = 'data' | 'filters' | 'formulas';
const tabs: Array<{ value: EditorTab; label: string }> = [
  { value: 'data', label: 'Data & columns' },
  { value: 'filters', label: 'Filters' },
  { value: 'formulas', label: 'Calculations' },
];

export function AnalyticsReportEditor({
  catalogue,
  definition,
  busy,
  error,
  onClose,
  onSave,
}: {
  catalogue: AnalyticsCatalogue;
  definition: AnalyticsDefinition;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (
    definition: AnalyticsDefinition,
    generate: boolean,
  ) => Promise<boolean>;
}) {
  const [value, setValue] = useState(() => structuredClone(definition));
  const [tab, setTab] = useState<EditorTab>('data');
  const id = useId();
  const dialog = useAdminDialog();
  const dataset = catalogue.datasets.find((d) => d.key === value.dataset);
  const fields = analyticsFieldOptions(catalogue, value);
  const allFields = dataset?.fields ?? [];
  // Date basis choices come from the catalogue; an API without periodFields keeps the original controls.
  const periodFields = (dataset?.periodFields ?? []).filter((key) =>
    allFields.some((f) => f.key === key),
  );
  const periodField = value.periodField || ANALYTICS_ACTIVITY_PERIOD_FIELD;
  const periodFieldLabel =
    allFields.find((f) => f.key === periodField)?.label ?? periodField;
  const showDateBasis = periodFields.length > 1;
  const showRideDateBasis = analyticsUsesRideDateBasis(value, allFields);
  const changeGrain = (
    grain: AnalyticsDefinition['grain'],
    relatedSource: string | null = null,
  ) => {
    const supported = allFields.filter(
      (field) =>
        field.grains.includes(grain) &&
        (grain !== 'related' ||
          !field.relatedSources ||
          field.relatedSources.includes(relatedSource ?? '')),
    );
    let columns = value.columns
      .filter(
        (column) =>
          supported.some((field) => field.key === column.field) ||
          value.formulas.some(
            (formula) =>
              formula.level === 'record' && formula.key === column.field,
          ),
      )
      .map((column) => ({
        ...column,
        aggregation:
          grain === 'summary' && column.aggregation === 'none'
            ? supported
                .find((field) => field.key === column.field)
                ?.aggregations.includes('sum')
              ? 'sum'
              : 'distinct_count'
            : column.aggregation,
      }));
    if (!columns.length)
      columns = [
        {
          key: 'entities',
          field: 'entities',
          aggregation: 'distinct_count',
        },
      ];
    if (
      grain === 'related' &&
      !columns.some(
        (column) =>
          supported.find((field) => field.key === column.field)?.dataType ===
            'number' && column.field !== 'entities',
      )
    ) {
      const metric = supported.find(
        (field) =>
          field.dataType === 'number' &&
          field.aggregations.includes('sum') &&
          field.key !== 'entities',
      );
      if (metric)
        columns.push({
          key: analyticsKey('column'),
          field: metric.key,
          aggregation: 'none',
        });
    }
    setValue({
      ...value,
      grain,
      relatedSource,
      columns,
      groupings:
        grain === 'summary' && value.grain === 'summary' ? value.groupings : [],
      visibleColumns: [],
      sort: value.sort.filter((sort) =>
        columns.some((column) => column.key === sort.key),
      ),
    });
  };
  const numericOutputs = analyticsOutputKeys(value).filter((output) => {
    const column = value.columns.find((c) => c.key === output.key);
    return (
      value.formulas.some((f) => f.key === output.key && f.level === 'group') ||
      (!!column &&
        (analyticsColumnOutputType(
          column,
          allFields.find((f) => f.key === column.field),
        ) === 'number' ||
          value.formulas.some((f) => f.key === column.field)))
    );
  });
  const close = async () => {
    if (
      !busy &&
      (JSON.stringify(value) === JSON.stringify(definition) ||
        (await dialog.confirm('Discard the unsaved changes in this editor?', {
          title: 'Unsaved analytics settings',
          confirmLabel: 'Discard changes',
        })))
    )
      onClose();
  };
  return (
    <AdminSidePanel
      labelledBy={id}
      size="lg"
      onClose={() => void close()}
      closeDisabled={busy}
    >
      <form
        className="relative flex min-h-full w-full flex-col space-y-4 bg-card px-4 pt-4"
        onSubmit={(event) => {
          event.preventDefault();
          void onSave(value, true).then((saved) => {
            if (saved) onClose();
          });
        }}
      >
        <div>
          <h2
            id={id}
            className={SUBTITLE_STYLE_3}
          >
            Configure analytics
          </h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {dataset?.description} · Saved definitions are shared with platform
            administrators.
          </p>
        </div>
        <ScrollableTabNav
          items={tabs}
          activeValue={tab}
          onChange={setTab}
          ariaLabel="Analytics configuration"
        />
        {error && (
          <p
            role="alert"
            className="text-xs text-destructive"
          >
            {error}
          </p>
        )}
        <fieldset
          disabled={busy}
          className="min-w-0 space-y-4"
          role="tabpanel"
          aria-label={tabs.find((t) => t.value === tab)?.label}
        >
          {tab === 'data' && (
            <>
              <DataSelector
                label="Rows represent"
                value={value.grain}
                options={[
                  {
                    value: 'entity',
                    label: 'One row per main entity',
                  },
                  {
                    value: 'related',
                    label: 'One row per related record',
                    disabled: !dataset?.relatedSources.length,
                  },
                  {
                    value: 'summary',
                    label: 'Grouped summary',
                  },
                ]}
                onChange={(grain) => {
                  if (
                    grain !== 'entity' &&
                    grain !== 'related' &&
                    grain !== 'summary'
                  )
                    return;
                  changeGrain(
                    grain,
                    grain === 'related'
                      ? (dataset?.relatedSources[0] ?? null)
                      : null,
                  );
                }}
              />
              {value.grain === 'related' && (
                <DataSelector
                  label="Related records"
                  value={value.relatedSource ?? ''}
                  options={(dataset?.relatedSources ?? []).map((source) => ({
                    value: source,
                    label: source,
                  }))}
                  onChange={(relatedSource) =>
                    changeGrain('related', relatedSource)
                  }
                />
              )}
              {showDateBasis && (
                <div className="space-y-1">
                  <DataSelector
                    label="Date basis"
                    value={periodField}
                    options={periodFields.map((key) => ({
                      value: key,
                      label:
                        key === ANALYTICS_ACTIVITY_PERIOD_FIELD
                          ? `${allFields.find((f) => f.key === key)?.label ?? 'Activity date'} (default)`
                          : (allFields.find((f) => f.key === key)?.label ??
                            key),
                    }))}
                    onChange={(key) => {
                      if (!periodFields.includes(key)) return;
                      setValue({
                        ...value,
                        periodField:
                          key === ANALYTICS_ACTIVITY_PERIOD_FIELD ? null : key,
                      });
                    }}
                  />
                  {periodField !== ANALYTICS_ACTIVITY_PERIOD_FIELD && (
                    <p
                      role="status"
                      className="text-xs text-muted-foreground"
                    >
                      {analyticsPeriodFieldWarning(periodFieldLabel)}
                    </p>
                  )}
                </div>
              )}
              {showRideDateBasis && (
                <DataSelector
                  label="Ride date basis"
                  value={value.rideDateBasis}
                  options={[
                    {
                      value: 'outcome',
                      label:
                        'Outcome — completion, cancellation, otherwise request',
                    },
                    {
                      value: 'request',
                      label: 'Request date',
                    },
                    {
                      value: 'completion',
                      label: 'Completion date',
                    },
                    {
                      value: 'cancellation',
                      label: 'Cancellation date',
                    },
                  ]}
                  onChange={(basis) => {
                    if (
                      [
                        'outcome',
                        'request',
                        'completion',
                        'cancellation',
                      ].includes(basis)
                    )
                      setValue({
                        ...value,
                        rideDateBasis:
                          basis as AnalyticsDefinition['rideDateBasis'],
                      });
                  }}
                />
              )}
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                Period and date basis
                <FieldHelpButton
                  title="Period and date basis"
                  description={`The selected period filters activity. ${showDateBasis ? 'Choose a date basis to apply it to another date, such as the joined date, instead. ' : 'Joining dates are separate filters. '}Financial measures retain their documented financial dates.`}
                />
              </div>
              {value.grain === 'entity' && (
                <label className="flex items-center gap-2 text-sm max-sm:text-xs">
                  <InputControl
                    type="checkbox"
                    checked={value.includeZeroActivity}
                    onChange={(event) =>
                      setValue({
                        ...value,
                        includeZeroActivity: event.target.checked,
                      })
                    }
                  />
                  Include entities with no matching activity
                </label>
              )}
              {value.grain === 'summary' && (
                <AnalyticsGroupingControls
                  allowIdentity
                  value={value.groupings}
                  fields={fields}
                  onChange={(groupings) =>
                    setValue({
                      ...value,
                      groupings,
                      visibleColumns: [],
                    })
                  }
                />
              )}
              <AnalyticsColumnControls
                value={value.columns}
                fields={fields}
                formulas={value.formulas}
                grain={value.grain}
                onChange={(columns) => {
                  const keys = [
                    ...value.groupings.map((g) => g.key),
                    ...columns.map((c) => c.key),
                    ...value.formulas
                      .filter((f) => f.level === 'group')
                      .map((f) => f.key),
                  ];
                  const visible = visibleAnalyticsKeys(value).filter((key) =>
                    keys.includes(key),
                  );
                  const added = columns
                    .filter(
                      (c) => !value.columns.some((old) => old.key === c.key),
                    )
                    .map((c) => c.key);
                  setValue({
                    ...value,
                    columns,
                    visibleColumns: visible.length
                      ? [...visible, ...added]
                      : keys,
                    sort: value.sort.filter((s) => keys.includes(s.key)),
                  });
                }}
              />
            </>
          )}
          {tab === 'filters' && (
            <>
              <section className="space-y-3">
                <h3 className="text-sm max-sm:text-xs font-medium">
                  Activity and entity filters
                </h3>
                <p className="text-xs text-muted-foreground">
                  Match individual source facts before aggregation. Joining date
                  and current account state filter the entity.
                </p>
                <AnalyticsFilterControls
                  value={value.filter}
                  fields={allFields.filter((f) => f.filterable)}
                  onChange={(filter) => setValue({ ...value, filter })}
                />
              </section>
              <section className="space-y-3 border-t border-border pt-4">
                <h3 className="text-sm max-sm:text-xs font-medium">Result filters</h3>
                <p className="text-xs text-muted-foreground">
                  Match finished rows after aggregation and calculations, such
                  as drivers with earnings above an amount.
                </p>
                <AnalyticsFilterControls
                  value={value.resultFilter}
                  fields={analyticsOutputKeys(value).map((output) => {
                    const column = value.columns.find(
                      (c) => c.key === output.key,
                    );
                    const field = allFields.find(
                      (f) => f.key === column?.field,
                    );
                    const grouping = value.groupings.find(
                      (g) => g.key === output.key,
                    );
                    const dataType = grouping
                      ? (allFields.find((f) => f.key === grouping.field)
                          ?.dataType ?? 'string')
                      : column
                        ? analyticsColumnOutputType(column, field)
                        : ('number' as const);
                    return {
                      ...output,
                      dataType,
                      filterOperators: analyticsOperatorsForType(
                        allFields,
                        dataType,
                      ),
                    };
                  })}
                  onChange={(resultFilter) =>
                    setValue({ ...value, resultFilter })
                  }
                />
              </section>
            </>
          )}
          {tab === 'formulas' && (
            <AnalyticsFormulaControls
              value={value.formulas}
              fields={allFields}
              outputs={numericOutputs}
              onChange={(formulas) =>
                setValue({
                  ...value,
                  formulas,
                  visibleColumns: [],
                })
              }
            />
          )}
        </fieldset>
        <div className={`${PANEL_BOTTOM_STYLE} !mt-auto max-sm:flex-wrap`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void onSave(value, false)}
          >
            Save draft
          </button>
          <button
            type="submit"
            className="btn-green"
            disabled={busy}
          >
            {busy ? 'Saving…' : 'Save and generate'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}

export function AnalyticsGraphEditor({
  catalogue,
  definition,
  graph,
  busy,
  error,
  onClose,
  onSave,
}: {
  catalogue: AnalyticsCatalogue;
  definition: AnalyticsDefinition;
  graph: AnalyticsGraph;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: (graph: AnalyticsGraph, generate: boolean) => Promise<boolean>;
}) {
  const [value, setValue] = useState(() => structuredClone(graph));
  const [tab, setTab] = useState<EditorTab>('data');
  const id = useId();
  const dialog = useAdminDialog();
  const fields =
    catalogue.datasets
      .find((d) => d.key === definition.dataset)
      ?.fields.filter(
        (field) => field.grains.includes('summary') && !field.identity,
      ) ?? [];
  const columns = value.columns ?? definition.columns;
  const formulas = value.formulas ?? definition.formulas;
  const outputs = [
    ...columns.map((c) => ({
      key: c.key,
      label: c.label || fields.find((f) => f.key === c.field)?.label || c.field,
    })),
    ...formulas
      .filter((f) => f.level === 'group')
      .map((f) => ({ key: f.key, label: f.label })),
  ];
  const close = async () => {
    if (
      !busy &&
      (JSON.stringify(value) === JSON.stringify(graph) ||
        (await dialog.confirm('Discard the unsaved changes to this graph?', {
          title: 'Unsaved graph settings',
          confirmLabel: 'Discard changes',
        })))
    )
      onClose();
  };
  return (
    <AdminSidePanel
      labelledBy={id}
      size="lg"
      onClose={() => void close()}
      closeDisabled={busy}
    >
      <form
        className="relative flex min-h-full w-full flex-col space-y-4 bg-card px-4 pt-4"
        onSubmit={(event) => {
          event.preventDefault();
          void onSave(value, true).then((saved) => {
            if (saved) onClose();
          });
        }}
      >
        <h2
          id={id}
          className={SUBTITLE_STYLE_3}
        >
          Configure graph
        </h2>
        <p className="text-xs text-muted-foreground">
          Graphs use the full matching dataset. Names, contact details, IDs and
          identifying calculations cannot be plotted.
        </p>
        <ScrollableTabNav
          items={tabs}
          activeValue={tab}
          onChange={setTab}
          ariaLabel="Graph configuration"
        />
        {error && (
          <p
            role="alert"
            className="text-xs text-destructive"
          >
            {error}
          </p>
        )}
        <fieldset
          disabled={busy}
          className="space-y-4"
          role="tabpanel"
          aria-label={tabs.find((t) => t.value === tab)?.label}
        >
          {tab === 'data' && (
            <>
              <TextInputField
                label="Graph title"
                value={value.title}
                maxLength={120}
                required
                onChange={(title) => setValue({ ...value, title })}
              />
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <DataSelector
                  label="Graph type"
                  value={value.type}
                  options={['line', 'bar', 'area'].map((type) => ({
                    value: type,
                    label: type,
                  }))}
                  onChange={(type) => {
                    if (type === 'line' || type === 'bar' || type === 'area')
                      setValue({ ...value, type });
                  }}
                />
                <DataSelector
                  label="Available width"
                  value={value.width}
                  options={[
                    {
                      value: 'full',
                      label: 'Full width — one graph',
                    },
                    {
                      value: 'half',
                      label: 'Half width — two per row',
                    },
                  ]}
                  onChange={(width) =>
                    setValue({
                      ...value,
                      width: width === 'half' ? 'half' : 'full',
                    })
                  }
                />
              </div>
              <label className="flex items-center gap-2 text-sm max-sm:text-xs">
                <InputControl
                  type="checkbox"
                  checked={!value.period}
                  onChange={(event) =>
                    setValue({
                      ...value,
                      period: event.target.checked
                        ? null
                        : structuredClone(definition.period),
                    })
                  }
                />
                Use report period
              </label>
              {value.period && (
                <AdminPeriodSelector
                  label="Graph activity"
                  value={analyticsPeriodToSelection(value.period)}
                  onChange={(selection) =>
                    setValue({
                      ...value,
                      period: analyticsPeriodFromSelection(selection),
                    })
                  }
                />
              )}
              <AnalyticsGroupingControls
                value={value.groupings ?? definition.groupings}
                fields={fields}
                onChange={(groupings) => setValue({ ...value, groupings })}
              />
              <AnalyticsColumnControls
                value={columns}
                fields={fields.filter((field) => field.dataType === 'number')}
                formulas={formulas}
                grain="summary"
                onChange={(next) => setValue({ ...value, columns: next })}
              />
              <p className="text-xs text-muted-foreground">
                Measures sharing a graph must have compatible units. More than{' '}
                {catalogue.limits.maxGraphPoints.toLocaleString()} points
                requires coarser grouping or a narrower period.
              </p>
            </>
          )}
          {tab === 'filters' && (
            <>
              <p className="text-xs text-muted-foreground">
                Activity and entity filters come from the report. Result filters
                apply to each finished graph group.
              </p>
              <label className="flex items-center gap-2 text-sm max-sm:text-xs">
                <InputControl
                  type="checkbox"
                  checked={value.useReportResultFilter !== false}
                  onChange={(event) =>
                    setValue({
                      ...value,
                      useReportResultFilter: event.target.checked,
                    })
                  }
                />
                Use report result filters
              </label>
              {value.useReportResultFilter === false && (
                <AnalyticsFilterControls
                  value={value.resultFilter}
                  fields={outputs.map((output) => ({
                    ...output,
                    dataType: 'number',
                    filterOperators: analyticsOperatorsForType(
                      catalogue.datasets.find(
                        (d) => d.key === definition.dataset,
                      )?.fields ?? [],
                      'number',
                    ),
                  }))}
                  onChange={(resultFilter) =>
                    setValue({ ...value, resultFilter })
                  }
                />
              )}
            </>
          )}
          {tab === 'formulas' && (
            <AnalyticsFormulaControls
              value={formulas}
              fields={fields}
              outputs={outputs}
              onChange={(next) => setValue({ ...value, formulas: next })}
            />
          )}
        </fieldset>
        <div className={`${PANEL_BOTTOM_STYLE} !mt-auto max-sm:flex-wrap`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void onSave(value, false)}
          >
            Save draft
          </button>
          <button
            type="submit"
            className="btn-green"
            disabled={busy}
          >
            {busy ? 'Saving…' : 'Apply and generate'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}

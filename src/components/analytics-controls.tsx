import type {
  AnalyticsColumn,
  AnalyticsDataType,
  AnalyticsDefinition,
  AnalyticsField,
  AnalyticsFilter,
  AnalyticsFormula,
  AnalyticsGrouping,
  AnalyticsNormalization,
  AnalyticsTimeUnit,
} from '../analytics-api';
import { analyticsKey } from '../utils/analytics';
import { dateInBusinessTimezone } from '../utils/corporate-reporting';
import { DataSelector } from './data-selector';
import {
  TextAreaField,
  TextInputField,
} from './form-controls';
import {
  SelectorMenu,
  type SelectorMenuOption,
} from './selector-menu';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';

export function AnalyticsSelect({
  label,
  value,
  options,
  onChange,
  disabled = false,
  searchable = false,
}: {
  label: string;
  value: string;
  options: SelectorMenuOption[];
  onChange: (value: string) => void;
  disabled?: boolean;
  searchable?: boolean;
}) {
  const menu = useDropdownMenu();
  return (
    <div className="min-w-0">
      <span className="mb-1 block text-xs font-semibold text-foreground">
        {label}
      </span>
      <SelectorMenu
        menuRef={menu.menuRef}
        isOpen={menu.isOpen}
        onToggle={menu.toggleMenu}
        disabled={disabled}
        ariaLabel={label}
        selectedValue={value}
        selectedLabel={
          options.find((o) => o.value === value)?.label ??
          'Choose…'
        }
        options={options}
        searchPlaceholder={
          searchable
            ? `Search ${label.toLowerCase()}…`
            : undefined
        }
        wrapperClassName="w-full"
        onSelect={(next) => {
          onChange(next);
          menu.closeMenu();
        }}
      />
    </div>
  );
}

export function AnalyticsNormalizationControl({
  value,
  outputs,
  onChange,
}: {
  value?: AnalyticsNormalization | null;
  outputs: Array<{ key: string; label: string }>;
  onChange: (value: AnalyticsNormalization | null) => void;
}) {
  const selected = value?.denominator
    ? `column:${value.denominator}`
    : value?.timeUnit
      ? `time:${value.timeUnit}`
      : 'none';
  return (
    <AnalyticsSelect
      label="Per unit"
      value={selected}
      options={[
        { value: 'none', label: 'No normalization' },
        ...outputs.map((output) => ({
          value: `column:${output.key}`,
          label: `Per ${output.label}`,
        })),
        ...(
          ['hour', 'day', 'week', 'month', 'year'] as const
        ).map((unit) => ({
          value: `time:${unit}`,
          label: `Per ${unit} in the selected period`,
        })),
      ]}
      onChange={(next) =>
        onChange(
          next === 'none'
            ? null
            : next.startsWith('column:')
              ? { denominator: next.slice(7) }
              : {
                  timeUnit: next.slice(
                    5,
                  ) as AnalyticsTimeUnit,
                },
        )
      }
    />
  );
}

export function AnalyticsGroupingControls({
  value,
  fields,
  onChange,
  disabled = false,
  allowIdentity = false,
}: {
  value: AnalyticsGrouping[];
  fields: AnalyticsField[];
  onChange: (groups: AnalyticsGrouping[]) => void;
  disabled?: boolean;
  allowIdentity?: boolean;
}) {
  const choices = fields.filter(
    (field) =>
      field.groupable && (allowIdentity || !field.identity),
  );
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3"
    >
      <legend className="mb-2 text-sm font-semibold text-foreground">
        Groupings
      </legend>
      {value.map((group, index) => (
        <div
          key={group.key}
          className="grid grid-cols-1 items-end gap-2 border-b border-border pb-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]"
        >
          <AnalyticsSelect
            label={`Group ${index + 1}`}
            value={group.field}
            options={choices.map((field) => ({
              value: field.key,
              label: field.label,
            }))}
            searchable
            onChange={(field) =>
              onChange(
                value.map((current) =>
                  current.key === group.key
                    ? {
                        ...current,
                        field,
                        bucket:
                          choices.find(
                            (f) => f.key === field,
                          )?.dataType === 'date'
                            ? 'day'
                            : null,
                      }
                    : current,
                ),
              )
            }
          />
          {choices.find(
            (field) => field.key === group.field,
          )?.dataType === 'date' ? (
            <AnalyticsSelect
              label="Time bucket"
              value={group.bucket ?? 'day'}
              options={[
                'hour',
                'day',
                'week',
                'month',
                'year',
              ].map((unit) => ({
                value: unit,
                label: unit,
              }))}
              onChange={(bucket) =>
                onChange(
                  value.map((current) =>
                    current.key === group.key
                      ? {
                          ...current,
                          bucket:
                            bucket as AnalyticsTimeUnit,
                        }
                      : current,
                  ),
                )
              }
            />
          ) : (
            <div />
          )}
          <button
            type="button"
            className="btn-secondary"
            aria-label={`Remove grouping ${index + 1}`}
            onClick={() =>
              onChange(
                value.filter(
                  (current) => current.key !== group.key,
                ),
              )
            }
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn-secondary"
        disabled={!choices.length || value.length >= 8}
        onClick={() => {
          const field =
            choices.find((f) => f.key === 'activity_at') ??
            choices[0];
          if (field)
            onChange([
              ...value,
              {
                key: analyticsKey('group'),
                field: field.key,
                bucket:
                  field.dataType === 'date' ? 'day' : null,
              },
            ]);
        }}
      >
        Add grouping
      </button>
    </fieldset>
  );
}

export function AnalyticsColumnControls({
  value,
  fields,
  formulas,
  grain,
  onChange,
}: {
  value: AnalyticsColumn[];
  fields: AnalyticsField[];
  formulas: AnalyticsFormula[];
  grain: AnalyticsDefinition['grain'];
  onChange: (columns: AnalyticsColumn[]) => void;
}) {
  const recordFormulas = formulas.filter(
    (formula) => formula.level === 'record',
  );
  const options = [
    ...fields.map((field) => ({
      value: field.key,
      label: `${field.label}${field.unit ? ` (${field.unit})` : ''}`,
    })),
    ...recordFormulas.map((formula) => ({
      value: formula.key,
      label: `${formula.label} (record formula)`,
    })),
  ];
  const outputs = value
    .filter(
      (column) =>
        fields.find((f) => f.key === column.field)
          ?.dataType === 'number' ||
        ['count', 'distinct_count'].includes(
          column.aggregation,
        ) ||
        recordFormulas.some(
          (formula) => formula.key === column.field,
        ),
    )
    .map((column) => ({
      key: column.key,
      label:
        column.label ||
        fields.find((f) => f.key === column.field)?.label ||
        column.field,
    }));
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-semibold">
        Fields and measures
      </h3>
      {value.map((column, index) => {
        const field = fields.find(
          (f) => f.key === column.field,
        );
        const calculated = recordFormulas.find(
          (f) => f.key === column.field,
        );
        const aggregations = (
          field?.aggregations ?? [
            'none',
            'sum',
            'avg',
            'min',
            'max',
            'count',
          ]
        ).filter(
          (aggregation) =>
            grain !== 'summary' || aggregation !== 'none',
        );
        const patch = (changes: Partial<AnalyticsColumn>) =>
          onChange(
            value.map((current) =>
              current.key === column.key
                ? { ...current, ...changes }
                : current,
            ),
          );
        return (
          <div
            key={column.key}
            className="space-y-2 border-b border-border pb-4"
          >
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <AnalyticsSelect
                label={`Field ${index + 1}`}
                value={column.field}
                options={options}
                searchable
                onChange={(key) => {
                  const next = fields.find(
                    (f) => f.key === key,
                  );
                  const aggregation =
                    grain === 'summary'
                      ? next?.aggregations.includes(
                          'sum',
                        ) || !next
                        ? 'sum'
                        : 'distinct_count'
                      : 'none';
                  patch({
                    field: key,
                    aggregation,
                    normalize: null,
                  });
                }}
              />
              <AnalyticsSelect
                label={`Aggregation ${index + 1}`}
                value={column.aggregation}
                options={aggregations.map(
                  (aggregation) => ({
                    value: aggregation,
                    label:
                      aggregation === 'none'
                        ? 'Detail value'
                        : aggregation.replace(/_/g, ' '),
                  }),
                )}
                onChange={(aggregation) =>
                  patch({ aggregation })
                }
              />
            </div>
            <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2">
              <TextInputField
                label={`Column label ${index + 1}`}
                value={column.label ?? ''}
                placeholder={
                  field?.label ||
                  calculated?.label ||
                  column.field
                }
                onChange={(label) => patch({ label })}
                maxLength={120}
              />
              {field?.dataType === 'number' ||
              calculated ? (
                <AnalyticsNormalizationControl
                  value={column.normalize}
                  outputs={outputs.filter(
                    (o) => o.key !== column.key,
                  )}
                  onChange={(normalize) =>
                    patch({ normalize })
                  }
                />
              ) : (
                <div />
              )}
            </div>
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                {field?.temporalMeaning ??
                  'Calculated on compatible activity records.'}
                {field?.identity
                  ? ' Identity field: table and export only.'
                  : ''}
              </p>
              <button
                type="button"
                className="btn-secondary"
                disabled={value.length <= 1}
                aria-label={`Remove field ${index + 1}`}
                onClick={() =>
                  onChange(
                    value.filter(
                      (current) =>
                        current.key !== column.key,
                    ),
                  )
                }
              >
                Remove
              </button>
            </div>
          </div>
        );
      })}
      <button
        type="button"
        className="btn-secondary"
        disabled={!options.length}
        onClick={() => {
          const field =
            fields.find(
              (f) =>
                f.dataType === 'number' &&
                !value.some((c) => c.field === f.key),
            ) ?? fields[0];
          if (field)
            onChange([
              ...value,
              {
                key: analyticsKey('column'),
                field: field.key,
                aggregation:
                  grain === 'summary'
                    ? field.aggregations.includes('sum')
                      ? 'sum'
                      : 'distinct_count'
                    : 'none',
              },
            ]);
        }}
      >
        Add field
      </button>
    </div>
  );
}

export function AnalyticsFormulaControls({
  value,
  fields,
  outputs,
  onChange,
}: {
  value: AnalyticsFormula[];
  fields: AnalyticsField[];
  outputs: Array<{ key: string; label: string }>;
  onChange: (formulas: AnalyticsFormula[]) => void;
}) {
  return (
    <div className="space-y-4">
      {value.map((formula) => (
        <div
          key={formula.key}
          className="space-y-2 border-b border-border pb-4"
        >
          <TextInputField
            label="Formula label"
            value={formula.label}
            onChange={(label) =>
              onChange(
                value.map((f) =>
                  f.key === formula.key
                    ? { ...f, label }
                    : f,
                ),
              )
            }
            maxLength={120}
          />
          <DataSelector
            label="Calculation level"
            value={formula.level}
            options={[
              {
                value: 'record',
                label:
                  'Record — calculate before aggregation',
              },
              {
                value: 'group',
                label:
                  'Output — calculate after aggregation',
              },
            ]}
            onChange={(level) =>
              onChange(
                value.map((f) =>
                  f.key === formula.key
                    ? {
                        ...f,
                        level:
                          level === 'record'
                            ? 'record'
                            : 'group',
                        normalize: null,
                      }
                    : f,
                ),
              )
            }
          />
          <TextAreaField
            label="Expression"
            helpText="Use field keys in record formulas and column keys in output formulas, with constants, parentheses and +, −, * or /. Missing evidence and zero denominators remain unavailable."
            value={formula.expression}
            onChange={(expression) =>
              onChange(
                value.map((f) =>
                  f.key === formula.key
                    ? { ...f, expression }
                    : f,
                ),
              )
            }
            rows={2}
            maxLength={1024}
          />
          <p className="text-xs text-muted-foreground">
            Formula key: <code>{formula.key}</code>
          </p>
          <details className="text-xs">
            <summary className="cursor-pointer text-muted-foreground">
              Available references
            </summary>
            <ul className="mt-2 space-y-1">
              {(formula.level === 'record'
                ? fields
                    .filter(
                      (field) =>
                        field.dataType === 'number' &&
                        !field.identity &&
                        field.key !== 'entities' &&
                        field.grains.includes('summary'),
                    )
                    .map((field) => ({
                      key: field.key,
                      label: field.label,
                    }))
                : outputs.filter(
                    (output) => output.key !== formula.key,
                  )
              ).map((field) => (
                <li key={field.key}>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      onChange(
                        value.map((f) =>
                          f.key === formula.key
                            ? {
                                ...f,
                                expression: `${f.expression}${f.expression ? ' ' : ''}[${field.key}]`,
                              }
                            : f,
                        ),
                      )
                    }
                  >
                    Insert {field.label}
                  </button>{' '}
                  <code>{field.key}</code>
                </li>
              ))}
            </ul>
          </details>
          {formula.level === 'group' && (
            <AnalyticsNormalizationControl
              value={formula.normalize}
              outputs={outputs.filter(
                (output) => output.key !== formula.key,
              )}
              onChange={(normalize) =>
                onChange(
                  value.map((f) =>
                    f.key === formula.key
                      ? { ...f, normalize }
                      : f,
                  ),
                )
              }
            />
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              onChange(
                value.filter((f) => f.key !== formula.key),
              )
            }
          >
            Remove formula
          </button>
        </div>
      ))}
      <button
        type="button"
        className="btn-secondary"
        onClick={() =>
          onChange([
            ...value,
            {
              key: analyticsKey('formula'),
              label: 'Calculated measure',
              expression: '',
              level: 'group',
            },
          ])
        }
      >
        Add formula
      </button>
    </div>
  );
}

export type AnalyticsFilterField = {
  key: string;
  label: string;
  dataType: AnalyticsDataType;
};
const operatorLabels: Record<string, string> = {
  eq: 'equals',
  ne: 'does not equal',
  contains: 'contains',
  gt: 'greater than / after',
  gte: 'at least / on or after',
  lt: 'less than / before',
  lte: 'at most / on or before',
  in: 'is one of',
  not_in: 'is not one of',
  is_null: 'is unavailable',
  not_null: 'is available',
};

export function AnalyticsFilterControls({
  value,
  fields,
  onChange,
  depth = 0,
}: {
  value?: AnalyticsFilter | null;
  fields: AnalyticsFilterField[];
  onChange: (filter: AnalyticsFilter | null) => void;
  depth?: number;
}) {
  const condition = (): AnalyticsFilter => ({
    field: fields[0]?.key ?? '',
    operator: fields[0]?.dataType === 'date' ? 'gte' : 'eq',
    value: '',
  });
  if (!value)
    return (
      <button
        type="button"
        className="btn-secondary"
        disabled={!fields.length}
        onClick={() => onChange(condition())}
      >
        Add condition
      </button>
    );
  if (value.conditions)
    return (
      <fieldset className="space-y-3 rounded-md border border-border p-3">
        <DataSelector
          label="Match conditions"
          value={value.logic ?? 'and'}
          options={[
            { value: 'and', label: 'All conditions (AND)' },
            { value: 'or', label: 'Any condition (OR)' },
          ]}
          onChange={(logic) =>
            onChange({
              ...value,
              logic: logic === 'or' ? 'or' : 'and',
            })
          }
        />
        {value.conditions.map((child, index) => (
          <AnalyticsFilterControls
            key={index}
            value={child}
            fields={fields}
            depth={depth + 1}
            onChange={(next) => {
              const conditions = (
                value.conditions ?? []
              ).flatMap((current, i) =>
                i === index
                  ? next
                    ? [next]
                    : []
                  : [current],
              );
              onChange(
                conditions.length
                  ? { ...value, conditions }
                  : null,
              );
            }}
          />
        ))}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={() =>
              onChange({
                ...value,
                conditions: [
                  ...(value.conditions ?? []),
                  condition(),
                ],
              })
            }
          >
            Add condition
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={depth >= 7}
            onClick={() =>
              onChange({
                ...value,
                conditions: [
                  ...(value.conditions ?? []),
                  {
                    logic: 'or',
                    conditions: [condition()],
                  },
                ],
              })
            }
          >
            Add group
          </button>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onChange(null)}
          >
            Remove group
          </button>
        </div>
      </fieldset>
    );
  const field = fields.find(
    (item) => item.key === value.field,
  );
  const type = field?.dataType ?? 'string';
  const options = [
    'eq',
    'ne',
    ...(type === 'string'
      ? ['contains']
      : type === 'boolean'
        ? []
        : ['gt', 'gte', 'lt', 'lte']),
    ...(type === 'date' ? [] : ['in', 'not_in']),
    'is_null',
    'not_null',
  ];
  const patch = (changes: Partial<AnalyticsFilter>) =>
    onChange({ ...value, ...changes });
  const date = value.value ? new Date(value.value) : null;
  const localDate =
    date && Number.isFinite(date.getTime())
      ? `${dateInBusinessTimezone(date)}T${new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Blantyre', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date)}`
      : '';
  const invalidNumber =
    type === 'number' &&
    value.operator !== 'is_null' &&
    value.operator !== 'not_null' &&
    !(
      value.operator === 'in' || value.operator === 'not_in'
    ) &&
    !!value.value &&
    !/^[+-]?[0-9]+(?:\.[0-9]+)?$/.test(value.value);
  return (
    <div className="space-y-2 border-b border-border pb-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <AnalyticsSelect
          label="Filter field"
          value={value.field ?? ''}
          options={fields.map((item) => ({
            value: item.key,
            label: item.label,
          }))}
          searchable
          onChange={(key) => {
            const next = fields.find(
              (item) => item.key === key,
            );
            onChange({
              field: key,
              operator:
                next?.dataType === 'date' ? 'gte' : 'eq',
              value: '',
            });
          }}
        />
        <DataSelector
          label="Condition"
          value={value.operator ?? 'eq'}
          options={options.map((operator) => ({
            value: operator,
            label: operatorLabels[operator],
          }))}
          onChange={(operator) => patch({ operator })}
        />
      </div>
      {!['is_null', 'not_null'].includes(
        value.operator ?? '',
      ) &&
        (value.operator === 'in' ||
        value.operator === 'not_in' ? (
          <TextAreaField
            label="Values — one per line"
            value={(value.values ?? []).join('\n')}
            onChange={(text) =>
              patch({ values: text.split('\n') })
            }
            rows={3}
          />
        ) : type === 'boolean' ? (
          <DataSelector
            label="Value"
            value={value.value ?? ''}
            options={[
              { value: 'true', label: 'Yes' },
              { value: 'false', label: 'No' },
            ]}
            onChange={(next) => patch({ value: next })}
          />
        ) : (
          <TextInputField
            label={
              type === 'date'
                ? 'Value (Malawi time)'
                : 'Value'
            }
            type={
              type === 'date' ? 'datetime-local' : 'text'
            }
            value={
              type === 'date'
                ? localDate
                : (value.value ?? '')
            }
            onChange={(next) =>
              patch({
                value:
                  type === 'date' && next
                    ? new Date(
                        `${next}+02:00`,
                      ).toISOString()
                    : next,
              })
            }
            maxLength={1000}
          />
        ))}
      {invalidNumber && (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          Enter a number using a decimal point.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-secondary"
          disabled={depth >= 7}
          onClick={() =>
            onChange({
              logic: 'and',
              conditions: [value, condition()],
            })
          }
        >
          Add AND / OR group
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onChange(null)}
        >
          Remove condition
        </button>
      </div>
    </div>
  );
}

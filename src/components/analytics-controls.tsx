import type {
  AnalyticsAggregationArgs,
  AnalyticsArgument,
  AnalyticsColumn,
  AnalyticsDataType,
  AnalyticsDefinition,
  AnalyticsField,
  AnalyticsFilter,
  AnalyticsFilterOperator,
  AnalyticsFormula,
  AnalyticsGrouping,
  AnalyticsNormalization,
  AnalyticsTimeUnit,
} from '../analytics-api';
import {
  analyticsAggregationChoices,
  analyticsArgumentErrors,
  analyticsArgumentLabel,
  analyticsArgumentMaxLength,
  analyticsArgumentValue,
  analyticsColumnOutputType,
  analyticsDateFromInput,
  analyticsDateInputValue,
  analyticsDefaultColumnLabel,
  analyticsInitialArguments,
  analyticsKey,
  analyticsMatchLabels,
  analyticsSetArgument,
} from '../utils/analytics';
import { DataSelector } from './data-selector';
import { CheckboxField, TextAreaField, TextInputField } from './form-controls';
import { SelectorMenu, type SelectorMenuOption } from './selector-menu';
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
      <span className="mb-1 block text-xs font-medium text-foreground">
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
          options.find((o) => o.value === value)?.label ?? 'Choose…'
        }
        options={options}
        searchPlaceholder={
          searchable ? `Search ${label.toLowerCase()}…` : undefined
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
        ...(['hour', 'day', 'week', 'month', 'year'] as const).map((unit) => ({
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
                  timeUnit: next.slice(5) as AnalyticsTimeUnit,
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
    (field) => field.groupable && (allowIdentity || !field.identity),
  );
  return (
    <fieldset
      disabled={disabled}
      className="space-y-3"
    >
      <legend className="mb-2 text-sm max-sm:text-xs font-medium text-foreground">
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
                          choices.find((f) => f.key === field)?.dataType ===
                          'date'
                            ? 'day'
                            : null,
                      }
                    : current,
                ),
              )
            }
          />
          {choices.find((field) => field.key === group.field)?.dataType ===
          'date' ? (
            <AnalyticsSelect
              label="Time bucket"
              value={group.bucket ?? 'day'}
              options={['hour', 'day', 'week', 'month', 'year'].map((unit) => ({
                value: unit,
                label: unit,
              }))}
              onChange={(bucket) =>
                onChange(
                  value.map((current) =>
                    current.key === group.key
                      ? {
                          ...current,
                          bucket: bucket as AnalyticsTimeUnit,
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
              onChange(value.filter((current) => current.key !== group.key))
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
            choices.find((f) => f.key === 'activity_at') ?? choices[0];
          if (field)
            onChange([
              ...value,
              {
                key: analyticsKey('group'),
                field: field.key,
                bucket: field.dataType === 'date' ? 'day' : null,
              },
            ]);
        }}
      >
        Add grouping
      </button>
    </fieldset>
  );
}

/** Malawi-time date input shared by filter values, `between` and date aggregation arguments. */
function AnalyticsDateInput({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: string | null;
  onChange: (value: string) => void;
}) {
  return (
    <TextInputField
      label={label}
      type="datetime-local"
      value={analyticsDateInputValue(value)}
      onChange={(next) => onChange(analyticsDateFromInput(next))}
    />
  );
}

function AnalyticsArgumentInput({
  argument,
  all,
  args,
  suffix,
  onChange,
}: {
  argument: AnalyticsArgument;
  all: AnalyticsArgument[];
  args?: AnalyticsAggregationArgs | null;
  suffix: number;
  onChange: (name: string, value: string | boolean | undefined) => void;
}) {
  const label = `${analyticsArgumentLabel(argument)} ${suffix}`;
  const current = analyticsArgumentValue(args, argument.name);
  if (argument.options?.length)
    return (
      <AnalyticsSelect
        label={label}
        value={typeof current === 'string' ? current : ''}
        options={argument.options.map((option) => ({
          value: option,
          label: analyticsMatchLabels[option] ?? option,
        }))}
        onChange={(next) => onChange(argument.name, next)}
      />
    );
  if (argument.dataType === 'date')
    return (
      <AnalyticsDateInput
        label={label}
        value={typeof current === 'string' ? current : ''}
        onChange={(next) => onChange(argument.name, next)}
      />
    );
  if (argument.dataType === 'boolean')
    return (
      <CheckboxField
        label={label}
        checked={current === true}
        onChange={(checked) => onChange(argument.name, checked)}
      />
    );
  return (
    <TextInputField
      label={label}
      value={typeof current === 'string' ? current : ''}
      onChange={(next) => onChange(argument.name, next)}
      maxLength={analyticsArgumentMaxLength(argument, all, args) ?? 1000}
    />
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
    .filter((column) => {
      const columnField = fields.find((f) => f.key === column.field);
      return columnField
        ? analyticsColumnOutputType(column, columnField) === 'number'
        : ['count', 'distinct_count'].includes(column.aggregation) ||
            recordFormulas.some((formula) => formula.key === column.field);
    })
    .map((column) => ({
      key: column.key,
      label:
        column.label ||
        fields.find((f) => f.key === column.field)?.label ||
        column.field,
    }));
  return (
    <div className="space-y-4">
      <h3 className="text-sm max-sm:text-xs font-medium">Fields and measures</h3>
      {value.map((column, index) => {
        const field = fields.find((f) => f.key === column.field);
        const calculated = recordFormulas.find((f) => f.key === column.field);
        const choices = analyticsAggregationChoices(field, grain);
        const choice = choices.find((c) => c.key === column.aggregation);
        const argumentErrors = analyticsArgumentErrors(
          column.aggregationArgs,
          choice,
        );
        // A label that is empty or still the generated default follows the aggregation and its arguments; an edited label is kept.
        const relabel = (
          nextField: AnalyticsField | undefined,
          nextChoice: typeof choice,
          nextArgs: AnalyticsAggregationArgs | undefined,
        ) =>
          !column.label ||
          column.label ===
            analyticsDefaultColumnLabel(field, choice, column.aggregationArgs)
            ? analyticsDefaultColumnLabel(nextField, nextChoice, nextArgs)
            : column.label;
        const patch = (changes: Partial<AnalyticsColumn>) =>
          onChange(
            value.map((current) =>
              current.key === column.key ? { ...current, ...changes } : current,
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
                  const next = fields.find((f) => f.key === key);
                  const aggregation =
                    grain === 'summary'
                      ? next?.aggregations.includes('sum') || !next
                        ? 'sum'
                        : 'distinct_count'
                      : 'none';
                  patch({
                    field: key,
                    aggregation,
                    aggregationArgs: undefined,
                    label: relabel(
                      next,
                      analyticsAggregationChoices(next, grain).find(
                        (c) => c.key === aggregation,
                      ),
                      undefined,
                    ),
                    normalize: null,
                  });
                }}
              />
              <AnalyticsSelect
                label={`Aggregation ${index + 1}`}
                value={column.aggregation}
                options={choices.map((option) => ({
                  value: option.key,
                  label: option.label,
                }))}
                onChange={(aggregation) => {
                  const nextChoice = choices.find((c) => c.key === aggregation);
                  const aggregationArgs = analyticsInitialArguments(
                    nextChoice,
                    column.aggregationArgs,
                  );
                  patch({
                    aggregation,
                    aggregationArgs,
                    label: relabel(field, nextChoice, aggregationArgs),
                  });
                }}
              />
            </div>
            {!!choice?.arguments.length && (
              <div className="space-y-2">
                <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2">
                  {choice.arguments.map((argument) => (
                    <AnalyticsArgumentInput
                      key={argument.name}
                      argument={argument}
                      all={choice.arguments}
                      args={column.aggregationArgs}
                      suffix={index + 1}
                      onChange={(name, next) => {
                        const aggregationArgs = analyticsSetArgument(
                          column.aggregationArgs,
                          name,
                          next,
                        );
                        patch({
                          aggregationArgs,
                          label: relabel(field, choice, aggregationArgs),
                        });
                      }}
                    />
                  ))}
                </div>
                {argumentErrors.map((message) => (
                  <p
                    key={message}
                    role="alert"
                    className="text-xs text-destructive"
                  >
                    {message}
                  </p>
                ))}
              </div>
            )}
            <div className="grid grid-cols-1 items-end gap-2 sm:grid-cols-2">
              <TextInputField
                label={`Column label ${index + 1}`}
                value={column.label ?? ''}
                placeholder={field?.label || calculated?.label || column.field}
                onChange={(label) => patch({ label })}
                maxLength={120}
              />
              {field?.dataType === 'number' || calculated ? (
                <AnalyticsNormalizationControl
                  value={column.normalize}
                  outputs={outputs.filter((o) => o.key !== column.key)}
                  onChange={(normalize) => patch({ normalize })}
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
                    value.filter((current) => current.key !== column.key),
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
                value.map((f) => (f.key === formula.key ? { ...f, label } : f)),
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
                label: 'Record — calculate before aggregation',
              },
              {
                value: 'group',
                label: 'Output — calculate after aggregation',
              },
            ]}
            onChange={(level) =>
              onChange(
                value.map((f) =>
                  f.key === formula.key
                    ? {
                        ...f,
                        level: level === 'record' ? 'record' : 'group',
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
                  f.key === formula.key ? { ...f, expression } : f,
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
                : outputs.filter((output) => output.key !== formula.key)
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
              outputs={outputs.filter((output) => output.key !== formula.key)}
              onChange={(normalize) =>
                onChange(
                  value.map((f) =>
                    f.key === formula.key ? { ...f, normalize } : f,
                  ),
                )
              }
            />
          )}
          <button
            type="button"
            className="btn-secondary"
            onClick={() => onChange(value.filter((f) => f.key !== formula.key))}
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
  /** Operators the catalogue advertises for the field; absent on an API without them, which keeps the type-based list. */
  filterOperators?: AnalyticsFilterOperator[] | null;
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
      <fieldset className="space-y-3 rounded-md border border-border p-3 max-sm:!rounded-none max-sm:border-x-0 max-sm:px-0">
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
              const conditions = (value.conditions ?? []).flatMap(
                (current, i) =>
                  i === index ? (next ? [next] : []) : [current],
              );
              onChange(conditions.length ? { ...value, conditions } : null);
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
                conditions: [...(value.conditions ?? []), condition()],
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
  const field = fields.find((item) => item.key === value.field);
  const type = field?.dataType ?? 'string';
  const catalogueOperators = field?.filterOperators?.length
    ? field.filterOperators
    : undefined;
  const operatorOptions = catalogueOperators
    ? catalogueOperators.map((operator) => ({
        value: operator.key,
        label: operator.label,
      }))
    : [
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
      ].map((operator) => ({
        value: operator,
        label: operatorLabels[operator],
      }));
  // Which inputs an operator needs: from the catalogue arguments when advertised, otherwise the original rules.
  const shapeOf = (operatorKey: string) => {
    const declared = catalogueOperators?.find(
      (operator) => operator.key === operatorKey,
    )?.arguments;
    const listed = ['in', 'not_in'].includes(operatorKey);
    return {
      takesValues: declared
        ? declared.some((a) => a.name === 'values')
        : listed,
      isRange: !!declared?.some(
        (a) => a.name === 'values' && a.minItems === 2 && a.maxItems === 2,
      ),
      takesValue: declared
        ? declared.some((a) => a.name === 'value')
        : !listed && !['is_null', 'not_null'].includes(operatorKey),
      takesCase: !!declared?.some((a) => a.name === 'caseSensitive'),
      valueMaxLength:
        declared?.find((a) => a.name === 'value')?.maxLength ?? 1000,
    };
  };
  const shape = shapeOf(value.operator ?? 'eq');
  const patch = (changes: Partial<AnalyticsFilter>) =>
    onChange({ ...value, ...changes });
  const range = [value.values?.[0] ?? '', value.values?.[1] ?? ''];
  const numberTexts =
    type !== 'number'
      ? []
      : shape.isRange
        ? range
        : shape.takesValue
          ? [value.value ?? '']
          : [];
  const invalidNumber = numberTexts.some(
    (text) => !!text && !/^[+-]?[0-9]+(?:\.[0-9]+)?$/.test(text),
  );
  const rangeError =
    !shape.isRange || !range.some(Boolean)
      ? ''
      : !range.every(Boolean)
        ? 'Enter both values.'
        : invalidNumber
          ? ''
          : type === 'date' && new Date(range[0]) >= new Date(range[1])
            ? 'The start must be before the end.'
            : type === 'number' && Number(range[0]) > Number(range[1])
              ? 'The low value cannot be above the high value.'
              : '';
  const lengthError =
    shape.takesValue && (value.value ?? '').length > shape.valueMaxLength
      ? `Use at most ${shape.valueMaxLength} characters.`
      : '';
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
            const next = fields.find((item) => item.key === key);
            onChange({
              field: key,
              operator: next?.dataType === 'date' ? 'gte' : 'eq',
              value: '',
            });
          }}
        />
        <DataSelector
          label="Condition"
          value={value.operator ?? 'eq'}
          options={operatorOptions}
          onChange={(operator) => {
            const next = shapeOf(operator);
            const keepValues =
              next.takesValues &&
              shape.takesValues &&
              next.isRange === shape.isRange;
            onChange({
              field: value.field,
              operator,
              ...(next.takesValue ? { value: value.value ?? '' } : {}),
              ...(keepValues
                ? { values: value.values }
                : next.isRange
                  ? { values: ['', ''] }
                  : {}),
              ...(next.takesCase && value.caseSensitive
                ? { caseSensitive: true }
                : {}),
            });
          }}
        />
      </div>
      {shape.takesValues &&
        (shape.isRange ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {type === 'date' ? (
              <>
                <AnalyticsDateInput
                  label="On or after (Malawi time)"
                  value={range[0]}
                  onChange={(next) => patch({ values: [next, range[1]] })}
                />
                <AnalyticsDateInput
                  label="Before (Malawi time)"
                  value={range[1]}
                  onChange={(next) => patch({ values: [range[0], next] })}
                />
              </>
            ) : (
              <>
                <TextInputField
                  label="At least"
                  value={range[0]}
                  onChange={(next) => patch({ values: [next, range[1]] })}
                  maxLength={1000}
                />
                <TextInputField
                  label="At most"
                  value={range[1]}
                  onChange={(next) => patch({ values: [range[0], next] })}
                  maxLength={1000}
                />
              </>
            )}
          </div>
        ) : (
          <TextAreaField
            label="Values — one per line"
            value={(value.values ?? []).join('\n')}
            onChange={(text) => patch({ values: text.split('\n') })}
            rows={3}
          />
        ))}
      {shape.takesValue &&
        (type === 'boolean' ? (
          <DataSelector
            label="Value"
            value={value.value ?? ''}
            options={[
              { value: 'true', label: 'Yes' },
              { value: 'false', label: 'No' },
            ]}
            onChange={(next) => patch({ value: next })}
          />
        ) : type === 'date' ? (
          <AnalyticsDateInput
            label="Value (Malawi time)"
            value={value.value}
            onChange={(next) => patch({ value: next })}
          />
        ) : (
          <TextInputField
            label="Value"
            value={value.value ?? ''}
            onChange={(next) => patch({ value: next })}
            maxLength={shape.valueMaxLength}
          />
        ))}
      {shape.takesCase && (
        <CheckboxField
          label="Case-sensitive"
          checked={value.caseSensitive === true}
          onChange={(checked) =>
            patch({ caseSensitive: checked ? true : undefined })
          }
        />
      )}
      {invalidNumber && (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          Enter a number using a decimal point.
        </p>
      )}
      {(rangeError || lengthError) && (
        <p
          role="alert"
          className="text-xs text-destructive"
        >
          {rangeError || lengthError}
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

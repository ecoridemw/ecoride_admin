import type { ConfigCatalogueEntry, SystemConfiguration } from '../../api';
import { DataSelector, StatusPill } from '../../components';
import {
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY,
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS,
  getConfigDisplayDescription,
  getConfigDisplayLabel,
  isCatalogueConfig,
  isDriverPromotionsConfig,
} from '../../utils/system-config-display';

export function ConfigSwitch({
  checked,
  label,
  disabled,
  onClick,
}: {
  checked: boolean;
  label: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--focus-ring)] disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? 'bg-teal-600' : 'bg-muted-foreground/30'
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-5' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

type PromotionRow = SystemConfiguration & {
  pendingOperation: 'create' | 'update' | 'delete' | null;
};

export function PromotionControls({
  keys,
  rows,
  catalogue,
  locked,
  stage,
  incomplete = false,
}: {
  keys: string[];
  rows: PromotionRow[];
  catalogue: Map<string, ConfigCatalogueEntry>;
  locked: (key: string) => boolean;
  stage: (row: PromotionRow, value: string) => void;
  incomplete?: boolean;
}) {
  function control(key: string) {
    const row = rows.find((item) => item.key === key);
    const entry = catalogue.get(key);
    const label = getConfigDisplayLabel(key, entry?.label ?? row?.label);
    const audience = key === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY;
    const shared = isDriverPromotionsConfig(key);
    const inactive = row && !row.isActive && !isCatalogueConfig(row);
    const value = inactive
      ? shared && !audience
        ? row.effectiveValue
        : undefined
      : shared && !row?.pendingOperation
        ? row?.effectiveValue ?? row?.value
        : row?.value;
    const checked = value === 'true';
    const valid = value === 'true' || value === 'false';
    // An incomplete campaign can still be stopped or have awards put on hold.
    const safeChange =
      (key.endsWith(':Enabled') && checked) ||
      (key.endsWith(':PauseSettlement') && value === 'false');
    const disabled =
      !row ||
      row.pendingOperation === 'delete' ||
      locked(key) ||
      (incomplete && !safeChange && !row.pendingOperation);
    return (
      <>
        <div className="flex flex-wrap items-center gap-2">
          <code className="break-all rounded bg-muted px-2 py-0.5 font-mono text-xs text-foreground">
            {key}
          </code>
          {!audience && valid && (
            <StatusPill status={checked ? 'active' : 'inactive'}>
              {checked ? 'Active · true' : 'Inactive · false'}
            </StatusPill>
          )}
          {(!row || (!valid && !audience)) && (
            <StatusPill status="pending">
              {inactive ? 'Inactive' : 'Unavailable'}
            </StatusPill>
          )}
          {row && isCatalogueConfig(row) && (
            <StatusPill status="info">Default</StatusPill>
          )}
          {row?.pendingOperation && (
            <StatusPill status="pending">Staged</StatusPill>
          )}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          {shared
            ? getConfigDisplayDescription(key)
            : entry?.description || row?.description}
        </p>
        <div className="mt-3 flex items-center justify-between gap-3">
          {audience ? (
            <DataSelector
              label={label}
              ariaLabel={label}
              options={DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS}
              value={value ?? ''}
              placeholder={inactive ? 'Off' : 'Unavailable'}
              disabled={disabled}
              onChange={(next) => row && stage(row, next)}
            />
          ) : (
            <>
              <p className="text-xs font-medium text-foreground">{label}</p>
              <ConfigSwitch
                label={label}
                checked={checked}
                disabled={disabled || !valid}
                onClick={() => row && stage(row, checked ? 'false' : 'true')}
              />
            </>
          )}
        </div>
      </>
    );
  }

  return keys.map((key, index) =>
    index % 2 === 0 ? (
      <div
        key={key}
        className="mt-3 grid grid-cols-1 divide-y divide-border md:grid-cols-2 md:divide-x md:divide-y-0"
      >
        <div className="min-w-0 pb-4 md:pb-0 md:pr-5">{control(key)}</div>
        {keys[index + 1] && (
          <div className="min-w-0 pt-4 md:pl-5 md:pt-0">
            {control(keys[index + 1])}
          </div>
        )}
      </div>
    ) : null,
  );
}

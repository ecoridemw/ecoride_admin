import type { SystemConfiguration } from '../../api';
import { BorderedPageSection, DataSelector, StatusPill } from '../../components';
import {
  DRIVER_PROMOTIONS_CATEGORY,
  DRIVER_PROMOTIONS_SETTINGS,
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY,
  DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS,
  isCatalogueConfig,
} from '../../utils/system-config-display';
import './system-config-sections.css';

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

export function InlineConfigKey({ configKey }: { configKey: string }) {
  const separator = configKey.indexOf(':') + 1;
  return (
    <code className="settings-inline-key rounded bg-muted px-2 py-0.5 font-mono text-xs text-foreground">
      {configKey.slice(0, separator)}<wbr />{configKey.slice(separator)}
    </code>
  );
}

type DriverPromotionsSettingRow = SystemConfiguration & {
  pendingOperation: 'create' | 'update' | 'delete' | null;
};

export function DriverPromotionsSettingsSection({
  rows,
  canManage,
  locked,
  stage,
  revertInactiveAudience,
}: {
  rows: DriverPromotionsSettingRow[];
  canManage: boolean;
  locked: (key: string) => boolean;
  stage: (row: DriverPromotionsSettingRow, value: string) => void;
  revertInactiveAudience?: () => void;
}) {
  return (
    <BorderedPageSection
      title={DRIVER_PROMOTIONS_CATEGORY}
      right={<span className="admin-text-caption max-sm:hidden">{canManage ? 'Review with Confirm Changes' : 'Read only'}</span>}
      padding="y"
      dividers="top"
    >
      <div className="promotion-grid mt-3 text-xs">
        {DRIVER_PROMOTIONS_SETTINGS.map(({ key, label, description }) => {
          const row = rows.find((item) => item.key === key);
          const audience = key === DRIVER_PROMOTIONS_WINNER_AUDIENCE_KEY;
          const catalogue = row && isCatalogueConfig(row);
          const inactive = row && !row.isActive && !catalogue;
          const value = inactive && audience ? undefined :
            row?.pendingOperation ? row.value : row?.effectiveValue ?? row?.value;
          const checked = value === 'true';
          const options = DRIVER_PROMOTIONS_WINNER_AUDIENCE_OPTIONS;
          const valid = audience ? options.some((option) => option.value === value) : checked || value === 'false';
          const disabled = !row || row.pendingOperation === 'delete' || locked(key);

          return (
            <div key={key} className="promotion-preference">
              <div className="flex flex-wrap items-center gap-1.5">
                <InlineConfigKey configKey={key} />
                {valid ? (
                  <StatusPill status={audience || checked ? 'active' : 'inactive'}>
                    {audience ? 'Active' : checked ? 'On' : 'Off'}
                  </StatusPill>
                ) : (
                  <StatusPill status={inactive ? 'inactive' : 'pending'}>{inactive ? 'Inactive' : 'Unavailable'}</StatusPill>
                )}
                {!audience && inactive && valid ? <StatusPill status="inactive">Inactive setting</StatusPill> : null}
                {catalogue ? <StatusPill status="info">Default</StatusPill> : null}
                {row?.pendingOperation ? <StatusPill status="pending">Staged</StatusPill> : null}
              </div>
              <p className="text-muted-foreground">{description}</p>
              <div className="promotion-preference-action flex items-center justify-between gap-2">
                <span className="min-w-0 flex-1 break-words font-medium">{label}</span>
                {audience ? (
                  <DataSelector
                    ariaLabel={label}
                    options={options}
                    value={value ?? ''}
                    placeholder={inactive ? 'Off' : 'Unavailable'}
                    disabled={disabled}
                    onChange={(next) => row && stage(row, next)}
                  />
                ) : (
                  <ConfigSwitch
                    label={label}
                    checked={checked}
                    disabled={disabled || !valid}
                    onClick={() => row && stage(row, checked ? 'false' : 'true')}
                  />
                )}
              </div>
              {audience && revertInactiveAudience ? (
                <button type="button" className="btn-secondary self-end text-xs" disabled={disabled} onClick={revertInactiveAudience}>
                  Undo audience change
                </button>
              ) : null}
            </div>
          );
        })}
      </div>
    </BorderedPageSection>
  );
}

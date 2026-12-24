// The setting "Extra Fare After a Longer Trip" on the Pricing Rules tab.
import { useId, useState } from 'react';
import {
  BorderedPageSection,
  InlineNotice,
  MetricCard,
  MetricsGridFive,
  ResponsiveDataSurface,
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../components';
import { AdminSidePanel } from '../../components/admin-side-panel';
import { ClickableSelectorTab } from '../../components/clickable-selector-tabs';
import { FORM_LABEL_CLASS } from '../../components/form-controls';
import { PANEL_BOTTOM_STYLE } from '../../components/shared-classes-2';
import { useAdminDialog } from '../../context/admin-dialog-context';
import { formatDate } from '../../utils/formatters';
import {
  EXTRA_FARE_CASH_RIDES,
  EXTRA_FARE_DEFAULT,
  EXTRA_FARE_NAMES,
  type ExtraFareMode,
  type ExtraFareSetting,
} from './extra-fare-setting';

const PAID = 'MWK\u00a04,000';
const TRIP = 'MWK\u00a07,500';

const SUMMARY = {
  persistent: {
    ends: 'When it is paid',
    owed: 'Before the ride ends',
    leaves: 'The ride stays open',
  },
  loose: {
    ends: 'At once',
    owed: 'From the wallet',
    leaves: 'Debt in the wallet',
  },
} as const;

const EFFECTS: { who: string; persistent: string; loose: string }[] = [
  {
    who: 'The rider',
    persistent: `Gets a mobile money request for ${PAID}. If that fails, the rider chooses mobile money again or cash. Without a choice, the rider pays the driver in cash.`,
    loose: `Does not have to pay at the end. We take ${PAID} from the wallet. A wallet with MWK\u00a00 then shows -${PAID}, and the next ride collects it.`,
  },
  {
    who: 'The driver',
    persistent:
      'Waits until the extra fare is paid, and sometimes collects it in cash.',
    loose: 'Is done at once, and collects no cash for the extra fare.',
  },
  {
    who: 'Ecoride\u2019s money',
    persistent:
      'The extra fare is paid before the ride ends, so nobody owes us money.',
    loose: `We credit the driver before the rider has paid us. If the rider never returns, we do not get the ${PAID}.`,
  },
  {
    who: 'If the rider leaves',
    persistent:
      'The ride stays open until the extra fare is settled or our team completes it.',
    loose:
      'The ride is already closed. The debt stays in the wallet until the next ride.',
  },
];

/** `setting`: `null` when the API does not know it, `undefined` while we ask. */
export function ExtraFareSection({
  setting,
  failed,
  onRetry,
  canEdit,
}: {
  setting: ExtraFareSetting | null | undefined;
  failed: boolean;
  onRetry: () => void;
  canEdit: boolean;
}) {
  const mode = setting?.staged ?? setting?.saved;
  return (
    <>
      <BorderedPageSection title="Extra Fare After a Longer Trip">
        <p className="mt-0 text-xs text-muted-foreground">
          How we collect the extra fare when a trip becomes longer than booked.
          Applies to all ride types except corporate rides.
          {canEdit ? null : ' Super admin only: read-only for your account.'}
          {setting?.staged
            ? ' You chose a new setting. It applies when you confirm your changes.'
            : null}
        </p>
        {setting === undefined ? (
          failed ? (
            <InlineNotice
              tone="error"
              className="mt-2"
              action={{ label: 'Try again', onClick: onRetry }}
            >
              We could not load this setting.
            </InlineNotice>
          ) : (
            <p className="mt-2 text-xs text-muted-foreground">
              Loading this setting…
            </p>
          )
        ) : setting === null ? (
          <InlineNotice
            tone="info"
            className="mt-2"
          >
            This setting needs a newer version of our API. Until then we collect
            every extra fare as in Persistent.
          </InlineNotice>
        ) : null}
      </BorderedPageSection>
      {setting && (
        <MetricsGridFive extraClass="mb-3">
          <MetricCard
            label="Extra Fare"
            value={mode ? EXTRA_FARE_NAMES[mode] : 'Not known'}
            note={
              setting.updatedAt && !setting.staged
                ? `Last updated ${formatDate(setting.updatedAt)}`
                : undefined
            }
          />
          {mode && (
            <>
              <MetricCard
                label="Ride Ends"
                value={SUMMARY[mode].ends}
              />
              <MetricCard
                label="Rider Pays"
                value={SUMMARY[mode].owed}
              />
              <MetricCard
                label="If the Rider Leaves"
                value={SUMMARY[mode].leaves}
              />
            </>
          )}
        </MetricsGridFive>
      )}
    </>
  );
}

export function ExtraFarePanel({
  setting,
  locked,
  onClose,
  onStage,
}: {
  /** From when the panel opened. */
  setting: ExtraFareSetting;
  locked: boolean;
  onClose: () => void;
  onStage: (mode: ExtraFareMode) => void;
}) {
  const titleId = useId();
  const dialog = useAdminDialog();
  const [mode, setMode] = useState<ExtraFareMode>(
    setting.staged ?? setting.saved ?? EXTRA_FARE_DEFAULT,
  );
  const change = async (next: ExtraFareMode) => {
    if (next === mode) return;
    // Going back to a saved Loose changes nothing, so it needs no question.
    if (next === 'loose' && setting.saved !== 'loose') {
      const confirmed = await dialog.confirm(
        'The ride then ends before the rider has paid the extra fare. We take it from the rider\u2019s wallet, which can go below zero. A rider who never returns never pays it, and we have already credited the driver. The change applies when you confirm your changes.',
        { title: 'Switch to Loose?', confirmLabel: 'Switch to Loose' },
      );
      if (confirmed !== true) return;
    }
    setMode(next);
  };
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      size="lg"
    >
      <div className="relative flex w-full flex-col bg-card text-left min-h-full">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (!locked) onStage(mode);
          }}
          className="flex flex-1 flex-col"
        >
          <fieldset
            disabled={locked}
            className="min-w-0 bg-card p-4 sm:p-4"
          >
            <h3
              id={titleId}
              className="mb-4 text-base font-medium text-foreground"
            >
              Extra Fare After a Longer Trip
            </h3>
            <div className="mb-4 border-t border-border px-gutter -mx-gutter">
              <span className={`mb-2 mt-4 ${FORM_LABEL_CLASS}`}>
                How We Collect the Extra Fare
              </span>
              <ClickableSelectorTab<ExtraFareMode>
                items={[
                  { value: 'persistent', label: 'Persistent' },
                  { value: 'loose', label: 'Loose' },
                ]}
                activeValue={mode}
                onChange={(next) => void change(next)}
                ariaLabel="How we collect the extra fare"
              />
              <p className="mt-2 text-xs text-muted-foreground">
                {mode === 'persistent'
                  ? 'The ride ends when the rider has paid the extra fare.'
                  : 'The ride ends at once, and we take the extra fare from the rider\u2019s wallet.'}
              </p>
            </div>
            <div className="border-t border-border pt-4 px-gutter -mx-gutter">
              <span className={`mb-1 ${FORM_LABEL_CLASS}`}>What Happens</span>
              <p className="mb-3 text-xs text-muted-foreground">
                Example: a rider books a trip for {TRIP}, pays with mobile money
                and goes further. The trip then costs {PAID} more.
              </p>
              <ResponsiveDataSurface
                className="border-0 bg-transparent shadow-none"
                mobile={(['persistent', 'loose'] as const).map((name) => (
                  <div
                    key={name}
                    className="admin-mobile-data-card"
                  >
                    <p className="text-xs font-medium text-foreground">
                      {EXTRA_FARE_NAMES[name]}
                    </p>
                    <div className="mt-2 space-y-2">
                      {EFFECTS.map((effect) => (
                        <div key={effect.who}>
                          <p className="admin-mobile-stat-label">
                            {effect.who}
                          </p>
                          <p className="text-xs text-foreground">
                            {effect[name]}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
                desktop={
                  <TableSurface>
                    <StandardTable className="w-full text-sm">
                      <StandardTableHead>
                        <tr>
                          <StandardHeadCell
                            sortable={false}
                            className="w-[120px]"
                          >
                            For
                          </StandardHeadCell>
                          <StandardHeadCell sortable={false}>
                            Persistent
                          </StandardHeadCell>
                          <StandardHeadCell sortable={false}>
                            Loose
                          </StandardHeadCell>
                        </tr>
                      </StandardTableHead>
                      <tbody className="divide-y divide-border">
                        {EFFECTS.map((effect) => (
                          <tr
                            key={effect.who}
                            className="align-top"
                          >
                            <td className="px-4 py-3 text-xs font-medium text-foreground">
                              {effect.who}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {effect.persistent}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">
                              {effect.loose}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </StandardTable>
                  </TableSurface>
                }
              />
              <p className="mt-3 text-xs text-muted-foreground">
                {EXTRA_FARE_CASH_RIDES} The driver earns on the full fare with
                both settings. A change counts for extra fares that start after
                it. An extra fare that we already collect keeps its setting.
              </p>
            </div>
          </fieldset>
          <div className={`${PANEL_BOTTOM_STYLE} mt-auto !mx-0`}>
            <button
              type="submit"
              disabled={locked}
              className="btn-green"
            >
              Stage
            </button>
            <button
              type="button"
              onClick={onClose}
              className="btn-outline"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </AdminSidePanel>
  );
}

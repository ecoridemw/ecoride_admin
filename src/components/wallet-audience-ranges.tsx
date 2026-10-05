import { TextInputField } from './form-controls';
import { SUBTITLE_STYLE_3 } from './shared-classes-2';

export const walletAudienceRangeFields = [
  ['Balance (MWK)', 'minBalance', 'maxBalance'],
  ['Rating (0–5)', 'minRating', 'maxRating'],
  ['Completed-ride spend (MWK)', 'minSpend', 'maxSpend'],
  ['Completed trips', 'minTrips', 'maxTrips'],
] as const;
export type WalletAudienceRangeKey =
  (typeof walletAudienceRangeFields)[number][1 | 2];
export type WalletAudienceRangesValue = Partial<
  Record<WalletAudienceRangeKey, string>
>;

export function WalletAudienceRanges({
  value,
  onChange,
}: {
  value: WalletAudienceRangesValue;
  onChange: (value: WalletAudienceRangesValue) => void;
}) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {walletAudienceRangeFields.map(
        ([label, min, max]) => (
          <fieldset
            key={min}
            className="rounded-[12px] border border-muted bg-muted px-4 pt-2 pb-4"
          >
            <legend className={SUBTITLE_STYLE_3}>
              {label}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {[min, max].map((key, index) => (
                <TextInputField
                  key={key}
                  type="number"
                  label={
                    index === 0 ? 'Minimum' : 'Maximum'
                  }
                  placeholder={
                    index === 0
                      ? 'No minimum'
                      : 'No maximum'
                  }
                  value={value[key] ?? ''}
                  step={
                    key.includes('Trips') ? '1' : '0.01'
                  }
                  onChange={(next) =>
                    onChange({ ...value, [key]: next })
                  }
                />
              ))}
            </div>
          </fieldset>
        ),
      )}
    </div>
  );
}

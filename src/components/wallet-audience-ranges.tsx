import { TextInputField } from './form-controls';

export const walletAudienceRangeFields = [
  ['Balance (MWK)', 'minBalance', 'maxBalance'],
  ['Rating (0–5)', 'minRating', 'maxRating'],
  ['Completed-ride spend (MWK)', 'minSpend', 'maxSpend'],
  ['Completed trips', 'minTrips', 'maxTrips'],
] as const;
export type WalletAudienceRangeKey = (typeof walletAudienceRangeFields)[number][
  1 | 2];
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
    <div className="grid gap-3 sm:grid-cols-2">
      {walletAudienceRangeFields.map(([label, min, max]) => (
        <fieldset key={min} className="rounded-md border border-border p-3">
          <legend className="px-1 text-xs font-medium">{label}</legend>
          <div className="grid grid-cols-2 gap-2">
            {[min, max].map((key, index) => (
              <TextInputField
                key={key}
                type="number"
                label={index === 0 ? 'Minimum' : 'Maximum'}
                placeholder={index === 0 ? 'No minimum' : 'No maximum'}
                value={value[key] ?? ''}
                step={key.includes('Trips') ? '1' : '0.01'}
                onChange={(next) => onChange({ ...value, [key]: next })}
              />
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}

import type { CorporateReportingQuery } from '../types';
import {
  getCorporatePeriodQuery,
  type CorporatePeriodPreset,
} from '../utils/corporate-reporting';
import { DateRangeTabs } from './date-range-tabs';

const presets: Array<{
  value: CorporatePeriodPreset;
  label: string;
}> = [
  { value: 'today', label: 'Today' },
  { value: 'last_7_days', label: 'Last 7 days' },
  { value: 'last_30_days', label: 'Last 30 days' },
  { value: 'this_month', label: 'This month' },
  { value: 'previous_month', label: 'Previous month' },
  { value: 'custom', label: 'Custom' },
];

export function CorporatePeriodControls({
  query,
  preset,
  onPresetChange,
  onQueryChange,
}: {
  query: CorporateReportingQuery;
  preset: CorporatePeriodPreset;
  onPresetChange: (preset: CorporatePeriodPreset) => void;
  onQueryChange: (query: CorporateReportingQuery) => void;
}) {
  return (
    <DateRangeTabs
      tabs={presets}
      activeValue={preset}
      customValue="custom"
      from={query.from}
      to={query.to}
      onTabChange={(nextPreset) => {
        onPresetChange(nextPreset);
        if (nextPreset !== 'custom')
          onQueryChange(
            getCorporatePeriodQuery(nextPreset),
          );
      }}
      onRangeChange={(range) =>
        onQueryChange({ ...query, ...range })
      }
    />
  );
}

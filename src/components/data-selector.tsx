import { MenuItem, Select, type SelectChangeEvent } from '@mui/material';

export type DataSelectorOption = { value: string; label: string };

export function DataSelector({
  label,
  value,
  options,
  onChange,
  placeholder,
  className,
  disabled = false,
}: {
  label: string;
  value: string;
  options: Array<DataSelectorOption>;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <label className={`data-selector block min-w-0 ${className ?? ''}`}>
      <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span>
      <Select
        value={value}
        onChange={(event: SelectChangeEvent<string>) => onChange(event.target.value)}
        displayEmpty={Boolean(placeholder)}
        disabled={disabled}
        fullWidth
        size="small"
        inputProps={{ 'aria-label': label }}
        renderValue={(selected) => selected || placeholder || 'Select an option'}
      >
        {options.map((option) => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
      </Select>
    </label>
  );
}

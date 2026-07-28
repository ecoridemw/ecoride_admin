import { useMemo } from 'react';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { SelectorMenu, type SelectorMenuOption } from './selector-menu';

export type DataSelectorOption = { value: string; label: string; disabled?: boolean };

export function DataSelector({
  label,
  value,
  options,
  onChange,
  placeholder,
  className,
  disabled = false,
  ariaLabel,
}: {
  label?: string;
  value: string;
  options: Array<DataSelectorOption>;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
}) {
  const dropdown = useDropdownMenu();
  const menuOptions = useMemo<SelectorMenuOption[]>(
    () => options.map((option) => ({ value: option.value, label: option.label, disabled: option.disabled })),
    [options],
  );
  const selectedLabel = options.find((option) => option.value === value)?.label
    ?? placeholder
    ?? 'Select an option';

  return (
    <div className={`data-selector block min-w-0 ${className ?? ''}`}>
      {label ? <span className="mb-1 block text-xs font-medium text-muted-foreground">{label}</span> : null}
      <SelectorMenu
        menuRef={dropdown.menuRef}
        isOpen={dropdown.isOpen}
        selectedLabel={selectedLabel}
        selectedValue={value}
        options={menuOptions}
        onToggle={dropdown.toggleMenu}
        onSelect={(nextValue) => {
          onChange(nextValue);
          dropdown.closeMenu();
        }}
        disabled={disabled}
        ariaLabel={ariaLabel ?? label}
        wrapperClassName="w-full"
      />
    </div>
  );
}

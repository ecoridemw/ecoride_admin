import { useMemo, type RefObject } from 'react';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import {
  SelectorMenu,
  type SelectorMenuOption,
} from './selector-menu';

export type DataSelectorOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export function DataSelector({
  label,
  value,
  options,
  onChange,
  placeholder,
  className,
  disabled = false,
  ariaLabel,
  isOpen,
  onOpenChange,
  outsideRef,
  helpText,
}: {
  label?: string;
  value: string;
  options: Array<DataSelectorOption>;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  outsideRef?: RefObject<HTMLElement>;
  helpText?: string;
}) {
  const dropdown = useDropdownMenu(false, {
    isOpen,
    onOpenChange,
    outsideRef,
  });
  const menuOptions = useMemo<SelectorMenuOption[]>(
    () =>
      options.map((option) => ({
        value: option.value,
        label: option.label,
        disabled: option.disabled,
      })),
    [options],
  );
  const selectedLabel =
    options.find((option) => option.value === value)
      ?.label ??
    placeholder ??
    'Select an option';

  return (
    <div
      className={`data-selector block min-w-0 ${className ?? ''}`}
    >
      {label ? (
        <span className="mb-1 block text-xs text-foreground">
          {label}
        </span>
      ) : null}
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
        helpText={helpText}
        helpTitle={label ?? ariaLabel}
        wrapperClassName="w-full"
      />
    </div>
  );
}

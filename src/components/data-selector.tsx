import { useMemo, type RefObject } from 'react';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { SelectorMenu, type SelectorMenuOption } from './selector-menu';

export type DataSelectorOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

export function DataSelector({
  label,
  options,
  placeholder,
  className,
  disabled = false,
  ariaLabel,
  isOpen,
  onOpenChange,
  outsideRef,
  helpText,
  ...selection
}: {
  label?: string;
  options: Array<DataSelectorOption>;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  ariaLabel?: string;
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  outsideRef?: RefObject<HTMLElement>;
  helpText?: string;
} & (
  | { multiple?: false; value: string; onChange: (value: string) => void }
  | {
      multiple: true;
      allValue?: string;
      value: readonly string[];
      onChange: (value: string[]) => void;
    }
)) {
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
  const selectionProps = selection.multiple
    ? {
        multiple: true as const,
        allValue: selection.allValue,
        selectedValue: selection.value,
        onSelect: selection.onChange,
      }
    : {
        selectedLabel:
          options.find((option) => option.value === selection.value)?.label ??
          placeholder ??
          'Select an option',
        selectedValue: selection.value,
        onSelect: (nextValue: string) => {
          selection.onChange(nextValue);
          dropdown.closeMenu();
        },
      };
  return (
    <div className={`data-selector block min-w-0 ${className ?? ''}`}>
      {label ? (
        <span className="mb-1 block text-xs text-foreground">{label}</span>
      ) : null}
      <SelectorMenu
        menuRef={dropdown.menuRef}
        isOpen={dropdown.isOpen}
        {...selectionProps}
        options={menuOptions}
        onToggle={dropdown.toggleMenu}
        disabled={disabled}
        ariaLabel={ariaLabel ?? label}
        helpText={helpText}
        helpTitle={label ?? ariaLabel}
        wrapperClassName="w-full"
      />
    </div>
  );
}

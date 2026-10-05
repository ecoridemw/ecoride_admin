import { useState, useMemo } from 'react';
import {
  SelectorMenu,
  type SelectorMenuOption,
} from './selector-menu';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { InputControl } from './form-controls';

export function DepartmentSelector({
  value,
  onChange,
  departments = [],
  placeholder = 'Select or enter department',
  label = 'Department',
  className = '',
  disabled = false,
}: {
  value: string;
  onChange: (dept: string) => void;
  departments?: string[];
  placeholder?: string;
  label?: string;
  className?: string;
  disabled?: boolean;
}) {
  const dropdown = useDropdownMenu();
  const [isCustomMode, setIsCustomMode] = useState(false);
  const [customInput, setCustomInput] = useState('');

  // Clean & deduplicate departments
  const uniqueDepts = useMemo(() => {
    const list = departments
      .map((d) => d?.trim())
      .filter((d): d is string => Boolean(d));
    return Array.from(new Set(list)).sort();
  }, [departments]);

  const options: SelectorMenuOption[] = useMemo(() => {
    const opts: SelectorMenuOption[] = uniqueDepts.map(
      (dept) => ({
        value: dept,
        label: dept,
        description: 'Preloaded company department',
      }),
    );

    opts.push({
      value: '__custom__',
      label: '+ Enter new department...',
      description: 'Add a new department name',
    });

    return opts;
  }, [uniqueDepts]);

  const selectedLabel = value
    ? value
    : uniqueDepts.length > 0
      ? placeholder
      : 'No departments loaded';

  const handleSelect = (selectedValue: string) => {
    dropdown.closeMenu();
    if (selectedValue === '__custom__') {
      setIsCustomMode(true);
      setCustomInput('');
    } else {
      setIsCustomMode(false);
      onChange(selectedValue);
    }
  };

  const handleCustomSubmit = () => {
    const trimmed = customInput.trim();
    if (trimmed) {
      onChange(trimmed);
    }
    setIsCustomMode(false);
  };

  return (
    <div className={`grid gap-1 ${className}`}>
      {label ? (
        <span className="text-xs text-foreground">
          {label}
        </span>
      ) : null}

      {isCustomMode ? (
        <div className="flex items-center gap-1.5">
          <InputControl
            type="text"
            className="input-corporate w-full text-sm"
            placeholder="Type department name..."
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleCustomSubmit();
              } else if (e.key === 'Escape') {
                setIsCustomMode(false);
              }
            }}
            autoFocus
          />
          <button
            type="button"
            className="btn-primary py-1.5 px-3 text-xs"
            onClick={handleCustomSubmit}
          >
            Set
          </button>
          <button
            type="button"
            className="btn-secondary py-1.5 px-2 text-xs"
            onClick={() => setIsCustomMode(false)}
          >
            Cancel
          </button>
        </div>
      ) : (
        <SelectorMenu
          menuRef={dropdown.menuRef}
          isOpen={dropdown.isOpen}
          selectedLabel={selectedLabel}
          selectedValue={value}
          options={options}
          onToggle={dropdown.toggleMenu}
          onSelect={handleSelect}
          showDescriptions
          disabled={disabled}
          wrapperClassName="w-full"
        />
      )}
    </div>
  );
}

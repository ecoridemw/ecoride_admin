import {
  Fragment,
  useId,
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { FieldHelpButton } from './field-help-button';

export interface SelectorMenuOption {
  value: string;
  label: string;
  group?: string;
  searchText?: string;
  description?: string;
  colorSwatch?: string;
  disabled?: boolean;
}

type SelectorMenuVariant = 'form' | 'compact';

function joinClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

export function toggleFilterValue(
  values: readonly string[],
  value: string,
  allValue = 'all',
) {
  if (value === allValue) return [];
  return values.includes(value)
    ? values.filter((item) => item !== value)
    : [...values, value];
}

export function SelectorMenu({
  menuRef,
  isOpen,
  selectedColorSwatch,
  options,
  onToggle,
  variant = 'form',
  showDescriptions = false,
  disabled = false,
  wrapperClassName,
  buttonClassName,
  menuClassName,
  optionClassName,
  ariaLabel,
  searchPlaceholder,
  align,
  helpText,
  helpTitle,
  ...selection
}: {
  menuRef: RefObject<HTMLDivElement>;
  isOpen: boolean;
  selectedColorSwatch?: string;
  options: Array<SelectorMenuOption>;
  onToggle: () => void;
  variant?: SelectorMenuVariant;
  showDescriptions?: boolean;
  disabled?: boolean;
  wrapperClassName?: string;
  buttonClassName?: string;
  menuClassName?: string;
  optionClassName?: string;
  ariaLabel?: string;
  searchPlaceholder?: string;
  align?: 'left' | 'right';
  helpText?: string;
  helpTitle?: string;
} & (
  | {
      multiple?: false;
      selectedLabel: string;
      selectedValue?: string;
      onSelect: (value: string) => void;
    }
  | {
      multiple: true;
      allValue?: string;
      selectedLabel?: string;
      selectedValue: readonly string[];
      onSelect: (value: string[]) => void;
    }
)) {
  const allValue = selection.multiple ? (selection.allValue ?? 'all') : 'all';
  const isSelected = (value: string) =>
    selection.multiple
      ? value === allValue
        ? selection.selectedValue.length === 0
        : selection.selectedValue.includes(value)
      : selection.selectedValue === value;
  const selectedLabel =
    selection.selectedLabel ??
    (options
      .filter((option) => isSelected(option.value))
      .map((option) => option.label)
      .join(', ') ||
      'All');
  const select = (value: string) => {
    if (selection.multiple) {
      selection.onSelect(
        toggleFilterValue(selection.selectedValue, value, allValue),
      );
    } else {
      selection.onSelect(value);
      triggerRef.current?.focus();
    }
  };
  const [search, setSearch] = useState('');
  const [autoAlignRight, setAutoAlignRight] = useState(false);
  const visibleOptions = options.filter(
    (option) =>
      !searchPlaceholder ||
      `${option.label} ${option.description ?? ''} ${option.group ?? ''} ${option.searchText ?? ''}`
        .toLowerCase()
        .includes(search.toLowerCase().trim()),
  );
  const menuId = useId();
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (isOpen && searchPlaceholder) searchRef.current?.focus();
  }, [isOpen, searchPlaceholder]);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const isCompact = variant === 'compact';

  useEffect(() => {
    if (!isOpen || align !== undefined) return;
    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      const spaceOnRight = window.innerWidth - rect.left;
      if (spaceOnRight < 280 && rect.right > 280) {
        setAutoAlignRight(true);
      } else {
        setAutoAlignRight(false);
      }
    }
  }, [isOpen, align, menuRef]);

  const resolvedAlign =
    align ?? (isCompact ? 'right' : autoAlignRight ? 'right' : 'left');

  // Phones: if the menu would cross a screen edge (for example from the right-hand
  // column of a two-up filter row), slide it back inside with an 8px margin.
  useLayoutEffect(() => {
    const panel = panelRef.current;
    if (!isOpen || !panel) return;
    panel.style.translate = '';
    if (window.innerWidth >= 640) return;
    const margin = 8;
    const rect = panel.getBoundingClientRect();
    let shift = 0;
    if (rect.right > window.innerWidth - margin)
      shift = window.innerWidth - margin - rect.right;
    if (rect.left + shift < margin) shift = margin - rect.left;
    if (shift !== 0) panel.style.translate = `${shift}px 0`;
  }, [isOpen, resolvedAlign, search, selectedLabel]);

  const focusOption = (index: number, direction: 1 | -1 = 1) => {
    if (visibleOptions.length === 0) return;
    let candidate = (index + visibleOptions.length) % visibleOptions.length;
    for (let attempt = 0; attempt < visibleOptions.length; attempt += 1) {
      if (!visibleOptions[candidate]?.disabled) {
        window.requestAnimationFrame(() =>
          optionRefs.current[candidate]?.focus(),
        );
        return;
      }
      candidate =
        (candidate + direction + visibleOptions.length) % visibleOptions.length;
    }
  };

  const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'Escape' && isOpen) {
      event.preventDefault();
      event.stopPropagation();
      onToggle();
      return;
    }
    if (!['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    if (!isOpen) {
      setSearch('');
      onToggle();
      if (searchPlaceholder) return;
    }
    focusOption(
      event.key === 'ArrowUp' ? visibleOptions.length - 1 : 0,
      event.key === 'ArrowUp' ? -1 : 1,
    );
  };

  const handleOptionKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
    value: string,
  ) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      onToggle();
      triggerRef.current?.focus();
      return;
    }
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      focusOption(index + 1, 1);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      focusOption(index - 1, -1);
      return;
    }
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      focusOption(
        event.key === 'Home' ? 0 : visibleOptions.length - 1,
        event.key === 'Home' ? 1 : -1,
      );
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      select(value);
    }
  };

  return (
    <div
      ref={menuRef}
      className={joinClasses('relative min-w-0', wrapperClassName)}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => {
          setSearch('');
          onToggle();
        }}
        onKeyDown={handleTriggerKeyDown}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        className={joinClasses(
          'selector-trigger',
          isCompact ? 'selector-trigger-compact' : 'w-full',
          'disabled:cursor-not-allowed disabled:opacity-60',
          buttonClassName,
        )}
      >
        <span
          className={`min-w-0 flex-1 truncate text-left flex items-center gap-2 ${helpText ? 'pr-8' : ''}`}
        >
          {selectedColorSwatch ? (
            <span
              className="h-3.5 w-3.5 rounded-full border border-black/20 shadow-sm flex-shrink-0 dark:border-white/30"
              style={{
                backgroundColor: selectedColorSwatch,
              }}
              aria-hidden="true"
            />
          ) : null}
          <span
            className="min-w-0 truncate"
            title={selectedLabel}
          >
            {selectedLabel}
          </span>
        </span>
        <svg
          className={`h-4 w-4 flex-shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M19 9l-7 7-7-7"
          />
        </svg>
      </button>
      {helpText && (
        <FieldHelpButton
          title={helpTitle ?? ariaLabel ?? 'this selection'}
          description={helpText}
          className="absolute right-8 top-1/2 -translate-y-1/2"
        />
      )}

      {isOpen ? (
        <div
          ref={panelRef}
          className={joinClasses(
            'selector-menu',
            resolvedAlign === 'right' ? 'right-0' : 'left-0',
            'min-w-full w-max max-w-[calc(100vw-2rem)]',
            menuClassName,
          )}
        >
          {searchPlaceholder ? (
            <input
              ref={searchRef}
              className="input mb-2 w-full"
              aria-label={searchPlaceholder}
              placeholder={searchPlaceholder}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  onToggle();
                  triggerRef.current?.focus();
                } else if (event.key === 'ArrowDown') {
                  event.preventDefault();
                  focusOption(0);
                } else if (event.key === 'Enter') {
                  event.preventDefault();
                }
              }}
            />
          ) : null}
          <div
            id={menuId}
            role="listbox"
            aria-multiselectable={selection.multiple || undefined}
            aria-label={ariaLabel ?? selectedLabel}
          >
            {visibleOptions.map((option, index) => (
              <Fragment key={option.value}>
                {option.group && option.group !== visibleOptions[index - 1]?.group && (
                  <div aria-hidden="true" className="px-3 pb-1 pt-3 text-xs font-semibold text-muted-foreground">
                    {option.group}
                  </div>
                )}
                <button
                  aria-label={option.group ? `${option.group} · ${option.label} ${option.description ?? ''}` : undefined}
                  ref={(element) => {
                    optionRefs.current[index] = element;
                  }}
                  type="button"
                  onClick={() => {
                    if (option.disabled) return;
                    select(option.value);
                  }}
                  onKeyDown={(event) =>
                    handleOptionKeyDown(event, index, option.value)
                  }
                  className={joinClasses(
                    'selector-option flex items-center gap-2',
                    optionClassName,
                  )}
                  role="option"
                  aria-selected={isSelected(option.value)}
                  aria-disabled={option.disabled || undefined}
                  disabled={option.disabled}
                >
                  {option.colorSwatch ? (
                    <span
                      className="h-3.5 w-3.5 rounded-full border border-black/20 shadow-sm flex-shrink-0 dark:border-white/30"
                      style={{
                        backgroundColor: option.colorSwatch,
                      }}
                      aria-hidden="true"
                    />
                  ) : null}
                  <div className="flex flex-col min-w-0 flex-1 text-left">
                    <span className="text-xs font-medium text-foreground truncate">
                      {selection.multiple && (
                        <span
                          className="inline-block w-4"
                          aria-hidden="true"
                        >
                          {isSelected(option.value) ? '✓' : ''}
                        </span>
                      )}
                      {option.label}
                    </span>
                    {showDescriptions && option.description ? (
                      <span className="text-xs text-muted-foreground truncate">
                        {option.description}
                      </span>
                    ) : null}
                  </div>
                </button>
              </Fragment>
            ))}
          </div>
          {visibleOptions.length === 0 ? (
            <p
              className="p-2 text-xs text-muted-foreground"
              role="status"
            >
              No matching options
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

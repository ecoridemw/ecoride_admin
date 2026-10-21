import { PhoneInputControl } from '@/components/phone-input-control';
import { FieldHelpButton } from './field-help-button';
import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import {
  EcorideSearchIcon,
  EcorideCloseIcon,
  EcorideLockOpenIcon,
} from '@/icons-barrel';

function joinClasses(
  ...classes: Array<string | false | null | undefined>
) {
  return classes.filter(Boolean).join(' ');
}

/**
 * Low-level page primitive for inputs whose label/layout is supplied by a
 * surrounding component. Prefer the labelled field components below for new
 * forms; use this primitive for search boxes, table selection controls, and
 * existing composite fields that already own their accessible label.
 */
export const InputControl = forwardRef<
  HTMLInputElement,
  InputHTMLAttributes<HTMLInputElement> & {
    onClear?: () => void;
    helpText?: string;
    helpTitle?: string;
  }
>(function InputControl(
  {
    className,
    type = 'text',
    onClear,
    helpText,
    helpTitle,
    ...inputProps
  },
  ref,
) {
  const isChoice = type === 'checkbox' || type === 'radio';
  const isFile = type === 'file';
  const hasNativeTrailingControl = [
    'number',
    'date',
    'time',
    'datetime-local',
    'month',
    'week',
  ].includes(type);
  const hasClearableValue =
    type === 'number'
      ? inputProps.value !== undefined &&
        inputProps.value !== ''
      : Boolean(inputProps.value);
  const showClear =
    Boolean(onClear) &&
    hasClearableValue &&
    !inputProps.disabled &&
    !inputProps.readOnly;

  const inputElement = (
    <input
      {...inputProps}
      ref={ref}
      type={type}
      className={joinClasses(
        isChoice &&
          'h-4 w-4 rounded border-border text-primary focus:ring-primary/30',
        !isChoice && !isFile && 'input',
        isFile &&
          'text-xs text-muted-foreground file:mr-2 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-xs file:font-medium file:text-foreground',
        showClear &&
          (hasNativeTrailingControl ? '!pr-8' : '!pr-4'),
        helpText &&
          (hasNativeTrailingControl || showClear
            ? '!pr-20'
            : '!pr-10'),
        className,
      )}
    />
  );

  // Keep the input at the same DOM position when its value becomes non-empty.
  // Switching input -> div/input here remounts it and drops keyboard focus.
  if (!onClear && !helpText) return inputElement;

  return (
    <div className="relative flex min-w-0 w-full items-center">
      {inputElement}
      {showClear && (
        <button
          type="button"
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onClear?.();
          }}
          className={joinClasses(
            'absolute top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors',
            helpText
              ? hasNativeTrailingControl
                ? 'right-14'
                : 'right-10'
              : 'right-2',
          )}
          aria-label="Clear field"
          title="Clear field"
          tabIndex={-1}
        >
          <EcorideCloseIcon sx={{ fontSize: 20 }} />
        </button>
      )}
      {helpText && (
        <FieldHelpButton
          title={
            helpTitle ??
            inputProps['aria-label'] ??
            'this field'
          }
          description={helpText}
          className={`absolute top-1/2 -translate-y-1/2 ${hasNativeTrailingControl ? 'right-6' : 'right-2'}`}
        />
      )}
    </div>
  );
});

/** Low-level textarea primitive for composite fields with an external label. */
export const TextAreaControl = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & {
    helpText?: string;
    helpTitle?: string;
  }
>(function TextAreaControl(
  { className, helpText, helpTitle, ...textAreaProps },
  ref,
) {
  const textarea = (
    <textarea
      {...textAreaProps}
      ref={ref}
      className={joinClasses(
        'input',
        helpText && '!pr-10',
        className,
      )}
    />
  );
  if (!helpText) return textarea;
  return (
    <div className="relative">
      {textarea}
      <FieldHelpButton
        title={
          helpTitle ??
          textAreaProps['aria-label'] ??
          'this field'
        }
        description={helpText}
        className="absolute right-2 top-2"
      />
    </div>
  );
});

type SharedInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange'
> & {
  label: string;
  containerClassName?: string;
  labelClassName?: string;
  inputClassName?: string;
};

export function TextInputField({
  label,
  value,
  onChange,
  containerClassName,
  labelClassName,
  inputClassName,
  type = 'text',
  allowClear = true,
  onClear,
  onUnlock,
  isLocked,
  ...inputProps
}: SharedInputProps & {
  value: string;
  onChange: (value: string) => void;
  allowClear?: boolean;
  onClear?: () => void;
  onUnlock?: () => void;
  isLocked?: boolean;
}) {
  const generatedId = useId();
  const inputId = inputProps.id ?? generatedId;
  const effectiveDisabled = isLocked || inputProps.disabled;
  const showClear =
    allowClear &&
    Boolean(value) &&
    !effectiveDisabled &&
    !inputProps.readOnly;
  const showUnlock = isLocked && onUnlock;

  return (
    <div
      className={joinClasses(
        'block min-w-0',
        containerClassName,
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <label
          htmlFor={inputId}
          className={joinClasses(
            'block text-xs text-foreground',
            labelClassName,
          )}
        >
          {label}
        </label>
        {showUnlock ? (
          <button
            type="button"
            onClick={onUnlock}
            className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1"
            title="Unlock field to edit"
          >
            <EcorideLockOpenIcon sx={{ fontSize: 16 }} />
            <span>Unlock & Edit</span>
          </button>
        ) : null}
      </div>
      <div className="relative flex items-center w-full">
        {type === 'tel' ? (
          <PhoneInputControl
            {...inputProps}
            id={inputId}
            disabled={effectiveDisabled}
            value={value}
            onChange={onChange}
            className={joinClasses(
              'input-corporate w-full',
              showClear && 'pr-8',
              inputClassName,
            )}
          />
        ) : (
          <InputControl
            {...inputProps}
            id={inputId}
            disabled={effectiveDisabled}
            type={type}
            value={value}
            onChange={(event) =>
              onChange(event.target.value)
            }
            className={joinClasses(
              'input-corporate w-full',
              showClear && 'pr-8',
              inputClassName,
            )}
          />
        )}
        {showClear ? (
          <button
            type="button"
            onClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              onChange('');
              onClear?.();
            }}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Clear text"
            onMouseDown={(event) => event.preventDefault()}
            tabIndex={-1}
          >
            <EcorideCloseIcon className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>
    </div>
  );
}

export function NumberInputField({
  label,
  value,
  onChange,
  containerClassName,
  labelClassName,
  inputClassName,
  min = 0,
  allowClear = true,
  onClear,
  onUnlock,
  isLocked,
  ...inputProps
}: Omit<SharedInputProps, 'type'> & {
  value?: number;
  onChange: (value?: number) => void;
  allowClear?: boolean;
  onClear?: () => void;
  onUnlock?: () => void;
  isLocked?: boolean;
}) {
  const effectiveDisabled = isLocked || inputProps.disabled;
  const showUnlock = isLocked && onUnlock;

  return (
    <label
      className={joinClasses(
        'block min-w-0',
        containerClassName,
      )}
    >
      <div className="mb-1 flex items-center justify-between gap-2">
        <span
          className={joinClasses(
            'block text-xs text-muted-foreground',
            labelClassName,
          )}
        >
          {label}
        </span>
        {showUnlock ? (
          <button
            type="button"
            onClick={onUnlock}
            className="text-[11px] font-semibold text-primary hover:underline flex items-center gap-1"
            title="Unlock field to edit"
          >
            <EcorideLockOpenIcon sx={{ fontSize: 13 }} />
            <span>Unlock & Edit</span>
          </button>
        ) : null}
      </div>
      <InputControl
        {...inputProps}
        disabled={effectiveDisabled}
        type="number"
        min={min}
        value={value ?? ''}
        onChange={(event) =>
          onChange(
            event.target.value === ''
              ? undefined
              : Number(event.target.value),
          )
        }
        onClear={
          allowClear
            ? () => {
                onChange(undefined);
                onClear?.();
              }
            : undefined
        }
        className={joinClasses(
          'input-corporate w-full',
          inputClassName,
        )}
      />
    </label>
  );
}

export function TextAreaField({
  label,
  value,
  onChange,
  containerClassName,
  labelClassName,
  inputClassName,
  helpText,
  ...textAreaProps
}: Omit<
  TextareaHTMLAttributes<HTMLTextAreaElement>,
  'value' | 'onChange'
> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  containerClassName?: string;
  labelClassName?: string;
  inputClassName?: string;
  helpText?: string;
}) {
  const generatedId = useId();
  const inputId = textAreaProps.id ?? generatedId;
  const Container = helpText ? 'div' : 'label';
  const Label = helpText ? 'label' : 'span';
  return (
    <Container
      className={joinClasses(
        'block min-w-0',
        containerClassName,
      )}
    >
      <Label
        htmlFor={helpText ? inputId : undefined}
        className={joinClasses(
          'mb-1 block text-xs font-medium text-muted-foreground',
          labelClassName,
        )}
      >
        {label}
      </Label>
      <TextAreaControl
        {...textAreaProps}
        id={inputId}
        helpText={helpText}
        helpTitle={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={joinClasses(
          'input-corporate w-full',
          inputClassName,
        )}
      />
    </Container>
  );
}

export function CheckboxField({
  label,
  checked,
  onChange,
  className,
  disabled,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <label
      className={joinClasses(
        'flex cursor-pointer items-center gap-2 text-xs text-foreground',
        disabled && 'cursor-not-allowed opacity-60',
        className,
      )}
    >
      <InputControl
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 rounded border-border text-primary focus:ring-primary/30"
      />
      <span className="min-w-0">{label}</span>
    </label>
  );
}

export const HiddenFileInput = forwardRef<
  HTMLInputElement,
  {
    accept: string;
    onFile: (file: File) => void;
    allowSameFile?: boolean;
  }
>(function HiddenFileInput(
  { accept, onFile, allowSameFile = true },
  ref,
) {
  return (
    <InputControl
      ref={ref}
      type="file"
      accept={accept}
      className="hidden"
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        if (file) onFile(file);
        if (allowSameFile) event.currentTarget.value = '';
      }}
    />
  );
});

export interface SearchInputControlProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value'
> {
  value: string;
  onValueChange?: (value: string) => void;
  onClear?: () => void;
  shortcutBadge?: ReactNode;
  wrapperClassName?: string;
  variant?: 'pill' | 'default';
}

/**
 * Standardized search input control primitive.
 * Enforces the Ecoride pill style (input-corporate rounded-full), leading search icon,
 * left padding (paddingLeft: 2.6rem), trailing clear button (EcorideCloseIcon) when non-empty,
 * or shortcut badge (e.g. ⌘K or ESC) when empty.
 */
export const SearchInputControl = forwardRef<
  HTMLInputElement,
  SearchInputControlProps
>(function SearchInputControl(
  {
    value,
    onChange,
    onValueChange,
    onClear,
    shortcutBadge,
    wrapperClassName,
    variant = 'pill',
    className,
    placeholder = 'Search...',
    style,
    ...inputProps
  },
  ref,
) {
  const handleClear = () => {
    onValueChange?.('');
    onClear?.();
  };

  return (
    <div
      className={joinClasses(
        'relative flex items-center w-full',
        wrapperClassName,
      )}
    >
      <EcorideSearchIcon
        sx={{ fontSize: 16 }}
        className="absolute left-3 top-1/2 -translate-y-1/2 text-foreground pointer-events-none z-10 flex-shrink-0"
      />
      <input
        {...inputProps}
        ref={ref}
        type="text"
        value={value}
        onChange={(e) => {
          onChange?.(e);
          onValueChange?.(e.target.value);
        }}
        placeholder={placeholder}
        className={joinClasses(
          variant === 'pill'
            ? 'input-corporate rounded-full'
            : 'input rounded-lg',
          'w-full text-xs pr-10',
          className,
        )}
        style={{ paddingLeft: '2.6rem', ...style }}
      />
      <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1 z-10">
        {value ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              handleClear();
            }}
            className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            title="Clear search"
            tabIndex={-1}
          >
            <EcorideCloseIcon sx={{ fontSize: 16 }} />
          </button>
        ) : (
          (shortcutBadge ?? null)
        )}
      </div>
    </div>
  );
});

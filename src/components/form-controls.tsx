import { forwardRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';

function joinClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

/**
 * Low-level page primitive for inputs whose label/layout is supplied by a
 * surrounding component. Prefer the labelled field components below for new
 * forms; use this primitive for search boxes, table selection controls, and
 * existing composite fields that already own their accessible label.
 */
export const InputControl = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(
  function InputControl({ className, type = 'text', ...inputProps }, ref) {
    const isChoice = type === 'checkbox' || type === 'radio';
    const isFile = type === 'file';

    return (
      <input
        {...inputProps}
        ref={ref}
        type={type}
        className={joinClasses(
          isChoice && 'h-4 w-4 rounded border-border text-primary focus:ring-primary/30',
          !isChoice && !isFile && 'input',
          isFile && 'text-xs text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-muted file:px-3 file:py-2 file:text-xs file:font-medium file:text-foreground',
          className,
        )}
      />
    );
  },
);

/** Low-level textarea primitive for composite fields with an external label. */
export const TextAreaControl = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function TextAreaControl({ className, ...textAreaProps }, ref) {
    return <textarea {...textAreaProps} ref={ref} className={joinClasses('input', className)} />;
  },
);

type SharedInputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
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
  ...inputProps
}: SharedInputProps & {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className={joinClasses('block min-w-0', containerClassName)}>
      <span className={joinClasses('mb-1 block text-xs font-medium text-muted-foreground', labelClassName)}>{label}</span>
      <InputControl
        {...inputProps}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={joinClasses('input-corporate w-full', inputClassName)}
      />
    </label>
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
  ...inputProps
}: Omit<SharedInputProps, 'type'> & {
  value?: number;
  onChange: (value?: number) => void;
}) {
  return (
    <label className={joinClasses('block min-w-0', containerClassName)}>
      <span className={joinClasses('mb-1 block text-xs font-medium text-muted-foreground', labelClassName)}>{label}</span>
      <InputControl
        {...inputProps}
        type="number"
        min={min}
        value={value ?? ''}
        onChange={(event) => onChange(event.target.value === '' ? undefined : Number(event.target.value))}
        className={joinClasses('input-corporate w-full', inputClassName)}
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
  ...textAreaProps
}: Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value' | 'onChange'> & {
  label: string;
  value: string;
  onChange: (value: string) => void;
  containerClassName?: string;
  labelClassName?: string;
  inputClassName?: string;
}) {
  return (
    <label className={joinClasses('block min-w-0', containerClassName)}>
      <span className={joinClasses('mb-1 block text-xs font-medium text-muted-foreground', labelClassName)}>{label}</span>
      <TextAreaControl
        {...textAreaProps}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={joinClasses('input-corporate w-full', inputClassName)}
      />
    </label>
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
    <label className={joinClasses('flex cursor-pointer items-center gap-2 text-xs text-foreground', disabled && 'cursor-not-allowed opacity-60', className)}>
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

export const HiddenFileInput = forwardRef<HTMLInputElement, {
  accept: string;
  onFile: (file: File) => void;
  allowSameFile?: boolean;
}>(function HiddenFileInput({ accept, onFile, allowSameFile = true }, ref) {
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

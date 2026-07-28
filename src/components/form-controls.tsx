import { forwardRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';

function joinClasses(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(' ');
}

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
      <input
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
      <input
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
      <textarea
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
      <input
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
    <input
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

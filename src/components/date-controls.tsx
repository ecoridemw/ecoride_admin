import type { InputHTMLAttributes } from 'react';
import { InputControl } from './form-controls';

function joinClasses(
  ...classes: Array<string | false | null | undefined>
) {
  return classes.filter(Boolean).join(' ');
}

type DateLikeInputType = 'date' | 'time' | 'datetime-local';

type DateInputFieldProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'type' | 'value' | 'onChange'
> & {
  id?: string;
  type?: DateLikeInputType;
  label: string;
  value: string;
  onChange: (value: string) => void;
  helperText?: string;
  containerClassName?: string;
  labelClassName?: string;
  inputClassName?: string;
};

// Date input fields are notoriously difficult to style consistently across browsers, so this component provides a consistent wrapper around native date/time inputs with some basic styling and labeling.
export function DateInputField({
  id,
  type = 'date',
  label,
  value,
  onChange,
  helperText,
  containerClassName,
  labelClassName,
  inputClassName,
  ...inputProps
}: DateInputFieldProps) {
  return (
    <label
      htmlFor={id}
      className={joinClasses(
        'block min-w-0',
        containerClassName,
      )}
    >
      <span
        className={joinClasses(
          'mb-1 block text-xs text-muted-foreground',
          labelClassName,
        )}
      >
        {label}
      </span>
      <InputControl
        {...inputProps}
        id={id}
        lang="en-GB"
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={joinClasses(
          'input-corporate !text-xs min-w-0 max-w-full',
          inputClassName,
        )}
      />
      {helperText ? (
        <span className="mt-1 block text-xs text-foreground">
          {helperText}
        </span>
      ) : null}
    </label>
  );
}

export function SplitDateTimeField({
  label,
  dateId,
  timeId,
  dateValue,
  timeValue,
  onDateChange,
  onTimeChange,
  helperText,
  className,
  labelClassName,
  dateInputClassName,
  timeInputClassName,
  dateInputProps,
  timeInputProps,
}: {
  label: string;
  dateId?: string;
  timeId?: string;
  dateValue: string;
  timeValue: string;
  onDateChange: (value: string) => void;
  onTimeChange: (value: string) => void;
  helperText?: string;
  className?: string;
  labelClassName?: string;
  dateInputClassName?: string;
  timeInputClassName?: string;
  dateInputProps?: Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'id'
  >;
  timeInputProps?: Omit<
    InputHTMLAttributes<HTMLInputElement>,
    'type' | 'value' | 'onChange' | 'id'
  >;
}) {
  return (
    <div className={joinClasses('min-w-0', className)}>
      <label
        htmlFor={dateId}
        className={joinClasses(
          'mb-1 block text-xs text-foreground',
          labelClassName,
        )}
      >
        {label}
      </label>
      <div className="grid !text-xs min-w-0 grid-cols-1 gap-2 sm:grid-cols-2">
        <InputControl
          {...dateInputProps}
          id={dateId}
          type="date"
          value={dateValue}
          onChange={(event) =>
            onDateChange(event.target.value)
          }
          className={joinClasses(
            'input-corporate !text-xs min-w-0 max-w-full',
            dateInputClassName,
          )}
        />
        <InputControl
          {...timeInputProps}
          id={timeId}
          type="time"
          value={timeValue}
          onChange={(event) =>
            onTimeChange(event.target.value)
          }
          className={joinClasses(
            'input-corporate !text-xs min-w-0 max-w-full',
            timeInputClassName,
          )}
        />
      </div>
      {helperText ? (
        <p className="mt-1 text-xs text-muted-foreground">
          *{helperText}
        </p>
      ) : null}
    </div>
  );
}

import { forwardRef, useState, type InputHTMLAttributes } from 'react';
import { SelectorMenu } from '@/components/selector-menu';
import { useDropdownMenu } from '@/hooks/use-dropdown-menu';
import {
  defaultPhoneCountry,
  joinPhoneNumber,
  riderPhoneCountries,
  splitPhoneNumber,
  type PhoneCountry,
} from '@/utils/phone-countries';

type PhoneInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'type'
> & {
  value: string;
  onChange: (value: string) => void;
};

/** Displays country + national digits; owning forms continue to receive international numbers. */
export const PhoneInputControl = forwardRef<HTMLInputElement, PhoneInputProps>(
  function PhoneInputControl(
    { value, onChange, className, disabled, readOnly, placeholder, ...props },
    ref,
  ) {
    const [chosenCountry, setChosenCountry] =
      useState<PhoneCountry>(defaultPhoneCountry);
    const { country, national } = splitPhoneNumber(value, chosenCountry);
    const menu = useDropdownMenu();
    const countries = riderPhoneCountries.some(
      (item) => item.iso2 === country.iso2,
    )
      ? riderPhoneCountries
      : [country, ...riderPhoneCountries];
    const update = (raw: string, isPaste = false) => {
      const explicit = /^\s*(\+|00)/.test(raw);
      if (explicit || (isPaste && raw.replace(/\D/g, '').length > 10)) {
        const parsed = splitPhoneNumber(raw, country);
        setChosenCountry(parsed.country);
        onChange(joinPhoneNumber(parsed.country, parsed.national));
      } else {
        setChosenCountry(country);
        onChange(joinPhoneNumber(country, raw));
      }
    };

    return (
      <div className="flex min-w-0 w-full items-start gap-2">
        <SelectorMenu
          {...menu}
          isOpen={menu.isOpen && !disabled && !readOnly}
          onToggle={menu.toggleMenu}
          selectedValue={country.iso2}
          selectedLabel={`${country.iso2 || 'Intl'} ${country.dialCode}`}
          ariaLabel={`Phone country: ${country.name} (${country.dialCode})`}
          disabled={disabled || readOnly}
          wrapperClassName="shrink-0"
          buttonClassName="!min-w-28"
          menuClassName="!w-72 !max-w-[calc(100vw-3rem)] max-h-72 !overflow-y-auto"
          searchPlaceholder="Search country or code"
          options={countries.map((item) => ({
            value: item.iso2,
            label: `${item.dialCode} — ${item.name}`,
            description: item.iso2,
          }))}
          onSelect={(iso2) => {
            const next = countries.find((item) => item.iso2 === iso2);
            if (!next) return;
            setChosenCountry(next);
            onChange(joinPhoneNumber(next, national));
            menu.closeMenu();
          }}
        />
        <input
          {...props}
          ref={ref}
          type="tel"
          inputMode="tel"
          autoComplete={props.autoComplete ?? 'tel-national'}
          aria-label={
            props['aria-label'] ??
            (props.id || props['aria-labelledby'] ? undefined : 'Phone number')
          }
          className={['input min-w-0 flex-1', className]
            .filter(Boolean)
            .join(' ')}
          disabled={disabled}
          readOnly={readOnly}
          value={national}
          placeholder={
            placeholder?.startsWith('+')
              ? 'Phone number'
              : (placeholder ?? 'Phone number')
          }
          onChange={(event) => update(event.target.value)}
          onPaste={(event) => {
            props.onPaste?.(event);
            if (event.defaultPrevented) return;
            const text = event.clipboardData.getData('text');
            if (
              /^\s*(\+|00)/.test(text) ||
              text.replace(/\D/g, '').length > 10
            ) {
              event.preventDefault();
              update(text, true);
            }
          }}
        />
      </div>
    );
  },
);

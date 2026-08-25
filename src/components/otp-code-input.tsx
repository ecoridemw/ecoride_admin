import { useEffect, useRef } from 'react';

export const OTP_LENGTH = 6;

export function formatOtpCountdown(totalSeconds: number) {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

interface OtpCodeInputProps {
  digits: string[];
  onDigitsChange: (digits: string[]) => void;
  length?: number;
  autoFocusKey?: string | number;
  disabled?: boolean;
}

export default function OtpCodeInput({
  digits,
  onDigitsChange,
  length = OTP_LENGTH,
  autoFocusKey,
  disabled = false,
}: OtpCodeInputProps) {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const safeDigits = Array.from({ length }, (_, index) => digits[index] ?? '');

  const focusInput = (index: number) => {
    if (index < 0 || index >= length) {
      return;
    }

    window.requestAnimationFrame(() => {
      inputRefs.current[index]?.focus();
      inputRefs.current[index]?.select();
    });
  };

  useEffect(() => {
    if (autoFocusKey === undefined || disabled) {
      return;
    }

    focusInput(0);
  }, [autoFocusKey, disabled]);

  const applyOtpString = (value: string) => {
    const nextDigits = Array.from({ length }, (_, index) => value.replace(/\D/g, '').slice(0, length)[index] ?? '');
    onDigitsChange(nextDigits);
    focusInput(Math.min(value.replace(/\D/g, '').slice(0, length).length, length - 1));
  };

  const handleChange = (index: number, value: string) => {
    const digitsOnly = value.replace(/\D/g, '');

    if (digitsOnly.length > 1) {
      applyOtpString(digitsOnly);
      return;
    }

    const nextDigits = [...safeDigits];
    nextDigits[index] = digitsOnly;
    onDigitsChange(nextDigits);

    if (digitsOnly && index < length - 1) {
      focusInput(index + 1);
    }
  };

  const handleKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const nextDigits = [...safeDigits];

      if (nextDigits[index]) {
        nextDigits[index] = '';
        onDigitsChange(nextDigits);
        return;
      }

      if (index > 0) {
        nextDigits[index - 1] = '';
        onDigitsChange(nextDigits);
        focusInput(index - 1);
      }
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusInput(index - 1);
      return;
    }

    if (event.key === 'ArrowRight' && index < length - 1) {
      event.preventDefault();
      focusInput(index + 1);
    }
  };

  const handlePaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    applyOtpString(event.clipboardData.getData('text'));
  };

  return (
    <div className="grid grid-cols-6 gap-1 sm:gap-2">
      {safeDigits.map((digit, index) => (
        <input
          key={index}
          ref={(node) => {
            inputRefs.current[index] = node;
          }}
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={length}
          value={digit}
          disabled={disabled}
          onChange={(event) => handleChange(index, event.target.value)}
          onKeyDown={(event) => handleKeyDown(index, event)}
          onPaste={handlePaste}
          className="h-12 w-full min-w-0 rounded-[18px] border border-slate-200 bg-white px-0 text-center text-lg font-semibold text-slate-900 outline-none transition focus:border-primary-500 focus:bg-primary-50/40 focus:shadow-[0_0_0_4px_rgba(239,68,68,0.12)] disabled:cursor-not-allowed disabled:bg-slate-100 sm:h-16 sm:rounded-[20px] sm:text-xl"
          aria-label={`OTP digit ${index + 1}`}
        />
      ))}
    </div>
  );
}

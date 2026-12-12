import { useEffect, useRef, useState } from 'react';
import { revealPayoutAccount, type PayoutAccountTarget } from '../api';
import {
  EcorideVisibilityIcon,
  EcorideVisibilityOffIcon,
} from '../icons-barrel';
import { formatRevealedPayoutAccount } from '../utils/payout-account-display';

type Props = {
  target: PayoutAccountTarget;
  masked: string;
  methodType: string | null | undefined;
};

// Shared by driver details and disbursement operations; plaintext stays local
// to the visible control, outside the query cache and persisted storage.
export function PayoutAccountNumber(props: Props) {
  return (
    <AccountNumber
      key={`${props.target.kind}:${props.target.id}:${props.methodType}:${props.masked}`}
      {...props}
    />
  );
}

function AccountNumber({ target, masked, methodType }: Props) {
  const [number, setNumber] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const generation = useRef(0);
  const pending = useRef(false);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );

  const toggle = async () => {
    if (pending.current) return;
    if (number !== null) {
      setNumber(null);
      return;
    }
    const request = ++generation.current;
    pending.current = true;
    setLoading(true);
    setError(false);
    try {
      const value = await revealPayoutAccount(target);
      if (generation.current === request) setNumber(value);
    } catch {
      if (generation.current === request) setError(true);
    } finally {
      if (generation.current === request) {
        pending.current = false;
        setLoading(false);
      }
    }
  };
  const label =
    number === null
      ? 'Show payout account number'
      : 'Hide payout account number';
  return (
    <span className="inline-flex flex-wrap items-center gap-2 normal-case">
      <span>
        {number === null
          ? masked
          : formatRevealedPayoutAccount(number, methodType)}
      </span>
      <button
        type="button"
        className="btn-secondary p-1"
        aria-label={label}
        title={label}
        aria-pressed={number !== null}
        aria-busy={loading}
        disabled={loading}
        onClick={() => void toggle()}
      >
        {number === null ? (
          <EcorideVisibilityIcon sx={{ color: 'currentColor', fontSize: 16 }} />
        ) : (
          <EcorideVisibilityOffIcon
            sx={{ color: 'currentColor', fontSize: 16 }}
          />
        )}
      </button>
      {error && (
        <span
          role="alert"
          className="text-xs text-red-600"
        >
          Unable to show the account number. Please try again.
        </span>
      )}
    </span>
  );
}

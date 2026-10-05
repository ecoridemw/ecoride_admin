type ContactValue = string | null | undefined;

function normalizeContact(
  value: ContactValue,
  fallback: string,
) {
  if (!value) return fallback;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : fallback;
}

export interface ContactCellProps {
  email?: ContactValue;
  phone?: ContactValue;
  className?: string;
  primaryClassName?: string;
  secondaryClassName?: string;
  fallbackText?: string;
  showEmail?: boolean;
  showPhone?: boolean;
}

export function ContactCell({
  email,
  phone,
  className,
  primaryClassName = 'truncate text-xs text-muted-foreground',
  secondaryClassName = 'mt-1 truncate text-xs text-muted-foreground',
  fallbackText = '-',
  showEmail = true,
  showPhone = true,
}: ContactCellProps) {
  const fallback = fallbackText;

  return (
    <div className={className}>
      {showEmail ? (
        <p className={primaryClassName}>
          {normalizeContact(email, fallback)}
        </p>
      ) : null}
      {showPhone ? (
        <p className={secondaryClassName}>
          {normalizeContact(phone, fallback)}
        </p>
      ) : null}
    </div>
  );
}

export function formatContactValue(
  value?: ContactValue,
  fallbackText = '-',
) {
  return normalizeContact(value, fallbackText);
}

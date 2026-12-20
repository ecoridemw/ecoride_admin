import type { KeyboardEvent, SyntheticEvent } from 'react';
import { contactPhone, emailLink } from '../utils/contact-links';
import {
  ContactCell,
  formatContactValue,
  type ContactCellProps,
} from './contact-cell';
import { LINK_STYLE_1 } from './shared-classes-2';

function stop(event: SyntheticEvent) {
  event.stopPropagation();
}

export function stopContactActivation(
  event: Pick<KeyboardEvent, 'key' | 'stopPropagation'>,
) {
  if (event.key === 'Enter' || event.key === ' ') {
    event.stopPropagation();
  }
}

const action = {
  className: `relative z-10 whitespace-normal [overflow-wrap:anywhere] ${LINK_STYLE_1}`,
  onClick: stop,
  onKeyDown: stopContactActivation,
  onPointerDown: stop,
};

export function ContactEmail({
  email,
  fallbackText,
  short = false,
}: Pick<ContactCellProps, 'email' | 'fallbackText'> & { short?: boolean }) {
  const href = emailLink(email);
  return href ? (
    <a
      {...action}
      href={href}
      aria-label={short ? `Email ${email}` : undefined}
    >
      {short ? 'Email' : email?.trim()}
    </a>
  ) : (
    <>{formatContactValue(email, fallbackText)}</>
  );
}

export function ContactPhone({
  phone,
  fallbackText,
  short = false,
}: Pick<ContactCellProps, 'phone' | 'fallbackText'> & { short?: boolean }) {
  const digits = contactPhone(phone);
  if (!digits) return <>{formatContactValue(phone, fallbackText)}</>;
  return (
    <span className="inline-flex max-w-full flex-wrap gap-x-3 gap-y-1">
      <a
        {...action}
        href={`https://wa.me/${digits}`}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`WhatsApp ${phone}`}
      >
        WhatsApp
      </a>
      <a
        {...action}
        href={`tel:+${digits}`}
        aria-label={short ? `Call ${phone}` : undefined}
      >
        {short ? 'Call' : `Call ${phone?.trim()}`}
      </a>
    </span>
  );
}

export function ActiveContactDetails({
  inline = false,
  className,
  ...props
}: ContactCellProps & { inline?: boolean }) {
  const {
    email,
    phone,
    showEmail = true,
    showPhone = true,
    fallbackText,
  } = props;
  if (inline) {
    return (
      <span className={`flex flex-wrap items-center gap-3 ${className ?? ''}`}>
        {showEmail && (
          <ContactEmail
            email={email}
            fallbackText={fallbackText}
          />
        )}
        {showPhone && (
          <ContactPhone
            phone={phone}
            fallbackText={fallbackText}
          />
        )}
      </span>
    );
  }

  const canEmail = showEmail && emailLink(email);
  const canCall = showPhone && contactPhone(phone);
  return (
    <div className={className}>
      <ContactCell {...props} />
      {(canEmail || canCall) && (
        <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1 text-xs">
          {canEmail && (
            <ContactEmail
              email={email}
              short
            />
          )}
          {canCall && (
            <ContactPhone
              phone={phone}
              short
            />
          )}
        </div>
      )}
    </div>
  );
}

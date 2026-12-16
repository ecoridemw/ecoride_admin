import type {
  RiderAccountAudit,
  RiderAccountAuditChannel,
  RiderDetails,
} from '../types';

const catTimestamp = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Blantyre',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function formatAuditDate(value: string | null | undefined): string {
  if (value === null) return 'No record';
  if (!value) return 'Unavailable';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unavailable';
  return catTimestamp.format(date).replace(/\//g, '-');
}

type Verification = 'Verified' | 'Unverified' | 'No contact' | 'Unavailable';

function getVerification(
  channel?: Partial<RiderAccountAuditChannel> | null,
): Verification {
  if (channel?.hasContact === false) return 'No contact';
  if (channel?.hasContact !== true) return 'Unavailable';
  if (channel.verifiedAt === null) return 'Unverified';
  return formatAuditDate(channel.verifiedAt) === 'Unavailable'
    ? 'Unavailable'
    : 'Verified';
}

function maskPhone(value: string): string {
  const digits = value.replace(/\D/g, '');
  if (digits.length < 4) return '•••';
  const prefix = value.startsWith('+265') && digits.length > 6 ? '+265 ' : '';
  return `${prefix}••• ••• ${digits.slice(-3)}`;
}

export function getAuditChannels(
  rider: Pick<RiderDetails, 'email' | 'phone'>,
  audit?: {
    email?: Partial<RiderAccountAuditChannel> | null;
    phone?: Partial<RiderAccountAuditChannel> | null;
  } | null,
) {
  return (['email', 'phone'] as const).map((key) => {
    const channel = audit?.[key];
    const value = channel?.hasContact === true ? rider[key]?.trim() : null;
    const contact = value && (key === 'phone' ? maskPhone(value) : value);
    return {
      name: key === 'email' ? 'Email' : 'Phone',
      contact,
      verification: getVerification(channel),
      verifiedAt: formatAuditDate(
        channel?.hasContact === false ? null : channel?.verifiedAt,
      ),
      mfaEnabled: channel?.mfaEnabled,
      mfaConfirmedAt: formatAuditDate(
        channel?.hasContact === true
          ? channel.mfaConfirmedAt
          : channel?.hasContact === false
            ? null
            : undefined,
      ),
    };
  });
}

export function getMfaSummary(
  audit?: Partial<Pick<RiderAccountAudit, 'email' | 'phone'>> | null,
): { label: string; tone: 'success' | 'neutral' } {
  const email = audit?.email?.mfaEnabled;
  const phone = audit?.phone?.mfaEnabled;
  if (email === true && phone === true)
    return { label: 'Email and phone enabled', tone: 'success' };
  if (email === true)
    return {
      label:
        phone === false ? 'Email enabled' : 'Email enabled · Phone unavailable',
      tone: 'success',
    };
  if (phone === true)
    return {
      label:
        email === false ? 'Phone enabled' : 'Phone enabled · Email unavailable',
      tone: 'success',
    };
  return {
    label: email === false && phone === false ? 'Disabled' : 'Unavailable',
    tone: 'neutral',
  };
}

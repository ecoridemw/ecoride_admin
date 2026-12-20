import type { RiderDetails } from '../types';
import { getAuditChannels, getMfaSummary } from '../utils/rider-account-audit';
import { StatusPill } from './status-pill';

const verificationTones = {
  Verified: 'success',
  Unverified: 'warning',
  'No contact': 'neutral',
  Unavailable: 'neutral',
} as const;

export function ContactVerificationPill({
  verification,
}: {
  verification: keyof typeof verificationTones;
}) {
  return (
    <StatusPill tone={verificationTones[verification]}>
      {verification}
    </StatusPill>
  );
}

export function RiderAccountAuditSummary({
  rider,
  onOpen,
  onOpenWallet,
}: {
  rider: RiderDetails;
  onOpen: () => void;
  onOpenWallet: () => void;
}) {
  const mfa = getMfaSummary(rider.accountAudit);
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {getAuditChannels(rider, rider.accountAudit).map((channel) => (
          <div
            key={channel.name}
            className="flex items-center gap-2"
          >
            <span className="text-xs text-muted-foreground">
              {channel.name}
            </span>
            <ContactVerificationPill verification={channel.verification} />
          </div>
        ))}
        <div className="flex items-center gap-2">
          <span className="text-xs text-muted-foreground">MFA</span>
          <StatusPill tone={mfa.tone}>{mfa.label}</StatusPill>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          className="btn-secondary admin-touch-target"
          onClick={onOpenWallet}
          aria-haspopup="dialog"
        >
          View wallet
        </button>
        <button
          type="button"
          className="btn-secondary admin-touch-target"
          onClick={onOpen}
          aria-haspopup="dialog"
        >
          User account audit
        </button>
      </div>
    </div>
  );
}

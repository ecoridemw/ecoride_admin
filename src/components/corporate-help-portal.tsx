import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import HelpOutlineOutlinedIcon from '@mui/icons-material/HelpOutlineOutlined';
import ShieldOutlinedIcon from '@mui/icons-material/ShieldOutlined';
import AccountBalanceWalletOutlinedIcon from '@mui/icons-material/AccountBalanceWalletOutlined';
import RuleOutlinedIcon from '@mui/icons-material/RuleOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import LocalTaxiOutlinedIcon from '@mui/icons-material/LocalTaxiOutlined';
import GroupOutlinedIcon from '@mui/icons-material/GroupOutlined';
import PersonPinOutlinedIcon from '@mui/icons-material/PersonPinOutlined';
import WarningAmberOutlinedIcon from '@mui/icons-material/WarningAmberOutlined';

export type CorporateHelpTopic =
  | 'travel_policy'
  | 'cost_centres'
  | 'budget_controls'
  | 'approvals'
  | 'duty_of_care'
  | 'shift_manifests'
  | 'guest_trips'
  | 'anomalies';

export interface HelpTopicDetails {
  id: CorporateHelpTopic;
  title: string;
  subtitle: string;
  icon: typeof HelpOutlineOutlinedIcon;
  overview: string;
  keyPoints: Array<{ label: string; description: string }>;
  bestPractices: string[];
}

export const CORPORATE_HELP_TOPICS: Record<CorporateHelpTopic, HelpTopicDetails> = {
  travel_policy: {
    id: 'travel_policy',
    title: 'Corporate Travel Policy',
    subtitle: 'Enforce fare caps, surge multipliers, timing windows, and geographic boundaries across company rides.',
    icon: RuleOutlinedIcon,
    overview:
      'The Corporate Travel Policy governs when, where, and under what conditions company employees can request business rides. These rules are automatically checked by the API during fare estimation and ride request dispatch.',
    keyPoints: [
      {
        label: 'Maximum Fare & Surge Caps',
        description:
          'Sets an absolute cap on ride fare and surge pricing multiplier. Requests exceeding these thresholds trigger manager approval or are blocked based on company governance.',
      },
      {
        label: 'Time & Day Restrictions',
        description:
          'Restricts pickup times (e.g., 06:00 to 22:00) and permitted weekdays. Rides requested outside allowed hours can require explicit justification or cost centre manager pre-approval.',
      },
      {
        label: 'Geographic Zone Controls',
        description:
          'Limits pickups and destinations to approved business zones, transit hubs, or client sites (such as Blantyre or Lilongwe commercial districts).',
      },
      {
        label: 'Policy Flags (Airport, Intercity, After-hours, Weekends)',
        description:
          'Enables granular permissions for specialized travel like airport transfers, cross-city intercity trips, after-hours shifts, and weekend travel.',
      },
    ],
    bestPractices: [
      'Enable "Require Ride Purpose" to maintain compliance logs for tax auditing and finance reconciliation.',
      'Configure an "Approval Threshold" slightly below your absolute maximum fare to capture high-cost exceptions before booking.',
      'Keep geographic zones aligned with standard rider app locality labels for automated matching.',
    ],
  },

  cost_centres: {
    id: 'cost_centres',
    title: 'Cost Centres & Project Allocations',
    subtitle: 'Assign travel expenditure to operational departments, GL accounts, and client project codes.',
    icon: ReceiptLongOutlinedIcon,
    overview:
      'Cost Centres and Project Codes provide financial tracking by mapping every corporate ride to a specific organizational unit or project account code. This ensures accurate expense distribution for accounting, ERP integration, and monthly billing statements.',
    keyPoints: [
      {
        label: 'Department & Project Codes',
        description:
          'Associates employee rides with specific department heads, project billing codes, or client account numbers for accurate ledger posting.',
      },
      {
        label: 'Monthly Cost Centre Budgets',
        description:
          'Defines optional monthly spending ceilings per cost centre. The system tracks aggregate expenditure against allocated allowances in real time.',
      },
      {
        label: 'Mandatory Coding Rules',
        description:
          'When enabled in travel policy, riders must select an active cost centre or enter a valid project code before completing a corporate ride booking.',
      },
    ],
    bestPractices: [
      'Use standard accounting code formats (e.g., CC-1020 or PRJ-884) to simplify automated monthly ERP CSV exports.',
      'Select departments from preloaded company roster scope to maintain clean data taxonomy.',
      'Review monthly cost centre summaries before closing end-of-month accounting statements.',
    ],
  },

  budget_controls: {
    id: 'budget_controls',
    title: 'Budget Controls & Limits',
    subtitle: 'Configure scoped budget ceilings with automated warning alerts or strict hard stops.',
    icon: AccountBalanceWalletOutlinedIcon,
    overview:
      'Budget Controls allow administrators to establish monetary spending caps across flexible organizational scopes—Company, Department, Individual Employee, or Specific Project. Limits prevent unexpected expense overruns through real-time balance tracking.',
    keyPoints: [
      {
        label: 'Control Modes (Warn vs. Hard Stop)',
        description:
          'Warning Mode allows rides to proceed while notifying finance admins when threshold benchmarks (50%, 75%, 90%) are reached. Hard Stop Mode immediately blocks new corporate bookings once 100% of the limit is consumed.',
      },
      {
        label: 'Hierarchical Scoping',
        description:
          'Set global budgets at the company level, or drill down to individual departments, project codes, or high-volume business travelers.',
      },
      {
        label: 'Periodic Reset Windows',
        description:
          'Budgets operate over defined start and end dates (typically calendar month or quarter), automatically forecasting expenditure velocity based on daily utilization rates.',
      },
    ],
    bestPractices: [
      'Use Warning Mode for core operational departments to avoid unexpected employee stranded situations while monitoring spend.',
      'Apply Hard Stop Mode to fixed-contract guest vouchers or temporary contractor scopes.',
      'Set automated alert thresholds at 75% and 90% to allow timely budget adjustments before period end.',
    ],
  },

  approvals: {
    id: 'approvals',
    title: 'Approval Workflows & Policy Decisions',
    subtitle: 'Review, approve, or reject ride fare exceptions, surge overrides, and out-of-policy requests.',
    icon: ShieldOutlinedIcon,
    overview:
      'The Approvals workflow captures ride requests that violate travel policy conditions or exceed manager fare thresholds. Designated corporate administrators can review complete ride route estimates, estimated fares, and employee justifications before granting exceptions.',
    keyPoints: [
      {
        label: 'Threshold Triggers',
        description:
          'Rides with estimated fares above the company Approval Threshold automatically pause in "pending_approval" status until acted upon.',
      },
      {
        label: 'Time-to-Live Expiry',
        description:
          'Approval requests contain expiry timestamps. Unactioned requests expire safely to prevent stale ride dispatches.',
      },
      {
        label: 'Audited Decision Logs',
        description:
          'Every approval or rejection records the admin ID, timestamp, and optional decision notes for corporate compliance verification.',
      },
    ],
    bestPractices: [
      'Establish a clear response SLA for pending approvals so urgent business travel is not delayed.',
      'Review recurring approval requests to determine if travel policy fare caps need adjusting for current market rates.',
    ],
  },

  duty_of_care: {
    id: 'duty_of_care',
    title: 'Duty of Care & Traveler Safety',
    subtitle: 'Monitor active employee rides in real time and trigger safety escalations when trips run overdue.',
    icon: LocalTaxiOutlinedIcon,
    overview:
      'Duty of Care provides real-time visibility into active employee trips, ensuring staff safety during business hours and late-night travel. The platform automatically monitors ride progress against estimated arrival times.',
    keyPoints: [
      {
        label: 'Live Trip Oversight',
        description:
          'Authorized dispatchers can view real-time vehicle GPS coordinates, driver details, and current trip status for ongoing corporate rides.',
      },
      {
        label: 'Automated Overdue Detection',
        description:
          'Rides running more than 15 minutes past their estimated duration are flagged as overdue for immediate dispatcher attention.',
      },
      {
        label: 'Incident Escalation Workflow',
        description:
          'Dispatchers can open safety incidents directly from an active ride to log welfare checks, contact emergency assistance, or escalate to company HR.',
      },
    ],
    bestPractices: [
      'Ensure dispatcher credentials are strictly restricted to authorized corporate security or HR personnel.',
      'Regularly review unresolved safety incidents to ensure follow-up actions and audit notes are documented.',
    ],
  },

  shift_manifests: {
    id: 'shift_manifests',
    title: 'Shift Manifests & Group Commutes',
    subtitle: 'Coordinate scheduled multi-stop shuttle transport for staff shift rotations.',
    icon: GroupOutlinedIcon,
    overview:
      'Shift Manifests automate repetitive group commute transportation for factory, hotel, hospital, or corporate night shifts. Administrators define route stops, employee pickup windows, and driver assignments.',
    keyPoints: [
      {
        label: 'Scheduled Route Stops',
        description:
          'Defines sequential pickup locations and employee assignments along a shared route window.',
      },
      {
        label: 'Driver Progress Tracking',
        description:
          'Drivers update manifest progress stop-by-stop (boarded, no-show, pending) giving full visibility into shift pickup completion.',
      },
      {
        label: 'Recurrence Rules',
        description:
          'Manifests can repeat daily, weekly, or on custom shift schedules to minimize manual dispatching overhead.',
      },
    ],
    bestPractices: [
      'Set realistic pickup windows (15–30 mins) to account for urban traffic conditions.',
      'Ensure all manifest employees maintain accurate phone numbers in the corporate roster to receive shift dispatch notifications.',
    ],
  },

  guest_trips: {
    id: 'guest_trips',
    title: 'Visitor & Guest Vouchers',
    subtitle: 'Dispatch single-use travel SMS links for visiting clients, interview candidates, or contractors.',
    icon: PersonPinOutlinedIcon,
    overview:
      'Guest Vouchers enable companies to provide transportation for non-employee visitors without creating permanent user accounts. Guests receive a secure, time-limited SMS link to request their ride.',
    keyPoints: [
      {
        label: 'SMS Web Booking Link',
        description:
          'Sends an interactive web link directly to the guest’s mobile phone number, valid only until the specified expiration date.',
      },
      {
        label: 'Dedicated Spend Cap',
        description:
          'Restricts guest ride cost to a maximum MWK allowance. Any fare balance beyond the cap is flagged or blocked according to company settings.',
      },
      {
        label: 'Host Accountability',
        description:
          'Every guest voucher records the internal host contact for administrative reference and monthly expense cross-charging.',
      },
    ],
    bestPractices: [
      'Set short expiry windows (1 to 2 days) for interview candidates or guest speakers to prevent unused link misuse.',
      'Include clear pickup instructions (e.g., "Meet driver at Airport Gate 2") to ensure smooth guest pickups.',
    ],
  },

  anomalies: {
    id: 'anomalies',
    title: 'Anomaly Detection & Anti-Fraud',
    subtitle: 'Identify unusual travel patterns, surge spikes, duplicate vouchers, and suspicious route deviations.',
    icon: WarningAmberOutlinedIcon,
    overview:
      'Anomaly Detection employs heuristic monitoring to highlight unusual corporate travel events that warrant internal audit. The system flags potential policy abuse, unexpected pickup locations, and excessive fare anomalies.',
    keyPoints: [
      {
        label: 'Unusual Route Detection',
        description:
          'Flags rides with origins or destinations far outside registered employee office locations or business hours.',
      },
      {
        label: 'Surge & Fare Abuse',
        description:
          'Identifies trips taken during peak surge multipliers that significantly exceed baseline historical averages.',
      },
      {
        label: 'Resolution Audit Trail',
        description:
          'Allows compliance officers to mark anomalies as "investigating", "resolved", or "confirmed fraud" with audit notes.',
      },
    ],
    bestPractices: [
      'Audit open anomalies weekly prior to approving monthly corporate invoicing.',
      'Reach out to employee department heads when recurring off-hours route anomalies are flagged.',
    ],
  },
};

export function CorporateHelpButton({
  onClick,
  label = 'Help & Guidance',
  className = '',
}: {
  onClick: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-muted hover:text-foreground focus:outline-none focus:ring-2 focus:ring-primary/20 ${className}`}
      title="Open detailed feature explanation"
    >
      <HelpOutlineOutlinedIcon sx={{ fontSize: 15 }} className="text-primary" />
      <span>{label}</span>
    </button>
  );
}

export function CorporateHelpPortal({
  topic,
  isOpen,
  onClose,
}: {
  topic: CorporateHelpTopic | null;
  isOpen: boolean;
  onClose: () => void;
}) {
  useEffect(() => {
    if (!isOpen) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !topic || typeof document === 'undefined') return null;

  const topicData = CORPORATE_HELP_TOPICS[topic] || CORPORATE_HELP_TOPICS.travel_policy;
  const TopicIcon = topicData.icon;

  return createPortal(
    <div
      className="fixed inset-0 z-[1500] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm transition-opacity"
      role="dialog"
      aria-modal="true"
      aria-label={topicData.title}
    >
      {/* Backdrop click handler */}
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        onClick={onClose}
        aria-label="Close help modal"
      />

      <div className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <TopicIcon sx={{ fontSize: 22 }} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">{topicData.title}</h2>
              <p className="text-xs text-muted-foreground">{topicData.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="admin-icon-button rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
            aria-label="Close dialog"
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        {/* Content body */}
        <div className="space-y-6 overflow-y-auto p-6 text-sm text-foreground">
          {/* Overview */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-foreground">
            <p className="font-medium text-primary">Feature Purpose</p>
            <p className="mt-1 text-muted-foreground">{topicData.overview}</p>
          </div>

          {/* Key Points */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Core Capabilities &amp; Governance Rules
            </h3>
            <div className="grid gap-3 sm:grid-cols-2">
              {topicData.keyPoints.map((point) => (
                <div
                  key={point.label}
                  className="rounded-xl border border-border bg-background p-3.5 shadow-2xs"
                >
                  <p className="text-xs font-semibold text-foreground">{point.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground leading-snug">
                    {point.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* Best Practices */}
          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Recommended Administrative Practices
            </h3>
            <ul className="space-y-2">
              {topicData.bestPractices.map((practice, index) => (
                <li key={index} className="flex items-start gap-2.5 text-xs text-muted-foreground">
                  <span className="flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-muted font-mono text-[10px] font-bold text-foreground">
                    {index + 1}
                  </span>
                  <span className="pt-0.5">{practice}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border bg-muted/30 px-6 py-3.5">
          <span className="text-xs text-muted-foreground">
            Ecoride Corporate Governance &amp; Administration System
          </span>
          <button type="button" className="btn-primary py-1.5 text-xs" onClick={onClose}>
            Got it, thanks
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

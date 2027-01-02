import { useState, type ReactNode } from 'react';
import {
  BorderedPageSection,
  InlineNotice,
  StatusPill,
} from '../../../components';
import {
  ContactEmail,
  ContactPhone,
} from '../../../components/active-contact-details';
import {
  StandardHeadCell,
  StandardTable,
  StandardTableHead,
  TableSurface,
} from '../../../components/data-page-primitives';
import { DetailItem } from '../../../components/detail-item';
import { ResponsiveDataSurface } from '../../../components/responsive-data-surface';
import type { Driver } from '../../../types';
import { formatDate } from '../../../utils/formatters';
import {
  accessState,
  emailState,
  phoneState,
  registrationNote,
  type ApprovalCondition,
  type DriverProblem,
  type DriverTab,
  type RideBlock,
} from './driver-detail-model';
import { Pill, SectionTitle, TABLE_CELL } from './driver-detail-ui';

/** Above this number we show the first problems and a button for the rest. */
const PROBLEMS_SHOWN = 4;

const CORRECTION_LABELS: Record<string, string> = {
  licence: "Driver's licence",
  profile: 'Driver profile',
  vehicle: 'Vehicle information',
  support: 'Support-assisted correction',
};

/** The state first, then the fact behind it. */
function StateCell({
  label,
  pills,
  children,
}: {
  label: string;
  pills: ReactNode;
  children?: ReactNode;
}) {
  return (
    <DetailItem
      label={label}
      value={
        <div className="space-y-1">
          <div className="flex flex-wrap gap-1">{pills}</div>
          {children ? (
            <div className="[overflow-wrap:anywhere] max-sm:[&_a]:inline-flex max-sm:[&_a]:min-h-11 max-sm:[&_a]:items-center">
              {children}
            </div>
          ) : null}
        </div>
      }
    />
  );
}

export function DriverStateRow({
  driver,
  block,
}: {
  driver: Driver;
  block: RideBlock | null;
}) {
  const access = accessState(driver, Date.now(), block);
  return (
    <section aria-label="Driver state">
      <BorderedPageSection
        dividers="both"
        padding="y"
        className="grid grid-cols-1 gap-4 min-[360px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-6"
      >
        <StateCell
          label="Registration"
          pills={<StatusPill status={driver.approvalStatus} />}
        >
          {registrationNote(driver)}
        </StateCell>
        <StateCell
          label="Phone"
          pills={<Pill pill={phoneState(driver)} />}
        >
          {driver.phone ? <ContactPhone phone={driver.phone} /> : null}
        </StateCell>
        <StateCell
          label="Email"
          pills={<Pill pill={emailState(driver)} />}
        >
          {driver.email ? <ContactEmail email={driver.email} /> : null}
        </StateCell>
        <StateCell
          label="Online state"
          pills={<StatusPill status={driver.status} />}
        >
          {driver.lastSeenAt
            ? `Last seen ${formatDate(driver.lastSeenAt)}`
            : null}
        </StateCell>
        <StateCell
          label="Access"
          pills={access.pills.map((pill) => (
            <Pill
              key={pill.label}
              pill={pill}
            />
          ))}
        >
          {access.note}
        </StateCell>
        <StateCell
          label="Payout account"
          pills={
            <Pill
              pill={
                driver.defaultPayoutMethodMasked
                  ? { label: 'Saved', tone: 'success' }
                  : { label: 'None', tone: 'warning' }
              }
            />
          }
        />
      </BorderedPageSection>
    </section>
  );
}

export function OpenProblems({
  problems,
  activeTab,
  checking,
  onOpenTab,
}: {
  problems: DriverProblem[];
  activeTab: DriverTab;
  /** A check is still running: we do not say yet that nothing is open. */
  checking: boolean;
  onOpenTab: (tab: DriverTab) => void;
}) {
  const [showAll, setShowAll] = useState(false);
  if (!problems.length)
    return checking ? (
      <p
        role="status"
        className="text-xs text-muted-foreground"
      >
        Checking for open problems…
      </p>
    ) : (
      <InlineNotice
        tone="success"
        icon
      >
        No open problems.
      </InlineNotice>
    );
  const shown =
    showAll || problems.length <= PROBLEMS_SHOWN + 1
      ? problems
      : problems.slice(0, PROBLEMS_SHOWN);
  return (
    <>
      <SectionTitle>
        Open problems{' '}
        <span className="text-muted-foreground">({problems.length})</span>
      </SectionTitle>
      <ul className="divide-y divide-border">
        {shown.map((problem) => (
          <li
            key={problem.key}
            className="py-2 first:pt-0 last:pb-0"
          >
            <InlineNotice
              tone={problem.tone}
              role="status"
              icon
              className="max-sm:[&>div:first-child]:basis-full"
              title={problem.title}
              action={
                problem.tab && problem.actionLabel && problem.tab !== activeTab
                  ? {
                      label: problem.actionLabel,
                      onClick: () => onOpenTab(problem.tab!),
                    }
                  : undefined
              }
            >
              {problem.body ? (
                <span className="block max-w-3xl text-muted-foreground">
                  {problem.body}
                </span>
              ) : null}
            </InlineNotice>
          </li>
        ))}
      </ul>
      {shown.length < problems.length ? (
        <button
          type="button"
          className="btn-secondary mt-3"
          onClick={() => setShowAll(true)}
        >
          Show all {problems.length} problems
        </button>
      ) : null}
    </>
  );
}

const conditionPill = (condition: ApprovalCondition) => (
  <Pill
    pill={{
      label: condition.state,
      tone:
        condition.met === null
          ? 'neutral'
          : condition.met
            ? 'success'
            : 'danger',
    }}
  />
);

export function ApprovalConditions({
  conditions,
}: {
  conditions: ApprovalCondition[];
}) {
  const met = conditions.filter((condition) => condition.met).length;
  return (
    <>
      <SectionTitle
        right={
          <StatusPill tone={met === conditions.length ? 'success' : 'warning'}>
            {met} of {conditions.length} met
          </StatusPill>
        }
      >
        Conditions for approval
      </SectionTitle>
      <ResponsiveDataSurface
        mobile={conditions.map((condition) => (
          <div
            key={condition.key}
            className="admin-mobile-data-card"
          >
            <div className="flex items-start justify-between gap-2">
              <p className="admin-text-body font-medium">{condition.name}</p>
              {conditionPill(condition)}
            </div>
            <p className="admin-mobile-stat-label mt-1">{condition.detail}</p>
          </div>
        ))}
        desktop={
          <TableSurface>
            <StandardTable
              className="w-full table-fixed text-xs"
              sortMode="none"
              resizable={false}
            >
              <StandardTableHead>
                <tr>
                  <StandardHeadCell
                    sortable={false}
                    className="w-[30%] text-left"
                  >
                    Condition
                  </StandardHeadCell>
                  <StandardHeadCell
                    sortable={false}
                    className="w-[28%] text-left"
                  >
                    State
                  </StandardHeadCell>
                  <StandardHeadCell
                    sortable={false}
                    className="text-left"
                  >
                    Details
                  </StandardHeadCell>
                </tr>
              </StandardTableHead>
              <tbody className="divide-y divide-border">
                {conditions.map((condition) => (
                  <tr key={condition.key}>
                    <td className={`${TABLE_CELL} font-medium`}>
                      {condition.name}
                    </td>
                    <td className={`${TABLE_CELL} [&>*]:whitespace-nowrap`}>
                      {conditionPill(condition)}
                    </td>
                    <td className={TABLE_CELL}>{condition.detail}</td>
                  </tr>
                ))}
              </tbody>
            </StandardTable>
          </TableSurface>
        }
      />
    </>
  );
}

export function RegistrationRejection({ driver }: { driver: Driver }) {
  const rejectedAt = driver.registrationRejectedAt ?? driver.rejectedAt;
  return (
    <>
      <InlineNotice
        tone="error"
        role="status"
        icon
        title={
          rejectedAt
            ? `Registration rejected on ${formatDate(rejectedAt)}`
            : 'Registration rejected'
        }
      >
        <span className="block max-w-3xl text-foreground [overflow-wrap:anywhere]">
          {driver.rejectionReason || 'No reason saved.'}
        </span>
      </InlineNotice>
      <div className="mt-4">
        <DetailItem
          label="Correction required"
          value={
            CORRECTION_LABELS[driver.rejectionCorrectionCode ?? ''] ??
            'Not recorded'
          }
        />
      </div>
    </>
  );
}

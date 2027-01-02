import { formatDate, formatMoney } from '../utils/formatters';
import type { MoneyRecord } from '../utils/money-request';
import { InlineNotice } from './inline-notice';

/** The withdrawal of this case without a final answer. */
export function OpenWithdrawal({
  request,
  isRecorded,
  isLoaded,
  canRepeat,
  hasOtherPhone,
}: {
  request: MoneyRecord;
  /** Our server has a withdrawal for this case. */
  isRecorded: boolean;
  /** We know what our server has for this case since the last try. */
  isLoaded: boolean;
  canRepeat: boolean;
  /** The rider's phone number is not the one of this withdrawal any more. */
  hasOtherPhone: boolean;
}) {
  const withdrawal = `the withdrawal of ${formatMoney(request.amount)} to ${request.instruction.provider} from ${formatDate(new Date(request.startedAt).toISOString())}`;
  return (
    <InlineNotice
      tone="warning"
      className="mt-3"
      title={
        isRecorded
          ? `The provider has not confirmed ${withdrawal} yet.`
          : `We don't know whether ${withdrawal} worked.`
      }
    >
      {isRecorded
        ? 'Do not send another one. We check the result again while this case is open.'
        : !isLoaded
          ? 'We are checking the withdrawals of this case. We can go on after that.'
          : canRepeat
            ? 'The case does not show it yet. We can only send exactly the same one again: our server does not make a second one of it.'
            : hasOtherPhone
              ? 'The phone number of the rider has changed since then, so we cannot send the same one again. Check the wallet first.'
              : // A refund holds it back, and that has its own notice.
                'The case does not show it yet.'}
    </InlineNotice>
  );
}

/** A refund without a clear answer, after the case was loaded again and shows no refund. */
export function OpenRefund({
  request,
  destination,
  isCaseLoaded,
}: {
  request: MoneyRecord;
  destination: string;
  isCaseLoaded: boolean;
}) {
  if (request.answerId)
    return (
      <InlineNotice
        tone="info"
        className="mt-3"
        title={`Our server has recorded the refund to ${destination}.`}
      >
        {isCaseLoaded
          ? 'The case does not show it yet. Until then we offer no withdrawal.'
          : 'We are loading the case. Until it shows the refund, we offer no withdrawal.'}
      </InlineNotice>
    );
  return (
    <InlineNotice
      tone="warning"
      className="mt-3"
      title={`We don't know whether the refund to ${destination} from ${formatDate(new Date(request.startedAt).toISOString())} worked.`}
    >
      {isCaseLoaded
        ? 'The case does not show it yet. The same refund again continues this one: our server does not make a second one.'
        : 'We are loading the case. We can refund again after that.'}
    </InlineNotice>
  );
}

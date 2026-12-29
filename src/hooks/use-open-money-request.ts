import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  closeMoneyRequest,
  isRefused,
  openMoneyRequestText,
  subscribeMoneyRequests,
  type OpenMoneyRequest,
} from '../utils/money-request';

/** The money action of this scope that has no clear answer yet, also from another tab or before a reload. */
export function useOpenMoneyRequest(scope: string): OpenMoneyRequest | null {
  const text = useSyncExternalStore(
    subscribeMoneyRequests,
    useCallback(() => openMoneyRequestText(scope), [scope]),
  );
  return useMemo(() => JSON.parse(text) as OpenMoneyRequest | null, [text]);
}

/**
 * Runs when a request that we show as open got its answer somewhere else: in another tab, or in a press from before
 * this view was opened. A request with only refusals is closed by the view itself.
 */
export function useAnsweredElsewhere(
  request: OpenMoneyRequest | null,
  isSending: boolean,
  onAnswered: (request: OpenMoneyRequest) => void,
) {
  const shown = useRef<OpenMoneyRequest | null>(null);
  const report = useRef(onAnswered);
  useEffect(() => {
    report.current = onAnswered;
  });
  useEffect(() => {
    const before = shown.current;
    shown.current = isSending ? null : request;
    if (
      !isSending &&
      before &&
      !isRefused(before) &&
      before.key !== request?.key
    )
      report.current(before);
  }, [request, isSending]);
}

/**
 * Closes an open refund when the case, loaded after the last try, answers for it: the case shows the refund that our
 * server named, or a new refund when the answer was lost, or nothing after every try was refused. Before that the key
 * stays, so an old view of the case cannot offer another payment.
 */
export function useRefundSettlement({
  scope,
  request,
  refundId,
  loadedAt,
  isSending,
  onRecorded,
}: {
  scope: string;
  request: OpenMoneyRequest | null;
  /** The refund that the case shows now. */
  refundId?: string | null;
  loadedAt: number;
  isSending: boolean;
  onRecorded: () => void;
}) {
  const report = useRef(onRecorded);
  useEffect(() => {
    report.current = onRecorded;
  });
  useEffect(() => {
    if (isSending || !request || loadedAt <= request.triedAt) return;
    const isRecorded = request.answerId
      ? refundId === request.answerId
      : Boolean(refundId) && refundId !== request.before;
    if (!isRecorded && !isRefused(request)) return;
    closeMoneyRequest(scope, request);
    if (isRecorded) report.current();
  }, [isSending, loadedAt, refundId, request, scope]);
}

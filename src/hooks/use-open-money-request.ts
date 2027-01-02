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
  moneyRecordText,
  showsRefundOf,
  subscribeMoneyRequests,
  type MoneyRecord,
} from '../utils/money-request';

/** The last payment of this scope, open or ended, also from another tab or before a reload. */
export function useMoneyRecord(scope: string): MoneyRecord | null {
  const text = useSyncExternalStore(
    subscribeMoneyRequests,
    useCallback(() => moneyRecordText(scope), [scope]),
  );
  return useMemo(() => JSON.parse(text) as MoneyRecord | null, [text]);
}

/**
 * Ends an open refund when the case, loaded after the last press or answer, tells the result: it shows another refund
 * than before the first try, or nothing new after every try was refused. Before that the payment stays open, so an old
 * view of the case cannot offer another one.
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
  /** The open refund. */
  request: MoneyRecord | null;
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
    if (isSending || !request || loadedAt <= request.changedAt) return;
    const isRecorded = showsRefundOf(request, refundId);
    if (!isRecorded && !isRefused(request)) return;
    void closeMoneyRequest(
      scope,
      request,
      isRecorded ? 'done' : 'refused',
    ).then((isClosed) => {
      if (isClosed && isRecorded) report.current();
    });
  }, [isSending, loadedAt, refundId, request, scope]);
}

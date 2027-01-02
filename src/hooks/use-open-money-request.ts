import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  endOf,
  isNamedBy,
  moneyRecordText,
  settleMoneyRequest,
  subscribeMoneyRequests,
  type MoneyRecord,
} from '../utils/money-request';
import { refundProof, type CaseRefund } from '../utils/wallet-withdrawal';

/** The last payment of this scope, open or ended, also from another tab or before a reload. */
export function useMoneyRecord(scope: string): MoneyRecord | null {
  const text = useSyncExternalStore(
    subscribeMoneyRequests,
    useCallback(() => moneyRecordText(scope), [scope]),
  );
  return useMemo(() => JSON.parse(text) as MoneyRecord | null, [text]);
}

/** Ends an open refund with what the case shows now, and says so once for each status of it. */
export function useRefundSettlement({
  scope,
  request,
  item,
  isSending,
  onRecorded,
}: {
  scope: string;
  request: MoneyRecord | null;
  item?: CaseRefund;
  isSending: boolean;
  onRecorded: () => void;
}) {
  const report = useRef(onRecorded);
  useEffect(() => {
    report.current = onRecorded;
  });
  const proof = useMemo(() => (item ? refundProof(item) : undefined), [item]);
  const open = isSending || request?.end ? null : request;
  const named =
    open && isNamedBy(open, proof) ? `${open.key} ${item?.refundStatus}` : '';
  useEffect(() => {
    if (named) report.current();
  }, [named]);
  useEffect(() => {
    if (open && proof && endOf(open, proof))
      void settleMoneyRequest(scope, open, proof);
  }, [open, proof, scope]);
}

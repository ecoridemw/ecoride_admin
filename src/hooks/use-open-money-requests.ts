import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'react';
import {
  openMoneyRequestsText,
  subscribeMoneyRequests,
  type OpenMoneyRequest,
} from '../utils/money-request';

/** The money actions of this scope that have no clear answer yet, also from another tab or before a reload. */
export function useOpenMoneyRequests(scope: string): OpenMoneyRequest[] {
  const text = useSyncExternalStore(
    subscribeMoneyRequests,
    useCallback(() => openMoneyRequestsText(scope), [scope]),
  );
  return useMemo(() => JSON.parse(text) as OpenMoneyRequest[], [text]);
}

/**
 * Runs when a request that we show as open got its answer somewhere else: in another tab, or in a press from before
 * this view was opened. A conflict is closed by the view itself.
 */
export function useAnsweredElsewhere(
  requests: OpenMoneyRequest[],
  isSending: boolean,
  onAnswered: (request: OpenMoneyRequest) => void,
) {
  const shown = useRef<OpenMoneyRequest[]>([]);
  const report = useRef(onAnswered);
  useEffect(() => {
    report.current = onAnswered;
  });
  useEffect(() => {
    const before = shown.current;
    shown.current = isSending ? [] : requests;
    if (isSending) return;
    const answered = before.find(
      (request) =>
        !request.conflict && !requests.some(({ key }) => key === request.key),
    );
    if (answered) report.current(answered);
  }, [requests, isSending]);
}

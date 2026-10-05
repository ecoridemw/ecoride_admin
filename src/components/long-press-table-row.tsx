import {
  useRef,
  type ComponentPropsWithoutRef,
  type PointerEvent,
} from 'react';

const LONG_PRESS_DELAY_MS = 550;

export function LongPressTableRow({
  onLongPress,
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  onClickCapture,
  ...props
}: ComponentPropsWithoutRef<'tr'> & {
  onLongPress: () => void;
}) {
  const timerRef = useRef<number | null>(null);
  const originRef = useRef<{ x: number; y: number } | null>(
    null,
  );
  const didLongPressRef = useRef(false);

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handlePointerDown = (
    event: PointerEvent<HTMLTableRowElement>,
  ) => {
    onPointerDown?.(event);
    if (event.defaultPrevented || event.button !== 0)
      return;

    didLongPressRef.current = false;
    originRef.current = {
      x: event.clientX,
      y: event.clientY,
    };
    timerRef.current = window.setTimeout(() => {
      didLongPressRef.current = true;
      onLongPress();
    }, LONG_PRESS_DELAY_MS);
  };

  const handlePointerMove = (
    event: PointerEvent<HTMLTableRowElement>,
  ) => {
    onPointerMove?.(event);
    const origin = originRef.current;
    if (
      origin &&
      (Math.abs(event.clientX - origin.x) > 8 ||
        Math.abs(event.clientY - origin.y) > 8)
    ) {
      clearTimer();
    }
  };

  const finishPress = (
    event: PointerEvent<HTMLTableRowElement>,
  ) => {
    clearTimer();
    originRef.current = null;
    onPointerUp?.(event);
  };

  return (
    <tr
      {...props}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPress}
      onPointerCancel={(event) => {
        clearTimer();
        originRef.current = null;
        onPointerCancel?.(event);
      }}
      onPointerLeave={(event) => {
        clearTimer();
        originRef.current = null;
        onPointerLeave?.(event);
      }}
      onClickCapture={(event) => {
        if (didLongPressRef.current) {
          event.preventDefault();
          event.stopPropagation();
          didLongPressRef.current = false;
        }
        onClickCapture?.(event);
      }}
    />
  );
}

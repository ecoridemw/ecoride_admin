import { useEffect, useRef } from 'react';
import { useAdminDialog } from '../context/admin-dialog-context';

/**
 * An action shows its refusal next to its button. When the answer comes after we left that tab or that driver,
 * the button is gone, so this reports the refusal in a message with the driver's name.
 */
export function useLateRefusal(driverName: string) {
  const { notify } = useAdminDialog();
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  /** The function it returns takes the message away again. */
  return (what: string, reason: string): (() => void) =>
    isOpen.current
      ? () => undefined
      : notify(`${what} ${driverName}: ${reason}`);
}

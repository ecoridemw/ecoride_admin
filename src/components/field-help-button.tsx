import { useCallback, useEffect, useRef, useState } from 'react';
import { EcorideInfoIcon } from '@/icons-barrel';
import { ActionSnackbar } from './action-snackbar';

const helpOpenedEvent = 'ecoride:field-help-opened';

/** Optional guidance using the existing information snackbar without moving focus. */
export function FieldHelpButton({
  title,
  description,
  className = '',
}: {
  title: string;
  description: string;
  className?: string;
}) {
  const sequence = useRef(0);
  const [notice, setNotice] = useState<number | null>(null);
  const dismiss = useCallback(() => setNotice(null), []);
  useEffect(() => {
    if (notice === null) return;
    window.addEventListener(helpOpenedEvent, dismiss);
    return () => window.removeEventListener(helpOpenedEvent, dismiss);
  }, [notice, dismiss]);

  return (
    <>
      <button
        type="button"
        aria-label={`About ${title}`}
        className={`shrink-0 p-1 max-sm:p-[13px] max-sm:-mx-[9px] rounded-md text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors ${className}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
          window.dispatchEvent(new Event(helpOpenedEvent));
          setNotice(++sequence.current);
        }}
      >
        <EcorideInfoIcon
          aria-hidden="true"
          sx={{ fontSize: 18 }}
        />
      </button>
      {notice !== null && (
        <ActionSnackbar
          key={notice}
          tone="info"
          title={title}
          description={description}
          onDismiss={dismiss}
        />
      )}
    </>
  );
}

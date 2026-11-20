import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { createPortal } from 'react-dom';
import MoreVertOutlinedIcon from '@mui/icons-material/MoreVertOutlined';

/**
 * Class set of the actions column head (sticky to the right edge, 84 px).
 * New tables use `StandardActionsHead` / `StandardActionsCell` from
 * `data-page-primitives`, which are built on this constant and on
 * `sticky-actions-cell`; pass it to `StandardHeadCell` only in code that has
 * not moved to the pair yet.
 */
export const TABLE_STYLE_ROW_ACTIONS =
  'sticky-actions-head w-[84px] text-right';

/** Class set of an actions cell: sticky to the right edge, right-aligned. */
export const TABLE_STYLE_ROW_ACTIONS_CELL =
  'sticky-actions-cell px-4 py-2 text-right';

export type RowActionItem = {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
};

const MENU_WIDTH = 160;
const MENU_GAP = 8;
const VIEWPORT_MARGIN = 8;

export function RowActionsMenu({
  items,
  triggerClassName,
  triggerLabel,
  ariaLabel = 'More actions',
  open,
  onOpenChange,
}: {
  items: RowActionItem[];
  triggerClassName?: string;
  triggerLabel?: string;
  ariaLabel?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const menuId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [internalOpen, setInternalOpen] = useState(false);
  const [menuPosition, setMenuPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const setOpen = useCallback(
    (nextOpen: boolean) => {
      if (!isControlled) {
        setInternalOpen(nextOpen);
      }
      onOpenChange?.(nextOpen);
    },
    [isControlled, onOpenChange],
  );

  const updateMenuPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const rect = trigger.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      setMenuPosition(null);
      return;
    }

    const menuWidth = menuRef.current?.offsetWidth ?? MENU_WIDTH;
    const menuHeight = menuRef.current?.offsetHeight ?? 0;

    const maxLeft = Math.max(
      VIEWPORT_MARGIN,
      window.innerWidth - menuWidth - VIEWPORT_MARGIN,
    );
    const left = Math.min(
      Math.max(VIEWPORT_MARGIN, rect.right - menuWidth),
      maxLeft,
    );

    let top = rect.bottom + MENU_GAP;
    if (
      menuHeight > 0 &&
      top + menuHeight > window.innerHeight - VIEWPORT_MARGIN &&
      rect.top - MENU_GAP - menuHeight >= VIEWPORT_MARGIN
    ) {
      top = rect.top - MENU_GAP - menuHeight;
    } else if (menuHeight > 0) {
      top = Math.min(top, window.innerHeight - menuHeight - VIEWPORT_MARGIN);
    }
    top = Math.max(VIEWPORT_MARGIN, top);

    setMenuPosition({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) {
      setMenuPosition(null);
      return;
    }

    updateMenuPosition();
  }, [isOpen, updateMenuPosition]);

  useEffect(() => {
    if (!isOpen) return undefined;

    const handleDocumentMouseDown = (event: globalThis.MouseEvent) => {
      // Responsive surfaces can share open state. A hidden copy must not dismiss the visible menu.
      if (!triggerRef.current?.getClientRects().length) return;
      const target = event.target as Node | null;
      if (!target) return;

      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }

      setOpen(false);
    };

    const handleDocumentKeyDown = (event: KeyboardEvent) => {
      if (!triggerRef.current?.getClientRects().length) return;
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('mousedown', handleDocumentMouseDown);
    document.addEventListener('keydown', handleDocumentKeyDown);
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);

    return () => {
      document.removeEventListener('mousedown', handleDocumentMouseDown);
      document.removeEventListener('keydown', handleDocumentKeyDown);
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [isOpen, setOpen, updateMenuPosition]);

  const handleActionClick = (
    event: MouseEvent<HTMLButtonElement>,
    action: RowActionItem,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    if (action.disabled) return;

    action.onSelect();
    setOpen(false);
  };

  const handleTriggerClick = (event: MouseEvent<HTMLButtonElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setOpen(!isOpen);
  };

  const trigger = triggerRef.current;
  const isTriggerVisible = trigger
    ? trigger.offsetWidth > 0 ||
      trigger.offsetHeight > 0 ||
      trigger.getClientRects().length > 0
    : true;

  const menu =
    isOpen && isTriggerVisible && typeof document !== 'undefined'
      ? createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            style={{
              position: 'fixed',
              top: menuPosition?.top ?? 0,
              left: menuPosition?.left ?? 0,
              visibility: menuPosition ? 'visible' : 'hidden',
              width: MENU_WIDTH,
            }}
            className="admin-popover-enter z-[10000] rounded-md border border-border bg-white p-1 text-left shadow-lg dark:bg-slate-950"
            onClick={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Escape') {
                event.preventDefault();
                setOpen(false);
                triggerRef.current?.focus();
              }
            }}
          >
            {items.map((action) => (
              <button
                key={action.label}
                type="button"
                role="menuitem"
                disabled={action.disabled}
                onClick={(event) => handleActionClick(event, action)}
                className={`admin-touch-target block w-full rounded-sm px-3 py-2 max-sm:min-h-11 text-left text-xs hover:bg-muted ${
                  action.tone === 'danger'
                    ? 'text-red-600 hover:text-red-700'
                    : 'text-foreground'
                } ${action.disabled ? 'cursor-not-allowed opacity-50' : ''}`}
              >
                {action.label}
              </button>
            ))}
          </div>,
          triggerRef.current?.closest('.admin-side-panel') ?? document.body,
        )
      : null;

  return (
    <span
      className="inline-block text-left"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && isOpen) {
          event.stopPropagation();
          setOpen(false);
          triggerRef.current?.focus();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-controls={isOpen ? menuId : undefined}
        className={
          triggerClassName ?? 'btn-secondary-round transition cursor-pointer'
        }
        onClick={handleTriggerClick}
        onPointerDown={(event) => event.stopPropagation()}
      >
        {triggerLabel}
        <MoreVertOutlinedIcon sx={{ fontSize: 16 }} />
      </button>
      {menu}
    </span>
  );
}

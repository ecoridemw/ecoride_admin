import type { MouseEvent } from 'react';
import MoreVertOutlinedIcon from '@mui/icons-material/MoreVertOutlined';

export type RowActionItem = {
  label: string;
  onSelect: () => void;
  disabled?: boolean;
  tone?: 'default' | 'danger';
};

export function RowActionsMenu({
  items,
  triggerClassName,
  open,
  onOpenChange,
}: {
  items: RowActionItem[];
  triggerClassName?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const handleActionClick = (event: MouseEvent<HTMLButtonElement>, action: RowActionItem) => {
    event.preventDefault();
    event.stopPropagation();
    if (action.disabled) return;

    action.onSelect();

    const detailsElement = event.currentTarget.closest('details');
    if (detailsElement) {
      detailsElement.removeAttribute('open');
    }
    onOpenChange?.(false);
  };

  return (
    <details
      open={open}
      onToggle={(event) => onOpenChange?.(event.currentTarget.open)}
      className="relative inline-block text-left"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <summary className={triggerClassName ?? 'admin-icon-button cursor-pointer list-none text-muted-foreground hover:text-foreground'}>
        <MoreVertOutlinedIcon sx={{ fontSize: 16 }} />
      </summary>
      <div className="absolute right-0 z-20 mt-2 w-40 rounded-md border border-border bg-white p-1 shadow-sm dark:bg-slate-950">
        {items.map((action) => (
          <button
            key={action.label}
            type="button"
            disabled={action.disabled}
            onClick={(event) => handleActionClick(event, action)}
            className={`block w-full rounded-sm px-3 py-2 text-left text-xs hover:bg-muted ${
              action.tone === 'danger' ? 'text-red-600 hover:text-red-700' : 'text-foreground'
            } ${action.disabled ? 'cursor-not-allowed opacity-50' : ''}`}
          >
            {action.label}
          </button>
        ))}
      </div>
    </details>
  );
}

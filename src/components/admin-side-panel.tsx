import type { ReactNode } from 'react';
import Drawer from '@mui/material/Drawer';
import useMediaQuery from '@mui/material/useMediaQuery';

const widths = {
  sm: '28rem',
  md: '36rem',
  lg: '48rem',
  xl: '64rem',
  full: '100vw',
};

/** Shared modal surface. MUI owns nesting, focus restoration and scroll locking. */
export function AdminSidePanel({
  children,
  labelledBy,
  onClose,
  size = 'lg',
  open = true,
  closeDisabled = false,
}: {
  children: ReactNode;
  labelledBy: string;
  onClose: () => void;
  size?: keyof typeof widths;
  open?: boolean;
  closeDisabled?: boolean;
}) {
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={() => {
        if (!closeDisabled) onClose();
      }}
      transitionDuration={reducedMotion ? 0 : 200}
      slotProps={{
        backdrop: {
          sx: {
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            backdropFilter: 'blur(4px)',
          },
        },
        paper: {
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': labelledBy,
          className: 'admin-side-panel',
          sx: {
            width: '100%',
            maxWidth: widths[size],
            height: '100dvh',
            maxHeight: '100dvh',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'auto',
            borderLeft: '1px solid hsl(var(--border))',
            borderRadius: 0,
            // Phones: a 4px overflow from a page-level `-mx-5` must not make the panel scroll sideways.
            '@media (max-width: 639px)': { overflowX: 'hidden' },
            backgroundColor: 'hsl(var(--card))',
            color: 'hsl(var(--card-foreground))',
          },
        },
      }}
    >
      {children}
    </Drawer>
  );
}

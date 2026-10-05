import { useId } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';

export function ProfilePicturePortal({
  imageUrl,
  alt,
  onClose,
}: {
  imageUrl: string | null;
  alt: string;
  onClose: () => void;
}) {
  const titleId = useId();
  if (!imageUrl || typeof document === 'undefined')
    return null;

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      size="lg"
    >
      <h2
        id={titleId}
        className="sr-only"
      >
        {alt} profile picture
      </h2>
      <div className="relative flex min-h-full items-center justify-center p-6">
        <img
          src={imageUrl}
          alt={alt}
          className="max-h-[85dvh] max-w-full rounded-xl object-contain shadow-2xl"
        />
        <button
          type="button"
          onClick={onClose}
          className="admin-icon-button absolute right-2 top-2 bg-white/90 text-foreground hover:bg-white"
          aria-label="Close profile picture"
        >
          <CloseOutlinedIcon sx={{ fontSize: 18 }} />
        </button>
      </div>
    </AdminSidePanel>
  );
}

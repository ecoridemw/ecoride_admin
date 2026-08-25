import { useEffect } from 'react';
import { createPortal } from 'react-dom';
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
  useEffect(() => {
    if (!imageUrl) return undefined;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [imageUrl, onClose]);

  if (!imageUrl || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${alt} profile picture`}
    >
      <button type="button" className="absolute inset-0" onClick={onClose} aria-label="Close profile picture" />
      <div className="relative z-10 max-h-[90vh] max-w-[90vw]">
        <img src={imageUrl} alt={alt} className="max-h-[85vh] max-w-[85vw] rounded-xl object-contain shadow-2xl" />
        <button
          type="button"
          onClick={onClose}
          className="admin-icon-button absolute right-2 top-2 bg-white/90 text-foreground hover:bg-white"
          aria-label="Close profile picture"
        >
          <CloseOutlinedIcon sx={{ fontSize: 18 }} />
        </button>
      </div>
    </div>,
    document.body,
  );
}

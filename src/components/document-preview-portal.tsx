import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import DownloadOutlinedIcon from '@mui/icons-material/DownloadOutlined';

function getDownloadFilename(documentUrl: string, fallbackName: string) {
  try {
    const pathname = new URL(documentUrl, window.location.origin).pathname;
    const extension = pathname.match(/\.([a-z0-9]{2,5})$/i)?.[1];
    return extension ? `${fallbackName}.${extension.toLowerCase()}` : fallbackName;
  } catch {
    return fallbackName;
  }
}

export function DocumentPreviewPortal({
  documentUrl,
  title,
  description,
  alt,
  downloadName,
  onClose,
}: {
  documentUrl: string | null;
  title: string;
  description?: string;
  alt: string;
  downloadName: string;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  useEffect(() => {
    if (!documentUrl) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key !== 'Tab' || !dialogRef.current) return;

      const focusable = Array.from(
        dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [documentUrl, onClose]);

  const handleDownload = async () => {
    if (!documentUrl || isDownloading) return;

    setIsDownloading(true);
    setDownloadError('');
    try {
      const response = await fetch(documentUrl);
      if (!response.ok) throw new Error(`Download failed with status ${response.status}.`);

      const objectUrl = window.URL.createObjectURL(await response.blob());
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = getDownloadFilename(documentUrl, downloadName);
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.URL.revokeObjectURL(objectUrl);
    } catch {
      setDownloadError('The license could not be downloaded. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  if (!documentUrl || typeof document === 'undefined') return null;

  return createPortal(
    <div className="fixed inset-0 z-[1400] flex items-end justify-center bg-black/65 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <button type="button" className="absolute inset-0" aria-label={`Close ${title}`} onClick={onClose} />

      <div
        ref={dialogRef}
        className="relative z-10 flex h-[92dvh] w-full max-w-6xl flex-col overflow-hidden rounded-t-2xl border border-border bg-card text-card-foreground shadow-2xl sm:h-[90dvh] sm:rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="document-preview-title"
        aria-describedby={description ? 'document-preview-description' : undefined}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="document-preview-title" className="text-base font-semibold text-foreground">
              {title}
            </h2>
            {description ? (
              <p id="document-preview-description" className="mt-1 truncate text-xs text-muted-foreground">
                {description}
              </p>
            ) : null}
          </div>
          <button
            ref={closeButtonRef}
            type="button"
            className="admin-icon-button shrink-0"
            onClick={onClose}
            aria-label={`Close ${title}`}
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-muted/40 p-4 sm:p-6">
          <img
            src={documentUrl}
            alt={alt}
            className="max-h-full max-w-full rounded-lg bg-white object-contain shadow-lg"
          />
        </div>

        <div className="flex min-h-[72px] items-center justify-end border-t border-border bg-card px-5 py-4 sm:px-6">
          <div className="flex flex-col items-end gap-2">
            {downloadError ? (
              <p className="text-xs text-destructive" role="alert">
                {downloadError}
              </p>
            ) : null}
            <button
              type="button"
              className="btn-primary inline-flex items-center gap-2"
              disabled={isDownloading}
              onClick={handleDownload}
            >
              <DownloadOutlinedIcon sx={{ fontSize: 18 }} />
              {isDownloading ? 'Downloading…' : 'Download'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

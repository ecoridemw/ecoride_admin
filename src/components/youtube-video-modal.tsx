import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import PlayCircleFilledWhiteOutlinedIcon from '@mui/icons-material/PlayCircleFilledWhiteOutlined';

export type VideoSourceType =
  | { type: 'youtube'; embedUrl: string }
  | { type: 'vimeo'; embedUrl: string }
  | { type: 'loom'; embedUrl: string }
  | { type: 'direct'; videoUrl: string }
  | { type: 'iframe'; embedUrl: string }
  | null;

export function resolveVideoSource(url: string | undefined): VideoSourceType {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;

  // 1. YouTube
  const youtubeMatch = trimmed.match(
    /(?:youtube\.com\/(?:[^\/]+\/.+\/|(?:v|e(?:mbed)?)\/|.*[?&]v=)|youtu\.be\/)([^"&?\/\s]{11})/
  );
  if (youtubeMatch) {
    return {
      type: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${youtubeMatch[1]}?autoplay=1&rel=0&modestbranding=1`,
    };
  }
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) {
    return {
      type: 'youtube',
      embedUrl: `https://www.youtube.com/embed/${trimmed}?autoplay=1&rel=0&modestbranding=1`,
    };
  }

  // 2. Vimeo (e.g. vimeo.com/123456789 or player.vimeo.com/video/123456789)
  const vimeoMatch = trimmed.match(/(?:vimeo\.com\/|player\.vimeo\.com\/video\/)(\d+)/);
  if (vimeoMatch) {
    return {
      type: 'vimeo',
      embedUrl: `https://player.vimeo.com/video/${vimeoMatch[1]}?autoplay=1`,
    };
  }

  // 3. Loom (e.g. loom.com/share/abc123xyz or loom.com/embed/abc123xyz)
  const loomMatch = trimmed.match(/loom\.com\/(?:share|embed)\/([a-zA-Z0-9]+)/);
  if (loomMatch) {
    return {
      type: 'loom',
      embedUrl: `https://www.loom.com/embed/${loomMatch[1]}?autoplay=1`,
    };
  }

  // 4. Direct video files (.mp4, .webm, .ogg, .mov, R2/S3 video blobs)
  if (/\.(mp4|webm|ogg|mov|m4v)(\?.*)?$/i.test(trimmed)) {
    return {
      type: 'direct',
      videoUrl: trimmed,
    };
  }

  // 5. Any generic web URL -> fallback iframe player
  if (/^https?:\/\//i.test(trimmed)) {
    return {
      type: 'iframe',
      embedUrl: trimmed,
    };
  }

  return null;
}

export function extractYouTubeVideoId(url: string | undefined): string | null {
  const source = resolveVideoSource(url);
  return source?.type === 'youtube' ? source.embedUrl.split('/embed/')[1]?.split('?')[0] || null : null;
}

export function YouTubeVideoModal({
  isOpen,
  onClose,
  videoUrl,
  title = 'Corporate Tutorial',
}: {
  isOpen: boolean;
  onClose: () => void;
  videoUrl: string;
  title?: string;
}) {
  const source = resolveVideoSource(videoUrl);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[250] flex items-center justify-center bg-black/80 p-4 backdrop-blur-md animate-in fade-in duration-200"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="relative w-full max-w-4xl overflow-hidden rounded-2xl border border-border bg-card p-4 text-card-foreground shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <PlayCircleFilledWhiteOutlinedIcon className="text-teal-500" sx={{ fontSize: 24 }} />
            <h3 className="text-sm font-semibold text-foreground">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
            aria-label="Close video"
          >
            <CloseOutlinedIcon sx={{ fontSize: 20 }} />
          </button>
        </div>

        {/* Player Container */}
        <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black shadow-inner">
          {source ? (
            source.type === 'direct' ? (
              <video
                src={source.videoUrl}
                controls
                autoPlay
                className="h-full w-full object-contain"
              >
                Your browser does not support HTML5 video playback.
              </video>
            ) : (
              <iframe
                src={source.embedUrl}
                title={title}
                className="h-full w-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
              />
            )
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-8 text-center bg-card/90">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-teal-500/10 text-teal-600 dark:bg-teal-500/20 dark:text-teal-400 mb-3">
                <PlayCircleFilledWhiteOutlinedIcon sx={{ fontSize: 32 }} />
              </div>
              <h4 className="text-sm font-semibold text-foreground">Video Not Yet Available</h4>
              <p className="mt-1 text-xs text-muted-foreground max-w-sm">
                The video tutorial for <span className="font-medium text-foreground">{title}</span> has not been configured yet.
              </p>
            </div>
          )}
        </div>

        {/* Footer info */}
        <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground">
          <span>Ecoride Corporate Video Guide</span>
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary py-1 text-xs"
          >
            Close Video
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

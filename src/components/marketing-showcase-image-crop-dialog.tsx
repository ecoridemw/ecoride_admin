import { AdminSidePanel } from './admin-side-panel';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { InputControl } from './form-controls';
import { EcorideCloseIcon } from '@/icons-barrel';
import {
  calculateMarketingCropRect,
  exportMarketingShowcaseCrop,
  formatMarketingImageBytes,
  maximumMarketingCropZoom,
  type MarketingCropPosition,
  type MarketingImageSource,
  type ProcessedMarketingImage,
} from '../utils/marketing-showcase-image';

interface MarketingShowcaseImageCropDialogProps {
  source: MarketingImageSource;
  onCancel: () => void;
  onConfirm: (
    image: ProcessedMarketingImage,
  ) => void | Promise<void>;
}

interface PointerStart {
  pointerId: number;
  clientX: number;
  clientY: number;
  position: MarketingCropPosition;
}

export function MarketingShowcaseImageCropDialog({
  source,
  onCancel,
  onConfirm,
}: MarketingShowcaseImageCropDialogProps) {
  const [position, setPosition] =
    useState<MarketingCropPosition>({
      x: 0,
      y: 0,
      zoom: 1,
    });
  const [viewport, setViewport] = useState({
    width: 0,
    height: 0,
  });
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const pointerStartRef = useRef<PointerStart | null>(null);
  const maximumZoom = maximumMarketingCropZoom(
    source.width,
    source.height,
  );
  const crop = useMemo(
    () =>
      calculateMarketingCropRect(
        source.width,
        source.height,
        position,
      ),
    [position, source.height, source.width],
  );

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return undefined;
    const update = () =>
      setViewport({
        width: element.clientWidth,
        height: element.clientHeight,
      });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const imageScale =
    viewport.width > 0 ? viewport.width / crop.width : 0;
  const imageStyle =
    imageScale > 0
      ? {
          width: source.width * imageScale,
          height: source.height * imageScale,
          left: -crop.x * imageScale,
          top: -crop.y * imageScale,
        }
      : undefined;

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (processing) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      position,
    };
  };

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const start = pointerStartRef.current;
    if (
      !start ||
      start.pointerId !== event.pointerId ||
      imageScale <= 0
    )
      return;
    const horizontalTravel =
      (source.width - crop.width) / 2;
    const verticalTravel =
      (source.height - crop.height) / 2;
    const sourceDeltaX =
      (event.clientX - start.clientX) / imageScale;
    const sourceDeltaY =
      (event.clientY - start.clientY) / imageScale;
    setPosition((current) => ({
      ...current,
      x:
        horizontalTravel > 0
          ? Math.max(
              -100,
              Math.min(
                100,
                start.position.x +
                  (sourceDeltaX / horizontalTravel) * 100,
              ),
            )
          : 0,
      y:
        verticalTravel > 0
          ? Math.max(
              -100,
              Math.min(
                100,
                start.position.y +
                  (sourceDeltaY / verticalTravel) * 100,
              ),
            )
          : 0,
    }));
  };

  const finishPointer = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (
      pointerStartRef.current?.pointerId === event.pointerId
    )
      pointerStartRef.current = null;
    if (
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(
        event.pointerId,
      );
    }
  };

  const applyCrop = async () => {
    if (!imageRef.current) return;
    setProcessing(true);
    setError('');
    try {
      const processed = await exportMarketingShowcaseCrop(
        source,
        imageRef.current,
        position,
      );
      await onConfirm(processed);
    } catch (cropError) {
      setError(
        cropError instanceof Error
          ? cropError.message
          : 'Unable to crop this image.',
      );
      setProcessing(false);
    }
  };

  if (typeof document === 'undefined') return null;

  return (
    <AdminSidePanel
      labelledBy="marketing-crop-title"
      onClose={onCancel}
      size="lg"
      closeDisabled={processing}
    >
      <div
        ref={dialogRef}
        className="w-full overflow-y-auto border border-border bg-card p-6 text-card-foreground space-y-4 min-h-full"

        aria-describedby="marketing-crop-description"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h3
              id="marketing-crop-title"
              className="text-base font-semibold text-foreground"
            >
              Crop marketing image
            </h3>
            <p
              id="marketing-crop-description"
              className="mt-1 text-xs text-muted-foreground"
            >
              Drag to reposition and use zoom to frame a
              locked 2:1 Rider carousel image.
            </p>
          </div>
          <button
            type="button"
            className="admin-icon-button"
            aria-label="Close image crop dialog"
            disabled={processing}
            onClick={onCancel}
          >
            <EcorideCloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div
          ref={viewportRef}
          className="relative aspect-[2/1] w-full touch-none overflow-hidden rounded-xl border border-border bg-slate-950 cursor-move select-none"
          aria-label="Image crop area. Drag the image to reposition it."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
        >
          <img
            ref={imageRef}
            src={source.objectUrl}
            alt="Selected marketing artwork"
            draggable={false}
            className="pointer-events-none absolute max-w-none select-none"
            style={imageStyle}
          />
          <div
            className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
            aria-hidden="true"
          >
            {Array.from({ length: 9 }, (_, index) => (
              <span
                key={index}
                className="border border-white/15"
              />
            ))}
          </div>
          <div
            className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-white/40"
            aria-hidden="true"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <label className="block text-xs font-semibold text-foreground">
            <span className="mb-1 flex items-center justify-between">
              <span>Zoom</span>
              <span className="font-mono text-muted-foreground">
                {position.zoom.toFixed(2)}×
              </span>
            </span>
            <InputControl
              className="w-full accent-[var(--brand)]"
              type="range"
              min={1}
              max={maximumZoom}
              step={0.01}
              value={position.zoom}
              disabled={processing || maximumZoom <= 1}
              onChange={(event) =>
                setPosition((current) => ({
                  ...current,
                  zoom: Number(event.target.value),
                }))
              }
            />
          </label>
          <label className="block text-xs font-semibold text-foreground">
            <span className="mb-1 flex items-center justify-between">
              <span>Horizontal position</span>
              <span className="font-mono text-muted-foreground">
                {Math.round(position.x)}%
              </span>
            </span>
            <InputControl
              className="w-full accent-[var(--brand)]"
              type="range"
              min={-100}
              max={100}
              value={position.x}
              disabled={
                processing || source.width - crop.width < 1
              }
              onChange={(event) =>
                setPosition((current) => ({
                  ...current,
                  x: Number(event.target.value),
                }))
              }
            />
          </label>
          <label className="block text-xs font-semibold text-foreground">
            <span className="mb-1 flex items-center justify-between">
              <span>Vertical position</span>
              <span className="font-mono text-muted-foreground">
                {Math.round(position.y)}%
              </span>
            </span>
            <InputControl
              className="w-full accent-[var(--brand)]"
              type="range"
              min={-100}
              max={100}
              value={position.y}
              disabled={
                processing ||
                source.height - crop.height < 1
              }
              onChange={(event) =>
                setPosition((current) => ({
                  ...current,
                  y: Number(event.target.value),
                }))
              }
            />
          </label>
        </div>

        <div className="grid gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs sm:grid-cols-3">
          <div>
            <span className="block text-muted-foreground">
              Source
            </span>
            <span className="font-semibold text-foreground">
              {source.width}×{source.height} px
            </span>
          </div>
          <div>
            <span className="block text-muted-foreground">
              Source size
            </span>
            <span className="font-semibold text-foreground">
              {formatMarketingImageBytes(source.file.size)}
            </span>
          </div>
          <div>
            <span className="block text-muted-foreground">
              Output
            </span>
            <span className="font-semibold text-foreground">
              {Math.max(
                1200,
                Math.floor(Math.min(1600, crop.width) / 2) *
                  2,
              )}
              ×
              {Math.max(
                600,
                Math.floor(Math.min(1600, crop.width) / 2),
              )}{' '}
              WebP
            </span>
          </div>
        </div>

        <p className="text-xs text-muted-foreground">
          A high-quality WebP is exported first. Compression
          is applied only when that cropped export exceeds 5
          MB.
        </p>

        {error ? (
          <p
            className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            className="btn-secondary"
            disabled={processing}
            onClick={onCancel}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn-primary"
            disabled={processing}
            onClick={() => void applyCrop()}
          >
            {processing
              ? 'Preparing image...'
              : 'Use cropped image'}
          </button>
        </div>
      </div>
    </AdminSidePanel>
  );
}

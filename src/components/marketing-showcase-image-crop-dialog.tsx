import { AdminSidePanel } from './admin-side-panel';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { InputControl } from './form-controls';
import {
  EcorideCloseIcon,
  EcorideInfoIcon,
} from '@/icons-barrel';
import {
  calculateMarketingCropRect,
  clamp,
  exportMarketingShowcaseCrop,
  formatMarketingImageBytes,
  MARKETING_SHOWCASE_CROP,
  maximumMarketingCropZoom,
  MINIMUM_MARKETING_CROP_ZOOM,
  type MarketingCropOptions,
  type MarketingCropPosition,
  type MarketingImageSource,
  type ProcessedMarketingImage,
} from '../utils/marketing-showcase-image';
import {
  // DataCard,
  // DataCardHeader,
  // DateInputField,
  // MetricCard,
  // MetricsGrid,
  PageHeader,
  // ResponsiveDataSurface,
  // RowActionsMenu,
  // SelectorMenu,
  // StatusPill,
  // StandardHeadCell,
  // StandardTable,
  // StandardTableHead,
  // TableSurface,
} from '../components';
import {
  // CARDED_NUMBERS,
  SUBTITLE_STYLE_3,
  PANEL_BOTTOM_STYLE,
} from '@/components/shared-classes-2';

interface MarketingShowcaseImageCropDialogProps {
  source: MarketingImageSource;
  /** Output shape; defaults to the 2:1 marketing showcase crop. */
  cropOptions?: MarketingCropOptions;
  title?: string;
  onCancel: () => void;
  onConfirm: (
    image: ProcessedMarketingImage,
  ) => void | Promise<void>;
}

interface PointerStart {
  pointerId: number;
  clientX: number;
  clientY: number;
  startPosition: MarketingCropPosition;
  rectWidth: number;
  rectHeight: number;
}

export function MarketingShowcaseImageCropDialog({
  source,
  cropOptions = MARKETING_SHOWCASE_CROP,
  title = 'Edit marketing image',
  onCancel,
  onConfirm,
}: MarketingShowcaseImageCropDialogProps) {
  const [position, setPosition] =
    useState<MarketingCropPosition>({
      x: 0,
      y: 0,
      zoom: 1,
    });
  const [isDragging, setIsDragging] = useState(false);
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
        cropOptions.aspectRatio,
      ),
    [
      cropOptions.aspectRatio,
      position,
      source.height,
      source.width,
    ],
  );
  const outputWidth = Math.max(
    cropOptions.exportMinWidth,
    Math.floor(
      Math.min(cropOptions.targetWidth, crop.width) / 2,
    ) * 2,
  );

  const travelX = Math.abs(source.width - crop.width) / 2;
  const travelY = Math.abs(source.height - crop.height) / 2;

  const imageStyle = {
    width: `${(source.width / crop.width) * 100}%`,
    height: `${(source.height / crop.height) * 100}%`,
    left: `${(-crop.x / crop.width) * 100}%`,
    top: `${(-crop.y / crop.height) * 100}%`,
  };

  useEffect(() => {
    const element = viewportRef.current;
    if (!element) return undefined;

    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (processing) return;

      const zoomDelta = -event.deltaY * 0.0015;
      setPosition((current) => {
        const factor = Math.exp(zoomDelta);
        const nextZoom = clamp(
          current.zoom * factor,
          MINIMUM_MARKETING_CROP_ZOOM,
          maximumZoom,
        );
        return {
          ...current,
          zoom: Math.round(nextZoom * 100) / 100,
        };
      });
    };

    element.addEventListener('wheel', handleWheel, {
      passive: false,
    });
    return () =>
      element.removeEventListener('wheel', handleWheel);
  }, [maximumZoom, processing]);

  const handlePointerDown = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (processing || event.button !== 0) return;
    const element = viewportRef.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    event.currentTarget.setPointerCapture(event.pointerId);
    pointerStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      startPosition: { ...position },
      rectWidth: rect.width,
      rectHeight: rect.height,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const start = pointerStartRef.current;
    if (
      !start ||
      start.pointerId !== event.pointerId ||
      start.rectWidth <= 0 ||
      start.rectHeight <= 0
    ) {
      return;
    }

    const deltaXPixels = event.clientX - start.clientX;
    const deltaYPixels = event.clientY - start.clientY;

    const deltaXSource =
      (deltaXPixels / start.rectWidth) * crop.width;
    const deltaYSource =
      (deltaYPixels / start.rectHeight) * crop.height;

    setPosition((current) => ({
      ...current,
      x:
        travelX >= 1
          ? Math.max(
              -100,
              Math.min(
                100,
                start.startPosition.x +
                  (deltaXSource / travelX) * 100,
              ),
            )
          : start.startPosition.x,
      y:
        travelY >= 1
          ? Math.max(
              -100,
              Math.min(
                100,
                start.startPosition.y +
                  (deltaYSource / travelY) * 100,
              ),
            )
          : start.startPosition.y,
    }));
  };

  const finishPointer = (
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    if (
      pointerStartRef.current?.pointerId === event.pointerId
    ) {
      pointerStartRef.current = null;
      setIsDragging(false);
    }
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
        cropOptions,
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
        className="w-full overflow-hidden flex flex-col my-auto min-h-full"
        aria-describedby="marketing-crop-description"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-8 pt-4 -mx-4 pb-3 border-b border-border">
          <PageHeader
            title={title}
            subtitle={
              <div className="flex items-center gap-2">
                <p
                  id="marketing-crop-description"
                  className="text-xs text-muted-foreground"
                >
                  Drag to reposition, mouse wheel or slider
                  to zoom, double-click to reset.
                </p>
              </div>
            }
            right={
              <button
                type="button"
                className="btn-secondary-round transition"
                aria-label="Close image crop dialog"
                disabled={processing}
                onClick={onCancel}
              >
                <EcorideCloseIcon sx={{ fontSize: 20 }} />
              </button>
            }
          />
        </div>

        {/* <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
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
              Drag to reposition, mouse wheel or slider to zoom, double-click to reset.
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
        </div> */}

        <div
          ref={viewportRef}
          style={{ aspectRatio: cropOptions.aspectRatio }}
          className={`relative w-full touch-none overflow-hidden rounded-none border border-border select-none ${
            isDragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          aria-label="Image crop area. Drag the image to reposition it, or use mouse wheel to zoom."
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointer}
          onPointerCancel={finishPointer}
          onDoubleClick={() =>
            setPosition({ x: 0, y: 0, zoom: 1 })
          }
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

        <div className="flex items-center justify-between mx-4 my-4">
          <span className={SUBTITLE_STYLE_3}>
            Framing controls
          </span>
          <button
            type="button"
            className="text-xs text-muted-foreground hover:text-foreground font-medium underline transition-colors"
            onClick={() =>
              setPosition({ x: 0, y: 0, zoom: 1 })
            }
            disabled={processing}
          >
            Reset frame
          </button>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 mx-4">
          <label className="block text-xs font-semibold text-foreground">
            <span className="mb-1 flex items-center justify-between">
              <span>Zoom</span>
              <span className="font-mono text-muted-foreground">
                {position.zoom.toFixed(2)}x
              </span>
            </span>
            <InputControl
              className="w-full accent-[var(--brand)] cursor-pointer"
              type="range"
              min={MINIMUM_MARKETING_CROP_ZOOM}
              max={maximumZoom}
              step={0.01}
              value={position.zoom}
              disabled={processing}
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
              className="w-full accent-[var(--brand)] cursor-pointer"
              type="range"
              min={-100}
              max={100}
              step={1}
              value={position.x}
              disabled={processing || travelX < 1}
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
              className="w-full accent-[var(--brand)] cursor-pointer"
              type="range"
              min={-100}
              max={100}
              step={1}
              value={position.y}
              disabled={processing || travelY < 1}
              onChange={(event) =>
                setPosition((current) => ({
                  ...current,
                  y: Number(event.target.value),
                }))
              }
            />
          </label>
        </div>

        <div className="grid gap-2 rounded-md border border-border bg-muted/25 p-4 text-xs sm:grid-cols-3 mx-4 mt-1">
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
              {outputWidth}×
              {Math.round(
                outputWidth / cropOptions.aspectRatio,
              )}{' '}
              WebP
            </span>
          </div>
        </div>

        <p className="inline-flex items-center gap-2 text-xs text-muted-foreground mx-4 mt-2 mb-4">
          <EcorideInfoIcon sx={{ fontSize: 20 }} />A
          high-quality WebP is exported first. Compression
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

        <div className={PANEL_BOTTOM_STYLE}>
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
            className="btn-primary mr-4"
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

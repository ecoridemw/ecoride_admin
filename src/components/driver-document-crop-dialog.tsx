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
  calculateDocumentCropRect,
  calculateEffectiveDimensions,
  DRIVER_DOCUMENT_PRESETS,
  exportDriverDocumentCrop,
  formatDocumentBytes,
  maximumDocumentCropZoom,
  type DocumentCropPosition,
  type DocumentImageSource,
  type DocumentRotation,
  type DriverDocumentCropPresetKey,
  type ProcessedDocumentImage,
} from '../utils/driver-document-image';

interface DriverDocumentCropDialogProps {
  source: DocumentImageSource;
  presetKey: DriverDocumentCropPresetKey;
  onCancel: () => void;
  onConfirm: (
    processed: ProcessedDocumentImage,
  ) => void | Promise<void>;
  onUseOriginal?: (
    originalFile: File,
  ) => void | Promise<void>;
}

interface PointerStart {
  pointerId: number;
  clientX: number;
  clientY: number;
  position: DocumentCropPosition;
}

export function DriverDocumentCropDialog({
  source,
  presetKey,
  onCancel,
  onConfirm,
  onUseOriginal,
}: DriverDocumentCropDialogProps) {
  const preset = DRIVER_DOCUMENT_PRESETS[presetKey];
  const [position, setPosition] =
    useState<DocumentCropPosition>({
      x: 0,
      y: 0,
      zoom: 1,
    });
  const [rotation, setRotation] =
    useState<DocumentRotation>(0);
  const [viewport, setViewport] = useState({
    width: 0,
    height: 0,
  });
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const dialogRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const pointerStartRef = useRef<PointerStart | null>(null);

  const effective = useMemo(
    () =>
      calculateEffectiveDimensions(
        source.width,
        source.height,
        rotation,
      ),
    [source.height, source.width, rotation],
  );

  const maxZoom = useMemo(
    () =>
      maximumDocumentCropZoom(
        effective.width,
        effective.height,
      ),
    [effective.height, effective.width],
  );

  const crop = useMemo(
    () =>
      calculateDocumentCropRect(
        source.width,
        source.height,
        position,
        preset.aspectRatio,
        rotation,
      ),
    [
      position,
      preset.aspectRatio,
      rotation,
      source.height,
      source.width,
    ],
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
      (effective.width - crop.width) / 2;
    const verticalTravel =
      (effective.height - crop.height) / 2;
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
    ) {
      pointerStartRef.current = null;
    }
    if (
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(
        event.pointerId,
      );
    }
  };

  const handleRotate = () => {
    setRotation((prev) => {
      const next = (prev + 90) % 360;
      return next as DocumentRotation;
    });
    setPosition((prev) => ({ ...prev, x: 0, y: 0 }));
  };

  const handleReset = () => {
    setPosition({ x: 0, y: 0, zoom: 1 });
    setRotation(0);
  };

  const applyCrop = async () => {
    setProcessing(true);
    setError('');
    try {
      const processed = await exportDriverDocumentCrop(
        source,
        position,
        presetKey,
        rotation,
      );
      await onConfirm(processed);
    } catch (cropError) {
      setError(
        cropError instanceof Error
          ? cropError.message
          : 'Unable to crop this document image.',
      );
      setProcessing(false);
    }
  };

  const handleSkipCrop = async () => {
    if (onUseOriginal) {
      setProcessing(true);
      try {
        await onUseOriginal(source.file);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : 'Failed to use original image.',
        );
        setProcessing(false);
      }
    }
  };

  // Image transformation CSS styling
  const wrapperStyle =
    imageScale > 0
      ? {
          width: effective.width * imageScale,
          height: effective.height * imageScale,
          left: -crop.x * imageScale,
          top: -crop.y * imageScale,
        }
      : undefined;

  let imgTransform = 'none';
  const imgTransformOrigin = 'top left';
  if (rotation === 90) {
    imgTransform = 'rotate(90deg) translateY(-100%)';
  } else if (rotation === 180) {
    imgTransform = 'rotate(180deg) translate(-100%, -100%)';
  } else if (rotation === 270) {
    imgTransform = 'rotate(270deg) translateX(-100%)';
  }

  const imgStyle =
    imageScale > 0
      ? {
          width: source.width * imageScale,
          height: source.height * imageScale,
          transformOrigin: imgTransformOrigin,
          transform: imgTransform,
        }
      : undefined;

  if (typeof document === 'undefined') return null;

  return (
    <AdminSidePanel
      labelledBy="driver-doc-crop-title"
      onClose={onCancel}
      size="md"
      closeDisabled={processing}
    >
      <div
        ref={dialogRef}
        className="w-full overflow-y-auto border border-border bg-card p-6 text-card-foreground space-y-4 min-h-full"

        aria-describedby="driver-doc-crop-description"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-border pb-4">
          <div>
            <h3
              id="driver-doc-crop-title"
              className="text-base font-semibold text-foreground"
            >
              {preset.title}
            </h3>
            <p
              id="driver-doc-crop-description"
              className="mt-1 text-xs text-muted-foreground"
            >
              {preset.subtitle}
            </p>
          </div>
          <button
            type="button"
            className="admin-icon-button"
            aria-label="Close crop dialog"
            disabled={processing}
            onClick={onCancel}
          >
            <EcorideCloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        {/* Crop Viewport */}
        <div className="relative mx-auto w-full max-w-lg">
          <div
            ref={viewportRef}
            style={{ aspectRatio: `${preset.aspectRatio}` }}
            className="relative w-full touch-none overflow-hidden rounded-xl border-2 border-primary/40 bg-slate-950 cursor-move select-none shadow-inner"
            aria-label="Document crop area. Drag the image to reposition it."
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={finishPointer}
            onPointerCancel={finishPointer}
          >
            {wrapperStyle ? (
              <div
                className="pointer-events-none absolute"
                style={wrapperStyle}
              >
                <img
                  src={source.objectUrl}
                  alt="Document crop source"
                  draggable={false}
                  className="pointer-events-none absolute max-w-none select-none"
                  style={imgStyle}
                />
              </div>
            ) : null}

            {/* Grid overlay for framing */}
            <div
              className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3"
              aria-hidden="true"
            >
              {Array.from({ length: 9 }, (_, index) => (
                <span
                  key={index}
                  className="border border-white/20"
                />
              ))}
            </div>
            <div
              className="pointer-events-none absolute inset-0 ring-2 ring-inset ring-white/50"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* Quick adjustments (Rotate, Reset) */}
        <div className="flex items-center justify-between border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn-secondary text-xs flex items-center gap-1.5 py-1 px-2.5"
              disabled={processing}
              onClick={handleRotate}
              title="Rotate 90 degrees clockwise"
            >
              <svg
                className="w-4 h-4 text-muted-foreground"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              <span>
                Rotate 90°{' '}
                {rotation > 0 ? `(${rotation}°)` : ''}
              </span>
            </button>
            <button
              type="button"
              className="btn-secondary text-xs flex items-center gap-1.5 py-1 px-2.5"
              disabled={
                processing ||
                (position.x === 0 &&
                  position.y === 0 &&
                  position.zoom === 1 &&
                  rotation === 0)
              }
              onClick={handleReset}
              title="Reset position and zoom"
            >
              <svg
                className="w-4 h-4 text-muted-foreground"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              <span>Reset</span>
            </button>
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            Aspect Ratio:{' '}
            <span className="text-foreground font-semibold">
              {preset.aspectRatio === 1
                ? '1:1 (Square)'
                : '16:10'}
            </span>
          </span>
        </div>

        {/* Sliders for Zoom, Horizontal & Vertical positioning */}
        <div className="grid gap-2 sm:grid-cols-3">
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
              max={maxZoom}
              step={0.02}
              value={position.zoom}
              disabled={processing || maxZoom <= 1}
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
              <span>Horizontal Pan</span>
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
                processing ||
                effective.width - crop.width < 1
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
              <span>Vertical Pan</span>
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
                effective.height - crop.height < 1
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

        {/* Metadata summary */}
        <div className="grid gap-2 rounded-xl border border-border bg-muted/30 p-3 text-xs sm:grid-cols-3">
          <div>
            <span className="block text-muted-foreground">
              Original Photo
            </span>
            <span className="font-semibold text-foreground">
              {source.width}×{source.height} px
            </span>
          </div>
          <div>
            <span className="block text-muted-foreground">
              Source Size
            </span>
            <span className="font-semibold text-foreground">
              {formatDocumentBytes(source.file.size)}
            </span>
          </div>
          <div>
            <span className="block text-muted-foreground">
              Target Frame
            </span>
            <span className="font-semibold text-foreground">
              {preset.targetWidth}×{preset.targetHeight} px
              (JPEG)
            </span>
          </div>
        </div>

        {error ? (
          <p
            className="rounded-md border border-destructive/20 bg-destructive/10 p-3 text-sm text-destructive"
            role="alert"
          >
            {error}
          </p>
        ) : null}

        {/* Footer Actions */}
        <div className="flex flex-col-reverse gap-2 border-t border-border pt-4 sm:flex-row sm:justify-between items-center">
          <div>
            {onUseOriginal ? (
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-foreground underline"
                disabled={processing}
                onClick={() => void handleSkipCrop()}
              >
                Use uncropped original
              </button>
            ) : null}
          </div>
          <div className="flex gap-2 w-full sm:w-auto justify-end">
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
              className="btn-primary flex items-center gap-2"
              disabled={processing}
              onClick={() => void applyCrop()}
            >
              {processing ? (
                <>
                  <svg
                    className="animate-spin h-4 w-4"
                    fill="none"
                    viewBox="0 0 24 24"
                  >
                    <circle
                      className="opacity-25"
                      cx="12"
                      cy="12"
                      r="10"
                      stroke="currentColor"
                      strokeWidth="4"
                    ></circle>
                    <path
                      className="opacity-75"
                      fill="currentColor"
                      d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                    ></path>
                  </svg>
                  <span>Cropping & Optimizing...</span>
                </>
              ) : (
                'Use Cropped Image'
              )}
            </button>
          </div>
        </div>
      </div>
    </AdminSidePanel>
  );
}

export const MARKETING_SHOWCASE_ASPECT_RATIO = 2;
export const MARKETING_SHOWCASE_MIN_WIDTH = 200;
export const MARKETING_SHOWCASE_MIN_HEIGHT = 100;
export const MARKETING_SHOWCASE_EXPORT_MIN_WIDTH = 1200;
export const MARKETING_SHOWCASE_EXPORT_MIN_HEIGHT = 600;
export const MARKETING_SHOWCASE_RECOMMENDED_WIDTH = 1200;
export const MARKETING_SHOWCASE_RECOMMENDED_HEIGHT = 600;
export const MARKETING_SHOWCASE_TARGET_WIDTH = 1600;
export const MARKETING_SHOWCASE_TARGET_HEIGHT = 800;
export const MARKETING_SHOWCASE_MAX_BYTES = 5 * 1024 * 1024;

/** Crop output shape. Marketing showcases are 2:1; rider widget message images are 1.5:1. */
export interface MarketingCropOptions {
  aspectRatio: number;
  targetWidth: number;
  exportMinWidth: number;
  fileSuffix: string;
}

export const MARKETING_SHOWCASE_CROP: MarketingCropOptions = {
  aspectRatio: MARKETING_SHOWCASE_ASPECT_RATIO,
  targetWidth: MARKETING_SHOWCASE_TARGET_WIDTH,
  exportMinWidth: MARKETING_SHOWCASE_EXPORT_MIN_WIDTH,
  fileSuffix: '2x1',
};

/** Rider widget images: the API requires at least 900×600 and stores 1200×800 WebP. */
export const ADMIN_MESSAGE_WIDGET_CROP: MarketingCropOptions = {
  aspectRatio: 1.5,
  targetWidth: 1200,
  exportMinWidth: 900,
  fileSuffix: '3x2',
};

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const ALLOWED_IMAGE_EXTENSION = /\.(jpe?g|png|webp)$/i;

export interface MarketingImageSource {
  file: File;
  objectUrl: string;
  width: number;
  height: number;
}

export interface MarketingCropPosition {
  x: number;
  y: number;
  zoom: number;
}

export interface MarketingCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProcessedMarketingImage {
  file: File;
  width: number;
  height: number;
  sourceBytes: number;
  initialExportBytes: number;
  compressed: boolean;
}

export const MINIMUM_MARKETING_CROP_ZOOM = 0.25;

export function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function formatMarketingImageBytes(
  bytes: number,
): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateMarketingImageFile(
  file: File,
): string | null {
  if (
    !ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()) &&
    !ALLOWED_IMAGE_EXTENSION.test(file.name)
  ) {
    return 'Select a JPEG, PNG, or WebP image.';
  }

  if (file.size <= 0) return 'The selected image is empty.';
  return null;
}

export function validateMarketingImageDimensions(
  width: number,
  height: number,
): string | null {
  if (
    width < MARKETING_SHOWCASE_MIN_WIDTH ||
    height < MARKETING_SHOWCASE_MIN_HEIGHT
  ) {
    return `The source image must be at least ${MARKETING_SHOWCASE_MIN_WIDTH}×${MARKETING_SHOWCASE_MIN_HEIGHT} px.`;
  }

  return null;
}

export async function prepareMarketingImageSource(
  file: File,
): Promise<MarketingImageSource> {
  const fileError = validateMarketingImageFile(file);
  if (fileError) throw new Error(fileError);

  const objectUrl = URL.createObjectURL(file);
  try {
    const dimensions = await new Promise<{
      width: number;
      height: number;
    }>((resolve, reject) => {
      const image = new Image();
      image.onload = () =>
        resolve({
          width: image.naturalWidth,
          height: image.naturalHeight,
        });
      image.onerror = () =>
        reject(
          new Error(
            'The selected file is not a valid, decodable image.',
          ),
        );
      image.src = objectUrl;
    });
    const dimensionError = validateMarketingImageDimensions(
      dimensions.width,
      dimensions.height,
    );
    if (dimensionError) throw new Error(dimensionError);
    return { file, objectUrl, ...dimensions };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export function maximumMarketingCropZoom(
  width: number,
  height: number,
): number {
  return Math.max(
    2,
    Math.min(4, Math.max(width / 300, height / 150)),
  );
}

export function calculateMarketingCropRect(
  width: number,
  height: number,
  position: MarketingCropPosition,
  aspectRatio: number = MARKETING_SHOWCASE_ASPECT_RATIO,
): MarketingCropRect {
  const sourceRatio = width / height;
  const baseWidth =
    sourceRatio >= aspectRatio
      ? height * aspectRatio
      : width;
  const baseHeight = baseWidth / aspectRatio;
  const maximumZoom = maximumMarketingCropZoom(
    width,
    height,
  );
  const zoom = clamp(
    position.zoom,
    MINIMUM_MARKETING_CROP_ZOOM,
    maximumZoom,
  );
  const cropWidth = baseWidth / zoom;
  const cropHeight = baseHeight / zoom;

  const travelX = Math.abs(width - cropWidth) / 2;
  const travelY = Math.abs(height - cropHeight) / 2;

  const centerX = (width - cropWidth) / 2;
  const centerY = (height - cropHeight) / 2;

  const clampedX = clamp(position.x, -100, 100);
  const clampedY = clamp(position.y, -100, 100);

  const x = centerX - (clampedX / 100) * travelX;
  const y = centerY - (clampedY / 100) * travelY;

  return { x, y, width: cropWidth, height: cropHeight };
}

function canvasToWebp(
  canvas: HTMLCanvasElement,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob)
          reject(
            new Error(
              'The browser could not export the cropped image.',
            ),
          );
        else resolve(blob);
      },
      'image/webp',
      quality,
    );
  });
}

async function renderCrop(
  image: HTMLImageElement,
  crop: MarketingCropRect,
  outputWidth: number,
  quality: number,
  options: MarketingCropOptions = MARKETING_SHOWCASE_CROP,
): Promise<Blob> {
  const normalizedWidth = Math.max(
    options.exportMinWidth,
    Math.floor(outputWidth / 2) * 2,
  );
  const canvas = document.createElement('canvas');
  canvas.width = normalizedWidth;
  canvas.height = Math.round(
    normalizedWidth / options.aspectRatio,
  );
  const context = canvas.getContext('2d', { alpha: false });
  if (!context)
    throw new Error(
      'The browser does not support image cropping.',
    );
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';

  // Fill canvas with dark slate background matching the crop viewport
  context.fillStyle = '#020617';
  context.fillRect(0, 0, canvas.width, canvas.height);

  const scale = canvas.width / crop.width;
  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  const dx = -crop.x * scale;
  const dy = -crop.y * scale;
  const dw = naturalWidth * scale;
  const dh = naturalHeight * scale;

  context.drawImage(
    image,
    0,
    0,
    naturalWidth,
    naturalHeight,
    dx,
    dy,
    dw,
    dh,
  );
  return canvasToWebp(canvas, quality);
}

export async function exportMarketingShowcaseCrop(
  source: MarketingImageSource,
  image: HTMLImageElement,
  position: MarketingCropPosition,
  options: MarketingCropOptions = MARKETING_SHOWCASE_CROP,
): Promise<ProcessedMarketingImage> {
  const crop = calculateMarketingCropRect(
    source.width,
    source.height,
    position,
    options.aspectRatio,
  );
  const initialWidth =
    Math.floor(
      Math.min(options.targetWidth, crop.width) / 2,
    ) * 2;
  let outputWidth = Math.max(
    options.exportMinWidth,
    initialWidth,
  );
  let blob = await renderCrop(
    image,
    crop,
    outputWidth,
    0.96,
    options,
  );
  const initialExportBytes = blob.size;
  const needsCompression =
    blob.size > MARKETING_SHOWCASE_MAX_BYTES;

  if (needsCompression) {
    const widths = [
      outputWidth,
      1400,
      options.exportMinWidth,
    ].filter(
      (width, index, values) =>
        width <= outputWidth &&
        values.indexOf(width) === index,
    );
    const qualities = [0.88, 0.8, 0.72, 0.64, 0.56];

    for (const width of widths) {
      outputWidth = width;
      for (const quality of qualities) {
        blob = await renderCrop(
          image,
          crop,
          outputWidth,
          quality,
          options,
        );
        if (blob.size <= MARKETING_SHOWCASE_MAX_BYTES)
          break;
      }
      if (blob.size <= MARKETING_SHOWCASE_MAX_BYTES) break;
    }
  }

  if (blob.size > MARKETING_SHOWCASE_MAX_BYTES) {
    throw new Error(
      'The cropped image could not be reduced below 5 MB. Try a less detailed source image.',
    );
  }

  const baseName =
    source.file.name.replace(/\.[^.]+$/, '') ||
    'marketing-showcase';
  const file = new File([blob], `${baseName}-${options.fileSuffix}.webp`, {
    type: 'image/webp',
    lastModified: Date.now(),
  });

  return {
    file,
    width: outputWidth,
    height: Math.round(outputWidth / options.aspectRatio),
    sourceBytes: source.file.size,
    initialExportBytes,
    compressed: needsCompression,
  };
}

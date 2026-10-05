export type DriverDocumentCropPresetKey =
  'license' | 'cof' | 'insurance' | 'profilePicture';

export interface DriverDocumentCropPreset {
  key: DriverDocumentCropPresetKey;
  aspectRatio: number; // width / height (e.g. 16/10 = 1.6 for license, 1 for square badges)
  title: string;
  subtitle: string;
  targetWidth: number;
  targetHeight: number;
  maxBytes: number;
  badgeLabel: string;
}

export const DRIVER_DOCUMENT_PRESETS: Record<
  DriverDocumentCropPresetKey,
  DriverDocumentCropPreset
> = {
  license: {
    key: 'license',
    aspectRatio: 16 / 10,
    title: "Crop Driver's License",
    subtitle:
      "Drag to reposition and use zoom or rotation to frame a clear 16:10 scan of the driver's license.",
    targetWidth: 1600,
    targetHeight: 1000,
    maxBytes: 2 * 1024 * 1024,
    badgeLabel: "Driver's License (16:10)",
  },
  cof: {
    key: 'cof',
    aspectRatio: 1,
    title: 'Crop Certificate of Fitness (COF)',
    subtitle:
      'Drag to reposition and use zoom or rotation to frame the 1:1 Certificate of Fitness badge.',
    targetWidth: 1200,
    targetHeight: 1200,
    maxBytes: 2 * 1024 * 1024,
    badgeLabel: 'COF Badge (1:1)',
  },
  insurance: {
    key: 'insurance',
    aspectRatio: 1,
    title: 'Crop Insurance Badge',
    subtitle:
      'Drag to reposition and use zoom or rotation to frame the 1:1 Insurance badge / certificate.',
    targetWidth: 1200,
    targetHeight: 1200,
    maxBytes: 2 * 1024 * 1024,
    badgeLabel: 'Insurance Badge (1:1)',
  },
  profilePicture: {
    key: 'profilePicture',
    aspectRatio: 1,
    title: 'Crop Driver Profile Picture',
    subtitle:
      'Drag to center and zoom on the driver’s face for their official driver profile picture.',
    targetWidth: 800,
    targetHeight: 800,
    maxBytes: 2 * 1024 * 1024,
    badgeLabel: 'Profile Photo (1:1)',
  },
};

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'image/bmp',
]);
const ALLOWED_IMAGE_EXTENSIONS =
  /\.(jpe?g|png|webp|gif|bmp)$/i;

export interface DocumentImageSource {
  file: File;
  objectUrl: string;
  width: number;
  height: number;
}

export interface DocumentCropPosition {
  x: number; // -100 to 100
  y: number; // -100 to 100
  zoom: number; // 1 to maximumZoom
}

export type DocumentRotation = 0 | 90 | 180 | 270;

export interface DocumentCropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ProcessedDocumentImage {
  file: File;
  previewUrl: string;
  width: number;
  height: number;
  sourceBytes: number;
  outputBytes: number;
  compressed: boolean;
}

function clamp(
  value: number,
  minimum: number,
  maximum: number,
): number {
  return Math.min(maximum, Math.max(minimum, value));
}

export function formatDocumentBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024)
    return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function validateDocumentImageFile(
  file: File,
): string | null {
  if (
    !ALLOWED_IMAGE_TYPES.has(file.type.toLowerCase()) &&
    !ALLOWED_IMAGE_EXTENSIONS.test(file.name)
  ) {
    return 'Select a valid image file (JPEG, PNG, WebP, GIF, BMP).';
  }

  if (file.size <= 0) {
    return 'The selected image file is empty.';
  }

  // 15MB source image limit for memory safety in browser canvas
  if (file.size > 15 * 1024 * 1024) {
    return 'Source image file is too large (over 15MB). Please choose a smaller photo.';
  }

  return null;
}

export async function prepareDocumentImageSource(
  file: File,
): Promise<DocumentImageSource> {
  const fileError = validateDocumentImageFile(file);
  if (fileError) throw new Error(fileError);

  const objectUrl = URL.createObjectURL(file);
  try {
    const dimensions = await new Promise<{
      width: number;
      height: number;
    }>((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        if (
          image.naturalWidth < 10 ||
          image.naturalHeight < 10
        ) {
          reject(
            new Error(
              'The selected image is too small or corrupted.',
            ),
          );
        } else {
          resolve({
            width: image.naturalWidth,
            height: image.naturalHeight,
          });
        }
      };
      image.onerror = () =>
        reject(
          new Error(
            'The selected file is not a valid, decodable image.',
          ),
        );
      image.src = objectUrl;
    });

    return { file, objectUrl, ...dimensions };
  } catch (error) {
    URL.revokeObjectURL(objectUrl);
    throw error;
  }
}

export const prepareDriverDocumentImageSource =
  prepareDocumentImageSource;

export function maximumDocumentCropZoom(
  width: number,
  height: number,
): number {
  return Math.max(
    1,
    Math.min(4, Math.max(width / 200, height / 200)),
  );
}

export function calculateEffectiveDimensions(
  width: number,
  height: number,
  rotation: DocumentRotation,
): { width: number; height: number } {
  return rotation === 90 || rotation === 270
    ? { width: height, height: width }
    : { width, height };
}

export function calculateDocumentCropRect(
  width: number,
  height: number,
  position: DocumentCropPosition,
  aspectRatio: number,
  rotation: DocumentRotation = 0,
): DocumentCropRect {
  const effective = calculateEffectiveDimensions(
    width,
    height,
    rotation,
  );
  const sourceRatio = effective.width / effective.height;

  const baseWidth =
    sourceRatio >= aspectRatio
      ? effective.height * aspectRatio
      : effective.width;
  const baseHeight = baseWidth / aspectRatio;

  const maxZoom = maximumDocumentCropZoom(
    effective.width,
    effective.height,
  );
  const zoom = clamp(position.zoom, 1, maxZoom);

  const cropWidth = baseWidth / zoom;
  const cropHeight = baseHeight / zoom;

  const horizontalTravel =
    (effective.width - cropWidth) / 2;
  const verticalTravel =
    (effective.height - cropHeight) / 2;

  const x =
    horizontalTravel -
    (clamp(position.x, -100, 100) / 100) * horizontalTravel;
  const y =
    verticalTravel -
    (clamp(position.y, -100, 100) / 100) * verticalTravel;

  return { x, y, width: cropWidth, height: cropHeight };
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob)
          reject(new Error('Canvas export failed'));
        else resolve(blob);
      },
      mimeType,
      quality,
    );
  });
}

export async function exportDriverDocumentCrop(
  source: DocumentImageSource,
  position: DocumentCropPosition,
  presetKey: DriverDocumentCropPresetKey,
  rotation: DocumentRotation = 0,
): Promise<ProcessedDocumentImage> {
  const preset = DRIVER_DOCUMENT_PRESETS[presetKey];
  const crop = calculateDocumentCropRect(
    source.width,
    source.height,
    position,
    preset.aspectRatio,
    rotation,
  );

  const targetWidth = Math.min(
    preset.targetWidth,
    Math.max(800, Math.round(crop.width)),
  );
  const targetHeight = Math.round(
    targetWidth / preset.aspectRatio,
  );

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx)
    throw new Error(
      'Browser canvas is not supported in this environment.',
    );

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Create an offscreen rotated canvas if rotation != 0
  const effective = calculateEffectiveDimensions(
    source.width,
    source.height,
    rotation,
  );
  const rotatedCanvas = document.createElement('canvas');
  rotatedCanvas.width = effective.width;
  rotatedCanvas.height = effective.height;
  const rotCtx = rotatedCanvas.getContext('2d');
  if (!rotCtx)
    throw new Error(
      'Could not create transformation canvas.',
    );

  rotCtx.save();
  if (rotation === 90) {
    rotCtx.translate(effective.width, 0);
    rotCtx.rotate((90 * Math.PI) / 180);
  } else if (rotation === 180) {
    rotCtx.translate(effective.width, effective.height);
    rotCtx.rotate((180 * Math.PI) / 180);
  } else if (rotation === 270) {
    rotCtx.translate(0, effective.height);
    rotCtx.rotate((270 * Math.PI) / 180);
  }

  // Draw source image to rotated canvas
  const imgElement = await new Promise<HTMLImageElement>(
    (resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () =>
        reject(
          new Error('Failed to load image for cropping.'),
        );
      img.src = source.objectUrl;
    },
  );

  rotCtx.drawImage(imgElement, 0, 0);
  rotCtx.restore();

  // Draw cropped slice onto destination canvas
  ctx.drawImage(
    rotatedCanvas,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    0,
    0,
    targetWidth,
    targetHeight,
  );

  // Attempt JPEG export first with high quality
  const quality = 0.92;
  let blob = await canvasToBlob(
    canvas,
    'image/jpeg',
    quality,
  );
  let compressed = false;

  // Compress if larger than preset maxBytes (2MB)
  if (blob.size > preset.maxBytes) {
    compressed = true;
    const qualitySteps = [0.85, 0.76, 0.68, 0.6, 0.5];
    for (const q of qualitySteps) {
      blob = await canvasToBlob(canvas, 'image/jpeg', q);
      if (blob.size <= preset.maxBytes) break;
    }
  }

  if (blob.size > preset.maxBytes) {
    throw new Error(
      `The cropped document could not be compressed under ${formatDocumentBytes(preset.maxBytes)}. Try zooming into the badge or license.`,
    );
  }

  const baseName =
    source.file.name.replace(/\.[^.]+$/, '') ||
    `driver-${presetKey}`;
  const fileName = `${baseName}-cropped.jpg`;
  const file = new File([blob], fileName, {
    type: 'image/jpeg',
    lastModified: Date.now(),
  });

  const previewUrl = URL.createObjectURL(blob);

  return {
    file,
    previewUrl,
    width: targetWidth,
    height: targetHeight,
    sourceBytes: source.file.size,
    outputBytes: blob.size,
    compressed,
  };
}

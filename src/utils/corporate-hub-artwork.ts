import type {
  CorporateHubArtworkTextTones,
  CorporateHubTextTone,
} from '../types';

const SAMPLE_WIDTH = 200;
const SAMPLE_HEIGHT = 100;
const TEXT_PRIMARY_RGB = [20, 20, 20] as const;
const WHITE_RGB = [255, 255, 255] as const;

interface NormalizedSampleRegion {
  x: number;
  y: number;
  width: number;
  height: number;
}

// These regions mirror the Rider card's top-left company name and bottom-left metric.
// The uploaded 2:1 artwork is sampled after cropping/export, not from the source image.
const HEADER_SAMPLE_REGION: NormalizedSampleRegion = {
  x: 0.03,
  y: 0.16,
  width: 0.52,
  height: 0.24,
};

const METRIC_SAMPLE_REGION: NormalizedSampleRegion = {
  x: 0.03,
  y: 0.62,
  width: 0.52,
  height: 0.28,
};

function srgbChannelToLinear(channel: number): number {
  const normalized = channel / 255;
  return normalized <= 0.04045
    ? normalized / 12.92
    : ((normalized + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(
  red: number,
  green: number,
  blue: number,
): number {
  return (
    0.2126 * srgbChannelToLinear(red) +
    0.7152 * srgbChannelToLinear(green) +
    0.0722 * srgbChannelToLinear(blue)
  );
}

function contrastRatio(
  firstLuminance: number,
  secondLuminance: number,
): number {
  const lighter = Math.max(firstLuminance, secondLuminance);
  const darker = Math.min(firstLuminance, secondLuminance);
  return (lighter + 0.05) / (darker + 0.05);
}

const TEXT_PRIMARY_LUMINANCE = relativeLuminance(
  ...TEXT_PRIMARY_RGB,
);
const WHITE_LUMINANCE = relativeLuminance(...WHITE_RGB);

export function selectCorporateHubTextTone(
  backgroundLuminance: number,
): CorporateHubTextTone {
  const darkContrast = contrastRatio(
    backgroundLuminance,
    TEXT_PRIMARY_LUMINANCE,
  );
  const lightContrast = contrastRatio(
    backgroundLuminance,
    WHITE_LUMINANCE,
  );
  return darkContrast >= lightContrast ? 'dark' : 'light';
}

function sampleRegionLuminance(
  pixels: ImageData,
  region: NormalizedSampleRegion,
): number {
  const startX = Math.floor(region.x * pixels.width);
  const startY = Math.floor(region.y * pixels.height);
  const endX = Math.ceil(
    (region.x + region.width) * pixels.width,
  );
  const endY = Math.ceil(
    (region.y + region.height) * pixels.height,
  );
  let luminanceTotal = 0;
  let sampledPixels = 0;

  for (let y = startY; y < endY; y += 1) {
    for (let x = startX; x < endX; x += 1) {
      const offset = (y * pixels.width + x) * 4;
      luminanceTotal += relativeLuminance(
        pixels.data[offset],
        pixels.data[offset + 1],
        pixels.data[offset + 2],
      );
      sampledPixels += 1;
    }
  }

  if (sampledPixels === 0) {
    throw new Error(
      'The artwork text regions could not be sampled.',
    );
  }

  return luminanceTotal / sampledPixels;
}

function loadArtwork(
  file: File,
): Promise<HTMLImageElement> {
  const objectUrl = URL.createObjectURL(file);
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new Error(
          'The cropped artwork could not be decoded for contrast analysis.',
        ),
      );
    };
    image.src = objectUrl;
  });
}

export async function analyzeCorporateHubArtwork(
  file: File,
): Promise<CorporateHubArtworkTextTones> {
  const image = await loadArtwork(file);
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  const context = canvas.getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  });
  if (!context) {
    throw new Error(
      'This browser does not support artwork contrast analysis.',
    );
  }

  context.drawImage(
    image,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  const pixels = context.getImageData(
    0,
    0,
    canvas.width,
    canvas.height,
  );

  return {
    headerTextTone: selectCorporateHubTextTone(
      sampleRegionLuminance(pixels, HEADER_SAMPLE_REGION),
    ),
    metricTextTone: selectCorporateHubTextTone(
      sampleRegionLuminance(pixels, METRIC_SAMPLE_REGION),
    ),
  };
}

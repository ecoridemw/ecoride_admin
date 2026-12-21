import { LICENSE_PLATE_COLOR_OPTIONS } from '../utils/selector-options';

const plateColorLookup: Record<string, string> = {
  black: '#111827',
  white: '#ffffff',
  red: '#dc2626',
  blue: '#2196f3',
  yellow: '#facc15',
};

const knownPlateColorPairs: Record<string, [string, string]> = {
  blackyellow: ['black', 'yellow'],
  blackwhite: ['black', 'white'],
  redwhite: ['red', 'white'],
  bluewhite: ['blue', 'white'],
};

// Logic to parse license plate color input and determine appropriate colors for display on the driver report PDF
function parsePlateColorToken(token?: string | null) {
  if (!token) return null;
  return plateColorLookup[token.trim().toLowerCase()] ?? null;
}

// Logic to handle various formats of license plate color input
function getPlateColorTokens(raw?: string | null): [string, string] | null {
  const normalized = raw?.trim().toLowerCase();
  if (!normalized) return null;

  const compact = normalized.replace(/[^a-z]/g, '');
  if (knownPlateColorPairs[compact]) {
    return knownPlateColorPairs[compact];
  }

  const separated = normalized.split(/[\s/|,_-]+/).filter(Boolean);
  if (separated.length >= 2) {
    return [separated[0], separated[1]];
  }

  return null;
}

// Given a raw license plate color input, attempt to determine the most likely background and text colors
// for the license plate display on the driver report PDF
function getLicensePlatePalette(raw?: string | null) {
  const tokens = getPlateColorTokens(raw);
  const borderAndTextColor =
    parsePlateColorToken(tokens?.[0]) ?? plateColorLookup.black;
  const backgroundColor =
    parsePlateColorToken(tokens?.[1]) ?? plateColorLookup.yellow;

  return {
    backgroundColor,
    borderColor: borderAndTextColor,
    textColor: borderAndTextColor,
  };
}

// Logic to split license plate into multiple lines and calculate appropriate width based on longest line
function splitLicensePlateLines(licensePlate?: string | null) {
  const raw = licensePlate?.trim() ?? '';
  if (!raw) return [];

  const segments = raw.match(/[A-Za-z]+|[0-9]+/g);
  if (!segments || segments.length === 0) return [raw];
  if (segments.length === 1) return segments;

  return [segments[0], segments.slice(1).join(' ')];
}

function getLicensePlateWidth(lines: string[]) {
  const longestLineLength = lines.reduce(
    (longest, line) => Math.max(longest, line.length),
    0,
  );
  const relativeWidth = longestLineLength <= 4 ? 1 : longestLineLength / 4;
  return Math.min(220, 120 * Math.sqrt(relativeWidth));
}

// Logic to estimate license plate width and split into multiple lines if it contains both letters and numbers,
// to improve readability and better utilize space on the driver report PDF
function formatLicensePlateColorLabel(raw?: string | null) {
  if (!raw) return 'Plate color unavailable';

  const fromOptions = LICENSE_PLATE_COLOR_OPTIONS.find(
    (option) => option.value === raw,
  )?.label;
  if (fromOptions) return fromOptions;

  const tokens = getPlateColorTokens(raw);
  if (!tokens) return raw;

  return `${tokens[0].charAt(0).toUpperCase()}${tokens[0].slice(1)} / ${tokens[1].charAt(0).toUpperCase()}${tokens[1].slice(1)}`;
}

// Given a license plate color string, determine the appropriate background, border,
// and text colors to ensure good contrast and readability. The function is designed to
// handle various input formats for the license plate color
export function LicensePlateDisplay({
  licensePlate,
  licensePlateColor,
  compact = false,
}: {
  licensePlate?: string | null;
  compact?: boolean;
  licensePlateColor?: string | null;
}) {
  const zoom = compact ? 0.63 : undefined;
  const lines = splitLicensePlateLines(licensePlate);

  if (lines.length === 0) {
    return (
      <div style={{ zoom }} className="flex h-14 w-24 shrink-0 items-center justify-center rounded-[10px] border border-dashed border-border bg-muted px-2 text-center text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
        No plate
      </div>
    );
  }

  const palette = getLicensePlatePalette(licensePlateColor);
  const plateWidth = getLicensePlateWidth(lines);

  return (
    <div
      className="flex shrink-0 items-center justify-center overflow-hidden rounded-[8px] border-[4px] p-1 shadow-sm"
      style={{
        zoom,
        width: `${plateWidth}px`,
        maxWidth: '220px',
        backgroundColor: palette.backgroundColor,
        borderColor: palette.borderColor,
      }}
      aria-label={`License plate ${licensePlate}`}
      title={`${licensePlate} • ${formatLicensePlateColorLabel(licensePlateColor)}`}
    >
      <div className="flex w-full flex-col items-center justify-center">
        {lines.map((line) => (
          <span
            key={`${licensePlate}-${line}`}
            className="block max-w-full truncate text-center text-3xl font-black uppercase"
            style={{
              color: palette.textColor,
              lineHeight: 0.9,
              fontFamily: '"Chakra Petch", sans-serif',
              fontWeight: 700,
              letterSpacing: '0.06em',
            }}
          >
            {line}
          </span>
        ))}
      </div>
    </div>
  );
}

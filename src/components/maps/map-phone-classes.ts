// Phone sizing for Leaflet controls and markers (below the `sm` breakpoint, 640px).
// Leaflet draws its zoom buttons at 30px and its attribution links at 14px; the phone
// scale needs 44px targets. The variants are scoped to the map container, so desktop
// keeps Leaflet's defaults.
export const PHONE_MAP_CONTROLS = [
  'max-sm:[&_.leaflet-bar_a]:!h-11',
  'max-sm:[&_.leaflet-bar_a]:!w-11',
  'max-sm:[&_.leaflet-bar_a]:!text-base',
  'max-sm:[&_.leaflet-bar_a]:!leading-[44px]',
  'max-sm:[&_.leaflet-control-attribution]:!text-xs',
  'max-sm:[&_.leaflet-control-attribution]:!leading-4',
  'max-sm:[&_.leaflet-control-attribution_a]:inline-flex',
  'max-sm:[&_.leaflet-control-attribution_a]:min-h-11',
  'max-sm:[&_.leaflet-control-attribution_a]:items-center',
].join(' ');

const PHONE_MARKER_SIZE = 44;

/** True below the `sm` breakpoint, where markers need a 44px touch box. */
function isPhoneViewport(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(max-width: 639px)').matches
  );
}

/**
 * Leaflet marker box for a marker drawn at `size` px. On phones the box grows to 44px
 * and the drawn marker stays centred in it, so the touch target is 44px and the look
 * does not change. Desktop keeps `size`.
 */
export function markerBox(size: number): {
  iconSize: [number, number];
  iconAnchor: [number, number];
  shellClass: string;
} {
  const box = isPhoneViewport() ? Math.max(size, PHONE_MARKER_SIZE) : size;
  return {
    iconSize: [box, box],
    iconAnchor: [box / 2, box / 2],
    shellClass: box > size ? 'grid place-items-center' : '',
  };
}

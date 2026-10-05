export type LeafletTileConfig = {
  url: string;
  attribution: string;
  background: string;
};

export type MapTileProvider = 'openstreetmap' | 'google';

export function getMapTileProvider(): MapTileProvider | null {
  const value =
    import.meta.env.VITE_MAP_TILE_PROVIDER?.trim().toLowerCase() ||
    'openstreetmap';
  return value === 'openstreetmap' || value === 'google'
    ? value
    : null;
}

export const googleMapsTilesApiKey =
  import.meta.env.VITE_GOOGLE_MAPS_TILES_API_KEY?.trim() ??
  '';
export const cartoBasemapsApiKey =
  import.meta.env.VITE_CARTO_BASEMAPS_API_KEY?.trim() ?? '';

const OPEN_STREET_MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const LIGHT_TILE_CONFIG: LeafletTileConfig = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: OPEN_STREET_MAP_ATTRIBUTION,
  background: '#f3f4f6',
};

const DARK_TILE_CONFIG: LeafletTileConfig = {
  url: `https://basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(cartoBasemapsApiKey)}`,
  attribution: `${OPEN_STREET_MAP_ATTRIBUTION} &copy; <a href="https://carto.com/attributions">CARTO</a>`,
  background: '#080c15',
};

export function getLeafletTileConfig(
  isDarkMode: boolean,
): LeafletTileConfig {
  return isDarkMode ? DARK_TILE_CONFIG : LIGHT_TILE_CONFIG;
}

export type LeafletTileConfig = {
  url: string;
  attribution: string;
  background: string;
};

const OPEN_STREET_MAP_ATTRIBUTION = '&copy; OpenStreetMap contributors';

const LIGHT_TILE_CONFIG: LeafletTileConfig = {
  url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: OPEN_STREET_MAP_ATTRIBUTION,
  background: '#f3f4f6',
};

const DARK_TILE_CONFIG: LeafletTileConfig = {
  url: 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  attribution: `${OPEN_STREET_MAP_ATTRIBUTION} &copy; CARTO`,
  background: '#080c15',
};

export function getLeafletTileConfig(isDarkMode: boolean): LeafletTileConfig {
  return isDarkMode ? DARK_TILE_CONFIG : LIGHT_TILE_CONFIG;
}

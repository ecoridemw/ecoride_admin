/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_HUB_URL?: string;
  readonly VITE_HUB_API_URL?: string;
  /** Public origin of the Live Chat Worker. Never a secret. */
  readonly VITE_LIVE_CHAT_URL?: string;
  readonly VITE_GOOGLE_MAPS_API_KEY?: string;
  readonly VITE_MAP_TILE_PROVIDER?: 'openstreetmap' | 'google';
  readonly VITE_GOOGLE_MAPS_TILES_API_KEY?: string;
  readonly VITE_CARTO_BASEMAPS_API_KEY?: string;
  readonly VITE_PORTAL_SCOPE?: 'operations' | 'corporate';
  readonly VITE_CORPORATE_PORTAL_HOST?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

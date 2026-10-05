import { googleMapsTilesApiKey } from './map-tiles';

export type GoogleTileSession = {
  session: string;
  expiresAt: number;
};
export type TileViewport = {
  north: number;
  south: number;
  east: number;
  west: number;
  zoom: number;
};

export async function createGoogleTileSession(
  isDarkMode: boolean,
  signal: AbortSignal,
): Promise<GoogleTileSession> {
  if (!googleMapsTilesApiKey)
    throw new Error(
      'Google basemap key is not configured.',
    );
  const response = await fetch(
    `https://tile.googleapis.com/v1/createSession?key=${encodeURIComponent(googleMapsTilesApiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal,
      body: JSON.stringify({
        mapType: 'roadmap',
        language: 'en-US',
        region: 'MW',
        ...(isDarkMode
          ? {
              styles: [
                {
                  elementType: 'geometry',
                  stylers: [{ color: '#080c15' }],
                },
                {
                  elementType: 'labels.text.fill',
                  stylers: [{ color: '#a9b4c7' }],
                },
                {
                  elementType: 'labels.text.stroke',
                  stylers: [{ color: '#080c15' }],
                },
                {
                  featureType: 'road',
                  elementType: 'geometry',
                  stylers: [{ color: '#374151' }],
                },
                {
                  featureType: 'water',
                  elementType: 'geometry',
                  stylers: [{ color: '#172536' }],
                },
              ],
            }
          : {}),
      }),
    },
  );
  if (!response.ok)
    throw new Error(
      'Google basemap session is unavailable.',
    );
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== 'object' ||
    !('session' in data) ||
    typeof data.session !== 'string' ||
    !data.session ||
    !('expiry' in data) ||
    typeof data.expiry !== 'string' ||
    !Number.isFinite(Number(data.expiry)) ||
    Number(data.expiry) * 1000 <= Date.now() + 60_000 ||
    !('tileWidth' in data) ||
    data.tileWidth !== 256 ||
    !('tileHeight' in data) ||
    data.tileHeight !== 256
  ) {
    throw new Error('Google basemap session is invalid.');
  }
  return {
    session: data.session,
    expiresAt: Number(data.expiry) * 1000,
  };
}

export function googleTileUrl(session: string): string {
  return `https://tile.googleapis.com/v1/2dtiles/{z}/{x}/{y}?session=${encodeURIComponent(session)}&key=${encodeURIComponent(googleMapsTilesApiKey)}`;
}

export async function getGoogleViewportAttribution(
  session: string,
  viewport: TileViewport,
  signal: AbortSignal,
): Promise<string> {
  const params = new URLSearchParams({
    session,
    key: googleMapsTilesApiKey,
  });
  Object.entries(viewport).forEach(([name, value]) =>
    params.set(name, String(value)),
  );
  const response = await fetch(
    `https://tile.googleapis.com/tile/v1/viewport?${params}`,
    { signal },
  );
  if (!response.ok)
    throw new Error('Basemap attribution is unavailable.');
  const data: unknown = await response.json();
  if (
    !data ||
    typeof data !== 'object' ||
    !('copyright' in data) ||
    typeof data.copyright !== 'string' ||
    !data.copyright
  ) {
    throw new Error('Basemap attribution is invalid.');
  }
  return data.copyright.replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character] ?? character,
  );
}

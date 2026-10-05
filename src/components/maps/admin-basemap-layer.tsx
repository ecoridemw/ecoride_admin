import {
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { useQuery } from '@tanstack/react-query';
import { TileLayer, useMap } from 'react-leaflet';
import type L from 'leaflet';
import {
  cartoBasemapsApiKey,
  getLeafletTileConfig,
  getMapTileProvider,
  googleMapsTilesApiKey,
} from '../../utils/map-tiles';
import {
  createGoogleTileSession,
  getGoogleViewportAttribution,
  googleTileUrl,
  type TileViewport,
} from '../../utils/google-map-tiles';

function AdminBasemapLayer({
  isDarkMode,
}: {
  isDarkMode: boolean;
}) {
  const map = useMap();
  const provider = getMapTileProvider();
  const tileRef = useRef<L.TileLayer>(null);
  const [tileError, setTileError] = useState(false);
  const [viewport, setViewport] =
    useState<TileViewport | null>(null);
  const tileConfig = getLeafletTileConfig(isDarkMode);
  const session = useQuery({
    queryKey: ['google-tile-session', isDarkMode],
    queryFn: ({ signal }) =>
      createGoogleTileSession(isDarkMode, signal),
    enabled:
      provider === 'google' &&
      Boolean(googleMapsTilesApiKey),
    placeholderData: (previous) => previous,
    staleTime: (query) =>
      Math.max(
        0,
        (query.state.data?.expiresAt ?? 0) -
          query.state.dataUpdatedAt -
          60_000,
      ),
    refetchInterval: (query) =>
      query.state.status === 'error'
        ? 60_000
        : Math.max(
            1000,
            (query.state.data?.expiresAt ??
              Date.now() + 120_000) -
              Date.now() -
              60_000,
          ),
    retry: 1,
  });

  useEffect(() => {
    if (provider !== 'google') return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      timer = undefined;
      const bounds = map.getBounds();
      const zoom = Math.round(map.getZoom());
      const northWest = map
        .project(bounds.getNorthWest(), zoom)
        .divideBy(256)
        .floor()
        .multiplyBy(256);
      const southEast = map
        .project(bounds.getSouthEast(), zoom)
        .divideBy(256)
        .ceil()
        .multiplyBy(256);
      const topLeft = map.unproject(northWest, zoom);
      const bottomRight = map.unproject(southEast, zoom);
      const wrap = (longitude: number) =>
        ((((longitude + 180) % 360) + 360) % 360) - 180;
      const next = {
        north: Math.min(85.051128, topLeft.lat),
        south: Math.max(-85.051128, bottomRight.lat),
        east:
          bottomRight.lng - topLeft.lng >= 360
            ? 179.999999
            : wrap(bottomRight.lng),
        west:
          bottomRight.lng - topLeft.lng >= 360
            ? -179.999999
            : wrap(topLeft.lng),
        zoom,
      };
      setViewport((previous) =>
        previous &&
        Object.entries(next).every(
          ([name, value]) =>
            previous[name as keyof TileViewport] === value,
        )
          ? previous
          : next,
      );
    };
    const schedule = () => {
      timer ??= setTimeout(update, 500);
    };
    update();
    map.on('moveend', schedule);
    return () => {
      map.off('moveend', schedule);
      clearTimeout(timer);
    };
  }, [map, provider]);

  const attribution = useQuery({
    queryKey: [
      'google-tile-attribution',
      session.data?.session,
      viewport,
    ],
    queryFn: ({ signal }) => {
      if (!session.data || !viewport)
        throw new Error('Basemap is not ready.');
      return getGoogleViewportAttribution(
        session.data.session,
        viewport,
        signal,
      );
    },
    enabled:
      provider === 'google' &&
      Boolean(session.data && viewport),
    staleTime: 60_000,
    gcTime: 60_000,
    retry: 1,
  });
  const [copyright, setCopyright] = useState('');
  useEffect(() => {
    if (attribution.data) setCopyright(attribution.data);
  }, [attribution.data]);
  const googleAttribution = `Basemap: <span style="font-family:Arial,sans-serif;font-size:12px;white-space:nowrap">Google Maps</span> | ${copyright}`;
  const configured =
    provider === 'google'
      ? Boolean(googleMapsTilesApiKey)
      : provider === 'openstreetmap' &&
        (!isDarkMode || Boolean(cartoBasemapsApiKey));
  const url =
    provider === 'google'
      ? session.data
        ? googleTileUrl(session.data.session)
        : ''
      : tileConfig.url;
  useEffect(() => {
    setTileError(false);
  }, [url]);
  const handlers = useMemo(
    () => ({ tileerror: () => setTileError(true) }),
    [],
  );
  const failed =
    !configured ||
    session.isError ||
    attribution.isError ||
    tileError;

  return (
    <>
      {configured &&
        url &&
        (provider !== 'google' || copyright) && (
          <TileLayer
            ref={tileRef}
            url={url}
            attribution={
              provider === 'google'
                ? googleAttribution
                : tileConfig.attribution
            }
            maxZoom={provider === 'google' ? 22 : 19}
            keepBuffer={0}
            eventHandlers={handlers}
          />
        )}
      {failed &&
        createPortal(
          <div
            role="alert"
            className="absolute right-3 top-16 z-[1000] max-w-sm rounded-lg border border-border bg-card p-3 shadow-lg"
          >
            <p className="text-sm font-medium text-foreground">
              Basemap unavailable
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {configured
                ? 'Unable to load map tiles. Live overlays remain available.'
                : 'Check the configured basemap provider and its browser API key.'}
            </p>
            {configured && (
              <button
                type="button"
                className="btn-secondary mt-3 text-xs"
                onClick={() => {
                  setTileError(false);
                  tileRef.current?.redraw();
                  if (provider === 'google') {
                    if (session.isError)
                      void session.refetch();
                    else void attribution.refetch();
                  }
                }}
              >
                Retry basemap
              </button>
            )}
          </div>,
          map.getContainer(),
        )}
    </>
  );
}

export default memo(AdminBasemapLayer);

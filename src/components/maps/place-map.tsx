import { memo, useMemo } from 'react';
import { Circle, MapContainer, Marker, Tooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { AdminPlaceDetail } from '../../types';
import { useDarkMode } from '../../hooks/use-dark-mode';
import { getLeafletTileConfig } from '../../utils/map-tiles';
import AdminBasemapLayer from './admin-basemap-layer';
import { PHONE_MAP_CONTROLS, markerBox } from './map-phone-classes';

/** The endpoint marker of the ride route map, with a number or without text. */
function placeIcon(kind: 'destination' | 'stop', symbol: string): L.DivIcon {
  const box = markerBox(30);
  return L.divIcon({
    className: `admin-route-endpoint-shell ${box.shellClass}`.trim(),
    html: `<span class="admin-route-endpoint admin-route-endpoint--${kind}" aria-hidden="true">${symbol}</span>`,
    iconAnchor: box.iconAnchor,
    iconSize: box.iconSize,
  });
}

function PlaceMap({
  place,
  radius,
}: {
  place: AdminPlaceDetail;
  radius: number;
}) {
  const isDarkMode = useDarkMode();
  const { latitude, longitude, suggestions } = place;
  const center = useMemo<[number, number]>(
    () => [latitude, longitude],
    [latitude, longitude],
  );
  const pin = useMemo(() => placeIcon('destination', ''), []);
  const names = useMemo(
    () =>
      suggestions.map((item, index) => ({
        ...item,
        key: `${item.source}-${index}`,
        position: [item.latitude, item.longitude] as [number, number],
        icon: placeIcon('stop', String(index + 1)),
      })),
    [suggestions],
  );
  return (
    <div className="h-[280px] max-sm:h-[220px] shrink-0 border-y border-border -mx-6 max-sm:-mx-gutter">
      <MapContainer
        center={center}
        zoom={17}
        className={`admin-live-map h-full w-full ${PHONE_MAP_CONTROLS}`}
        style={{ background: getLeafletTileConfig(isDarkMode).background }}
      >
        <AdminBasemapLayer isDarkMode={isDarkMode} />
        <Circle
          center={center}
          radius={radius}
          pathOptions={{
            color: 'hsl(var(--primary))',
            weight: 2,
            fillOpacity: 0.12,
          }}
        />
        {names.map((item) => (
          <Marker
            key={item.key}
            position={item.position}
            icon={item.icon}
            title={item.name}
            alt={item.name}
          >
            <Tooltip>{item.name}</Tooltip>
          </Marker>
        ))}
        <Marker
          position={center}
          icon={pin}
          zIndexOffset={1000}
          title="This place"
          alt="This place"
        />
      </MapContainer>
    </div>
  );
}

/** Typing a name must not redraw the map. */
export default memo(PlaceMap);

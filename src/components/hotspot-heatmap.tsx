import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Polygon, useMap, Popup } from 'react-leaflet';
import { useQuery } from '@tanstack/react-query';
import { buildHotspotsForRange, getHotspotVisualization } from '../api';
import { DateInputField, SelectorMenu } from './index';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { HotspotVisualizationRequest, HotspotHexagon } from '../api';
import 'leaflet/dist/leaflet.css';

// ─── City configuration ──────────────────────────────────────────────────────
// Each city has a center for initial fly-to and a zoom level that fits the
// urban core within the 500px map pane. These must match the server-side
// CityBboxes dictionary in HotspotVisualizationService.cs.
type CityKey = 'blantyre' | 'lilongwe' | 'zomba' | 'mzuzu' | 'mangochi';

interface CityConfig {
  key: CityKey;
  label: string;
  center: [number, number];
  zoom: number;
}

// cityConfigs is used for both rendering city toggle buttons and as the source of truth for map fly-to centers/zooms.
const cityConfigs: CityConfig[] = [
  { key: 'blantyre', label: 'Blantyre', center: [-15.786, 35.005], zoom: 13 },
  { key: 'lilongwe', label: 'Lilongwe', center: [-13.962, 33.779], zoom: 13 },
  { key: 'zomba', label: 'Zomba', center: [-15.386, 35.338], zoom: 14 },
  { key: 'mzuzu', label: 'Mzuzu', center: [-11.455, 34.018], zoom: 14 },
  { key: 'mangochi', label: 'Mangochi', center: [-14.479, 35.264], zoom: 14 },
];

// Convert H3 boundary from backend to Leaflet positions.
// Returns null if boundary is empty (caller should skip or warn).
function hexToPolygon(hex: HotspotHexagon): [number, number][] | null {
  if (hex.boundary && hex.boundary.length > 1) {
    return hex.boundary.map((point) => [point[0], point[1]] as [number, number]);
  }
  return null;
}

// Fly the map to the selected city center + zoom whenever the city changes.
// On initial mount it uses flyTo so the transition is instant (no animation delay).
function FlyToCity({ city }: { city: CityConfig }) {
  const map = useMap();
  const prevCityKey = useRef<CityKey | null>(null);
  useEffect(() => {
    if (prevCityKey.current === city.key) return;
    prevCityKey.current = city.key;
    map.flyTo(city.center, city.zoom, { duration: 1.0 });
  }, [city, map]);
  return null;
}

// The main component? no this is a data shape fro the component builder
interface HotspotHeatmapProps {
  className?: string;
  defaultCenter?: [number, number];
  defaultZoom?: number;
}

const hotspotMetricOptions = [
  { value: 'weighted_demand', label: 'Weighted Demand' },
  { value: 'completed_ride_count', label: 'Completed Rides' },
  { value: 'estimate_intent_count', label: 'Estimate Intents' },
  { value: 'total_earnings', label: 'Total Earnings' },
  { value: 'total_km', label: 'Total Distance' },
  { value: 'avg_earnings', label: 'Avg Earnings' },
  { value: 'avg_km', label: 'Avg Distance' },
];

const hotspotResolutionOptions = [
  { value: '7', label: 'Low (H3-7, ~5km)' },
  { value: '8', label: 'Medium (H3-8, ~1km)' },
  { value: '9', label: 'High (H3-9, ~500m)' },
  { value: '10', label: 'Very High (H3-10, ~150m)' },
];

export default function HotspotHeatmap({
  className = '',
  defaultCenter = [-15.786, 35.005], // Blantyre (default city)
  defaultZoom = 13,
}: HotspotHeatmapProps) {
  const [metricType, setMetricType] = useState<HotspotVisualizationRequest['metric']>('weighted_demand');
  const [resolution, setResolution] = useState<number>(8);
  const [selectedCity, setSelectedCity] = useState<CityKey>('blantyre');
  const metricTypeMenu = useDropdownMenu();
  const resolutionMenu = useDropdownMenu();
  const [dateRange, setDateRange] = useState<{ start: string; end: string }>(() => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    return {
      start: weekAgo.toISOString().split('T')[0],
      end: now.toISOString().split('T')[0],
    };
  });
  const [hoveredHex, setHoveredHex] = useState<HotspotHexagon | null>(null);
  const [isBuildingHotspots, setIsBuildingHotspots] = useState(false);

  // Build request params
  const requestParams: HotspotVisualizationRequest = useMemo(
    () => ({
      resolution,
      metric: metricType,
      startDate: dateRange.start,
      endDate: dateRange.end,
      city: selectedCity,
    }),
    [resolution, metricType, dateRange, selectedCity],
  );

  // Fetch hotspot data
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['hotspots', requestParams],
    queryFn: () => getHotspotVisualization(requestParams),
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
  });

  const metricTypeLabel =
    hotspotMetricOptions.find((option) => option.value === metricType)?.label ?? 'Weighted Demand';
  const resolutionLabel =
    hotspotResolutionOptions.find((option) => option.value === String(resolution))?.label ?? 'Medium (H3-8, ~1km)';

  const handleRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleBuildHotspots = useCallback(async () => {
    if (isBuildingHotspots) return;
    setIsBuildingHotspots(true);
    try {
      await buildHotspotsForRange({
        fromDate: dateRange.start,
        toDate: dateRange.end,
        resolution,
      });
      await refetch();
    } catch (e) {
      // Keep UX minimal; failure will usually be visible via refetch error state.
      // (Most common causes: not logged in as admin, or backend unavailable.)
      console.error('Failed to build hotspots', e);
    } finally {
      setIsBuildingHotspots(false);
    }
  }, [dateRange.end, dateRange.start, isBuildingHotspots, refetch, resolution]);

  // Format metric value for display
  const formatMetricValue = (value: number, type: string): string => {
    switch (type) {
      case 'weighted_demand':
      case 'completed_ride_count':
      case 'estimate_intent_count':
        return value.toFixed(0);
      case 'total_earnings':
      case 'avg_earnings':
        return `MK ${value.toLocaleString('en-US', { minimumFractionDigits: 0 })}`;
      case 'total_km':
      case 'avg_km':
        return `${value.toFixed(1)} km`;
      default:
        return value.toString();
    }
  };

  // Get metric label
  const getMetricLabel = (type: string): string => hotspotMetricOptions.find((o) => o.value === type)?.label ?? type;

  return (
    <div className={`bg-white rounded-[0px] border-t border-border -mx-5 px-5 ${className}`}>
      {/* Header */}
      <div className="pt-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
          <div>
            <h2 className="text-xl sm:text-base md:text-lg font-semibold text-gray-900">Hotspot Heatmap</h2>
            <p className="text-xs text-gray-600">Visualize ride demand and driver activity across zones</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleBuildHotspots}
              disabled={isLoading || isBuildingHotspots}
              className="btn-secondary flex items-center gap-2 text-xs"
              title="Build hotspot aggregates for the selected date range"
            >
              <svg
                className={`w-4 h-4 ${isBuildingHotspots ? 'animate-spin' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M12 4v4m0 0l-2-2m2 2l2-2M6 12a6 6 0 1012 0 6 6 0 10-12 0z"
                />
              </svg>
              Build hotspots
            </button>

            <button
              onClick={handleRefresh}
              disabled={isLoading}
              className="btn-secondary flex items-center gap-2 text-xs"
            >
              <svg
                className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth={2}
                  d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                />
              </svg>
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="pb-1 bg-gray-50">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Metric Type */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Metric</label>
            <SelectorMenu
              menuRef={metricTypeMenu.menuRef}
              isOpen={metricTypeMenu.isOpen}
              selectedLabel={metricTypeLabel}
              options={hotspotMetricOptions}
              onToggle={metricTypeMenu.toggleMenu}
              onSelect={(value) => {
                setMetricType(value as typeof metricType);
                metricTypeMenu.closeMenu();
              }}
              wrapperClassName="w-full"
              menuClassName="z-[1100]"
            />
          </div>

          {/* Resolution */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">Resolution</label>
            <SelectorMenu
              menuRef={resolutionMenu.menuRef}
              isOpen={resolutionMenu.isOpen}
              selectedLabel={resolutionLabel}
              options={hotspotResolutionOptions}
              onToggle={resolutionMenu.toggleMenu}
              onSelect={(value) => {
                setResolution(parseInt(value, 10));
                resolutionMenu.closeMenu();
              }}
              wrapperClassName="w-full"
              menuClassName="z-[1100]"
            />
          </div>

          {/* Start Date */}
          <DateInputField
            label="From"
            value={dateRange.start}
            onChange={(value) => setDateRange({ ...dateRange, start: value })}
            max={dateRange.end}
          />

          {/* End Date */}
          <DateInputField
            label="To"
            value={dateRange.end}
            onChange={(value) => setDateRange({ ...dateRange, end: value })}
            min={dateRange.start}
            max={new Date().toISOString().split('T')[0]}
          />
        </div>
      </div>

      {/* City Toggle */}
      <div className="pt-2 pb-3 flex items-center gap-2 flex-wrap">
        <span className="block text-xs font-medium text-gray-700 mr-0">City:</span>
        {cityConfigs.map((city) => (
          <button
            key={city.key}
            onClick={() => setSelectedCity(city.key)}
            className={`px-2 py-0.5 rounded-full text-xs font-medium transition-colors ${
              selectedCity === city.key
                ? 'bg-primary-600 text-white shadow-sm'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-white dark:border-gray-700'
            }`}
          >
            {city.label}
          </button>
        ))}
      </div>

      {/* Debug strip */}
      {data?.debug && (
        <div className="-mx-5 px-5 py-2 bg-teal-600/80 text-white text-xs flex flex-wrap gap-x-4 gap-y-1">
          <span>
            Range: <span className="font-semibold">{data.debug.dateRangeUtc}</span>
          </span>
          <span>
            H3-<span className="font-semibold">{data.debug.resolution}</span>
          </span>
          <span>
            Metric: <span className="font-semibold">{getMetricLabel(data.debug.metric)}</span>
          </span>
          {data.city && (
            <span>
              City: <span className="font-semibold">{data.city}</span>
            </span>
          )}
          <span>
            <span className="font-semibold">{data.totalHexagons}</span> cells
          </span>
          {data.debug.totalRides > 0 && (
            <span>
              Rides: <span className="font-semibold">{data.debug.totalRides}</span>
            </span>
          )}
          {data.debug.totalIntents > 0 && (
            <span>
              Intents: <span className="font-semibold">{data.debug.totalIntents}</span>
            </span>
          )}
          {data.debug.boundaryFailures > 0 && (
            <span className="text-amber-600 font-semibold">
              ⚠ <span className="font-semibold">{data.debug.boundaryFailures}</span> missing boundaries
            </span>
          )}
        </div>
      )}

      {/* Map Container */}
      <div className="relative h-[540px]">
        {/* Loading overlay */}
        {isLoading && (
          <div className="absolute inset-0 bg-white/70 z-[1000] flex items-center justify-center">
            <div className="flex items-center gap-3">
              <svg className="animate-spin h-6 w-6 text-primary-600" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              <span className="text-gray-600">Loading hotspot data...</span>
            </div>
          </div>
        )}

        {/* Error message */}
        {error && (
          <div className="absolute inset-0 bg-red-50 z-[1000] flex items-center justify-center">
            <div className="text-center">
              <p className="text-red-600 font-medium">Failed to load hotspot data</p>
              <p className="text-xs text-red-500 mt-1">{(error as Error).message}</p>
              <button onClick={handleRefresh} className="btn-primary mt-4">
                Retry
              </button>
            </div>
          </div>
        )}

        <MapContainer
          center={defaultCenter}
          zoom={defaultZoom}
          className="h-full w-[calc(100%+2.5rem)] -ml-5"
          style={{ background: '#f3f4f6' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          {/* Fly to city whenever selectedCity changes */}
          <FlyToCity city={cityConfigs.find((c) => c.key === selectedCity)!} />

          {/* Render hexagons — skip cells where backend failed to compute a boundary */}
          {data?.hexagons?.map((hex) => {
            const positions = hexToPolygon(hex);
            if (!positions) return null; // boundary unavailable — skip silently

            // Use backend-computed color as single source of truth.
            const fillColor = hex.color ?? '#00FF00';

            return (
              <Polygon
                key={hex.h3Index}
                positions={positions}
                pathOptions={{
                  fillColor,
                  fillOpacity: 0.7,
                  color: hoveredHex?.h3Index === hex.h3Index ? '#1f2937' : '#6b7280',
                  weight: hoveredHex?.h3Index === hex.h3Index ? 2 : 1,
                }}
                eventHandlers={{
                  mouseover: () => setHoveredHex(hex),
                  mouseout: () => setHoveredHex(null),
                }}
              >
                <Popup>
                  <div className="p-2 min-w-[160px]">
                    <p className="font-semibold text-gray-900 mb-2">
                      {getMetricLabel(metricType ?? 'weighted_demand')}
                    </p>
                    <div className="space-y-1 text-xs">
                      <p>
                        <span className="text-gray-500">Value:</span>{' '}
                        <span className="font-medium">
                          {formatMetricValue(hex.rawValue, metricType ?? 'weighted_demand')}
                        </span>
                      </p>
                      <p>
                        <span className="text-gray-500">Intensity:</span>{' '}
                        <span className="font-medium">{(hex.normalizedValue * 100).toFixed(0)}%</span>
                      </p>
                      {hex.completedRideCount > 0 && (
                        <p>
                          <span className="text-gray-500">Rides:</span> {hex.completedRideCount}
                        </p>
                      )}
                      {hex.estimateIntentCount > 0 && (
                        <p>
                          <span className="text-gray-500">Intents:</span> {hex.estimateIntentCount}
                        </p>
                      )}
                      <p className="text-xs text-gray-400 pt-1 border-t border-gray-100">
                        H3: {hex.h3Index.substring(0, 12)}...
                      </p>
                    </div>
                  </div>
                </Popup>
              </Polygon>
            );
          })}
        </MapContainer>
      </div>

      {/* Legend */}
      <div className="pt-3 -mx-5 px-5 pb-4 bg-gray-50 rounded-b-[8px] lg:rounded-b-[8px]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          {/* Color scale with real 0→max labels */}
          <div className="flex items-center gap-2">
            <span className="text-xs text-gray-500">Intensity:</span>
            <div className="flex items-center gap-1">
              <span className="text-xs text-gray-400">0</span>
              <div className="w-6 h-4 rounded" style={{ background: 'rgba(34, 197, 94, 0.6)' }}></div>
              <div className="w-6 h-4 rounded" style={{ background: 'rgba(234, 179, 8, 0.7)' }}></div>
              <div className="w-6 h-4 rounded" style={{ background: 'rgba(249, 115, 22, 0.8)' }}></div>
              <div className="w-6 h-4 rounded" style={{ background: 'rgba(239, 68, 68, 0.9)' }}></div>
              <span className="text-xs text-gray-600 font-medium">
                {data?.cityMaxRawValue != null
                  ? formatMetricValue(data.cityMaxRawValue, metricType ?? 'weighted_demand')
                  : data?.maxValue != null
                    ? formatMetricValue(data.maxValue, metricType ?? 'weighted_demand')
                    : '–'}
              </span>
            </div>
          </div>

          {/* Stats */}
          {data && (
            <div className="flex items-center gap-4 text-xs text-gray-500">
              <span>{data.hexagons?.length || 0} zones</span>
              <span>•</span>
              <span>
                Max:{' '}
                {formatMetricValue(
                  Math.max(...(data.hexagons?.map((h) => h.rawValue) || [0])),
                  metricType ?? 'weighted_demand',
                )}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

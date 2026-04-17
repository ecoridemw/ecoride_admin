import { useState, useMemo, useCallback, useEffect } from 'react';
import { MapContainer, TileLayer, Polygon, useMap, Popup } from 'react-leaflet';
import { useQuery } from '@tanstack/react-query';
import { buildHotspotsForRange, getHotspotVisualization } from '../api';
import { SelectorMenu } from './selector-menu';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import type { HotspotVisualizationRequest, HotspotHexagon } from '../api';
import 'leaflet/dist/leaflet.css';

// Helper to convert H3 boundary array to polygon coordinates
// Backend returns boundary as number[][] where each inner array is [lat, lng]
function hexToPolygon(hex: HotspotHexagon): [number, number][] {
  if (hex.boundary && hex.boundary.length > 0) {
    return hex.boundary.map((point) => [point[0], point[1]] as [number, number]);
  }
  // Fallback: create approximate hexagon around center point
  const centerLat = hex.center[0];
  const centerLng = hex.center[1];
  const radius = 0.005; // Approximate size in degrees
  const angles = [0, 60, 120, 180, 240, 300];
  return angles.map((angle) => {
    const rad = (angle * Math.PI) / 180;
    return [
      centerLat + radius * Math.cos(rad),
      centerLng + radius * Math.sin(rad),
    ] as [number, number];
  });
}

// Get color based on intensity (0-1)
function getHeatColor(intensity: number): string {
  // Green -> Yellow -> Orange -> Red gradient
  if (intensity < 0.25) {
    return `rgba(34, 197, 94, ${0.3 + intensity * 2})`; // Green
  } else if (intensity < 0.5) {
    return `rgba(234, 179, 8, ${0.4 + intensity})`; // Yellow
  } else if (intensity < 0.75) {
    return `rgba(249, 115, 22, ${0.5 + intensity * 0.5})`; // Orange
  } else {
    return `rgba(239, 68, 68, ${0.6 + intensity * 0.4})`; // Red
  }
}

// Map center updater component
function MapCenterUpdater({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center, map.getZoom());
  }, [center, map]);
  return null;
}

interface HotspotHeatmapProps {
  className?: string;
  defaultCenter?: [number, number];
  defaultZoom?: number;
}

const hotspotMetricOptions = [
  { value: 'ride_count', label: 'Ride Count' },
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
  defaultCenter = [-13.9631, 33.7741], // Lilongwe, Malawi
  defaultZoom = 12,
}: HotspotHeatmapProps) {
  const [metricType, setMetricType] = useState<'ride_count' | 'total_earnings' | 'total_km' | 'avg_earnings' | 'avg_km'>('ride_count');
  const [resolution, setResolution] = useState<number>(8);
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
  const requestParams: HotspotVisualizationRequest = useMemo(() => ({
    resolution,
    metric: metricType,
    startDate: dateRange.start,
    endDate: dateRange.end,
  }), [resolution, metricType, dateRange]);

  // Fetch hotspot data
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['hotspots', requestParams],
    queryFn: () => getHotspotVisualization(requestParams),
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
  });

  const metricTypeLabel = hotspotMetricOptions.find((option) => option.value === metricType)?.label ?? 'Ride Count';
  const resolutionLabel = hotspotResolutionOptions.find((option) => option.value === String(resolution))?.label ?? 'Medium (H3-8, ~1km)';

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
      case 'ride_count':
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
  const getMetricLabel = (type: string): string => {
    switch (type) {
      case 'ride_count':
        return 'Ride Count';
      case 'total_earnings':
        return 'Total Earnings';
      case 'total_km':
        return 'Total Distance';
      case 'avg_earnings':
        return 'Avg Earnings per Ride';
      case 'avg_km':
        return 'Avg Distance per Ride';
      default:
        return type;
    }
  };

  return (
    <div className={`bg-white rounded-[20px] shadow-sm border border-gray-200 ${className}`}>
      {/* Header */}
      <div className="p-4 border-gray-200">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-base md:text-lg font-bold text-gray-900">Hotspot Heatmap</h2>
            <p className="text-xs text-gray-600">
              Visualize ride demand and driver activity across zones
            </p>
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
      <div className="p-4 border-b border-gray-200 bg-gray-50">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Metric Type */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Metric
            </label>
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
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Resolution
            </label>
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
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              From
            </label>
            <input
              type="date"
              value={dateRange.start}
              onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
              className="input w-full"
              max={dateRange.end}
            />
          </div>

          {/* End Date */}
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              To
            </label>
            <input
              type="date"
              value={dateRange.end}
              onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
              className="input w-full"
              min={dateRange.start}
              max={new Date().toISOString().split('T')[0]}
            />
          </div>
        </div>
      </div>

      {/* Map Container */}
      <div className="relative h-[500px]">
        {/* Loading overlay */}
        {isLoading && (
          <div className="absolute inset-0 bg-white/70 z-[1000] flex items-center justify-center">
            <div className="flex items-center gap-3">
              <svg className="animate-spin h-6 w-6 text-primary-600" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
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
          className="h-full w-full"
          style={{ background: '#f3f4f6' }}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapCenterUpdater center={defaultCenter} />

          {/* Render hexagons */}
          {data?.hexagons?.map((hex) => {
            const positions = hexToPolygon(hex);
            const color = getHeatColor(hex.normalizedValue);
            
            return (
              <Polygon
                key={hex.h3Index}
                positions={positions}
                pathOptions={{
                  fillColor: color,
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
                  <div className="p-2 min-w-[150px]">
                    <p className="font-semibold text-gray-900 mb-2">
                      {getMetricLabel(metricType)}
                    </p>
                    <div className="space-y-1 text-xs">
                      <p>
                        <span className="text-gray-500">Value:</span>{' '}
                        <span className="font-medium">
                          {formatMetricValue(hex.rawValue, metricType)}
                        </span>
                      </p>
                      <p>
                        <span className="text-gray-500">Intensity:</span>{' '}
                        <span className="font-medium">
                          {(hex.normalizedValue * 100).toFixed(0)}%
                        </span>
                      </p>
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
      <div className="pt-3 px-4 pb-4 border-b border-gray-200 bg-gray-50 rounded-b-[20px]">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          {/* Color scale */}
          <div className="flex items-center">
            <div className="gap-4 space-y-1">
              <span className="text-xs text-gray-500">Intensity:</span>
              <div className="flex items-center gap-1">
                <div className="w-8 h-4 rounded" style={{ background: 'rgba(34, 197, 94, 0.5)' }}></div>
                <div className="w-8 h-4 rounded" style={{ background: 'rgba(234, 179, 8, 0.7)' }}></div>
                <div className="w-8 h-4 rounded" style={{ background: 'rgba(249, 115, 22, 0.8)' }}></div>
                <div className="w-8 h-4 rounded" style={{ background: 'rgba(239, 68, 68, 0.9)' }}></div>
              </div>
            </div>
            {/* <span className="text-xs text-gray-400">Low → High</span> */}
          </div>

          {/* Stats */}
          {data && (
            <div className="flex items-center gap-4 text-xs text-gray-500">
              <span>{data.hexagons?.length || 0} zones</span>
              <span>•</span>
              <span>
                Max: {formatMetricValue(
                  Math.max(...(data.hexagons?.map(h => h.rawValue) || [0])),
                  metricType
                )}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

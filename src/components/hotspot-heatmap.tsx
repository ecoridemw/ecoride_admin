import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  type ReactNode,
} from 'react';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import {
  MapContainer,
  Polygon,
  useMap,
  Popup,
} from 'react-leaflet';
import AdminBasemapLayer from './maps/admin-basemap-layer';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  buildHotspotsForRange,
  getAdminDriverMapLocations,
  getHotspotVisualization,
} from '../api';
import { DateInputField, SelectorMenu } from './index';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { useDarkMode } from '../hooks/use-dark-mode';
import AdminDriverMarkerLayer from './maps/admin-driver-marker-layer';
import type { AdminMapCity, Driver } from '../types';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../utils/admin-query';
import {
  formatDate,
  formatStatus,
} from '../utils/formatters';
import { getLeafletTileConfig } from '../utils/map-tiles';
import RefreshIcon from '@mui/icons-material/Refresh';
import type {
  HotspotVisualizationRequest,
  HotspotHexagon,
} from '../api';

import 'leaflet/dist/leaflet.css';

// ─── City configuration ──────────────────────────────────────────────────────
// Each city has a center for initial fly-to and a zoom level that fits the
// urban core within the 500px map pane. These must match the server-side
// CityBboxes dictionary in HotspotVisualizationService.cs.
type CityKey = AdminMapCity;

interface CityConfig {
  key: CityKey;
  label: string;
  center: [number, number];
  zoom: number;
}

// cityConfigs is used for both rendering city toggle buttons and as the source of truth for map fly-to centers/zooms.
const cityConfigs: CityConfig[] = [
  {
    key: 'blantyre',
    label: 'Blantyre',
    center: [-15.786, 35.005],
    zoom: 13,
  },
  {
    key: 'lilongwe',
    label: 'Lilongwe',
    center: [-13.962, 33.779],
    zoom: 13,
  },
  {
    key: 'zomba',
    label: 'Zomba',
    center: [-15.386, 35.338],
    zoom: 14,
  },
  {
    key: 'mzuzu',
    label: 'Mzuzu',
    center: [-11.455, 34.018],
    zoom: 14,
  },
  {
    key: 'mangochi',
    label: 'Mangochi',
    center: [-14.479, 35.264],
    zoom: 14,
  },
];

// Convert H3 boundary from backend to Leaflet positions.
// Returns null if boundary is empty (caller should skip or warn).
function hexToPolygon(
  hex: HotspotHexagon,
): [number, number][] | null {
  if (hex.boundary && hex.boundary.length > 1) {
    return hex.boundary.map(
      (point) => [point[0], point[1]] as [number, number],
    );
  }
  return null;
}

// Leaflet only measures its container on mount; redraw tiles when a stretching
// container (compact layout) grows or shrinks with its grid row.
function InvalidateSizeOnResize() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() =>
      map.invalidateSize(),
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);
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
const NOTICE_SWIPE_DISTANCE = 48; // px moved in any direction that dismisses
const NOTICE_TAP_DISTANCE = 8; // px or less counts as a tap

/**
 * Map overlay notice that dismisses on a tap, a swipe in any direction, Escape,
 * or its close button. Taps on its own buttons (for example Retry) do not dismiss it.
 */
function DismissibleMapNotice({
  className,
  onDismiss,
  children,
}: {
  className: string;
  onDismiss: () => void;
  children: ReactNode;
}) {
  const start = useRef<{
    x: number;
    y: number;
    pointerId: number;
  } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const distance = Math.hypot(offset.x, offset.y);

  const finish = (dismiss: boolean) => {
    start.current = null;
    setDragging(false);
    setOffset({ x: 0, y: 0 });
    if (dismiss) onDismiss();
  };

  return (
    <div
      role="status"
      tabIndex={-1}
      className={`${className} cursor-pointer touch-none select-none ${
        dragging
          ? ''
          : 'transition-[transform,opacity] duration-150 motion-reduce:transition-none'
      }`}
      style={{
        transform: `translate(${offset.x}px, ${offset.y}px)`,
        opacity: 1 - Math.min(distance / 160, 0.6),
      }}
      onPointerDown={(event) => {
        // Buttons inside the notice keep their own behaviour.
        if ((event.target as HTMLElement).closest('button'))
          return;
        event.stopPropagation();
        start.current = {
          x: event.clientX,
          y: event.clientY,
          pointerId: event.pointerId,
        };
        event.currentTarget.setPointerCapture(
          event.pointerId,
        );
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const origin = start.current;
        if (!origin || origin.pointerId !== event.pointerId)
          return;
        setOffset({
          x: event.clientX - origin.x,
          y: event.clientY - origin.y,
        });
      }}
      onPointerUp={(event) => {
        const origin = start.current;
        if (!origin || origin.pointerId !== event.pointerId)
          return;
        const moved = Math.hypot(
          event.clientX - origin.x,
          event.clientY - origin.y,
        );
        finish(
          moved <= NOTICE_TAP_DISTANCE ||
            moved >= NOTICE_SWIPE_DISTANCE,
        );
      }}
      onPointerCancel={() => finish(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onDismiss();
      }}
    >
      <button
        type="button"
        className="admin-icon-button absolute right-1.5 top-1.5"
        aria-label="Dismiss notice"
        onClick={onDismiss}
      >
        <CloseOutlinedIcon sx={{ fontSize: 16 }} />
      </button>
      {children}
    </div>
  );
}

interface HotspotHeatmapProps {
  className?: string;
  defaultCenter?: [number, number];
  defaultZoom?: number;
  /**
   * `compact` keeps only the City and Driver Status rows, the range strip and
   * the map (used beside the Drivers page leaderboard). Default `full`.
   */
  variant?: 'full' | 'compact';
}

const hotspotMetricOptions = [
  { value: 'weighted_demand', label: 'Weighted Demand' },
  {
    value: 'completed_ride_count',
    label: 'Completed Rides',
  },
  {
    value: 'estimate_intent_count',
    label: 'Estimate Intents',
  },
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

const driverStatusOptions: Array<{
  value: Driver['status'];
  label: string;
}> = [
  { value: 'online', label: 'Online' },
  { value: 'busy', label: 'Busy' },
  { value: 'on_trip', label: 'On trip' },
  { value: 'offline', label: 'Offline' },
];

const defaultDriverStatuses: Driver['status'][] = [
  'online',
  'busy',
  'on_trip',
];

export default function HotspotHeatmap({
  className = '',
  defaultCenter = [-15.786, 35.005], // Blantyre (default city)
  defaultZoom = 13,
  variant = 'full',
}: HotspotHeatmapProps) {
  const isCompact = variant === 'compact';
  const navigate = useNavigate();
  const isDarkMode = useDarkMode();
  const tileConfig = getLeafletTileConfig(isDarkMode);
  const [metricType, setMetricType] = useState<
    HotspotVisualizationRequest['metric']
  >('weighted_demand');
  const [resolution, setResolution] = useState<number>(8);
  const [selectedCity, setSelectedCity] =
    useState<CityKey>('blantyre');
  const metricTypeMenu = useDropdownMenu();
  const resolutionMenu = useDropdownMenu();
  const [dateRange, setDateRange] = useState<{
    start: string;
    end: string;
  }>(() => {
    const now = new Date();
    const weekAgo = new Date(now);
    weekAgo.setDate(weekAgo.getDate() - 7);
    return {
      start: weekAgo.toISOString().split('T')[0],
      end: now.toISOString().split('T')[0],
    };
  });
  const [hoveredHex, setHoveredHex] =
    useState<HotspotHexagon | null>(null);
  const [isBuildingHotspots, setIsBuildingHotspots] =
    useState(false);
  const [buildError, setBuildError] = useState<
    string | null
  >(null);
  const [showDrivers, setShowDrivers] = useState(true);
  // The driver-layer notice stays dismissed until positions load successfully again
  // (dataUpdatedAt advances), so automatic retries do not keep re-opening it.
  const [
    driverNoticeDismissedAt,
    setDriverNoticeDismissedAt,
  ] = useState<number | null>(null);
  const [driverStatuses, setDriverStatuses] = useState<
    Driver['status'][]
  >(defaultDriverStatuses);

  // Build request params
  const requestParams: HotspotVisualizationRequest =
    useMemo(
      () => ({
        resolution,
        metric: metricType,
        startDate: dateRange.start,
        endDate: dateRange.end,
        city: selectedCity,
      }),
      [resolution, metricType, dateRange, selectedCity],
    );

  // Fetch hotspot data. The compact (Drivers page) map shows drivers only, so it never loads hotspots.
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['hotspots', requestParams],
    queryFn: () => getHotspotVisualization(requestParams),
    staleTime: 5 * 60 * 1000, // 5 minutes
    refetchOnWindowFocus: false,
    enabled: !isCompact,
  });

  const driverMapQuery = useMemo(
    () => ({
      city: selectedCity,
      status: driverStatuses,
      limit: 1_000,
    }),
    [driverStatuses, selectedCity],
  );
  const driverLocationsQuery = useQuery({
    queryKey:
      adminQueryKeys.drivers.mapLocations(driverMapQuery),
    queryFn: () =>
      getAdminDriverMapLocations(driverMapQuery),
    enabled: showDrivers && driverStatuses.length > 0,
    staleTime: adminPollingTiers.realtime,
    refetchInterval:
      showDrivers && driverStatuses.length > 0
        ? adminPollingTiers.realtime
        : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: 'always',
    refetchOnReconnect: 'always',
    retry: shouldRetryAdminQuery,
  });

  const metricTypeLabel =
    hotspotMetricOptions.find(
      (option) => option.value === metricType,
    )?.label ?? 'Weighted Demand';
  const resolutionLabel =
    hotspotResolutionOptions.find(
      (option) => option.value === String(resolution),
    )?.label ?? 'Medium (H3-8, ~1km)';

  const handleRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const handleBuildHotspots = useCallback(async () => {
    if (isBuildingHotspots) return;
    setIsBuildingHotspots(true);
    setBuildError(null);
    try {
      await buildHotspotsForRange({
        fromDate: dateRange.start,
        toDate: dateRange.end,
        resolution,
      });
      await refetch();
    } catch (buildFailure) {
      setBuildError(
        buildFailure instanceof Error
          ? buildFailure.message
          : 'Failed to build hotspot aggregates.',
      );
    } finally {
      setIsBuildingHotspots(false);
    }
  }, [
    dateRange.end,
    dateRange.start,
    isBuildingHotspots,
    refetch,
    resolution,
  ]);

  const toggleDriverStatus = useCallback(
    (status: Driver['status']) => {
      setDriverStatuses((current) =>
        current.includes(status)
          ? current.filter((value) => value !== status)
          : [...current, status],
      );
    },
    [],
  );

  const handleSelectDriver = useCallback(
    (driverId: string) =>
      navigate(
        `/drivers/${encodeURIComponent(driverId)}/live-tracking`,
      ),
    [navigate],
  );

  // Format metric value for display
  const formatMetricValue = (
    value: number,
    type: string,
  ): string => {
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
  const getMetricLabel = (type: string): string =>
    hotspotMetricOptions.find((o) => o.value === type)
      ?.label ?? type;

  return (
    <div
      className={`${
        isCompact
          ? 'flex h-full flex-col bg-card px-5 text-card-foreground'
          : '-mx-5 rounded-[0px] border-t border-border bg-card px-5 text-card-foreground'
      } ${className}`}
    >
      {/* Header */}
      {!isCompact && (
        <div className="pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
            <div>
              <h2 className="text-xl sm:text-base md:text-lg font-semibold text-foreground">
                Hotspot Heatmap
              </h2>
              <p className="text-xs text-muted-foreground">
                Visualize ride demand and driver activity
                across zones
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className={
                  showDrivers
                    ? 'btn-green text-xs'
                    : 'btn-secondary text-xs'
                }
                aria-pressed={showDrivers}
                onClick={() =>
                  setShowDrivers((current) => !current)
                }
              >
                Live Driver Map:{' '}
                {showDrivers ? 'On' : 'Off'}
              </button>
              <button
                onClick={handleBuildHotspots}
                disabled={isLoading || isBuildingHotspots}
                className="btn-secondary flex items-center gap-2 text-xs"
                title="Build hotspot aggregates for the selected date range"
              >
                <RefreshIcon
                  sx={{ fontSize: 16 }}
                  className={
                    isLoading || isBuildingHotspots
                      ? 'animate-spin text-primary'
                      : ''
                  }
                />
                Build hotspots
              </button>

              <button
                onClick={handleRefresh}
                disabled={isLoading}
                className="btn-secondary flex items-center gap-2 text-xs"
              >
                <RefreshIcon
                  sx={{ fontSize: 16 }}
                  className={
                    isLoading
                      ? 'animate-spin text-primary'
                      : ''
                  }
                />
                Refresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      {!isCompact && (
        <div className="bg-muted/40 pb-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Metric Type */}
            <div>
              <label className="mb-1 block text-xs font-medium text-foreground">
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
              <label className="mb-1 block text-xs font-medium text-foreground">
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
            <DateInputField
              label="From"
              value={dateRange.start}
              onChange={(value) =>
                setDateRange({ ...dateRange, start: value })
              }
              max={dateRange.end}
            />

            {/* End Date */}
            <DateInputField
              label="To"
              value={dateRange.end}
              onChange={(value) =>
                setDateRange({ ...dateRange, end: value })
              }
              min={dateRange.start}
              max={new Date().toISOString().split('T')[0]}
            />
          </div>
        </div>
      )}

      {/* City Toggle */}
      <div
        className={`${isCompact ? 'pt-3' : 'pt-2'} pb-1 flex items-center gap-2 flex-wrap`}
      >
        <span className="mr-0 block text-xs font-medium text-foreground">
          City:
        </span>
        {cityConfigs.map((city) => (
          <button
            key={city.key}
            onClick={() => setSelectedCity(city.key)}
            className={`px-2 py-0.5 rounded-full text-xs font-medium transition-colors ${
              selectedCity === city.key
                ? 'bg-primary-600 text-white shadow-sm'
                : 'border border-border bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            {city.label}
          </button>
        ))}
      </div>

      <div className="-mx-5 bg-card px-5 pb-1 text-card-foreground">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-0 block text-xs font-medium text-foreground">
              Driver Status:
            </span>
            {driverStatusOptions.map((option) => {
              const isSelected = driverStatuses.includes(
                option.value,
              );
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`px-2 py-0.5 rounded-full text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'border border-border bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                  aria-pressed={isSelected}
                  onClick={() =>
                    toggleDriverStatus(option.value)
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              {driverLocationsQuery.data?.drivers.length ??
                0}{' '}
              visible
              {driverLocationsQuery.data?.truncated
                ? ` of ${driverLocationsQuery.data.total}`
                : ''}
            </span>
            <span>
              As of{' '}
              {formatDate(
                driverLocationsQuery.data?.generatedAtUtc,
                {
                  emptyText: 'not loaded',
                },
              )}
            </span>
            <button
              type="button"
              className="btn-secondary text-xs mb-2"
              disabled={
                !showDrivers ||
                driverStatuses.length === 0 ||
                driverLocationsQuery.isFetching
              }
              onClick={() =>
                void driverLocationsQuery.refetch()
              }
            >
              <RefreshIcon
                sx={{ fontSize: 16 }}
                className={
                  !showDrivers ||
                  driverStatuses.length === 0 ||
                  driverLocationsQuery.isFetching
                    ? 'animate-spin text-primary'
                    : ''
                }
              />
              {driverLocationsQuery.isFetching
                ? 'Refreshing drivers…'
                : 'Refresh drivers'}
            </button>
          </div>
        </div>
        {showDrivers && driverStatuses.length === 0 && (
          <p
            className="mt-2 text-xs text-muted-foreground"
            role="status"
          >
            Select at least one driver status to display the
            live fleet layer.
          </p>
        )}
        {driverLocationsQuery.data?.truncated && (
          <p
            className="mt-2 text-xs text-muted-foreground"
            role="status"
          >
            The API safety limit is active. Narrow the
            status filters to inspect all matching drivers.
          </p>
        )}
      </div>

      {buildError && (
        <div
          className="-mx-5 border-b border-destructive/20 bg-destructive/10 px-5 py-2 text-xs text-destructive"
          role="alert"
        >
          Hotspot build failed: {buildError}
        </div>
      )}

      {/* Compact: driver-only summary in place of the hotspot strip */}
      {isCompact && (
        <div
          className="-mx-5 px-5 py-2 bg-teal-600/80 text-white text-xs flex flex-wrap gap-x-4 gap-y-1"
          aria-live="polite"
        >
          <span>
            City:{' '}
            <span className="font-semibold">
              {cityConfigs.find(
                (city) => city.key === selectedCity,
              )?.label ?? selectedCity}
            </span>
          </span>
          {driverStatusOptions
            .filter((option) =>
              driverStatuses.includes(option.value),
            )
            .map((option) => (
              <span key={option.value}>
                {option.label}:{' '}
                <span className="font-semibold">
                  {driverLocationsQuery.data
                    ? driverLocationsQuery.data.drivers.filter(
                        (driver) =>
                          driver.status === option.value,
                      ).length
                    : '—'}
                </span>
              </span>
            ))}
        </div>
      )}

      {/* Debug strip */}
      {!isCompact && data?.debug && (
        <div className="-mx-5 px-5 py-2 bg-teal-600/80 text-white text-xs flex flex-wrap gap-x-4 gap-y-1">
          <span>
            Range:{' '}
            <span className="font-semibold">
              {data.debug.dateRangeUtc}
            </span>
          </span>
          <span>
            H3-
            <span className="font-semibold">
              {data.debug.resolution}
            </span>
          </span>
          <span>
            Metric:{' '}
            <span className="font-semibold">
              {getMetricLabel(data.debug.metric)}
            </span>
          </span>
          {data.city && (
            <span>
              City:{' '}
              <span className="font-semibold">
                {data.city}
              </span>
            </span>
          )}
          <span>
            <span className="font-semibold">
              {data.totalHexagons}
            </span>{' '}
            cells
          </span>
          {data.debug.totalRides > 0 && (
            <span>
              Rides:{' '}
              <span className="font-semibold">
                {data.debug.totalRides}
              </span>
            </span>
          )}
          {data.debug.totalIntents > 0 && (
            <span>
              Intents:{' '}
              <span className="font-semibold">
                {data.debug.totalIntents}
              </span>
            </span>
          )}
          {data.debug.boundaryFailures > 0 && (
            <span className="font-semibold text-foreground">
              ⚠{' '}
              <span className="font-semibold">
                {data.debug.boundaryFailures}
              </span>{' '}
              missing boundaries
            </span>
          )}
        </div>
      )}

      {/* Map Container */}
      {/* Compact fills the rest of its grid cell so the map meets the section's bottom edge. */}
      <div
        className={`relative ${isCompact ? 'min-h-[480px] flex-1' : 'h-[540px]'}`}
      >
        {/* Loading overlay */}
        {!isCompact && isLoading && !data && (
          <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-card/70">
            <div className="flex items-center gap-2">
              <svg
                className="animate-spin h-6 w-6 text-primary-600"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle
                  className="opacity-25"
                  cx="12"
                  cy="12"
                  r="10"
                  stroke="currentColor"
                  strokeWidth="4"
                ></circle>
                <path
                  className="opacity-75"
                  fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                ></path>
              </svg>
              <span className="text-muted-foreground">
                Loading hotspot data...
              </span>
            </div>
          </div>
        )}

        {/* Error message */}
        {!isCompact && error instanceof Error && (
          <div className="absolute left-3 top-3 z-[1000] max-w-sm rounded-lg border border-destructive/20 bg-card p-3 shadow-lg">
            <div>
              <p className="text-sm font-medium text-foreground">
                Hotspot layer unavailable
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {error.message}
              </p>
              <button
                onClick={handleRefresh}
                className="btn-primary mt-3 text-xs"
              >
                Retry
              </button>
            </div>
          </div>
        )}

        {driverLocationsQuery.error instanceof Error &&
          showDrivers &&
          driverNoticeDismissedAt !==
            driverLocationsQuery.dataUpdatedAt && (
            <DismissibleMapNotice
              className="absolute right-3 top-3 z-[1000] max-w-sm rounded-lg border border-border bg-card p-3 pr-9 shadow-lg"
              onDismiss={() =>
                setDriverNoticeDismissedAt(
                  driverLocationsQuery.dataUpdatedAt,
                )
              }
            >
              <p className="text-sm font-medium text-foreground">
                {driverLocationsQuery.data
                  ? 'Driver updates delayed'
                  : 'Driver layer unavailable'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {driverLocationsQuery.data
                  ? 'Showing last-known positions. Retrying automatically.'
                  : 'Unable to load driver positions. Please try again.'}
              </p>
              <button
                type="button"
                className="btn-secondary mt-3 text-xs"
                onClick={() =>
                  void driverLocationsQuery.refetch()
                }
              >
                Retry driver layer
              </button>
            </DismissibleMapNotice>
          )}

        <MapContainer
          center={defaultCenter}
          zoom={defaultZoom}
          className="h-full w-[calc(100%+2.5rem)] -ml-5"
          style={{ background: tileConfig.background }}
        >
          <AdminBasemapLayer isDarkMode={isDarkMode} />
          {/* Fly to city whenever selectedCity changes */}
          {isCompact && <InvalidateSizeOnResize />}
          <FlyToCity
            city={cityConfigs.find(
              (c) => c.key === selectedCity,
            )!}
          />

          {/* Render hexagons — skip cells where backend failed to compute a boundary */}
          {!isCompact &&
            data?.hexagons?.map((hex) => {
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
                    color:
                      hoveredHex?.h3Index === hex.h3Index
                        ? '#1f2937'
                        : '#6b7280',
                    weight:
                      hoveredHex?.h3Index === hex.h3Index
                        ? 2
                        : 1,
                  }}
                  eventHandlers={{
                    mouseover: () => setHoveredHex(hex),
                    mouseout: () => setHoveredHex(null),
                  }}
                >
                  <Popup>
                    <div className="p-2 min-w-[160px]">
                      <p className="font-semibold text-foreground mb-2">
                        {getMetricLabel(
                          metricType ?? 'weighted_demand',
                        )}
                      </p>
                      <div className="space-y-1 text-xs">
                        <p>
                          <span className="text-muted-foreground">
                            Value:
                          </span>{' '}
                          <span className="font-medium">
                            {formatMetricValue(
                              hex.rawValue,
                              metricType ??
                                'weighted_demand',
                            )}
                          </span>
                        </p>
                        <p>
                          <span className="text-muted-foreground">
                            Intensity:
                          </span>{' '}
                          <span className="font-medium">
                            {(
                              hex.normalizedValue * 100
                            ).toFixed(0)}
                            %
                          </span>
                        </p>
                        {hex.completedRideCount > 0 && (
                          <p>
                            <span className="text-muted-foreground">
                              Rides:
                            </span>{' '}
                            {hex.completedRideCount}
                          </p>
                        )}
                        {hex.estimateIntentCount > 0 && (
                          <p>
                            <span className="text-muted-foreground">
                              Intents:
                            </span>{' '}
                            {hex.estimateIntentCount}
                          </p>
                        )}
                        <p className="border-t border-border pt-1 text-xs text-muted-foreground">
                          H3: {hex.h3Index.substring(0, 12)}
                          ...
                        </p>
                      </div>
                    </div>
                  </Popup>
                </Polygon>
              );
            })}

          {showDrivers && (
            <AdminDriverMarkerLayer
              drivers={
                driverLocationsQuery.data?.drivers ?? []
              }
              onSelectDriver={handleSelectDriver}
            />
          )}
        </MapContainer>
      </div>

      {/* Legend */}
      {!isCompact && (
        <div className="-mx-5 rounded-b-[8px] bg-muted/40 px-5 pb-4 pt-3 lg:rounded-b-[8px]">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            {/* Color scale with real 0→max labels */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                Intensity:
              </span>
              <div className="flex items-center gap-1">
                <span className="text-xs text-muted-foreground">
                  0
                </span>
                <div
                  className="w-6 h-4 rounded"
                  style={{
                    background: 'rgba(34, 197, 94, 0.6)',
                  }}
                ></div>
                <div
                  className="w-6 h-4 rounded"
                  style={{
                    background: 'rgba(234, 179, 8, 0.7)',
                  }}
                ></div>
                <div
                  className="w-6 h-4 rounded"
                  style={{
                    background: 'rgba(249, 115, 22, 0.8)',
                  }}
                ></div>
                <div
                  className="w-6 h-4 rounded"
                  style={{
                    background: 'rgba(239, 68, 68, 0.9)',
                  }}
                ></div>
                <span className="text-xs font-medium text-foreground">
                  {data?.cityMaxRawValue != null
                    ? formatMetricValue(
                        data.cityMaxRawValue,
                        metricType ?? 'weighted_demand',
                      )
                    : data?.maxValue != null
                      ? formatMetricValue(
                          data.maxValue,
                          metricType ?? 'weighted_demand',
                        )
                      : '–'}
                </span>
              </div>
            </div>

            {/* Stats */}
            {data && (
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span>
                  {data.hexagons?.length || 0} zones
                </span>
                <span>•</span>
                <span>
                  Max:{' '}
                  {formatMetricValue(
                    Math.max(
                      ...(data.hexagons?.map(
                        (h) => h.rawValue,
                      ) || [0]),
                    ),
                    metricType ?? 'weighted_demand',
                  )}
                </span>
              </div>
            )}
            {showDrivers && driverLocationsQuery.data && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                {driverStatusOptions
                  .filter((option) =>
                    driverStatuses.includes(option.value),
                  )
                  .map((option) => (
                    <span key={option.value}>
                      {formatStatus(option.value)}
                    </span>
                  ))}
                <span>
                  · Select a driver marker to audit live
                  movement
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

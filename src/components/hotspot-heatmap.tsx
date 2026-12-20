import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  useRef,
  Fragment,
  type ReactNode,
} from 'react';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { MapContainer, Polygon, Polyline, useMap, Popup } from 'react-leaflet';
import type { Popup as LeafletPopup } from 'leaflet';
import AdminBasemapLayer from './maps/admin-basemap-layer';
import HotspotCellPopup from './maps/hotspot-cell-popup';
import HotspotLegendFooter from './maps/hotspot-legend-footer';
import HotspotOpsPanel from './maps/hotspot-ops-panel';
import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import {
  buildHotspotsForRange,
  getAdminDriverMapLocations,
  getHotspotVisualization,
  getUserFacingError,
} from '../api';
import {
  BorderedPageSection,
  DataState,
  DateInputField,
  SelectorMenu,
} from './index';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import { useDarkMode } from '../hooks/use-dark-mode';
import AdminDriverMarkerLayer from './maps/admin-driver-marker-layer';
import { PHONE_MAP_CONTROLS } from './maps/map-phone-classes';
import type { AdminMapCity, Driver } from '../types';
import {
  adminPollingTiers,
  adminQueryKeys,
  shouldRetryAdminQuery,
} from '../utils/admin-query';
import { formatDate } from '../utils/formatters';
import {
  HOTSPOT_DEMAND_SOURCE_OPTIONS,
  PEAK_CLUSTER_OUTLINE_STROKE,
  SUPPLY_GAP_BASE_BORDER,
  SUPPLY_GAP_INNER_STROKE,
  SUPPLY_GAP_INSET_SCALE,
  SUPPLY_GAP_OUTER_STROKE,
  computeHotspotAverageEarningsMwk,
  computeInsetPolygon,
  computePeakPerimeterEdges,
  formatHotspotDemandSourceLabel,
  getOptionBTierStyle,
  isHotspotSupplyGap,
  resolveHotspotDemandBand,
} from '../utils/hotspot-tiers';
import {
  buildTopHotspotOpsItems,
  resolveFocusedHotspotTarget,
  shouldOpenOpsPanelByDefault,
  type FocusedHotspotTarget,
  type RankedHotspotOpsItem,
} from '../utils/hotspot-ops-panel';
import { getLeafletTileConfig } from '../utils/map-tiles';
import {
  getHotspotComparisonValues,
  getPreviousHotspotRequest,
} from '../utils/hotspot-period-comparison';
import RefreshIcon from '@mui/icons-material/Refresh';
import type {
  HotspotDemandType,
  HotspotHexagon,
  HotspotVisualizationRequest,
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
function hexToPolygon(hex: HotspotHexagon): [number, number][] | null {
  if (hex.boundary && hex.boundary.length > 1) {
    return hex.boundary.map(
      (point) => [point[0], point[1]] as [number, number],
    );
  }
  return null;
}

// Leaflet tracks window resizes, but the sidebar and grid can resize the map independently.
function InvalidateSizeOnResize() {
  const map = useMap();
  useEffect(() => {
    const container = map.getContainer();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => map.invalidateSize());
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

interface HotspotFocusRequest extends FocusedHotspotTarget {
  seq: number;
}

function FocusHotspotOnMap({
  focusRequest,
  panelRef,
  children,
}: {
  focusRequest: HotspotFocusRequest;
  panelRef: React.RefObject<HTMLElement>;
  children: ReactNode;
}) {
  const map = useMap();
  const popupRef = useRef<LeafletPopup>(null);

  useEffect(() => {
    const fitPopup = (animate: boolean) => {
      const mapBounds = map.getContainer().getBoundingClientRect();
      const panelBounds = panelRef.current?.getBoundingClientRect();
      const availableWidth =
        panelBounds && panelBounds.width <= mapBounds.width / 2
          ? panelBounds.left - mapBounds.left
          : mapBounds.width;
      // Reserve the popup's maximum width, its Leaflet margins and a gap.
      const offset = Math.max(0, mapBounds.width / 2 + 165 - availableWidth);
      // On phones the collapsed disclosure spans the map above the popup.
      const phoneOffset =
        panelBounds && panelBounds.width > mapBounds.width / 2
          ? Math.max(
              0,
              panelBounds.bottom - mapBounds.top + 205 - mapBounds.height / 2,
            )
          : 0;
      const center = map.project(focusRequest.center);
      map.panTo(map.unproject(center.add([offset, -phoneOffset])), { animate });
    };

    let resizeTimer: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(resizeTimer);
      // Wait for the sidebar width to settle before repositioning the popup.
      resizeTimer = setTimeout(() => {
        if (popupRef.current?.isOpen()) fitPopup(false);
      }, 100);
    };

    fitPopup(true);
    map.on('resize', onResize);
    return () => {
      map.off('resize', onResize);
      clearTimeout(resizeTimer);
    };
  }, [focusRequest, map, panelRef]);

  // Leaflet popup auto-pan would interrupt the pan to the selected cell.
  return (
    <Popup
      key={focusRequest.seq}
      ref={popupRef}
      position={focusRequest.center}
      maxWidth={270}
      autoPan={false}
      className="max-sm:[&_.leaflet-popup-content]:max-h-40 max-sm:[&_.leaflet-popup-content]:overflow-y-auto"
    >
      {children}
    </Popup>
  );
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
        if ((event.target as HTMLElement).closest('button')) return;
        event.stopPropagation();
        start.current = {
          x: event.clientX,
          y: event.clientY,
          pointerId: event.pointerId,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
        setDragging(true);
      }}
      onPointerMove={(event) => {
        const origin = start.current;
        if (!origin || origin.pointerId !== event.pointerId) return;
        setOffset({
          x: event.clientX - origin.x,
          y: event.clientY - origin.y,
        });
      }}
      onPointerUp={(event) => {
        const origin = start.current;
        if (!origin || origin.pointerId !== event.pointerId) return;
        const moved = Math.hypot(
          event.clientX - origin.x,
          event.clientY - origin.y,
        );
        finish(moved <= NOTICE_TAP_DISTANCE || moved >= NOTICE_SWIPE_DISTANCE);
      }}
      onPointerCancel={() => finish(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onDismiss();
      }}
    >
      <button
        type="button"
        className="admin-icon-button absolute right-1.5 top-1.5 max-sm:h-11 max-sm:w-11"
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
  { value: '7', label: 'Low (H3-7, ~5.16 km²)' },
  { value: '8', label: 'Medium (H3-8, ~0.74 km²)' },
  { value: '9', label: 'High (H3-9, ~0.11 km²)' },
  { value: '10', label: 'Very High (H3-10, ~0.015 km²)' },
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

const defaultDriverStatuses: Driver['status'][] = ['online', 'busy', 'on_trip'];

export default function HotspotHeatmap({
  className = '',
  defaultCenter = [-15.786, 35.005], // Blantyre (default city)
  defaultZoom = 13,
  variant = 'full',
}: HotspotHeatmapProps) {
  const isCompact = variant === 'compact';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const isDarkMode = useDarkMode();
  const tileConfig = getLeafletTileConfig(isDarkMode);
  const [metricType, setMetricType] =
    useState<HotspotVisualizationRequest['metric']>('weighted_demand');
  const [demandType, setDemandType] = useState<HotspotDemandType>('pickup');
  const [resolution, setResolution] = useState<number>(8);
  const [selectedCity, setSelectedCity] = useState<CityKey>('blantyre');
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
  const [hoveredHex, setHoveredHex] = useState<HotspotHexagon | null>(null);
  const [opsPanelExpanded, setOpsPanelExpanded] = useState<boolean>(() =>
    typeof window === 'undefined'
      ? true
      : shouldOpenOpsPanelByDefault(window.innerWidth),
  );
  const [focusRequest, setFocusRequest] = useState<HotspotFocusRequest | null>(
    null,
  );
  const opsPanelRef = useRef<HTMLElement>(null);
  const [isBuildingHotspots, setIsBuildingHotspots] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [showDrivers, setShowDrivers] = useState(true);
  // The driver-layer notice stays dismissed until positions load successfully again
  // (dataUpdatedAt advances), so automatic retries do not keep re-opening it.
  const [driverNoticeDismissedAt, setDriverNoticeDismissedAt] = useState<
    number | null
  >(null);
  const [driverStatuses, setDriverStatuses] = useState<Driver['status'][]>(
    defaultDriverStatuses,
  );

  // Build request params
  const requestParams: HotspotVisualizationRequest = useMemo(
    () => ({
      resolution,
      metric: metricType,
      demandType,
      startDate: dateRange.start,
      endDate: dateRange.end,
      city: selectedCity,
    }),
    [resolution, metricType, demandType, dateRange, selectedCity],
  );
  const previousRequest = isCompact
    ? null
    : getPreviousHotspotRequest(requestParams);

  // Fetch hotspot data. The compact (Drivers page) map shows drivers only, so it never loads hotspots.
  const { data, isLoading, error, refetch } = useQuery({
    queryKey: adminQueryKeys.hotspots.visualization(requestParams),
    queryFn: () => getHotspotVisualization(requestParams),
    // Each response includes live supply alongside cached historical demand.
    staleTime: adminPollingTiers.standard,
    refetchInterval: adminPollingTiers.standard,
    refetchIntervalInBackground: false,
    retry: shouldRetryAdminQuery,
    enabled: !isCompact,
  });
  const previousQuery = useQuery({
    queryKey: adminQueryKeys.hotspots.previousVisualization(previousRequest),
    queryFn: previousRequest
      ? () => getHotspotVisualization(previousRequest)
      : skipToken,
    staleTime: adminPollingTiers.slow,
    refetchOnWindowFocus: false,
    retry: shouldRetryAdminQuery,
  });
  const comparisonValues = useMemo(
    () =>
      previousQuery.data &&
      getHotspotComparisonValues(previousQuery.data.hexagons),
    [previousQuery.data],
  );

  const peakPerimeterEdges = useMemo(
    () => computePeakPerimeterEdges(data?.hexagons ?? [], data?.tierThresholds),
    [data?.hexagons, data?.tierThresholds],
  );

  const driverMapQuery = useMemo(
    () => ({
      city: selectedCity,
      status: driverStatuses,
      limit: 1_000,
    }),
    [driverStatuses, selectedCity],
  );
  const driverLocationsQuery = useQuery({
    queryKey: adminQueryKeys.drivers.mapLocations(driverMapQuery),
    queryFn: () => getAdminDriverMapLocations(driverMapQuery),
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
    hotspotMetricOptions.find((option) => option.value === metricType)?.label ??
    'Weighted Demand';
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
        demandType,
      });
      const filters = { queryKey: adminQueryKeys.hotspots.visualizations };
      await queryClient.cancelQueries(filters);
      await queryClient.invalidateQueries(filters);
    } catch (buildFailure) {
      setBuildError(
        getUserFacingError(buildFailure, 'Failed to build hotspot aggregates.'),
      );
    } finally {
      setIsBuildingHotspots(false);
    }
  }, [
    dateRange.end,
    dateRange.start,
    demandType,
    isBuildingHotspots,
    queryClient,
    resolution,
  ]);

  const toggleDriverStatus = useCallback((status: Driver['status']) => {
    setDriverStatuses((current) =>
      current.includes(status)
        ? current.filter((value) => value !== status)
        : [...current, status],
    );
  }, []);

  const handleSelectDriver = useCallback(
    (driverId: string) =>
      navigate(`/drivers/${encodeURIComponent(driverId)}/live-tracking`),
    [navigate],
  );

  const visibleDrivers = showDrivers
    ? driverLocationsQuery.data?.drivers
    : undefined;

  const topHotspotItems = useMemo(
    () => (isCompact ? [] : buildTopHotspotOpsItems(data)),
    [data, isCompact],
  );
  const avgFareMwk = useMemo(
    () =>
      isCompact ? null : computeHotspotAverageEarningsMwk(data?.hexagons ?? []),
    [data?.hexagons, isCompact],
  );
  const activeFocusedCell = focusRequest
    ? topHotspotItems.find((item) => item.h3Index === focusRequest.h3Index) ??
      data?.hexagons?.find((hex) => hex.h3Index === focusRequest.h3Index)
    : undefined;

  const handleSelectTopHotspot = useCallback(
    (item: RankedHotspotOpsItem) => {
      const target = resolveFocusedHotspotTarget(
        item.h3Index,
        topHotspotItems,
        data?.hexagons ?? [],
      );
      if (!target) return;
      setFocusRequest((prev) => ({
        ...target,
        seq: (prev?.seq ?? 0) + 1,
      }));
    },
    [data?.hexagons, topHotspotItems],
  );

  const clearHotspotFocus = () => {
    setFocusRequest(null);
    setHoveredHex(null);
  };

  // Get metric label
  const getMetricLabel = (type: string): string =>
    hotspotMetricOptions.find((o) => o.value === type)?.label ?? type;

  const content = (
    <>
      {/* Header */}
      {!isCompact && (
        <div className="pt-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
            <div>
              <h2 className="admin-text-section">
                Hotspot Heatmap
              </h2>
              <p className="text-xs text-muted-foreground">
                Visualize ride demand and driver activity across canonical H3
                zones
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className={
                  showDrivers ? 'btn-green text-xs' : 'btn-secondary text-xs'
                }
                aria-pressed={showDrivers}
                onClick={() => setShowDrivers((current) => !current)}
              >
                Live Driver Map: {showDrivers ? 'On' : 'Off'}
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
                  className={isLoading ? 'animate-spin text-primary' : ''}
                />
                Refresh
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      {!isCompact && (
        <div className="admin-filter-rows bg-muted/40 pb-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(15.5rem,1fr)_minmax(0,1fr)] xl:grid-cols-[minmax(0,1.15fr)_minmax(15.5rem,1.15fr)_minmax(0,1.15fr)_minmax(7.5rem,0.9fr)_minmax(7.5rem,0.9fr)] gap-3 sm:gap-4">
            {/* Metric Type */}
            <div className="max-sm:col-span-2">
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
                  if (value !== metricType) clearHotspotFocus();
                  setMetricType(value as typeof metricType);
                  metricTypeMenu.closeMenu();
                }}
                wrapperClassName="w-full"
                menuClassName="z-[1100]"
              />
            </div>

            {/* Demand Source */}
            <div className="max-sm:col-span-2">
              <span className="mb-1 block text-xs font-medium text-foreground">
                Demand Source
              </span>
              <div
                role="group"
                aria-label="Demand Source"
                className="grid h-[34px] grid-cols-3 gap-0.5 rounded-[var(--admin-radius)] border border-border bg-card p-0.5"
              >
                {HOTSPOT_DEMAND_SOURCE_OPTIONS.map((option) => {
                  const isActive = demandType === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => {
                        if (!isActive) clearHotspotFocus();
                        setDemandType(option.value);
                      }}
                      className={`rounded-[6px] px-2 text-xs font-medium whitespace-nowrap transition-colors ${
                        isActive
                          ? 'bg-primary-600 text-white shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Resolution */}
            <div className="max-sm:col-span-2">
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
                  if (value !== String(resolution)) clearHotspotFocus();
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
              onChange={(value) => {
                if (value !== dateRange.start) clearHotspotFocus();
                setDateRange({ ...dateRange, start: value });
              }}
              max={dateRange.end}
            />

            {/* End Date */}
            <DateInputField
              label="To"
              value={dateRange.end}
              onChange={(value) => {
                if (value !== dateRange.end) clearHotspotFocus();
                setDateRange({ ...dateRange, end: value });
              }}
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
            onClick={() => {
              if (city.key !== selectedCity) clearHotspotFocus();
              setSelectedCity(city.key);
            }}
            className={`px-2 py-0.5 max-sm:min-h-11 max-sm:px-3 rounded-full text-xs font-medium transition-colors ${
              selectedCity === city.key
                ? 'bg-primary-600 text-white shadow-sm'
                : 'border border-border bg-muted text-muted-foreground hover:text-foreground'
            }`}
          >
            {city.label}
          </button>
        ))}
      </div>

      <div className="-mx-gutter bg-card px-gutter pb-1 text-card-foreground">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-0 block text-xs font-medium text-foreground">
              Driver Status:
            </span>
            {driverStatusOptions.map((option) => {
              const isSelected = driverStatuses.includes(option.value);
              return (
                <button
                  key={option.value}
                  type="button"
                  className={`px-2 py-0.5 max-sm:min-h-11 max-sm:px-3 rounded-full text-xs font-medium transition-colors ${
                    isSelected
                      ? 'bg-primary-600 text-white shadow-sm'
                      : 'border border-border bg-muted text-muted-foreground hover:text-foreground'
                  }`}
                  aria-pressed={isSelected}
                  onClick={() => toggleDriverStatus(option.value)}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              {driverLocationsQuery.data?.drivers.length ?? 0} visible
              {driverLocationsQuery.data?.truncated
                ? ` of ${driverLocationsQuery.data.total}`
                : ''}
            </span>
            <span>
              As of{' '}
              {formatDate(driverLocationsQuery.data?.generatedAtUtc, {
                emptyText: 'not loaded',
              })}
            </span>
            <button
              type="button"
              className="btn-secondary text-xs mb-2"
              disabled={
                !showDrivers ||
                driverStatuses.length === 0 ||
                driverLocationsQuery.isFetching
              }
              onClick={() => void driverLocationsQuery.refetch()}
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
            Select at least one driver status to display the live fleet layer.
          </p>
        )}
        {driverLocationsQuery.data?.truncated && (
          <p
            className="mt-2 text-xs text-muted-foreground"
            role="status"
          >
            The API safety limit is active. Narrow the status filters to inspect
            all matching drivers.
          </p>
        )}
      </div>

      {buildError && (
        <div
          className="-mx-gutter border-b border-destructive/20 bg-destructive/10 px-gutter py-2 text-xs text-destructive"
          role="alert"
        >
          Hotspot build failed: {buildError}
        </div>
      )}

      {/* Compact: driver-only summary in place of the hotspot strip */}
      {isCompact && (
        <div
          className="-mx-gutter px-gutter py-2 bg-teal-600/80 text-white text-xs flex flex-wrap gap-x-4 gap-y-1"
          aria-live="polite"
        >
          <span>
            City:{' '}
            <span className="font-medium">
              {cityConfigs.find((city) => city.key === selectedCity)?.label ??
                selectedCity}
            </span>
          </span>
          {driverStatusOptions
            .filter((option) => driverStatuses.includes(option.value))
            .map((option) => (
              <span key={option.value}>
                {option.label}:{' '}
                <span className="font-medium">
                  {driverLocationsQuery.data
                    ? driverLocationsQuery.data.drivers.filter(
                        (driver) => driver.status === option.value,
                      ).length
                    : '—'}
                </span>
              </span>
            ))}
        </div>
      )}

      {/* Debug strip */}
      {!isCompact && data?.debug && (
        <div className="-mx-gutter px-gutter py-2 bg-teal-600/80 text-white text-xs flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Range:{' '}
              <span className="font-medium">{data.debug.dateRangeUtc}</span>
            </span>
            <span>
              H3-
              <span className="font-medium">{data.debug.resolution}</span>
            </span>
            <span>
              Metric:{' '}
              <span className="font-medium">
                {getMetricLabel(data.debug.metric)}
              </span>
            </span>
            <span>
              Source:{' '}
              <span className="font-medium">
                {formatHotspotDemandSourceLabel(data.demandType ?? demandType)}
              </span>
            </span>
            {data.city && (
              <span>
                City: <span className="font-medium">{data.city}</span>
              </span>
            )}
            <span>
              <span className="font-medium">{data.totalHexagons}</span> cells
            </span>
            {data.debug.totalRides > 0 && (
              <span>
                Rides:{' '}
                <span className="font-medium">{data.debug.totalRides}</span>
              </span>
            )}
            {data.debug.totalIntents > 0 && (
              <span>
                Intents:{' '}
                <span className="font-medium">{data.debug.totalIntents}</span>
              </span>
            )}
            {data.debug.boundaryFailures > 0 && (
              <span className="font-medium text-foreground">
                ⚠{' '}
                <span className="font-medium">
                  {data.debug.boundaryFailures}
                </span>{' '}
                missing boundaries
              </span>
            )}
          </div>
          <span className="inline-flex items-center rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-semibold">
            Canonical H3-{data.debug.resolution} · 4-Tier Ops + Supply Gap
          </span>
        </div>
      )}

      {/* Map Container */}
      {/* Compact fills the rest of its grid cell so the map meets the section's bottom edge. */}
      <div
        className={`relative ${isCompact ? 'min-h-[480px] flex-1' : 'h-[540px] max-sm:h-[420px]'}`}
      >
        {/* Loading overlay */}
        {!isCompact && isLoading && !data && (
          <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-card/70">
            <DataState
              kind="loading"
              label="Loading hotspot data"
            />
          </div>
        )}

        {/* Error message */}
        {!isCompact && error instanceof Error && (
          <div className="absolute left-3 top-3 z-[1000] max-w-sm rounded-lg border border-destructive/20 bg-card p-3 shadow-lg max-sm:inset-x-0 max-sm:top-0 max-sm:max-w-none max-sm:!rounded-none max-sm:border-x-0 max-sm:border-t-0 max-sm:px-gutter max-sm:shadow-none">
            <div>
              <p className="text-sm font-medium text-foreground">
                Hotspot layer unavailable
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                The hotspot data could not be loaded. Try again in a moment.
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
          driverNoticeDismissedAt !== driverLocationsQuery.dataUpdatedAt && (
            <DismissibleMapNotice
              className="absolute right-3 top-3 z-[1000] max-w-sm rounded-lg border border-border bg-card p-3 pr-9 shadow-lg max-sm:inset-x-0 max-sm:top-0 max-sm:max-w-none max-sm:!rounded-none max-sm:border-x-0 max-sm:border-t-0 max-sm:pl-gutter max-sm:pr-14 max-sm:shadow-none"
              onDismiss={() =>
                setDriverNoticeDismissedAt(driverLocationsQuery.dataUpdatedAt)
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
                onClick={() => void driverLocationsQuery.refetch()}
              >
                Retry driver layer
              </button>
            </DismissibleMapNotice>
          )}

        <MapContainer
          center={defaultCenter}
          zoom={defaultZoom}
          className={`h-full w-[calc(100%+var(--page-gutter)*2)] -ml-gutter ${PHONE_MAP_CONTROLS}`}
          style={{ background: tileConfig.background }}
        >
          <AdminBasemapLayer isDarkMode={isDarkMode} />
          {/* Fly to city whenever selectedCity changes */}
          <InvalidateSizeOnResize />
          <FlyToCity city={cityConfigs.find((c) => c.key === selectedCity)!} />

          {focusRequest && activeFocusedCell && (
            <FocusHotspotOnMap focusRequest={focusRequest} panelRef={opsPanelRef}>
              <HotspotCellPopup
                hex={activeFocusedCell}
                metric={metricType ?? 'weighted_demand'}
                metricLabel={getMetricLabel(
                  metricType ?? 'weighted_demand',
                )}
                demandType={demandType}
                resolution={data?.resolution ?? resolution}
                thresholds={data?.tierThresholds}
              />
            </FocusHotspotOnMap>
          )}

          {/* Render Option B 4-tier hexagons, Peak emphasis, and dual-stroke dashed supply-gap outlines */}
          {!isCompact &&
            data?.hexagons?.map((hex) => {
              const positions = hexToPolygon(hex);
              if (!positions) return null; // boundary unavailable — skip silently

              const band = resolveHotspotDemandBand(hex, data.tierThresholds);
              const tier = getOptionBTierStyle(band);
              const supplyGap = isHotspotSupplyGap(hex, data.tierThresholds);
              const isHovered = hoveredHex?.h3Index === hex.h3Index;
              const isFocused = activeFocusedCell?.h3Index === hex.h3Index;
              const insetPositions = supplyGap
                ? computeInsetPolygon(
                    hex.boundary,
                    hex.center,
                    SUPPLY_GAP_INSET_SCALE,
                  )
                : [];

              return (
                <Fragment key={hex.h3Index}>
                  <Polygon
                    positions={positions}
                    pathOptions={{
                      fillColor: tier.fill,
                      fillOpacity: tier.fillOpacity,
                      color:
                        isHovered || isFocused
                          ? '#0F172A'
                          : supplyGap
                            ? SUPPLY_GAP_BASE_BORDER.color
                            : tier.stroke,
                      weight: isFocused
                        ? 2.4
                        : isHovered
                          ? 2.2
                          : supplyGap
                            ? SUPPLY_GAP_BASE_BORDER.weight
                            : tier.weight,
                    }}
                    eventHandlers={{
                      mouseover: () => setHoveredHex(hex),
                      mouseout: () => setHoveredHex(null),
                    }}
                  >
                    <Popup maxWidth={270}>
                      <HotspotCellPopup
                        hex={hex}
                        metric={metricType ?? 'weighted_demand'}
                        metricLabel={getMetricLabel(
                          metricType ?? 'weighted_demand',
                        )}
                        demandType={demandType}
                        resolution={data.resolution ?? resolution}
                        thresholds={data.tierThresholds}
                      />
                    </Popup>
                  </Polygon>

                  {supplyGap && insetPositions.length >= 3 && (
                    <>
                      <Polygon
                        positions={insetPositions}
                        interactive={false}
                        pathOptions={{
                          fill: false,
                          ...SUPPLY_GAP_OUTER_STROKE,
                        }}
                      />
                      <Polygon
                        positions={insetPositions}
                        interactive={false}
                        pathOptions={{
                          fill: false,
                          ...SUPPLY_GAP_INNER_STROKE,
                        }}
                      />
                    </>
                  )}
                </Fragment>
              );
            })}

          {!isCompact && peakPerimeterEdges.length > 0 && (
            <Polyline
              positions={peakPerimeterEdges}
              interactive={false}
              pathOptions={PEAK_CLUSTER_OUTLINE_STROKE}
            />
          )}

          {visibleDrivers && (
            <AdminDriverMarkerLayer
              drivers={visibleDrivers}
              onSelectDriver={handleSelectDriver}
            />
          )}
        </MapContainer>

        {/* Option B Collapsible Top 5 Hotspots & Supply-Gap Operations Panel */}
        {!isCompact && topHotspotItems.length > 0 && (
          <HotspotOpsPanel
            panelRef={opsPanelRef}
            cityLabel={
              cityConfigs.find((c) => c.key === selectedCity)?.label ??
              selectedCity
            }
            demandType={demandType}
            items={topHotspotItems}
            avgFareMwk={avgFareMwk}
            comparison={previousRequest && {
              currentStart: dateRange.start,
              currentEnd: dateRange.end,
              previousStart: previousRequest.startDate,
              previousEnd: previousRequest.endDate,
              values: comparisonValues,
              isLoading: previousQuery.isLoading,
            }}
            focusedH3Index={activeFocusedCell?.h3Index ?? null}
            isExpanded={opsPanelExpanded}
            onToggleExpanded={() => setOpsPanelExpanded((current) => !current)}
            onSelectHotspot={handleSelectTopHotspot}
          />
        )}
      </div>

      {/* Option B Legend Footer */}
      {!isCompact && (
        <HotspotLegendFooter
          metric={metricType ?? 'weighted_demand'}
          hexagons={data?.hexagons ?? []}
          p50={data?.p50}
          p95={data?.p95}
          maxValue={data?.cityMaxRawValue ?? data?.maxValue}
          tierThresholds={data?.tierThresholds}
          drivers={visibleDrivers}
        />
      )}
    </>
  );

  return isCompact ? (
    <div
      className={`flex h-full flex-col bg-card px-gutter text-card-foreground ${className}`}
    >
      {content}
    </div>
  ) : (
    <BorderedPageSection
      padding="none"
      className={`bg-card text-card-foreground ${className}`}
    >
      {content}
    </BorderedPageSection>
  );
}

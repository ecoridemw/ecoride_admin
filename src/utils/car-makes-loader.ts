// Pure adapters over the API snapshot. No independent local catalogue.
import type {
  VehicleCatalogAssets,
  VehicleCatalogAssetMake,
} from '../types';

export interface VehicleMake {
  id: string;
  name: string;
}
export interface VehicleModel {
  fullName: string;
  displayName: string;
  vehicleType: string;
  capacity: number;
}
const normalize = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, '-');
function findMake(
  make: string,
  assets?: VehicleCatalogAssets,
): VehicleCatalogAssetMake | undefined {
  const key = normalize(make);
  return assets?.makes.find((m) =>
    [m.id, m.name, ...m.aliases].some(
      (alias) => normalize(alias) === key,
    ),
  );
}
export function getCarMakes(
  assets?: VehicleCatalogAssets,
): VehicleMake[] {
  // Form values retain their historical display labels; stable IDs are API lookup keys.
  return (
    assets?.makes.map((m) => ({
      id: m.name,
      name: m.name,
    })) ?? []
  );
}
export function getModelsForMake(
  make: string,
  assets?: VehicleCatalogAssets,
): VehicleModel[] {
  return (
    findMake(make, assets)?.models.map((m) => ({
      fullName: m.name,
      displayName: m.displayName,
      vehicleType: m.vehicleType,
      capacity: m.capacity,
    })) ?? []
  );
}
export function findModelSpec(
  make: string,
  model: string,
  assets?: VehicleCatalogAssets,
): { vehicleType: string; capacity: number } | null {
  const entry = findMake(make, assets);
  if (!entry) return null;
  let requested = model.trim();
  for (const prefix of [
    entry.name,
    entry.id,
    ...entry.aliases,
  ].sort((a, b) => b.length - a.length)) {
    if (
      requested
        .toLowerCase()
        .startsWith(`${prefix.toLowerCase()} `)
    ) {
      requested = requested.slice(prefix.length + 1).trim();
      break;
    }
  }
  const found = entry.models.find(
    (m) =>
      m.name.toLowerCase() === model.trim().toLowerCase() ||
      m.displayName.toLowerCase() ===
        requested.toLowerCase(),
  );
  return found
    ? {
        vehicleType: found.vehicleType,
        capacity: found.capacity,
      }
    : null;
}

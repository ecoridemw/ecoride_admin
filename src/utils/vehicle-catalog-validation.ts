import type { VehicleCatalogAssets } from '../types';

const vehicleTypes = new Set([
  'sedan',
  'hatchback',
  'suv',
  'van',
  'luxury',
  'compact',
  'truck',
  'other',
]);
const isRecord = (
  v: unknown,
): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null;

export function isVehicleCatalogAssets(
  value: unknown,
): value is VehicleCatalogAssets {
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    typeof value.version !== 'string' ||
    !/^[a-f0-9]{64}$/.test(value.version) ||
    !Array.isArray(value.makes) ||
    value.makes.length === 0
  )
    return false;
  return value.makes.every(
    (make: unknown) =>
      isRecord(make) &&
      typeof make.id === 'string' &&
      typeof make.name === 'string' &&
      make.name.length > 0 &&
      Array.isArray(make.aliases) &&
      make.aliases.every(
        (alias: unknown) => typeof alias === 'string',
      ) &&
      Array.isArray(make.models) &&
      make.models.length > 0 &&
      make.models.every(
        (model: unknown) =>
          isRecord(model) &&
          typeof model.name === 'string' &&
          typeof model.displayName === 'string' &&
          model.displayName.length > 0 &&
          typeof model.vehicleType === 'string' &&
          vehicleTypes.has(model.vehicleType) &&
          typeof model.capacity === 'number' &&
          Number.isInteger(model.capacity) &&
          model.capacity >= 1 &&
          model.capacity <= 50,
      ),
  );
}

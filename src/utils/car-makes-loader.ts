// Vehicle catalog loader for local JSON files.
// This provides offline-first vehicle makes/models from every file in car_makes.

export interface VehicleSpec {
  VehicleType: string;
  Capacity: number;
}

export interface VehicleMake {
  id: string;
  name: string;
}

export interface VehicleModel {
  fullName: string; // Full name e.g., "Toyota Corolla Sedan"
  displayName: string; // Just the model part e.g., "Corolla Sedan"
  vehicleType: string;
  capacity: number;
}

type VehicleModelData = Record<string, VehicleSpec>;

// Map of make ID to model data
const carMakeModules = import.meta.glob<VehicleModelData>(
  '../car_makes/*.json',
  {
    eager: true,
    import: 'default',
  },
);

const makesData: Record<string, VehicleModelData> =
  Object.fromEntries(
    Object.entries(carMakeModules).map(([path, data]) => {
      const fileName = path.split('/').pop() ?? '';
      const makeName = fileName.replace(/\.json$/i, '');
      return [makeName, data];
    }),
  );

/**
 * Get all available car makes
 */
export function getCarMakes(): VehicleMake[] {
  return Object.keys(makesData)
    .sort()
    .map((name) => ({
      id: name,
      name,
    }));
}

/**
 * Get all models for a specific make
 * @param makeId The make ID (e.g., "Toyota")
 * @returns Array of models with their specs
 */
export function getModelsForMake(
  makeId: string,
): VehicleModel[] {
  const data = makesData[makeId];
  if (!data) return [];

  return Object.entries(data)
    .map(([fullName, spec]) => {
      // Extract just the model name by removing the make prefix
      // e.g., "Toyota Corolla Sedan" -> "Corolla Sedan"
      const makePrefix = `${makeId} `;
      const displayName = fullName.startsWith(makePrefix)
        ? fullName.slice(makePrefix.length)
        : fullName;

      return {
        fullName,
        displayName,
        vehicleType: spec.VehicleType.toLowerCase(),
        capacity: spec.Capacity,
      };
    })
    .sort((a, b) =>
      a.displayName.localeCompare(b.displayName),
    );
}

/**
 * Find a model spec by make and model name
 */
export function findModelSpec(
  makeId: string,
  modelInput: string,
): { vehicleType: string; capacity: number } | null {
  const models = getModelsForMake(makeId);
  const inputLower = modelInput.trim().toLowerCase();
  const fullNameLower =
    `${makeId} ${modelInput}`.toLowerCase();

  const match = models.find(
    (m) =>
      m.displayName.toLowerCase() === inputLower ||
      m.fullName.toLowerCase() === inputLower ||
      m.fullName.toLowerCase() === fullNameLower,
  );

  if (match) {
    return {
      vehicleType: match.vehicleType,
      capacity: match.capacity,
    };
  }

  return null;
}

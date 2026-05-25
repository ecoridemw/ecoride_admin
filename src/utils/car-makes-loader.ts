// Vehicle catalog loader for local JSON files
// This provides offline-first vehicle makes/models from the car_makes folder

import BMWData from '../car_makes/BMW.json';
import AudiData from '../car_makes/Audi.json';
import FordData from '../car_makes/Ford.json';
import GWMData from '../car_makes/GWM.json';
import HavalData from '../car_makes/Haval.json';
import HondaData from '../car_makes/Honda.json';
import HyundaiData from '../car_makes/Hyundai.json';
import KiaData from '../car_makes/Kia.json';
import MazdaData from '../car_makes/Mazda.json';
import MercedesBenzData from '../car_makes/Mercedes-Benz.json';
import MitsubishiData from '../car_makes/Mitsubishi.json';
import OmodaData from '../car_makes/Omoda.json';
import PeugeotData from '../car_makes/Peugeot.json';
import RenaultData from '../car_makes/Renault.json';
import SuzukiData from '../car_makes/Suzuki.json';
import ToyotaData from '../car_makes/Toyota.json';
import VolvoData from '../car_makes/Volvo.json';
import VWData from '../car_makes/VW.json';

export interface VehicleSpec {
  VehicleType: string;
  Capacity: number;
}

export interface VehicleMake {
  id: string;
  name: string;
}

export interface VehicleModel {
  fullName: string;       // Full name e.g., "Toyota Corolla Sedan"
  displayName: string;    // Just the model part e.g., "Corolla Sedan"
  vehicleType: string;
  capacity: number;
}

type VehicleModelData = Record<string, VehicleSpec>;

// Map of make ID to model data
const makesData: Record<string, VehicleModelData> = {
  'Audi': AudiData,
  'BMW': BMWData,
  'Ford': FordData,
  'GWM': GWMData,
  'Haval': HavalData,
  'Honda': HondaData,
  'Hyundai': HyundaiData,
  'Kia': KiaData,
  'Mazda': MazdaData,
  'Mercedes-Benz': MercedesBenzData,
  'Mitsubishi': MitsubishiData,
  'Omoda': OmodaData,
  'Peugeot': PeugeotData,
  'Renault': RenaultData,
  'Suzuki': SuzukiData,
  'Toyota': ToyotaData,
  'Volvo': VolvoData,
  'VW': VWData,
};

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
export function getModelsForMake(makeId: string): VehicleModel[] {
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
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/**
 * Find a model spec by make and model name
 */
export function findModelSpec(
  makeId: string,
  modelInput: string
): { vehicleType: string; capacity: number } | null {
  const models = getModelsForMake(makeId);
  const inputLower = modelInput.trim().toLowerCase();
  const fullNameLower = `${makeId} ${modelInput}`.toLowerCase();

  const match = models.find(
    (m) =>
      m.displayName.toLowerCase() === inputLower ||
      m.fullName.toLowerCase() === inputLower ||
      m.fullName.toLowerCase() === fullNameLower
  );

  if (match) {
    return {
      vehicleType: match.vehicleType,
      capacity: match.capacity,
    };
  }

  return null;
}

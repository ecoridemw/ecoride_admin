// Vehicle color constants for consistent color selection

export const VEHICLE_COLORS = [
  'White',
  'Black',
  'Silver',
  'Gray',
  'Charcoal',
  'Blue',
  'Navy Blue',
  'Red',
  'Maroon',
  'Burgundy',
  'Green',
  'Teal',
  'Yellow',
  'Orange',
  'Brown',
  'Beige',
  'Tan',
  'Gold',
  'Champagne',
  'Bronze',
  'Purple',
  'Pink',
  'Cream',
] as const;

export type VehicleColor = (typeof VEHICLE_COLORS)[number];

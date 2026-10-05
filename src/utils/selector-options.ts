import type { SelectorMenuOption } from '../components/selector-menu';

export const LICENSE_PLATE_COLOR_OPTIONS: SelectorMenuOption[] =
  [
    { value: 'blackyellow', label: 'Black / Yellow' },
    { value: 'redwhite', label: 'Red / White' },
    { value: 'blackwhite', label: 'Black / White' },
    { value: 'bluewhite', label: 'Blue / White' },
  ];

export const VEHICLE_TYPE_OPTIONS: SelectorMenuOption[] = [
  { value: 'hatchback', label: 'Hatchback' },
  { value: 'compact', label: 'Compact' },
  { value: 'sedan', label: 'Sedan' },
  { value: 'suv', label: 'SUV' },
  { value: 'van', label: 'Van' },
  { value: 'truck', label: 'Truck' },
  { value: 'luxury', label: 'Luxury' },
  { value: 'other', label: 'Other' },
];

export const SIMPLE_VEHICLE_TYPE_OPTIONS: SelectorMenuOption[] =
  [
    { value: 'sedan', label: 'Sedan' },
    { value: 'suv', label: 'SUV' },
    { value: 'van', label: 'Van' },
    { value: 'luxury', label: 'Luxury' },
  ];

export const PASSENGER_CAPACITY_OPTIONS: SelectorMenuOption[] =
  [
    { value: '1', label: '1 passenger' },
    { value: '2', label: '2 passengers' },
    { value: '3', label: '3 passengers' },
    { value: '4', label: '4 passengers' },
    { value: '5', label: '5 passengers' },
    { value: '6', label: '6 passengers' },
    { value: '7', label: '7 passengers' },
    { value: '8', label: '8 passengers' },
    { value: '10', label: '10 passengers' },
    { value: '12', label: '12 passengers' },
  ];

import { useQuery } from '@tanstack/react-query';
import { getVehicleCatalogAssets } from '../api';

export const vehicleCatalogQueryKey = [
  'vehicleCatalogAssets',
] as const;

/** Mount-time hydration shared by registration, add and edit forms. */
export function useVehicleCatalog() {
  return useQuery({
    queryKey: vehicleCatalogQueryKey,
    queryFn: getVehicleCatalogAssets,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
}

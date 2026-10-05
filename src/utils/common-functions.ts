import type { SetURLSearchParams } from 'react-router-dom';

export interface SetSelectedRiderIdOptions {
  searchParams: URLSearchParams;
  setSearchParams: SetURLSearchParams;
  riderId: string | null;
  replace?: boolean;
}

/**
 * Updates or clears the rider ID and associated audit query parameters.
 */
export const setSelectedRiderId = ({
  searchParams,
  setSearchParams,
  riderId,
  replace = true,
}: SetSelectedRiderIdOptions): void => {
  const nextParams = new URLSearchParams(searchParams);

  if (riderId) {
    nextParams.set('riderId', riderId);
  } else {
    nextParams.delete('riderId');
    nextParams.delete('walletAudit');
  }

  setSearchParams(nextParams, { replace });
};

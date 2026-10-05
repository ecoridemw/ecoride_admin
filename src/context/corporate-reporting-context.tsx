import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { CorporateReportingQuery } from '../types';
import {
  getCorporatePeriodQuery,
  type CorporatePeriodPreset,
} from '../utils/corporate-reporting';

const STORAGE_KEY = 'ecoride:corporate:reporting-period';

type StoredPeriod = {
  preset: CorporatePeriodPreset;
  query: CorporateReportingQuery;
};

type CorporateReportingContextValue = StoredPeriod & {
  setPreset: (preset: CorporatePeriodPreset) => void;
  setQuery: (query: CorporateReportingQuery) => void;
};

const CorporateReportingContext =
  createContext<CorporateReportingContextValue | null>(
    null,
  );

function readInitialPeriod(): StoredPeriod {
  try {
    const parsed = JSON.parse(
      localStorage.getItem(STORAGE_KEY) ?? 'null',
    ) as StoredPeriod | null;
    if (
      parsed?.preset &&
      parsed.query?.from &&
      parsed.query?.to
    )
      return parsed;
  } catch {
    // A corrupt local preference must not prevent the corporate portal from loading.
  }
  return {
    preset: 'this_month',
    query: getCorporatePeriodQuery('this_month'),
  };
}

export function CorporateReportingProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [period, setPeriod] = useState<StoredPeriod>(
    readInitialPeriod,
  );

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(period),
    );
  }, [period]);

  const value = useMemo<CorporateReportingContextValue>(
    () => ({
      ...period,
      setPreset: (preset) =>
        setPeriod((current) => ({
          preset,
          query:
            preset === 'custom'
              ? current.query
              : getCorporatePeriodQuery(preset),
        })),
      setQuery: (query) =>
        setPeriod((current) => ({ ...current, query })),
    }),
    [period],
  );

  return (
    <CorporateReportingContext.Provider value={value}>
      {children}
    </CorporateReportingContext.Provider>
  );
}

export function useCorporateReportingPeriod() {
  const context = useContext(CorporateReportingContext);
  if (!context)
    throw new Error(
      'useCorporateReportingPeriod must be used within CorporateReportingProvider.',
    );
  return context;
}

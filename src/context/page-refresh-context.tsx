import {
  createContext,
  useContext,
  useState,
  useCallback,
  type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';

interface PageRefreshContextValue {
  isRefreshing: boolean;
  refreshPageData: () => Promise<void>;
  registerPageRefreshHandler: (
    handler: () => Promise<void> | void,
  ) => () => void;
}

const PageRefreshContext =
  createContext<PageRefreshContextValue | null>(null);

export function PageRefreshProvider({
  children,
}: {
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [customHandler, setCustomHandler] = useState<
    (() => Promise<void> | void) | null
  >(null);

  const registerPageRefreshHandler = useCallback(
    (handler: () => Promise<void> | void) => {
      setCustomHandler(() => handler);
      return () => setCustomHandler(null);
    },
    [],
  );

  const refreshPageData = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    const startTime = Date.now();

    try {
      if (customHandler) {
        await customHandler();
      } else {
        // Refetch active queries on the current page
        await queryClient.refetchQueries({
          type: 'active',
        });
      }
    } catch (err) {
      console.warn('Page refresh error:', err);
    } finally {
      const elapsed = Date.now() - startTime;
      const remaining = Math.max(0, 500 - elapsed);
      setTimeout(() => {
        setIsRefreshing(false);
      }, remaining);
    }
  }, [customHandler, isRefreshing, queryClient]);

  return (
    <PageRefreshContext.Provider
      value={{
        isRefreshing,
        refreshPageData,
        registerPageRefreshHandler,
      }}
    >
      {children}
    </PageRefreshContext.Provider>
  );
}

export function usePageRefresh() {
  const context = useContext(PageRefreshContext);
  if (!context) {
    throw new Error(
      'usePageRefresh must be used within a PageRefreshProvider',
    );
  }
  return context;
}

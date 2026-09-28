import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import {
  MultiTourKitProvider,
  Tour,
  TourStep,
  useTour,
  useTours,
} from '@tour-kit/react';
import {
  TourCardHeadless,
  TourOverlayHeadless,
} from '@tour-kit/react/headless';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined';
import CheckOutlinedIcon from '@mui/icons-material/CheckOutlined';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import {
  resolvePageTour,
  type PageTourDefinition,
  type PageTourTarget,
} from './page-tour-registry';
import {
  buildPageTourStorageKey,
  hasShownPageTour,
  markPageTourShown,
} from './page-tour-storage';

interface PageTourContextValue {
  canReplay: boolean;
  replayCurrentTour: () => void;
}

const PageTourContext = createContext<PageTourContextValue>({
  canReplay: false,
  replayCurrentTour: () => undefined,
});

const autoStartClaims = new Set<string>();
const multiTourProviderConfig = { persistence: { enabled: false } };
const LARGE_TARGET_VIEWPORT_RATIO = 0.5;
const TOUR_CARD_VIEWPORT_MARGIN = 16;

function isLocalTourHost() {
  if (typeof window === 'undefined') return true;
  const hostname = window.location.hostname.toLowerCase();
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.endsWith('.local')
  );
}

interface PinnedTourCardPosition {
  top: number;
  left: number;
}

function resolvePageTourTarget(target: PageTourTarget): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  if (typeof target === 'string') {
    const element = document.querySelector(target);
    return element instanceof HTMLElement ? element : null;
  }
  if (typeof target === 'function') return target();
  return target.current;
}

function waitForTourTarget(
  target: PageTourTarget,
  timeoutMs = 15_000,
): Promise<HTMLElement> {
  const immediate = resolvePageTourTarget(target);
  if (immediate) return Promise.resolve(immediate);

  return new Promise((resolve, reject) => {
    if (typeof document === 'undefined') {
      reject(new Error('Tour targets are unavailable outside the browser.'));
      return;
    }

    let settled = false;
    const finish = (element: HTMLElement) => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      window.clearTimeout(timeout);
      resolve(element);
    };
    const observer = new MutationObserver(() => {
      const element = resolvePageTourTarget(target);
      if (element) finish(element);
    });
    const timeout = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      observer.disconnect();
      reject(
        new Error('The page guide target did not become available in time.'),
      );
    }, timeoutMs);
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

function EcorideTourOverlay() {
  return (
    <TourOverlayHeadless
      className="fixed inset-0 z-[2900]"
      cutoutClassName="rounded-lg ring-2 ring-[--brand] ring-offset-2 ring-offset-transparent"
    />
  );
}

function EcorideTourCard() {
  const {
    currentStep,
    currentStepIndex,
    totalSteps,
    isFirstStep,
    isLastStep,
    next,
    prev,
    skip,
  } = useTour();
  const [pinnedPosition, setPinnedPosition] =
    useState<PinnedTourCardPosition | null>(null);

  useLayoutEffect(() => {
    if (!currentStep || currentStep.kind === 'hidden') {
      setPinnedPosition((current) => (current ? null : current));
      return undefined;
    }

    const target = resolvePageTourTarget(currentStep.target as PageTourTarget);
    if (!target) {
      setPinnedPosition((current) => (current ? null : current));
      return undefined;
    }

    let animationFrame = 0;
    const portalContent = document.querySelector('[data-tour="page-content"]');
    const updatePosition = () => {
      const targetRect = target.getBoundingClientRect();
      const shouldPin =
        targetRect.height >= window.innerHeight * LARGE_TARGET_VIEWPORT_RATIO;

      if (!shouldPin) {
        setPinnedPosition((current) => (current ? null : current));
        return;
      }

      const portalRect =
        portalContent instanceof HTMLElement
          ? portalContent.getBoundingClientRect()
          : null;
      const visibleTop = Math.max(
        TOUR_CARD_VIEWPORT_MARGIN,
        portalRect?.top ?? TOUR_CARD_VIEWPORT_MARGIN,
      );
      const visibleBottom = Math.max(
        visibleTop,
        Math.min(
          window.innerHeight - TOUR_CARD_VIEWPORT_MARGIN,
          portalRect?.bottom ?? window.innerHeight - TOUR_CARD_VIEWPORT_MARGIN,
        ),
      );
      const visibleLeft = Math.max(
        TOUR_CARD_VIEWPORT_MARGIN,
        portalRect?.left ?? TOUR_CARD_VIEWPORT_MARGIN,
      );
      const visibleRight = Math.max(
        visibleLeft,
        Math.min(
          window.innerWidth - TOUR_CARD_VIEWPORT_MARGIN,
          portalRect?.right ?? window.innerWidth - TOUR_CARD_VIEWPORT_MARGIN,
        ),
      );
      const nextPosition = {
        top: visibleTop + (visibleBottom - visibleTop) / 2,
        left: visibleLeft + (visibleRight - visibleLeft) / 2,
      };

      setPinnedPosition((current) =>
        current &&
        Math.abs(current.top - nextPosition.top) < 1 &&
        Math.abs(current.left - nextPosition.left) < 1
          ? current
          : nextPosition,
      );
    };
    const schedulePositionUpdate = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(updatePosition);
    };

    updatePosition();
    window.addEventListener('resize', schedulePositionUpdate);
    window.addEventListener('scroll', schedulePositionUpdate, true);
    const resizeObserver =
      typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(schedulePositionUpdate);
    resizeObserver?.observe(target);
    if (portalContent instanceof HTMLElement && portalContent !== target) {
      resizeObserver?.observe(portalContent);
    }

    return () => {
      window.cancelAnimationFrame(animationFrame);
      window.removeEventListener('resize', schedulePositionUpdate);
      window.removeEventListener('scroll', schedulePositionUpdate, true);
      resizeObserver?.disconnect();
    };
  }, [currentStep]);

  if (!currentStep || currentStep.kind === 'hidden') return null;
  const title =
    typeof currentStep.title === 'string' ? currentStep.title : 'Page guide';
  const tourContent =
    typeof currentStep.content === 'string'
      ? currentStep.content
      : String(currentStep.content ?? '');
  const percentage =
    totalSteps > 0 ? ((currentStepIndex + 1) / totalSteps) * 100 : 0;
  const pinnedStyle: CSSProperties | undefined = pinnedPosition
    ? {
        position: 'fixed',
        top: pinnedPosition.top,
        left: pinnedPosition.left,
        right: 'auto',
        bottom: 'auto',
        transform: 'translate(-50%, -50%)',
        maxHeight: 'calc(100dvh - 2rem)',
        overflowY: 'auto',
      }
    : undefined;

  return (
    <TourCardHeadless
      style={pinnedStyle}
      className="z-[3000] w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
    >
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Page guide · {currentStepIndex + 1} of {totalSteps}
            </p>
            <h2
              id={`tour-step-title-${currentStep.id}`}
              className="mt-1 text-base font-semibold text-foreground"
            >
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={skip}
            className="btn-secondary-round shrink-0"
            aria-label="Close page guide"
            title="Close page guide"
          >
            <CloseOutlinedIcon sx={{ fontSize: 16 }} />
          </button>
        </div>
      </div>

      <div className="space-y-4 px-4 py-4">
        <div
          className="h-1.5 overflow-hidden rounded-full bg-muted"
          aria-hidden="true"
        >
          <div
            className="h-full rounded-full bg-[--brand] transition-[width] duration-200"
            style={{ width: `${percentage}%` }}
          />
        </div>
        <p className="text-sm leading-6 text-muted-foreground">{tourContent}</p>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
        <button type="button" onClick={skip} className="btn-secondary text-xs">
          Skip guide
        </button>
        <div className="flex items-center gap-2">
          {!isFirstStep ? (
            <button
              type="button"
              onClick={prev}
              className="btn-secondary inline-flex items-center gap-1.5 text-xs"
            >
              <ArrowBackOutlinedIcon sx={{ fontSize: 16 }} />
              Back
            </button>
          ) : null}
          <button
            type="button"
            onClick={next}
            className="btn-primary inline-flex items-center gap-1.5 text-xs"
          >
            {isLastStep ? (
              <>
                Finish
                <CheckOutlinedIcon sx={{ fontSize: 16 }} />
              </>
            ) : (
              <>
                Next
                <ArrowForwardOutlinedIcon sx={{ fontSize: 16 }} />
              </>
            )}
          </button>
        </div>
      </div>
    </TourCardHeadless>
  );
}

function PageTourRuntime({
  definition,
  userId,
  children,
}: {
  definition: PageTourDefinition | null;
  userId: string;
  children: ReactNode;
}) {
  const { start, stop, isActive } = useTour();
  const { tours, activeTourId } = useTours();
  const activeTourIdRef = useRef(activeTourId);
  activeTourIdRef.current = activeTourId;
  const startRef = useRef(start);
  startRef.current = start;
  const registered = Boolean(
    definition && tours.some((tour) => tour.id === definition.tourId),
  );
  const tourConfig = useMemo(
    () => ({
      persistence: false,
      keyboard: true,
      a11y: {
        announceSteps: true,
        ariaLive: 'polite' as const,
        focusTrap: true,
        restoreFocus: true,
        reducedMotion: 'respect' as const,
      },
      scroll: {
        enabled: true,
        behavior: 'smooth' as const,
        block: 'center' as const,
        offset: 16,
      },
      spotlight: {
        enabled: true,
        padding: 8,
        borderRadius: 8,
        animate: true,
        clickToExit: false,
      },
    }),
    [],
  );

  const handleTourStart = useCallback(() => {
    if (definition)
      markPageTourShown(
        userId,
        definition.pageId,
        definition.revision,
        'started',
      );
  }, [definition, userId]);

  const handleTourComplete = useCallback(() => {
    if (definition)
      markPageTourShown(
        userId,
        definition.pageId,
        definition.revision,
        'completed',
      );
  }, [definition, userId]);

  const handleTourSkip = useCallback(() => {
    if (definition)
      markPageTourShown(
        userId,
        definition.pageId,
        definition.revision,
        'skipped',
      );
  }, [definition, userId]);

  // Tour Kit registers tours through an effect keyed by the complete tour
  // object. Keep every registration input referentially stable so a registry
  // update cannot trigger an unregister/register render loop.
  const tourSteps = useMemo(
    () =>
      definition?.steps.map((tourStep) => (
        <TourStep
          key={tourStep.id}
          id={tourStep.id}
          target={tourStep.target}
          title={tourStep.title}
          content={tourStep.content}
          placement={tourStep.placement}
          waitForTarget
          waitTimeout={15_000}
          interactive={false}
        />
      )) ?? null,
    [definition],
  );

  const startDefinition = useCallback(
    async (activeDefinition: PageTourDefinition) => {
      const firstStep = activeDefinition.steps[0];
      if (!firstStep) return;
      await waitForTourTarget(firstStep.target);

      // The declarative registry updates one render before TourProvider copies
      // the registered tours into its controller state. Retry briefly through
      // the latest start callback so a first-visit start cannot fall into that
      // registration gap and become a silent no-op.
      const deadline = Date.now() + 2_000;
      while (Date.now() < deadline) {
        startRef.current(activeDefinition.tourId, 0);
        await new Promise<void>((resolve) => window.setTimeout(resolve, 50));
        if (activeTourIdRef.current === activeDefinition.tourId) return;
      }

      throw new Error(
        `Page guide "${activeDefinition.tourId}" did not start after registration.`,
      );
    },
    [],
  );

  useEffect(() => {
    if (!definition || !registered) return undefined;
    const storageKey = buildPageTourStorageKey(userId, definition.pageId);
    const claimKey = `${storageKey}:revision:${definition.revision}`;
    if (
      hasShownPageTour(userId, definition.pageId, definition.revision) ||
      autoStartClaims.has(claimKey)
    ) {
      return undefined;
    }

    let cancelled = false;
    autoStartClaims.add(claimKey);
    void startDefinition(definition).catch(() => {
      if (!cancelled) autoStartClaims.delete(claimKey);
    });
    return () => {
      cancelled = true;
      if (!hasShownPageTour(userId, definition.pageId, definition.revision)) {
        autoStartClaims.delete(claimKey);
      }
    };
  }, [definition, registered, startDefinition, userId]);

  useEffect(() => {
    if (!definition) return undefined;
    const storageKey = buildPageTourStorageKey(userId, definition.pageId);
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === storageKey &&
        event.newValue &&
        activeTourIdRef.current === definition.tourId
      ) {
        stop();
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [definition, stop, userId]);

  useEffect(() => {
    return () => {
      if (definition && activeTourIdRef.current === definition.tourId) stop();
    };
  }, [definition, stop]);

  const replayCurrentTour = useCallback(() => {
    if (!definition) return;
    if (isActive) stop();
    void startDefinition(definition).catch(() => undefined);
  }, [definition, isActive, startDefinition, stop]);

  const contextValue = useMemo<PageTourContextValue>(
    () => ({
      canReplay: Boolean(definition),
      replayCurrentTour,
    }),
    [definition, replayCurrentTour],
  );

  return (
    <PageTourContext.Provider value={contextValue}>
      {definition ? (
        <Tour
          id={definition.tourId}
          config={tourConfig}
          onStart={handleTourStart}
          onComplete={handleTourComplete}
          onSkip={handleTourSkip}
        >
          {tourSteps}
        </Tour>
      ) : null}
      <EcorideTourOverlay />
      <EcorideTourCard />
      {children}
    </PageTourContext.Provider>
  );
}

export function AuthenticatedPageTourProvider({
  children,
}: {
  children: ReactNode;
}) {
  const { user } = useAuth();
  const location = useLocation();
  const definition = useMemo(
    () => (user ? resolvePageTour(location.pathname, user) : null),
    [location.pathname, user],
  );

  // Tour Kit Pro requires a license on non-local hosts. Keep unlicensed LAN
  // development usable without mounting the Pro runtime; hosted production
  // deployments must provide the licensed Tour Kit runtime separately.
  if (!user || (import.meta.env.DEV && !isLocalTourHost())) return children;

  return (
    <MultiTourKitProvider config={multiTourProviderConfig}>
      {/* Tour effects respond to definition changes; keeping this runtime stable prevents route changes from remounting the app layout. */}
      <PageTourRuntime definition={definition} userId={user.id}>
        {children}
      </PageTourRuntime>
    </MultiTourKitProvider>
  );
}

export function usePageTour(): PageTourContextValue {
  return useContext(PageTourContext);
}

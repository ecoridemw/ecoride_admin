import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import {
  useJoyride,
  EVENTS,
  STATUS,
  type Step,
  type TooltipRenderProps,
} from 'react-joyride';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import ArrowBackOutlinedIcon from '@mui/icons-material/ArrowBackOutlined';
import ArrowForwardOutlinedIcon from '@mui/icons-material/ArrowForwardOutlined';
import CheckOutlinedIcon from '@mui/icons-material/CheckOutlined';
import { useLocation } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import {
  resolvePageTour,
  type PageTourDefinition,
} from './page-tour-registry';
import {
  buildPageTourStorageKey,
  hasShownPageTour,
  markPageTourShown,
} from './page-tour-storage';
import {
  pageTourFloatingOptions,
  revealTourTarget,
  waitForTourTarget,
} from './page-tour-visibility';

interface PageTourContextValue {
  canReplay: boolean;
  replayCurrentTour: () => void;
}
const PageTourContext = createContext<PageTourContextValue>(
  { canReplay: false, replayCurrentTour: () => undefined },
);
const autoStartClaims = new Set<string>();

function EcorideTourCard({
  step: currentStep,
  index: currentStepIndex,
  size: totalSteps,
  isLastStep,
  backProps,
  primaryProps,
  skipProps,
  tooltipProps,
}: TooltipRenderProps) {
  const isFirstStep = currentStepIndex === 0;
  const title = currentStep.title ?? 'Page guide';
  const tourContent = currentStep.content;
  const percentage =
    totalSteps > 0
      ? ((currentStepIndex + 1) / totalSteps) * 100
      : 0;
  return (
    <div
      {...tooltipProps}
      aria-labelledby={`tour-step-title-${currentStep.id}`}
      style={{
        maxHeight: 'calc(100dvh - 2rem)',
        overflowY: 'auto',
      }}
      className="z-[3000] w-[min(24rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-2xl"
    >
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p
              aria-live="polite"
              aria-atomic="true"
              className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground"
            >
              Page guide · {currentStepIndex + 1} of{' '}
              {totalSteps}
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
            {...skipProps}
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
        <p className="text-sm leading-6 text-muted-foreground">
          {tourContent}
        </p>
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-border px-4 py-3">
        <button
          type="button"
          {...skipProps}
          className="btn-secondary text-xs"
        >
          Skip guide
        </button>
        <div className="flex items-center gap-2">
          {!isFirstStep ? (
            <button
              type="button"
              {...backProps}
              className="btn-secondary inline-flex items-center gap-1.5 text-xs"
            >
              <ArrowBackOutlinedIcon
                sx={{ fontSize: 16 }}
              />
              Back
            </button>
          ) : null}
          <button
            type="button"
            {...primaryProps}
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
                <ArrowForwardOutlinedIcon
                  sx={{ fontSize: 16 }}
                />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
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
  const pending = useRef<AbortController | null>(null);
  const firstTargetWait = useRef<AbortController | null>(
    null,
  );
  const steps = useMemo<Step[]>(
    () =>
      definition?.steps.map((step) => ({
        ...step,
        before: async () => {
          pending.current?.abort();
          const controller = new AbortController();
          pending.current = controller;
          const target = await waitForTourTarget(
            step.target,
            controller.signal,
          );
          await revealTourTarget(target, controller.signal);
        },
      })) ?? [],
    [definition],
  );
  const { Tour, controls, state } = useJoyride({
    steps,
    continuous: true,
    tooltipComponent: EcorideTourCard,
    floatingOptions: pageTourFloatingOptions,
    options: {
      skipBeacon: true,
      skipScroll: true,
      targetWaitTimeout: 15_000,
      beforeTimeout: 20_000,
      blockTargetInteraction: true,
      closeButtonAction: 'skip',
      dismissKeyAction: false,
      overlayClickAction: false,
      spotlightPadding: 8,
      spotlightRadius: 8,
      zIndex: 2900,
      primaryColor: 'var(--brand)',
    },
    styles: {
      spotlight: { stroke: 'var(--brand)', strokeWidth: 2 },
    },
    locale: {
      back: 'Back',
      next: 'Next',
      last: 'Finish',
      skip: 'Skip guide',
      close: 'Close page guide',
    },
    onEvent: (event) => {
      if (
        !definition ||
        !definition.steps.some(
          (step) => step.id === event.step?.id,
        )
      )
        return;
      if (event.type === EVENTS.TOUR_START)
        markPageTourShown(
          userId,
          definition.pageId,
          definition.revision,
          'started',
        );
      if (event.type === EVENTS.TOUR_END) {
        pending.current?.abort();
        markPageTourShown(
          userId,
          definition.pageId,
          definition.revision,
          event.status === STATUS.FINISHED
            ? 'completed'
            : 'skipped',
        );
      }
    },
  });
  const controlsRef = useRef(controls);
  controlsRef.current = controls;

  const startDefinition = useCallback(
    async (activeDefinition: PageTourDefinition) => {
      firstTargetWait.current?.abort();
      pending.current?.abort();
      controlsRef.current.reset();
      const controller = new AbortController();
      firstTargetWait.current = controller;
      const first = activeDefinition.steps[0];
      if (!first) return;
      await waitForTourTarget(
        first.target,
        controller.signal,
      );
      if (!controller.signal.aborted)
        controlsRef.current.start(0);
    },
    [],
  );

  useEffect(() => {
    controlsRef.current.reset();
    if (!definition) return undefined;
    const claimKey = `${buildPageTourStorageKey(userId, definition.pageId)}:revision:${definition.revision}`;
    if (
      !hasShownPageTour(
        userId,
        definition.pageId,
        definition.revision,
      ) &&
      !autoStartClaims.has(claimKey)
    ) {
      autoStartClaims.add(claimKey);
      void startDefinition(definition).catch(() =>
        autoStartClaims.delete(claimKey),
      );
    }
    return () => {
      firstTargetWait.current?.abort();
      pending.current?.abort();
      controlsRef.current.stop();
      if (
        !hasShownPageTour(
          userId,
          definition.pageId,
          definition.revision,
        )
      )
        autoStartClaims.delete(claimKey);
    };
  }, [definition, userId, startDefinition]);

  useEffect(() => {
    const stop = () => {
      firstTargetWait.current?.abort();
      pending.current?.abort();
      controlsRef.current.stop();
    };
    const onStorage = (event: StorageEvent) => {
      if (
        definition &&
        event.key ===
          buildPageTourStorageKey(
            userId,
            definition.pageId,
          ) &&
        event.newValue
      )
        stop();
    };
    window.addEventListener('storage', onStorage);
    return () =>
      window.removeEventListener('storage', onStorage);
  }, [definition, userId]);

  useEffect(() => {
    if (state.status !== STATUS.RUNNING) return undefined;
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        pending.current?.abort();
        controls.skip();
        return;
      }
      if (
        state.waiting ||
        event.target instanceof HTMLInputElement ||
        event.target instanceof HTMLTextAreaElement ||
        (event.target instanceof HTMLElement &&
          event.target.isContentEditable)
      )
        return;
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        controls.next();
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        controls.prev();
      }
    };
    document.addEventListener('keydown', keydown, true);
    return () =>
      document.removeEventListener(
        'keydown',
        keydown,
        true,
      );
  }, [controls, state.status, state.waiting]);

  const replayCurrentTour = useCallback(() => {
    if (definition)
      void startDefinition(definition).catch(
        () => undefined,
      );
  }, [definition, startDefinition]);
  const value = useMemo(
    () => ({
      canReplay: Boolean(definition),
      replayCurrentTour,
    }),
    [definition, replayCurrentTour],
  );
  return (
    <PageTourContext.Provider value={value}>
      {Tour}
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
    () =>
      user
        ? resolvePageTour(location.pathname, user)
        : null,
    [location.pathname, user],
  );
  if (!user) return children;
  // Keep the runtime and application subtree stable across routes; only reset the tour state.
  return (
    <PageTourRuntime
      definition={definition}
      userId={user.id}
    >
      {children}
    </PageTourRuntime>
  );
}

export function usePageTour(): PageTourContextValue {
  return useContext(PageTourContext);
}

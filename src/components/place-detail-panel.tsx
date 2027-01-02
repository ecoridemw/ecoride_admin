import {
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import {
  getAdminPlace,
  getAdminPlaces,
  hideAdminPlace,
  saveAdminPlace,
  type AdminPlaceScope,
} from '../api';
import type { AdminPlaceDetail, AdminPlaceSuggestion } from '../types';
import { useAdminDialog } from '../context/admin-dialog-context';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import {
  PLACE_KINDS,
  PLACE_NAME_MAX_LENGTH,
  PLACE_RADIUS,
  PLACE_SOURCE_LABELS,
  PLACE_STATES,
  findPlaceIdAfter,
  isPlaceClickTooSoon,
  isPlaceDraftChanged,
  isPlaceRadiusValid,
  isPlaceSaved,
  placeDraft,
  placeHiddenNotice,
  placeKindLabel,
  placeSaveRequest,
  placeSavedNotice,
  placeSavedValues,
  placeTitle,
  readPlaceFailure,
  type PlaceDraft,
  type PlaceFailure,
  type PlaceSaveMode,
} from '../utils/admin-places';
import { adminQueryKeys, shouldRetryAdminQuery } from '../utils/admin-query';
import { registerDate } from '../utils/admin-vehicle';
import type { ActionSnackbarMessage } from './action-snackbar';
import { AdminSidePanel } from './admin-side-panel';
import { CoordinateLink } from './coordinate-link';
import { PageHeader } from './data-page-primitives';
import { DataState } from './data-state';
import {
  FORM_LABEL_CLASS,
  NumberInputField,
  TextInputField,
} from './form-controls';
import { InlineNotice } from './inline-notice';
import PlaceMap from './maps/place-map';
import { SelectorMenu } from './selector-menu';
import { PANEL_BOTTOM_STYLE } from './shared-classes-2';
import { StatusPill } from './status-pill';

const PANEL_BODY =
  'flex min-h-full flex-col gap-4 px-6 pt-6 max-sm:px-gutter max-sm:pt-4';
const PANEL_FOOTER = `${PANEL_BOTTOM_STYLE} !-mx-6 !px-6 max-sm:!-mx-gutter max-sm:!px-gutter`;
const PANEL_SECTION =
  'border-t border-border -mx-6 px-6 pt-4 max-sm:-mx-gutter max-sm:px-gutter';

/** One save or hide. `isDone` tells whether the place already is what the action makes of it. */
type PlaceAction = {
  kind: 'publish' | 'internal' | 'hide';
  run: () => Promise<AdminPlaceDetail>;
  isDone: (current: AdminPlaceDetail) => boolean;
  notice: ActionSnackbarMessage;
  fallback: string;
};

export function PossiblyPrivatePill() {
  return <StatusPill tone="warning">Possibly private</StatusPill>;
}

/**
 * One place with its map, the names nearby and the form for our name. The panel stays open while
 * "Save and next", "Hide" and "Skip" move on to the next place without a name.
 */
export function PlaceDetailPanel({
  id,
  title,
  scope,
  onOpen,
  onClose,
  onSend,
}: {
  id: string;
  /** Title from the list, shown while the place loads. */
  title?: string;
  scope: AdminPlaceScope;
  onOpen: (id: string) => void;
  /** The notice is the result of the last save or hide, when the panel cannot show it any more. */
  onClose: (notice?: ActionSnackbarMessage) => void;
  /** At each save or hide, whatever its answer: an answer can be lost. */
  onSend: () => void;
}) {
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<ActionSnackbarMessage | null>(null);
  // The form asks before it drops an unsaved name; nothing else in the panel can be lost.
  const leaveRef = useRef<(go: () => void) => void>((go) => go());
  const close = () => leaveRef.current(() => onClose());
  const open = (next: string) => {
    setSuccess(null);
    onOpen(next);
  };
  const saved = (nextId: string | null, notice: ActionSnackbarMessage) => {
    if (!nextId) return onClose(notice);
    setSuccess(notice);
    onOpen(nextId);
  };
  const result = useQuery({
    queryKey: adminQueryKeys.places.detail(id, scope),
    queryFn: ({ signal }) => getAdminPlace(id, scope, signal),
    retry: shouldRetryAdminQuery,
    // Every opening reads the current version, and nothing replaces it under the form.
    staleTime: Infinity,
    gcTime: 0,
  });
  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={close}
      closeDisabled={busy}
      size="lg"
    >
      {result.data ? (
        <PlaceForm
          key={id}
          titleId={titleId}
          initial={result.data}
          scope={scope}
          leaveRef={leaveRef}
          onBusyChange={setBusy}
          success={success}
          onOpen={open}
          onClose={onClose}
          onSaved={saved}
          onSend={onSend}
        />
      ) : (
        <div className={PANEL_BODY}>
          <PageHeader
            title={<span id={titleId}>{title ?? 'Place'}</span>}
            right={
              <button
                type="button"
                className="btn-secondary"
                onClick={close}
              >
                Close
              </button>
            }
          />
          {success && <SuccessNotice notice={success} />}
          {result.isError ? (
            <PlaceLoadError
              key={id}
              id={id}
              scope={scope}
              onRetry={() => void result.refetch()}
              onSkip={(next) => leaveRef.current(() => open(next))}
            />
          ) : (
            <DataState
              kind="loading"
              label="Loading place"
            />
          )}
        </div>
      )}
    </AdminSidePanel>
  );
}

function bringIntoView(target: HTMLElement | null) {
  target?.scrollIntoView({ block: 'center' });
  target?.focus({ preventScroll: true });
}

function SuccessNotice({ notice }: { notice: ActionSnackbarMessage }) {
  return (
    <InlineNotice tone="success">
      {notice.title}. {notice.description}
    </InlineNotice>
  );
}

/** A place that does not load must not end the run: "Skip" reads the list for the one after it. */
function PlaceLoadError({
  id,
  scope,
  onRetry,
  onSkip,
}: {
  id: string;
  scope: AdminPlaceScope;
  onRetry: () => void;
  onSkip: (id: string) => void;
}) {
  const next = useMutation({
    mutationFn: () =>
      findPlaceIdAfter(id, (page) =>
        getAdminPlaces({
          ...scope,
          page,
          pageSize: 100,
          search: '',
          state: 'without_name',
          kind: 'all',
          sortBy: 'requests',
          sortDirection: 'desc',
        }),
      ),
  });
  return (
    <>
      <DataState
        kind="error"
        message="This place could not be loaded."
        onRetry={onRetry}
      />
      {next.isError && (
        <InlineNotice tone="error">
          The next place could not be found. Try again.
        </InlineNotice>
      )}
      {next.data === null && (
        <InlineNotice tone="info">
          There is no other place without a name.
        </InlineNotice>
      )}
      <div className={PANEL_FOOTER}>
        <button
          type="button"
          className="btn-secondary"
          disabled={next.isPending || next.data === null}
          onClick={() =>
            next.mutate(undefined, {
              onSuccess: (found) => found && onSkip(found),
            })
          }
        >
          Skip
        </button>
      </div>
    </>
  );
}

function PlaceForm({
  titleId,
  initial,
  scope,
  leaveRef,
  onBusyChange,
  success,
  onOpen,
  onClose,
  onSaved,
  onSend,
}: {
  titleId: string;
  initial: AdminPlaceDetail;
  scope: AdminPlaceScope;
  leaveRef: { current: (go: () => void) => void };
  onBusyChange: (busy: boolean) => void;
  /** The result of the place before this one. */
  success: ActionSnackbarMessage | null;
  onOpen: (id: string) => void;
  onClose: () => void;
  onSaved: (nextId: string | null, notice: ActionSnackbarMessage) => void;
  onSend: () => void;
}) {
  const dialog = useAdminDialog();
  const fieldId = useId();
  // The values the admin has seen. A save sends their version, so it never replaces newer ones unseen.
  const [place, setPlace] = useState(initial);
  const [draft, setDraft] = useState<PlaceDraft>(() => placeDraft(initial));
  const [asked, setAsked] = useState(false);
  const [failure, setFailure] = useState<PlaceFailure | null>(null);
  const headingRef = useRef<HTMLSpanElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const busyRef = useRef(false);
  // When this place, the warning or newer values came into view under the buttons.
  const shownAtRef = useRef(0);

  const mutation = useMutation({
    mutationFn: (action: PlaceAction) => action.run(),
  });
  // `busyRef` stops a second click in the same moment, before the buttons are disabled.
  const send = async (action: PlaceAction) => {
    if (busyRef.current) return;
    busyRef.current = true;
    onBusyChange(true);
    onSend();
    setFailure(null);
    try {
      const saved = await mutation.mutateAsync(action);
      onSaved(saved.nextId, action.notice);
    } catch (error) {
      await fail(readPlaceFailure(error, place.id, action.fallback), action);
    } finally {
      busyRef.current = false;
      onBusyChange(false);
    }
  };
  const ask = () => {
    shownAtRef.current = performance.now();
    setAsked(true);
  };
  const fail = async (next: PlaceFailure, action: PlaceAction) => {
    if (next.kind === 'possibly_private') return ask();
    if (next.kind !== 'changed') {
      setFailure(next);
      return;
    }
    let current = next.current;
    try {
      current ??= await getAdminPlace(place.id, scope);
    } catch {
      setFailure({ kind: 'other', message: action.fallback });
      return;
    }
    if (action.isDone(current)) return onSaved(current.nextId, action.notice);
    // Keep what the admin typed. An untouched form shows the new values.
    if (!isPlaceDraftChanged(draft, place)) setDraft(placeDraft(current));
    shownAtRef.current = performance.now();
    setPlace(current);
    setAsked(false);
    setFailure({ kind: 'changed', current });
  };

  const busy = mutation.isPending;
  const running = busy ? mutation.variables.kind : null;
  const changed = isPlaceDraftChanged(draft, place);
  const radiusValid = isPlaceRadiusValid(draft.radius);
  const complete = placeSaveRequest(draft, place.version, 'publish') !== null;

  const leave = async (go: () => void) => {
    if (busyRef.current) return;
    if (
      changed &&
      !(await dialog.confirm('Discard the unsaved name?', {
        confirmLabel: 'Discard changes',
      }))
    )
      return;
    go();
  };
  useEffect(() => {
    leaveRef.current = (go) => void leave(go);
    return () => {
      leaveRef.current = (go) => go();
    };
  });

  // Each place starts at its title, also for a screen reader after "Save and next".
  useEffect(() => {
    shownAtRef.current = performance.now();
    headingRef.current?.focus();
  }, []);
  // The footer stays in view while the form scrolls, so bring its answer into view. The focus goes
  // along, so the key that opened the warning cannot also answer it.
  useEffect(() => {
    if (asked) bringIntoView(noticeRef.current);
  }, [asked]);
  useEffect(() => {
    if (!failure) return;
    bringIntoView(
      sectionRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ??
        noticeRef.current,
    );
  }, [failure]);

  const change = (patch: Partial<PlaceDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
    if (failure?.kind === 'field') setFailure(null);
  };
  const applySuggestion = (item: AdminPlaceSuggestion) =>
    change({ name: item.name, kind: item.kind, source: item.source });

  // Somebody who keeps clicking must stop first: each early click starts the pause again. It also
  // takes the focus off the button, so a later Enter does not press it.
  const tooSoon = () => {
    const now = performance.now();
    if (!isPlaceClickTooSoon(shownAtRef.current, now)) return false;
    shownAtRef.current = now;
    bringIntoView(noticeRef.current ?? headingRef.current);
    return true;
  };
  const save = (mode: PlaceSaveMode) => {
    const request = placeSaveRequest(draft, place.version, mode);
    // The first click on "Save" can be quick; one after the warning or a conflict must be read first.
    if (!request || ((asked || failure?.kind === 'changed') && tooSoon()))
      return;
    void send({
      kind: request.publish ? 'publish' : 'internal',
      run: () => saveAdminPlace(place.id, scope, request),
      isDone: (current) => isPlaceSaved(current, request),
      notice: placeSavedNotice(request, place),
      fallback:
        'The name could not be saved. It is still in the form. Try again.',
    });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // While the warning is open, only its two buttons save.
    if (!complete || busyRef.current || asked) return;
    if (place.possiblyPrivate) {
      setFailure(null);
      ask();
      return;
    }
    save('publish');
  };
  const guardEnter = (event: KeyboardEvent) => {
    if (event.key !== 'Enter') return;
    // A held Enter key must not press the button that gets the focus next.
    if (event.repeat) return event.preventDefault();
    // The form has no submit button while the warning is open, so Enter in a field leads back to it.
    if (asked && event.target instanceof HTMLInputElement)
      bringIntoView(noticeRef.current);
  };
  const hide = async () => {
    // A second click on "Hide" must not hide the next place, which nobody has looked at.
    if (tooSoon()) return;
    const question =
      place.state === 'published'
        ? `Hide “${place.name}”? It can stay in lists for up to 2 minutes. Rides already booked with this name keep it in the history, receipts and shared links.`
        : changed
          ? 'Hide this place and discard the unsaved name?'
          : null;
    if (question && !(await dialog.confirm(question, { confirmLabel: 'Hide' })))
      return;
    void send({
      kind: 'hide',
      run: () => hideAdminPlace(place.id, scope, place.version),
      isDone: (current) => current.state === 'hidden',
      notice: placeHiddenNotice(place),
      fallback: 'The place could not be hidden. Try again.',
    });
  };

  const detail = (label: string, value: ReactNode) => (
    <div>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
  // A name that we saved for us only still waits for this step.
  const saveVerb = place.state === 'internal' ? 'Publish' : 'Save';
  const saveLabel = place.nextId ? `${saveVerb} and next` : saveVerb;
  const nameError =
    failure?.kind === 'field' && failure.field === 'name'
      ? failure.message
      : null;
  const radiusError =
    failure?.kind === 'field' && failure.field === 'radiusMeters'
      ? failure.message
      : radiusValid
        ? null
        : `Enter a whole number from ${PLACE_RADIUS.min} to ${PLACE_RADIUS.max}.`;
  const status = place.position
    ? `${place.position} of ${place.withoutNameCount} without a name`
    : place.namedBy
      ? 'Named by a place nearby'
      : PLACE_STATES[place.state].label;

  return (
    <form
      noValidate
      aria-labelledby={titleId}
      className={PANEL_BODY}
      onSubmit={submit}
      onKeyDown={guardEnter}
    >
      <PageHeader
        title={
          <span
            id={titleId}
            ref={headingRef}
            tabIndex={-1}
            className="[overflow-wrap:anywhere] focus:outline-none"
          >
            {placeTitle(place)}
          </span>
        }
        subtitle={[place.city, status].filter(Boolean).join(' · ')}
        right={
          <button
            type="button"
            className="btn-secondary"
            disabled={busy}
            onClick={() => void leave(() => onClose())}
          >
            Close
          </button>
        }
      />
      {success && !failure && <SuccessNotice notice={success} />}
      <PlaceMap
        place={place}
        radius={isPlaceRadiusValid(draft.radius) ? draft.radius : 0}
      />
      <dl className="grid grid-cols-4 gap-3 text-xs max-sm:grid-cols-2">
        {detail('Requests', place.requests)}
        {detail(
          'Different riders',
          <>
            {place.riders} {place.possiblyPrivate && <PossiblyPrivatePill />}
          </>,
        )}
        {detail('Last request', registerDate(place.lastRequestAt))}
        {detail(
          'Open in Google Maps',
          <CoordinateLink
            latitude={place.latitude}
            longitude={place.longitude}
          />,
        )}
      </dl>
      <section className={PANEL_SECTION}>
        <h3 className="admin-text-section mb-1">Names nearby</h3>
        {place.suggestions.length ? (
          <ul className="divide-y divide-border">
            {place.suggestions.map((item, index) => (
              <li
                key={`${item.source}-${index}`}
                className="flex items-center gap-3 py-2 text-xs"
              >
                <span className="w-4 shrink-0 text-muted-foreground tabular-nums">
                  {index + 1}
                </span>
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <p className="font-medium">{item.name}</p>
                  <p className="text-muted-foreground">
                    {placeKindLabel(item.kind)} ·{' '}
                    {Math.round(item.distanceMeters)} m ·{' '}
                    {PLACE_SOURCE_LABELS[item.source]}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  aria-label={`Use name ${item.name}`}
                  disabled={busy}
                  onClick={() => applySuggestion(item)}
                >
                  Use name
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">
            No name within 150 m in OpenStreetMap or Overture.
          </p>
        )}
      </section>
      <section
        ref={sectionRef}
        className={`${PANEL_SECTION} space-y-3 pb-4`}
      >
        <h3 className="admin-text-section">Our name</h3>
        {place.namedBy && (
          <InlineNotice
            tone="info"
            icon
            title={`Riders already see “${place.name}” here.`}
            action={{
              label: 'Open that place',
              disabled: busy,
              onClick: () => {
                const nearby = place.namedBy?.id;
                if (nearby) void leave(() => onOpen(nearby));
              },
            }}
          >
            The name comes from our published place{' '}
            {Math.round(place.namedBy.distanceMeters)} m away. Save a name here
            only when this place needs its own.
          </InlineNotice>
        )}
        <div>
          <TextInputField
            id={`${fieldId}-name`}
            label="Name"
            value={draft.name}
            onChange={(name) => change({ name, source: 'own' })}
            placeholder="Name that riders and drivers know"
            maxLength={PLACE_NAME_MAX_LENGTH}
            autoComplete="off"
            readOnly={busy}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? `${fieldId}-name-error` : undefined}
          />
          <FieldError
            id={`${fieldId}-name-error`}
            message={nameError}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <KindField
            value={draft.kind}
            disabled={busy}
            onChange={(kind) => change({ kind })}
          />
          <div>
            <NumberInputField
              label="Radius (metres)"
              value={draft.radius}
              onChange={(radius) => change({ radius })}
              min={PLACE_RADIUS.min}
              max={PLACE_RADIUS.max}
              allowClear={false}
              readOnly={busy}
              aria-invalid={Boolean(radiusError)}
              aria-describedby={
                radiusError ? `${fieldId}-radius-error` : undefined
              }
            />
            <FieldError
              id={`${fieldId}-radius-error`}
              message={radiusError}
            />
          </div>
        </div>
        {(asked || (failure && failure.kind !== 'field')) && (
          <div
            ref={noticeRef}
            tabIndex={-1}
            className="space-y-3 focus:outline-none"
          >
            {failure?.kind === 'changed' && failure.current && (
              <InlineNotice
                tone="warning"
                role="alert"
                icon
                title="Somebody else changed this place."
              >
                Saved now: {placeSavedValues(failure.current)}. Your change was
                not saved. Check the form, then save or hide again.
              </InlineNotice>
            )}
            {failure?.kind === 'other' && (
              <InlineNotice tone="error">{failure.message}</InlineNotice>
            )}
            {asked && (
              <InlineNotice
                tone="warning"
                role="alert"
                icon
                title="Only one rider has used this place."
                action={{
                  label:
                    running === 'internal' ? 'Saving…' : 'Save for us only',
                  disabled: busy || !complete,
                  onClick: () => save('internal'),
                }}
              >
                It may be a home. Publish it only when it is a public place.
                Rides booked with a published name keep it for good.
              </InlineNotice>
            )}
          </div>
        )}
      </section>
      <div className={PANEL_FOOTER}>
        {place.state !== 'hidden' && !place.namedBy && (
          <button
            type="button"
            className="btn-secondary mr-auto"
            disabled={busy}
            onClick={() => void hide()}
          >
            {running === 'hide' ? 'Hiding…' : 'Hide'}
          </button>
        )}
        <button
          type="button"
          className="btn-secondary"
          disabled={busy || !place.nextId}
          onClick={() => {
            const next = place.nextId;
            if (next) void leave(() => onOpen(next));
          }}
        >
          Skip
        </button>
        {asked ? (
          <button
            key="publish"
            type="button"
            className="btn-green"
            disabled={busy || !complete}
            onClick={() => save('publish_private')}
          >
            {running === 'publish' ? 'Saving…' : 'Publish anyway'}
          </button>
        ) : (
          <button
            key="save"
            type="submit"
            className="btn-green"
            disabled={busy || !complete}
          >
            {running === 'publish' ? 'Saving…' : saveLabel}
          </button>
        )}
      </div>
    </form>
  );
}

function FieldError({ id, message }: { id: string; message: string | null }) {
  return message ? (
    <p
      id={id}
      role="alert"
      className="mt-1 text-xs text-destructive"
    >
      {message}
    </p>
  ) : null;
}

function KindField({
  value,
  disabled,
  onChange,
}: {
  value: PlaceDraft['kind'];
  disabled: boolean;
  onChange: (kind: PlaceDraft['kind']) => void;
}) {
  const menu = useDropdownMenu();
  const selected = PLACE_KINDS.find((item) => item.value === value);
  return (
    <div className="min-w-0">
      <span className={`${FORM_LABEL_CLASS} mb-1`}>Kind</span>
      <SelectorMenu
        menuRef={menu.menuRef}
        isOpen={menu.isOpen}
        ariaLabel={`Kind: ${selected?.label ?? 'not selected'}`}
        selectedLabel={selected?.label ?? 'Select a kind'}
        selectedValue={selected?.value}
        options={PLACE_KINDS}
        disabled={disabled}
        onToggle={menu.toggleMenu}
        onSelect={(next) => {
          const kind = PLACE_KINDS.find((item) => item.value === next);
          if (kind) onChange(kind.value);
          menu.closeMenu();
        }}
        wrapperClassName="w-full"
      />
    </div>
  );
}

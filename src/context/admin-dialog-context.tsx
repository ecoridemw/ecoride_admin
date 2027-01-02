import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AdminSidePanel } from '../components/admin-side-panel';
import { PANEL_BOTTOM_STYLE } from '../components/shared-classes-2';
import { getStoredAdminLoginSessionId, getStoredAdminToken } from '../api';
import { useAuth } from './auth-context';

type DialogResult = string | boolean | null;
type DialogOptions = {
  title?: string;
  confirmLabel?: string;
  secondaryLabel?: string;
};
type DialogRequest = DialogOptions & {
  id: number;
  owner: string;
  kind: 'confirm' | 'prompt' | 'alert';
  message: string;
  initialValue?: string;
  resolve: (value: DialogResult) => void;
};
type DialogInput = Omit<DialogRequest, 'id' | 'resolve'>;
const DialogContext = createContext<{
  request: (input: DialogInput) => Promise<DialogResult>;
  cancelOwner: (owner: string) => void;
} | null>(null);

/** Reuses the same focus-trapped right panel for former native browser dialogs. */
export function AdminDialogProvider({ children }: { children: ReactNode }) {
  const queue = useRef<DialogRequest[]>([]);
  const sequence = useRef(0);
  const [active, setActive] = useState<DialogRequest | null>(null);
  const request = useCallback(
    (input: DialogInput) =>
      new Promise<DialogResult>((resolve) => {
        const next = {
          ...input,
          id: ++sequence.current,
          resolve,
        };
        queue.current.push(next);
        if (queue.current.length === 1) setActive(next);
      }),
    [],
  );
  const finish = useCallback((value: DialogResult) => {
    const current = queue.current.shift();
    setActive(queue.current[0] ?? null);
    current?.resolve(value);
  }, []);
  const cancelOwner = useCallback((owner: string) => {
    const removed = queue.current.filter((item) => item.owner === owner);
    queue.current = queue.current.filter((item) => item.owner !== owner);
    setActive(queue.current[0] ?? null);
    removed.forEach((item) => item.resolve(null));
  }, []);
  // What is open belongs to the person who is signed in now.
  const { user, isAuthenticated } = useAuth();
  const signedInId = isAuthenticated ? user?.id : undefined;
  useEffect(
    () => () => {
      const removed = queue.current.splice(0);
      setActive(null);
      removed.forEach((item) => item.resolve(null));
    },
    [signedInId],
  );
  return (
    <DialogContext.Provider value={{ request, cancelOwner }}>
      {children}
      {active && (
        <DialogPanel
          key={active.id}
          request={active}
          finish={finish}
        />
      )}
    </DialogContext.Provider>
  );
}

function DialogPanel({
  request,
  finish,
}: {
  request: DialogRequest;
  finish: (value: DialogResult) => void;
}) {
  const titleId = useId();
  const inputId = useId();
  const [value, setValue] = useState(request.initialValue ?? '');
  return (
    <AdminSidePanel
      labelledBy={titleId}
      size="sm"
      onClose={() => finish(null)}
    >
      <form
        className="flex min-h-full flex-col p-6 pb-0 max-sm:p-gutter max-sm:pb-0"
        onSubmit={(event) => {
          event.preventDefault();
          finish(request.kind === 'prompt' ? value : true);
        }}
      >
        <h2
          id={titleId}
          className="break-words text-base font-medium text-foreground"
        >
          {request.title ??
            (request.kind === 'alert' ? 'Operation update' : 'Confirm action')}
        </h2>
        <p className="mt-3 whitespace-pre-line break-words text-sm max-sm:text-xs text-muted-foreground">
          {request.message}
        </p>
        {request.kind === 'prompt' && (
          <div className="mt-5">
            <label
              htmlFor={inputId}
              className="mb-1 block text-xs font-medium text-foreground"
            >
              Value
            </label>
            <input
              id={inputId}
              className="input w-full"
              value={value}
              onChange={(event) => setValue(event.target.value)}
            />
          </div>
        )}
        <div
          className="min-h-6 flex-1"
          aria-hidden="true"
        />
        {/* Same sticky footer as every panel; `!` resets its -mx-4/px-4 to this form's own p-6 / phone gutter. */}
        <div
          className={`${PANEL_BOTTOM_STYLE} !-mx-6 !px-6 max-sm:!-mx-gutter max-sm:!px-gutter flex-wrap`}
        >
          {request.kind !== 'alert' && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => finish(null)}
            >
              Cancel
            </button>
          )}
          {request.secondaryLabel && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => finish(false)}
            >
              {request.secondaryLabel}
            </button>
          )}
          <button
            type="submit"
            className="btn-primary"
          >
            {request.confirmLabel ??
              (request.kind === 'alert' ? 'Done' : 'Confirm')}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}

export function useAdminDialog() {
  const context = useContext(DialogContext);
  if (!context) throw new Error('useAdminDialog requires AdminDialogProvider');
  const { cancelOwner } = context;
  const owner = useId();
  const [login] = useState(getStoredAdminLoginSessionId);
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  // An answer can come after our view and the sign-in that started the action have ended. Then it is not for the
  // sign-in page or for the next person.
  const request = (input: DialogInput) =>
    isOpen.current ||
    (getStoredAdminToken() !== null && getStoredAdminLoginSessionId() === login)
      ? context.request(input)
      : Promise.resolve(null);
  const notices = useRef(0);
  useEffect(() => () => cancelOwner(owner), [cancelOwner, owner]);
  return {
    confirm: (message: string, options: DialogOptions = {}) =>
      request({
        owner,
        kind: 'confirm',
        message,
        ...options,
      }).then((value) =>
        value === true ? true : value === false ? false : null,
      ),
    prompt: (message: string, initialValue?: string) =>
      request({
        owner,
        kind: 'prompt',
        message,
        initialValue,
      }).then((value) => (typeof value === 'string' ? value : null)),
    alert: (message: string) =>
      request({ owner, kind: 'alert', message }).then(() => undefined),
    /** A message that stays when this view closes. The function it returns takes the message away again. */
    notify: (message: string) => {
      const id = `${owner}:${++notices.current}`;
      void request({ owner: id, kind: 'alert', message });
      return () => cancelOwner(id);
    },
  };
}

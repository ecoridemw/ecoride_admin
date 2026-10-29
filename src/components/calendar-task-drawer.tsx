import { useId, useRef } from 'react';
import axios from 'axios';
import { AdminSidePanel } from './admin-side-panel';
import { useEffect, useMemo, useState } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  createAdminCalendarTask,
  getAdminCalendarTask,
  getAdminUsers,
  getCompanies,
  updateAdminCalendarTask,
  type AdminCalendarTaskResponse,
} from '../api';
import { useAuth } from '../context/auth-context';
import { useAdminDialog } from '../context/admin-dialog-context';
import type { AdminUserSummary } from '../types';
import { adminQueryKeys } from '../utils/admin-query';
import {
  InputControl,
  TextAreaControl,
} from './form-controls';
import { DataSelector } from './data-selector';
import { DateInputField } from './date-controls';

type CalendarTaskDrawerMode = 'create' | 'edit';

interface CalendarTaskDrawerProps {
  mode: CalendarTaskDrawerMode;
  taskId?: string | null;
  initialDate?: Date | null;
  initialCompanyId?: string;
  initialCompanyName?: string;
  onClose: () => void;
  onSaved?: (task: AdminCalendarTaskResponse) => void;
}

type TaskStatus =
  'scheduled' | 'in_progress' | 'completed' | 'cancelled';

const taskStatusOptions: Array<{
  value: TaskStatus;
  label: string;
  description: string;
}> = [
  {
    value: 'scheduled',
    label: 'Scheduled',
    description: 'Planned and awaiting execution',
  },
  {
    value: 'in_progress',
    label: 'In progress',
    description: 'Actively being worked',
  },
  {
    value: 'completed',
    label: 'Completed',
    description: 'Finished and closed out',
  },
  {
    value: 'cancelled',
    label: 'Cancelled',
    description: 'No longer active',
  },
];

function isAssignableCalendarAdmin(
  admin: AdminUserSummary,
) {
  const roles = admin.adminRoles?.length
    ? admin.adminRoles
    : [admin.adminRole];
  return (
    roles.includes('admin') || roles.includes('super_admin')
  );
}

function formatDateTimeLocal(
  value: string | Date | null | undefined,
) {
  if (!value) {
    return '';
  }

  return dayjs(value).format('YYYY-MM-DDTHH:mm');
}

function buildDefaultWindow(initialDate?: Date | null) {
  const seed = initialDate ? dayjs(initialDate) : dayjs();
  const start = seed
    .hour(9)
    .minute(0)
    .second(0)
    .millisecond(0);
  const end = start.add(1, 'hour');

  return {
    startAt: start.format('YYYY-MM-DDTHH:mm'),
    endAt: end.format('YYYY-MM-DDTHH:mm'),
  };
}

export function CalendarTaskDrawer(
  props: CalendarTaskDrawerProps,
) {
  const { user } = useAuth();
  return (
    <CalendarTaskDrawerForm
      key={`${user?.id}:${props.mode}:${props.taskId ?? ''}:${props.initialCompanyId ?? ''}`}
      {...props}
    />
  );
}

function CalendarTaskDrawerForm({
  mode,
  taskId,
  initialDate,
  initialCompanyId,
  initialCompanyName,
  onClose,
  onSaved,
}: CalendarTaskDrawerProps) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const dialog = useAdminDialog();
  const submitting = useRef(false);
  const hydrated = useRef(false);
  const [baseline, setBaseline] = useState<string | null>(
    null,
  );
  const [revision, setRevision] = useState<number>();
  const [companyId, setCompanyId] = useState(
    initialCompanyId ?? '',
  );
  const [conflict, setConflict] = useState(false);
  const [validation, setValidation] = useState<
    Record<string, string>
  >({});
  const defaultWindow = useMemo(
    () => buildDefaultWindow(initialDate),
    [initialDate],
  );

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startAt, setStartAt] = useState(
    defaultWindow.startAt,
  );
  const [endAt, setEndAt] = useState(defaultWindow.endAt);
  const [status, setStatus] =
    useState<TaskStatus>('scheduled');
  const [ownerAdminId, setOwnerAdminId] =
    useState<string>('');
  const [watcherAdminIds, setWatcherAdminIds] = useState<
    string[]
  >([]);
  const [errorMessage, setErrorMessage] = useState<
    string | null
  >(null);

  const assignableAdminsQuery = useQuery({
    queryKey: adminQueryKeys.calendar.assignableAdmins,
    queryFn: () =>
      getAdminUsers({
        page: 1,
        pageSize: 100,
        sortBy: 'name',
        sortOrder: 'asc',
      }),
  });

  const taskQuery = useQuery({
    queryKey: [
      ...adminQueryKeys.calendar.task(taskId ?? ''),
      user?.id,
    ],
    queryFn: ({ signal }) =>
      getAdminCalendarTask(taskId!, signal),
    enabled: mode === 'edit' && Boolean(taskId),
  });

  const companiesQuery = useQuery({
    queryKey: ['companies'],
    queryFn: getCompanies,
  });

  const assignableAdmins = useMemo(
    () =>
      (assignableAdminsQuery.data?.users ?? []).filter(
        isAssignableCalendarAdmin,
      ),
    [assignableAdminsQuery.data?.users],
  );

  useEffect(() => {
    if (mode !== 'create' || hydrated.current) return;
    const currentUserRoles = user?.adminRoles?.length
      ? user.adminRoles
      : user?.adminRole
        ? [user.adminRole]
        : [];
    const currentUserIsAssignable =
      currentUserRoles.includes('admin') ||
      currentUserRoles.includes('super_admin');

    const owner =
      user?.id && currentUserIsAssignable
        ? user.id
        : assignableAdmins[0]?.id;
    if (!owner) return;
    hydrated.current = true;
    setOwnerAdminId(owner);
    setBaseline(
      JSON.stringify([
        '',
        '',
        defaultWindow.startAt,
        defaultWindow.endAt,
        'scheduled',
        owner,
        [],
        initialCompanyId ?? '',
      ]),
    );
  }, [
    assignableAdmins,
    defaultWindow.endAt,
    defaultWindow.startAt,
    mode,
    initialCompanyId,
    user,
  ]);

  const scopeMatches =
    !initialCompanyId ||
    taskQuery.data?.companyId === initialCompanyId;
  const hydrate = (task: AdminCalendarTaskResponse) => {
    hydrated.current = true;
    setTitle(task.title);
    setDescription(task.description ?? '');
    setStartAt(formatDateTimeLocal(task.startAt));
    setEndAt(formatDateTimeLocal(task.endAt));
    setStatus(task.status as TaskStatus);
    setOwnerAdminId(task.ownerAdminId);
    setWatcherAdminIds(
      task.watchers.map((watcher) => watcher.adminUserId),
    );
    setCompanyId(task.companyId ?? '');
    setRevision(task.revision);
    setBaseline(
      JSON.stringify([
        task.title,
        task.description ?? '',
        formatDateTimeLocal(task.startAt),
        formatDateTimeLocal(task.endAt),
        task.status,
        task.ownerAdminId,
        task.watchers
          .map((watcher) => watcher.adminUserId)
          .sort(),
        task.companyId ?? '',
      ]),
    );
    setConflict(false);
    setValidation({});
  };
  useEffect(() => {
    // Background refetches must never replace an opened form or its revision.
    if (!hydrated.current && taskQuery.data && scopeMatches)
      hydrate(taskQuery.data);
  }, [taskQuery.data, scopeMatches]);

  const dirty =
    baseline !== null &&
    baseline !==
      JSON.stringify([
        title,
        description,
        startAt,
        endAt,
        status,
        ownerAdminId,
        [...watcherAdminIds].sort(),
        companyId,
      ]);
  const canEdit =
    mode === 'create' ||
    (taskQuery.isSuccess &&
      scopeMatches &&
      taskQuery.data.canEdit &&
      hydrated.current);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!canEdit || conflict)
        throw new Error('Task unavailable');

      if (mode === 'edit' && taskId) {
        return updateAdminCalendarTask(taskId, {
          companyId: companyId || undefined,
          clearCompany: !companyId,
          expectedRevision: revision,
          title: title.trim(),
          description: description.trim(),
          startAt: dayjs(startAt).format(
            'YYYY-MM-DDTHH:mm:ss',
          ),
          endAt: dayjs(endAt).format('YYYY-MM-DDTHH:mm:ss'),
          ownerAdminId,
          watcherAdminIds,
          status,
        });
      }

      return createAdminCalendarTask({
        companyId: companyId || undefined,
        title: title.trim(),
        description: description.trim() || undefined,
        startAt: dayjs(startAt).format(
          'YYYY-MM-DDTHH:mm:ss',
        ),
        endAt: dayjs(endAt).format('YYYY-MM-DDTHH:mm:ss'),
        ownerAdminId,
        watcherAdminIds,
        status,
      });
    },
    onSuccess: async (task) => {
      setErrorMessage(null);
      hydrate(task);
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.all,
      });
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.task(task.id),
      });
      onSaved?.(task);
    },
    onError: (error: Error) => {
      const stale =
        axios.isAxiosError(error) &&
        error.response?.status === 409;
      setConflict(stale);
      setErrorMessage(
        stale
          ? 'This task changed since it was opened. Your unsaved form has been kept. Reload its current details before retrying.'
          : 'Unable to save the task. Check its details and your access, then try again.',
      );
    },
    onSettled: () => {
      submitting.current = false;
    },
  });

  const close = async () => {
    if (submitting.current || mutation.isPending) return;
    if (
      dirty &&
      (await dialog.confirm(
        'Discard these unsaved task changes?',
      )) !== true
    )
      return;
    onClose();
  };
  const reload = async () => {
    if (
      dirty &&
      (await dialog.confirm(
        'Reload current task details and discard your unsaved changes?',
      )) !== true
    )
      return;
    const result = await taskQuery.refetch();
    if (
      result.isSuccess &&
      result.data &&
      (!initialCompanyId ||
        result.data.companyId === initialCompanyId)
    ) {
      hydrate(result.data);
      setErrorMessage(null);
    } else
      setErrorMessage(
        'Unable to reload this task. It may have moved or your access may have changed. Your form has been kept.',
      );
  };

  const availableWatchers = useMemo(
    () =>
      assignableAdmins.filter(
        (admin) => admin.id !== ownerAdminId,
      ),
    [assignableAdmins, ownerAdminId],
  );

  const toggleWatcher = (adminId: string) => {
    setWatcherAdminIds((current) =>
      current.includes(adminId)
        ? current.filter(
            (watcherId) => watcherId !== adminId,
          )
        : [...current, adminId],
    );
  };

  const titleLabel =
    mode === 'edit'
      ? 'Edit admin task'
      : 'Create admin task';

  return (
    <>
      <AdminSidePanel
        labelledBy={panelTitleId}
        onClose={() => void close()}
        closeDisabled={mutation.isPending}
        size="md"
      >
        <div className="flex items-center justify-between border-b border-border px-6 py-4 dark:border-gray-700">
          <div>
            <h2
              id={panelTitleId}
              className="text-lg font-semibold text-foreground dark:text-gray-100"
            >
              {titleLabel}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground dark:text-muted-foreground">
              Plan internal work on the shared operations
              calendar without leaving the page.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void close()}
            disabled={mutation.isPending}
            className="rounded p-1 text-muted-foreground hover:bg-gray-100 hover:text-foreground dark:text-muted-foreground dark:hover:bg-gray-800"
            aria-label="Close panel"
          >
            <svg
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M6 18L18 6M6 6l12 12"
              />
            </svg>
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (submitting.current || !canEdit || conflict)
              return;
            const errors: Record<string, string> = {};
            if (!title.trim())
              errors.title = 'Task title is required.';
            if (!ownerAdminId)
              errors.owner =
                'Select an owner for this task.';
            if (
              !startAt ||
              !endAt ||
              !dayjs(endAt).isAfter(dayjs(startAt))
            )
              errors.end =
                'End time must be after start time.';
            setValidation(errors);
            if (Object.keys(errors).length) return;
            setErrorMessage(null);
            submitting.current = true;
            mutation.mutate();
          }}
          className="flex flex-1 flex-col gap-5 px-6 py-5"
        >
          {errorMessage ? (
            <div className="rounded-md bg-red-50 p-3 text-xs text-red-800 dark:bg-red-900/30 dark:text-red-300">
              {errorMessage}
            </div>
          ) : null}
          {mode === 'edit' &&
          (taskQuery.isError ||
            (taskQuery.isSuccess && !scopeMatches)) ? (
            <div className="rounded-md bg-red-50 p-3 text-xs text-red-800 dark:bg-red-900/30 dark:text-red-300">
              This task is unavailable in the current
              company or your access has changed.
            </div>
          ) : null}
          {mode === 'edit' &&
          taskQuery.isSuccess &&
          scopeMatches &&
          !taskQuery.data.canEdit ? (
            <p className="text-xs text-muted-foreground">
              You can view this task. Only its creator,
              owner or a super admin can edit it.
            </p>
          ) : null}
          {mode === 'edit' &&
          (conflict || taskQuery.isError) ? (
            <button
              type="button"
              className="btn-secondary self-start"
              disabled={taskQuery.isFetching}
              onClick={() => void reload()}
            >
              Reload task details
            </button>
          ) : null}

          {mode === 'edit' && taskQuery.isLoading ? (
            <div className="rounded-md bg-gray-50 p-3 text-xs text-muted-foreground dark:bg-gray-800 dark:text-gray-300">
              Loading task details...
            </div>
          ) : null}

          <fieldset
            disabled={
              !canEdit || mutation.isPending || conflict
            }
            className="contents"
          >
            <div>
              <label
                className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                htmlFor="calendar-task-title"
              >
                Title{' '}
                <span className="text-red-500">*</span>
              </label>
              <InputControl
                id="calendar-task-title"
                type="text"
                required
                maxLength={160}
                value={title}
                onChange={(event) =>
                  setTitle(event.target.value)
                }
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                placeholder="e.g. Review onboarding backlog"
              />
              {validation.title ? (
                <p className="mt-1 text-xs text-red-800 dark:text-red-300">
                  {validation.title}
                </p>
              ) : null}
            </div>

            <div>
              <label
                className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
                htmlFor="calendar-task-description"
              >
                Description
              </label>
              <TextAreaControl
                id="calendar-task-description"
                rows={4}
                value={description}
                onChange={(event) =>
                  setDescription(event.target.value)
                }
                className="w-full resize-none rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
                placeholder="Add context, dependencies, or expected outcomes."
              />
            </div>

            <DataSelector
              label="Company (optional)"
              ariaLabel="Task company"
              value={companyId}
              onChange={setCompanyId}
              disabled={
                Boolean(initialCompanyId) ||
                !canEdit ||
                mutation.isPending ||
                conflict
              }
              options={[
                { value: '', label: 'No company' },
                ...(companiesQuery.data ?? []).map(
                  (company) => ({
                    value: company.id,
                    label: company.companyName,
                  }),
                ),
                ...(companyId &&
                !companiesQuery.data?.some(
                  (company) => company.id === companyId,
                )
                  ? [
                      {
                        value: companyId,
                        label:
                          initialCompanyName ??
                          taskQuery.data?.companyName ??
                          'Linked company',
                      },
                    ]
                  : []),
              ]}
              helpText={
                initialCompanyId
                  ? 'Linked to this corporate account. The company link can be changed from the calendar.'
                  : 'Optional link for corporate account follow-ups. Existing task visibility rules still apply.'
              }
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DateInputField
                id="calendar-task-start"
                type="datetime-local"
                label="Start *"
                required
                value={startAt}
                onChange={setStartAt}
                inputClassName="w-full"
              />
              <div>
                <DateInputField
                  id="calendar-task-end"
                  type="datetime-local"
                  label="End *"
                  required
                  value={endAt}
                  onChange={setEndAt}
                  inputClassName="w-full"
                />
                {validation.end ? (
                  <p className="mt-1 text-xs text-red-800 dark:text-red-300">
                    {validation.end}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <DataSelector
                  label="Owner *"
                  disabled={
                    !canEdit ||
                    mutation.isPending ||
                    conflict
                  }
                  placeholder="Select an owner"
                  value={ownerAdminId}
                  onChange={(value) => {
                    setOwnerAdminId(value);
                    setWatcherAdminIds((current) =>
                      current.filter(
                        (watcherId) => watcherId !== value,
                      ),
                    );
                  }}
                  options={assignableAdmins.map(
                    (admin) => ({
                      value: admin.id,
                      label: `${admin.fullName} · ${admin.adminRole}`,
                    }),
                  )}
                />
                {validation.owner ? (
                  <p className="text-xs text-red-800 dark:text-red-300">
                    {validation.owner}
                  </p>
                ) : null}
              </div>

              <DataSelector
                label="Status *"
                disabled={
                  !canEdit || mutation.isPending || conflict
                }
                value={status}
                onChange={(value) =>
                  setStatus(value as TaskStatus)
                }
                options={taskStatusOptions.map(
                  ({ value, label }) => ({
                    value,
                    label,
                  }),
                )}
              />
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-gray-700 dark:text-gray-300">
                    Watchers
                  </p>
                  <p className="text-xs text-muted-foreground dark:text-muted-foreground">
                    Optional collaborators who should see
                    this task in their calendar feed.
                  </p>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700 dark:bg-white/5 dark:text-white/70">
                  {watcherAdminIds.length} selected
                </span>
              </div>

              <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border border-border bg-slate-50/70 p-3 dark:border-gray-700 dark:bg-gray-800/60">
                {availableWatchers.length === 0 ? (
                  <p className="text-xs text-muted-foreground dark:text-muted-foreground">
                    No additional admin or super admin users
                    available.
                  </p>
                ) : (
                  availableWatchers.map((admin) => {
                    const checked =
                      watcherAdminIds.includes(admin.id);
                    return (
                      <label
                        key={admin.id}
                        className="flex cursor-pointer items-start gap-3 rounded-lg border border-transparent bg-white px-3 py-2 hover:border-gray-200 dark:bg-gray-900/60 dark:hover:border-gray-700"
                      >
                        <InputControl
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            toggleWatcher(admin.id)
                          }
                          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-medium text-foreground dark:text-gray-100">
                            {admin.fullName}
                          </span>
                          <span className="block text-xs text-muted-foreground dark:text-muted-foreground">
                            {admin.email} ·{' '}
                            {admin.adminRole}
                          </span>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          </fieldset>

          <div className="mt-auto flex gap-3 pt-2">
            <button
              type="button"
              onClick={() => void close()}
              disabled={mutation.isPending}
              className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={
                mutation.isPending ||
                !canEdit ||
                conflict ||
                baseline === null ||
                assignableAdminsQuery.isLoading ||
                (mode === 'edit' && taskQuery.isLoading)
              }
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending
                ? 'Saving…'
                : mode === 'edit'
                  ? 'Save Task'
                  : 'Create Task'}
            </button>
          </div>
        </form>
      </AdminSidePanel>
    </>
  );
}

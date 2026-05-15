import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  createAdminCalendarTask,
  getAdminCalendarTask,
  getAdminUsers,
  updateAdminCalendarTask,
  type AdminCalendarTaskResponse,
} from '../api';
import { useAuth } from '../context/auth-context';
import type { AdminUserSummary } from '../types';
import { adminQueryKeys } from '../utils/admin-query';

type CalendarTaskDrawerMode = 'create' | 'edit';

interface CalendarTaskDrawerProps {
  mode: CalendarTaskDrawerMode;
  taskId?: string | null;
  initialDate?: Date | null;
  onClose: () => void;
  onSaved?: (task: AdminCalendarTaskResponse) => void;
}

type TaskStatus = 'scheduled' | 'in_progress' | 'completed' | 'cancelled';

const taskStatusOptions: Array<{ value: TaskStatus; label: string; description: string }> = [
  { value: 'scheduled', label: 'Scheduled', description: 'Planned and awaiting execution' },
  { value: 'in_progress', label: 'In progress', description: 'Actively being worked' },
  { value: 'completed', label: 'Completed', description: 'Finished and closed out' },
  { value: 'cancelled', label: 'Cancelled', description: 'No longer active' },
];

function isAssignableCalendarAdmin(admin: AdminUserSummary) {
  const roles = admin.adminRoles?.length ? admin.adminRoles : [admin.adminRole];
  return roles.includes('admin') || roles.includes('super_admin');
}

function formatDateTimeLocal(value: string | Date | null | undefined) {
  if (!value) {
    return '';
  }

  return dayjs(value).format('YYYY-MM-DDTHH:mm');
}

function buildDefaultWindow(initialDate?: Date | null) {
  const seed = initialDate ? dayjs(initialDate) : dayjs();
  const start = seed.hour(9).minute(0).second(0).millisecond(0);
  const end = start.add(1, 'hour');

  return {
    startAt: start.format('YYYY-MM-DDTHH:mm'),
    endAt: end.format('YYYY-MM-DDTHH:mm'),
  };
}

export function CalendarTaskDrawer({ mode, taskId, initialDate, onClose, onSaved }: CalendarTaskDrawerProps) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const defaultWindow = useMemo(() => buildDefaultWindow(initialDate), [initialDate]);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startAt, setStartAt] = useState(defaultWindow.startAt);
  const [endAt, setEndAt] = useState(defaultWindow.endAt);
  const [status, setStatus] = useState<TaskStatus>('scheduled');
  const [ownerAdminId, setOwnerAdminId] = useState<string>('');
  const [watcherAdminIds, setWatcherAdminIds] = useState<string[]>([]);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const assignableAdminsQuery = useQuery({
    queryKey: adminQueryKeys.calendar.assignableAdmins,
    queryFn: () => getAdminUsers({ page: 1, pageSize: 100, sortBy: 'name', sortOrder: 'asc' }),
  });

  const taskQuery = useQuery({
    queryKey: adminQueryKeys.calendar.task(taskId ?? ''),
    queryFn: () => getAdminCalendarTask(taskId!),
    enabled: mode === 'edit' && Boolean(taskId),
  });

  const assignableAdmins = useMemo(
    () => (assignableAdminsQuery.data?.users ?? []).filter(isAssignableCalendarAdmin),
    [assignableAdminsQuery.data?.users],
  );

  useEffect(() => {
    if (mode !== 'create') {
      return;
    }

    setTitle('');
    setDescription('');
    setStartAt(defaultWindow.startAt);
    setEndAt(defaultWindow.endAt);
    setStatus('scheduled');
    setWatcherAdminIds([]);

    const currentUserRoles = user?.adminRoles?.length ? user.adminRoles : user?.adminRole ? [user.adminRole] : [];
    const currentUserIsAssignable = currentUserRoles.includes('admin') || currentUserRoles.includes('super_admin');

    if (user?.id && currentUserIsAssignable) {
      setOwnerAdminId(user.id);
      return;
    }

    if (assignableAdmins.length > 0 && !ownerAdminId) {
      setOwnerAdminId(assignableAdmins[0].id);
    }
  }, [assignableAdmins, defaultWindow.endAt, defaultWindow.startAt, mode, ownerAdminId, user]);

  useEffect(() => {
    if (!taskQuery.data) {
      return;
    }

    setTitle(taskQuery.data.title);
    setDescription(taskQuery.data.description ?? '');
    setStartAt(formatDateTimeLocal(taskQuery.data.startAt));
    setEndAt(formatDateTimeLocal(taskQuery.data.endAt));
    setStatus(taskQuery.data.status as TaskStatus);
    setOwnerAdminId(taskQuery.data.ownerAdminId);
    setWatcherAdminIds(taskQuery.data.watchers.map((watcher) => watcher.adminUserId));
  }, [taskQuery.data]);

  const mutation = useMutation({
    mutationFn: async () => {
      if (!title.trim()) {
        throw new Error('Task title is required.');
      }

      if (!ownerAdminId) {
        throw new Error('Select an owner for this task.');
      }

      if (!startAt || !endAt || !dayjs(endAt).isAfter(dayjs(startAt))) {
        throw new Error('End time must be after start time.');
      }

      if (mode === 'edit' && taskId) {
        return updateAdminCalendarTask(taskId, {
          title: title.trim(),
          description: description.trim() || undefined,
          startAt: dayjs(startAt).format('YYYY-MM-DDTHH:mm:ss'),
          endAt: dayjs(endAt).format('YYYY-MM-DDTHH:mm:ss'),
          ownerAdminId,
          watcherAdminIds,
          status,
        });
      }

      return createAdminCalendarTask({
        title: title.trim(),
        description: description.trim() || undefined,
        startAt: dayjs(startAt).format('YYYY-MM-DDTHH:mm:ss'),
        endAt: dayjs(endAt).format('YYYY-MM-DDTHH:mm:ss'),
        ownerAdminId,
        watcherAdminIds,
        status,
      });
    },
    onSuccess: async (task) => {
      setErrorMessage(null);
      await queryClient.invalidateQueries({ queryKey: adminQueryKeys.calendar.all });
      await queryClient.invalidateQueries({ queryKey: adminQueryKeys.calendar.task(task.id) });
      onSaved?.(task);
    },
    onError: (error: Error) => {
      setErrorMessage(error.message || 'Unable to save the task right now.');
    },
  });

  const availableWatchers = useMemo(
    () => assignableAdmins.filter((admin) => admin.id !== ownerAdminId),
    [assignableAdmins, ownerAdminId],
  );

  const toggleWatcher = (adminId: string) => {
    setWatcherAdminIds((current) =>
      current.includes(adminId)
        ? current.filter((watcherId) => watcherId !== adminId)
        : [...current, adminId],
    );
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const titleLabel = mode === 'edit' ? 'Edit admin task' : 'Create admin task';

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/40" onClick={onClose} aria-hidden="true" />

      <aside
        role="dialog"
        aria-modal="true"
        aria-label={titleLabel}
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-xl flex-col overflow-y-auto bg-white shadow-2xl dark:bg-gray-900"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
          <div>
            <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">{titleLabel}</h2>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Plan internal work on the shared operations calendar without leaving the page.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800"
            aria-label="Close panel"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            setErrorMessage(null);
            mutation.mutate();
          }}
          className="flex flex-1 flex-col gap-5 px-6 py-5"
        >
          {errorMessage ? (
            <div className="rounded-md bg-red-50 p-3 text-xs text-red-800 dark:bg-red-900/30 dark:text-red-300">
              {errorMessage}
            </div>
          ) : null}

          {mode === 'edit' && taskQuery.isLoading ? (
            <div className="rounded-md bg-gray-50 p-3 text-xs text-gray-600 dark:bg-gray-800 dark:text-gray-300">
              Loading task details...
            </div>
          ) : null}

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="calendar-task-title">
              Title <span className="text-red-500">*</span>
            </label>
            <input
              id="calendar-task-title"
              type="text"
              required
              maxLength={160}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              placeholder="e.g. Review onboarding backlog"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="calendar-task-description">
              Description
            </label>
            <textarea
              id="calendar-task-description"
              rows={4}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              className="w-full resize-none rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              placeholder="Add context, dependencies, or expected outcomes."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="calendar-task-start">
                Start <span className="text-red-500">*</span>
              </label>
              <input
                id="calendar-task-start"
                type="datetime-local"
                required
                value={startAt}
                onChange={(event) => setStartAt(event.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="calendar-task-end">
                End <span className="text-red-500">*</span>
              </label>
              <input
                id="calendar-task-end"
                type="datetime-local"
                required
                value={endAt}
                onChange={(event) => setEndAt(event.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="calendar-task-owner">
                Owner <span className="text-red-500">*</span>
              </label>
              <select
                id="calendar-task-owner"
                value={ownerAdminId}
                onChange={(event) => {
                  setOwnerAdminId(event.target.value);
                  setWatcherAdminIds((current) => current.filter((watcherId) => watcherId !== event.target.value));
                }}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              >
                <option value="">Select an owner</option>
                {assignableAdmins.map((admin) => (
                  <option key={admin.id} value={admin.id}>
                    {admin.fullName} · {admin.adminRole}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="calendar-task-status">
                Status <span className="text-red-500">*</span>
              </label>
              <select
                id="calendar-task-status"
                value={status}
                onChange={(event) => setStatus(event.target.value as TaskStatus)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              >
                {taskStatusOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-2 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-gray-700 dark:text-gray-300">Watchers</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">Optional collaborators who should see this task in their calendar feed.</p>
              </div>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-semibold text-slate-700 dark:bg-white/5 dark:text-white/70">
                {watcherAdminIds.length} selected
              </span>
            </div>

            <div className="max-h-56 space-y-2 overflow-y-auto rounded-lg border border-gray-200 bg-slate-50/70 p-3 dark:border-gray-700 dark:bg-gray-800/60">
              {availableWatchers.length === 0 ? (
                <p className="text-xs text-gray-500 dark:text-gray-400">No additional admin or super admin users available.</p>
              ) : (
                availableWatchers.map((admin) => {
                  const checked = watcherAdminIds.includes(admin.id);
                  return (
                    <label
                      key={admin.id}
                      className="flex cursor-pointer items-start gap-3 rounded-lg border border-transparent bg-white px-3 py-2 hover:border-gray-200 dark:bg-gray-900/60 dark:hover:border-gray-700"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleWatcher(admin.id)}
                        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-medium text-gray-900 dark:text-gray-100">{admin.fullName}</span>
                        <span className="block text-xs text-gray-500 dark:text-gray-400">{admin.email} · {admin.adminRole}</span>
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="mt-auto flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={mutation.isPending || assignableAdminsQuery.isLoading || (mode === 'edit' && taskQuery.isLoading)}
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending ? 'Saving…' : mode === 'edit' ? 'Save Task' : 'Create Task'}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
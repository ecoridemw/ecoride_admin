import { InputControl } from '../../components/form-controls';
import {
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import type {
  DatesSetArg,
  EventClickArg,
  EventContentArg,
  EventDropArg,
  EventInput,
} from '@fullcalendar/core';
import { DayPicker } from 'react-day-picker';
import dayjs from 'dayjs';
import 'react-day-picker/dist/style.css';
import {
  getAdminCalendarRange,
  getPendingDriversForMeeting,
  updateAdminCalendarTask,
  updateVerificationMeeting,
  type AdminCalendarEventResponse,
} from '../../api';
import { CalendarTaskDrawer } from '../../components/calendar-task-drawer';
import { SchedulingPanel } from '../../components/scheduling-panel';
import {
  PageHeader,
  ScrollableTabNav,
  type ScrollableTabNavItem,
} from '../../components';
import {
  adminPollingTiers,
  adminQueryKeys,
} from '../../utils/admin-query';
import { formatDate } from '../../utils/formatters';
import {
  EcorideAddIcon,
  EcorideArrowRightIcon,
  EcorideCheckIcon,
  EcorideEditIcon,
  EcorideLocationOnIcon,
  EcorideSearchIcon,
  EcorideTimeIcon,
} from '@/icons-barrel';
import './calendar-page.css';

type CalendarViewMode =
  'dayGridMonth' | 'timeGridWeek' | 'timeGridDay';
type CalendarRailMode = 'upcoming' | 'date';
type CalendarStatusFilter =
  'all' | 'scheduled' | 'completed' | 'cancelled';

type CalendarRangeState = {
  fromDate: string;
  toDate: string;
};

type MeetingDrawerState = {
  meetingId?: string | null;
  initialDate?: Date | null;
};

type TaskDrawerState = {
  mode: 'create' | 'edit';
  taskId?: string | null;
  initialDate?: Date | null;
};

type RescheduleEventArg =
  | EventDropArg
  | {
      event: EventDropArg['event'];
      revert: EventDropArg['revert'];
    };

const viewItems: Array<
  ScrollableTabNavItem<CalendarViewMode>
> = [
  { value: 'dayGridMonth', label: 'Month' },
  { value: 'timeGridWeek', label: 'Week' },
  { value: 'timeGridDay', label: 'Day' },
];

const railItems: Array<
  ScrollableTabNavItem<CalendarRailMode>
> = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'date', label: 'Date navigator' },
];

const statusItems: Array<
  ScrollableTabNavItem<CalendarStatusFilter>
> = [
  { value: 'all', label: 'All' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const calendarColorMap: Record<string, string> = {
  amber: '#d97706',
  green: '#15803d',
  red: '#dc2626',
  blue: '#2563eb',
};

function getInitialRange(): CalendarRangeState {
  const today = dayjs();
  return {
    fromDate: today.startOf('month').format('YYYY-MM-DD'),
    toDate: today.endOf('month').format('YYYY-MM-DD'),
  };
}

function formatEventDateLabel(date: Date | string) {
  return formatDate(new Date(date).toISOString());
}

function formatEventTimeLabel(
  start: Date | string,
  end: Date | string,
) {
  return `${formatDate(new Date(start).toISOString())} - ${formatDate(new Date(end).toISOString())}`;
}

function formatStatusLabel(status: string) {
  if (!status) {
    return 'Scheduled';
  }

  return status
    .split('_')
    .map(
      (part) =>
        `${part.charAt(0).toUpperCase()}${part.slice(1)}`,
    )
    .join(' ');
}

function getStatusTone(status: string) {
  if (status === 'completed') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200';
  }

  if (status === 'cancelled') {
    return 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200';
  }

  if (status === 'in_progress') {
    return 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200';
  }

  return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200';
}

function getEventTypeLabel(eventType: string) {
  return eventType === 'admin_task' ? 'Task' : 'Inspection';
}

function getEventAccentClass(colorToken: string) {
  if (colorToken === 'green') {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200';
  }

  if (colorToken === 'red') {
    return 'border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200';
  }

  if (colorToken === 'blue') {
    return 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200';
  }

  return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200';
}

function isSameDay(
  date: Date | string,
  selectedDate: Date,
) {
  return (
    dayjs(date).format('YYYY-MM-DD') ===
    dayjs(selectedDate).format('YYYY-MM-DD')
  );
}

function compareEventStarts(
  left: AdminCalendarEventResponse,
  right: AdminCalendarEventResponse,
) {
  return (
    dayjs(left.startAt).valueOf() -
    dayjs(right.startAt).valueOf()
  );
}

function isRangeCovered(
  hydratedRange: CalendarRangeState,
  requestedRange: CalendarRangeState,
) {
  const hydratedStart = dayjs(
    hydratedRange.fromDate,
  ).startOf('day');
  const hydratedEnd = dayjs(hydratedRange.toDate).endOf(
    'day',
  );
  const requestedStart = dayjs(
    requestedRange.fromDate,
  ).startOf('day');
  const requestedEnd = dayjs(requestedRange.toDate).endOf(
    'day',
  );

  return (
    !requestedStart.isBefore(hydratedStart) &&
    !requestedEnd.isAfter(hydratedEnd)
  );
}

function mergeCalendarRanges(
  currentRange: CalendarRangeState,
  nextRange: CalendarRangeState,
): CalendarRangeState {
  const fromDate = dayjs(nextRange.fromDate).isBefore(
    dayjs(currentRange.fromDate),
  )
    ? nextRange.fromDate
    : currentRange.fromDate;

  const toDate = dayjs(nextRange.toDate).isAfter(
    dayjs(currentRange.toDate),
  )
    ? nextRange.toDate
    : currentRange.toDate;

  return { fromDate, toDate };
}

function eventIntersectsRange(
  event: AdminCalendarEventResponse,
  range: CalendarRangeState,
) {
  const eventStart = dayjs(event.startAt);
  const eventEnd = dayjs(event.endAt || event.startAt);
  const rangeStart = dayjs(range.fromDate).startOf('day');
  const rangeEnd = dayjs(range.toDate).endOf('day');

  return (
    !eventEnd.isBefore(rangeStart) &&
    !eventStart.isAfter(rangeEnd)
  );
}

function matchesStatusFilter(
  event: AdminCalendarEventResponse,
  statusFilter: CalendarStatusFilter,
) {
  return (
    statusFilter === 'all' || event.status === statusFilter
  );
}

function matchesSearchQuery(
  event: AdminCalendarEventResponse,
  normalizedSearchQuery: string,
) {
  if (!normalizedSearchQuery) {
    return true;
  }

  const haystack = [
    event.title,
    event.subtitle,
    event.status,
    event.eventType.replace(/_/g, ' '),
    event.locationName,
    event.locationAddress,
    event.inspectionReason,
    event.scheduledByAdminName,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();

  return haystack.includes(normalizedSearchQuery);
}

function buildCalendarEventInputs(
  events: AdminCalendarEventResponse[],
): EventInput[] {
  return events.map((event) => ({
    id: event.id,
    title: event.title,
    start: event.startAt,
    end: event.endAt,
    classNames: [
      'admin-calendar-event',
      `admin-calendar-event--${event.colorToken}`,
      `admin-calendar-event-type--${event.eventType}`,
      `admin-calendar-event-status--${event.status || 'scheduled'}`,
    ],
    backgroundColor:
      calendarColorMap[event.colorToken] ??
      calendarColorMap.amber,
    borderColor:
      calendarColorMap[event.colorToken] ??
      calendarColorMap.amber,
    textColor: '#0f172a',
    editable:
      event.canEdit &&
      (event.eventType === 'admin_task'
        ? !['completed', 'cancelled'].includes(event.status)
        : event.status === 'scheduled'),
    extendedProps: {
      calendarEvent: event,
    },
  }));
}

function buildDefaultDrawerDate(seedDate: Date) {
  return dayjs(seedDate)
    .hour(9)
    .minute(0)
    .second(0)
    .millisecond(0)
    .toDate();
}

function formatCalendarContextLabel(
  event: AdminCalendarEventResponse,
) {
  if (event.eventType === 'admin_task') {
    return `Owner: ${event.locationName}`;
  }

  return event.locationName;
}

function formatSelectedPanelCopy(
  event: AdminCalendarEventResponse | null,
) {
  if (!event) {
    return {
      heading: 'Selected item',
      empty:
        'Select a calendar event or an item from the right rail to inspect its schedule and context.',
    };
  }

  if (event.eventType === 'admin_task') {
    return {
      heading: 'Selected task',
      empty: '',
    };
  }

  return {
    heading: 'Selected inspection',
    empty: '',
  };
}

export default function CalendarPage() {
  const queryClient = useQueryClient();
  const calendarRef = useRef<FullCalendar | null>(null);
  const [viewMode, setViewMode] =
    useState<CalendarViewMode>('dayGridMonth');
  const [railMode, setRailMode] =
    useState<CalendarRailMode>('upcoming');
  const [statusFilter, setStatusFilter] =
    useState<CalendarStatusFilter>('all');
  const [selectedDate, setSelectedDate] = useState<Date>(
    new Date(),
  );
  const [selectedEventId, setSelectedEventId] = useState<
    string | null
  >(null);
  const [visibleRange, setVisibleRange] =
    useState<CalendarRangeState>(getInitialRange);
  const [hydratedRange, setHydratedRange] =
    useState<CalendarRangeState>(getInitialRange);
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarTitle, setCalendarTitle] = useState(
    formatDate(new Date().toISOString()),
  );
  const [mutationMessage, setMutationMessage] = useState<
    string | null
  >(null);
  const [meetingDrawerState, setMeetingDrawerState] =
    useState<MeetingDrawerState | null>(null);
  const [taskDrawerState, setTaskDrawerState] =
    useState<TaskDrawerState | null>(null);
  const deferredSearchQuery = useDeferredValue(
    searchQuery.trim().toLowerCase(),
  );

  const calendarWindowQuery = useQuery({
    queryKey: adminQueryKeys.calendar.window(
      hydratedRange.fromDate,
      hydratedRange.toDate,
    ),
    queryFn: () =>
      getAdminCalendarRange({
        fromDate: hydratedRange.fromDate,
        toDate: hydratedRange.toDate,
      }),
    staleTime: adminPollingTiers.slow,
    refetchOnWindowFocus: false,
  });

  const pendingDriversQuery = useQuery({
    queryKey: adminQueryKeys.calendar.pendingDrivers,
    queryFn: getPendingDriversForMeeting,
    enabled: meetingDrawerState !== null,
    staleTime: adminPollingTiers.standard,
  });

  useEffect(() => {
    setHydratedRange((currentRange) => {
      if (isRangeCovered(currentRange, visibleRange)) {
        return currentRange;
      }

      return mergeCalendarRanges(
        currentRange,
        visibleRange,
      );
    });
  }, [visibleRange]);

  const hydratedEvents = useMemo(
    () => calendarWindowQuery.data?.events ?? [],
    [calendarWindowQuery.data?.events],
  );

  const filteredHydratedEvents = useMemo(
    () =>
      hydratedEvents.filter(
        (event) =>
          matchesStatusFilter(event, statusFilter) &&
          matchesSearchQuery(event, deferredSearchQuery),
      ),
    [deferredSearchQuery, hydratedEvents, statusFilter],
  );

  const calendarEvents = useMemo(
    () =>
      filteredHydratedEvents
        .filter((event) =>
          eventIntersectsRange(event, visibleRange),
        )
        .sort(compareEventStarts),
    [filteredHydratedEvents, visibleRange],
  );

  const upcomingEvents = useMemo(() => {
    const now = dayjs();

    return filteredHydratedEvents
      .filter((event) =>
        dayjs(event.endAt || event.startAt).isAfter(now),
      )
      .sort(compareEventStarts)
      .slice(0, 8);
  }, [filteredHydratedEvents]);

  const fullCalendarEvents = useMemo(
    () => buildCalendarEventInputs(calendarEvents),
    [calendarEvents],
  );

  const selectedEvent = useMemo(() => {
    return (
      hydratedEvents.find(
        (event) => event.id === selectedEventId,
      ) ?? null
    );
  }, [hydratedEvents, selectedEventId]);

  const selectedDateEvents = useMemo(() => {
    return [...filteredHydratedEvents]
      .filter((event) =>
        isSameDay(event.startAt, selectedDate),
      )
      .sort(compareEventStarts);
  }, [filteredHydratedEvents, selectedDate]);

  const updateStatusMutation = useMutation<
    unknown,
    Error,
    { event: AdminCalendarEventResponse; status: string }
  >({
    mutationFn: ({ event, status }) => {
      if (event.eventType === 'admin_task') {
        return updateAdminCalendarTask(event.sourceId, {
          status,
          expectedRevision: event.taskRevision,
        });
      }
      return updateVerificationMeeting(event.sourceId, {
        status,
      });
    },
    onSuccess: (_, variables) => {
      const action =
        variables.status === 'completed'
          ? 'completed'
          : 'cancelled';
      const label =
        variables.event.eventType === 'admin_task'
          ? 'Task'
          : 'Inspection';
      setMutationMessage(`${label} marked as ${action}.`);
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.all,
      });
    },
    onError: () => {
      setMutationMessage(
        'Unable to update the status right now.',
      );
    },
  });

  const handleUpdateStatus = (
    event: AdminCalendarEventResponse,
    status: string,
  ) => {
    updateStatusMutation.mutate({ event, status });
  };

  const updateCalendarItemMutation = useMutation<
    unknown,
    Error,
    {
      event: AdminCalendarEventResponse;
      start: Date;
      end: Date;
    }
  >({
    mutationFn: ({
      event,
      start,
      end,
    }: {
      event: AdminCalendarEventResponse;
      start: Date;
      end: Date;
    }) => {
      if (event.eventType === 'admin_task') {
        return updateAdminCalendarTask(event.sourceId, {
          expectedRevision: event.taskRevision,
          startAt: dayjs(start).format(
            'YYYY-MM-DDTHH:mm:ss',
          ),
          endAt: dayjs(end).format('YYYY-MM-DDTHH:mm:ss'),
        });
      }

      return updateVerificationMeeting(event.sourceId, {
        meetingDate: dayjs(start).format('YYYY-MM-DD'),
        meetingTime: dayjs(start).format('HH:mm'),
        meetingEndTime: dayjs(end).format('HH:mm'),
      });
    },
    onSuccess: (_result, variables) => {
      const label =
        variables.event.eventType === 'admin_task'
          ? 'Task'
          : 'Meeting';
      setMutationMessage(
        `${label} moved to ${formatEventDateLabel(variables.start)} at ${formatEventTimeLabel(variables.start, variables.end)}.`,
      );
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.all,
      });
      setSelectedEventId(variables.event.id);
    },
    onError: () => {
      setMutationMessage(
        'Unable to reschedule this calendar item right now.',
      );
    },
  });

  const meetingDriverOptions = useMemo(
    () => pendingDriversQuery.data?.drivers ?? [],
    [pendingDriversQuery.data?.drivers],
  );

  const focusDate = (date: Date) => {
    setSelectedDate(date);
    setRailMode('date');
    calendarRef.current?.getApi().gotoDate(date);
  };

  const focusEvent = (
    event: AdminCalendarEventResponse,
  ) => {
    setSelectedEventId(event.id);
    focusDate(dayjs(event.startAt).toDate());
  };

  const handleDatesSet = (args: DatesSetArg) => {
    setCalendarTitle(
      `${formatDate(args.view.currentStart.toISOString())} - ${formatDate(args.view.currentEnd.toISOString())}`,
    );
    setVisibleRange({
      fromDate: dayjs(args.start).format('YYYY-MM-DD'),
      toDate: dayjs(args.end)
        .subtract(1, 'day')
        .format('YYYY-MM-DD'),
    });
  };

  const handleEventClick = (args: EventClickArg) => {
    const rawEvent = args.event.extendedProps
      .calendarEvent as
      AdminCalendarEventResponse | undefined;
    if (!rawEvent) {
      return;
    }

    setSelectedEventId(rawEvent.id);
    setSelectedDate(dayjs(rawEvent.startAt).toDate());
    setRailMode('date');
  };

  const handleCalendarItemMove = (
    args: RescheduleEventArg,
  ) => {
    const rawEvent = args.event.extendedProps
      .calendarEvent as
      AdminCalendarEventResponse | undefined;
    if (
      !rawEvent ||
      !rawEvent.canEdit ||
      !args.event.start
    ) {
      args.revert();
      return;
    }

    if (
      rawEvent.eventType === 'verification_meeting' &&
      rawEvent.status !== 'scheduled'
    ) {
      args.revert();
      return;
    }

    if (
      rawEvent.eventType === 'admin_task' &&
      ['completed', 'cancelled'].includes(rawEvent.status)
    ) {
      args.revert();
      return;
    }

    const nextStart = args.event.start;
    const nextEnd =
      args.event.end ??
      dayjs(nextStart).add(1, 'hour').toDate();

    updateCalendarItemMutation.mutate(
      {
        event: rawEvent,
        start: nextStart,
        end: nextEnd,
      },
      {
        onError: () => {
          args.revert();
        },
      },
    );
  };

  // Helper to open the selected event in the drawer, used in multiple places
  const openSelectedEditor = () => {
    if (!selectedEvent) {
      return;
    }

    if (selectedEvent.eventType === 'admin_task') {
      setTaskDrawerState({
        mode: 'edit',
        taskId: selectedEvent.sourceId,
        initialDate: dayjs(selectedEvent.startAt).toDate(),
      });
      return;
    }

    setMeetingDrawerState({
      meetingId: selectedEvent.sourceId,
      initialDate: dayjs(selectedEvent.startAt).toDate(),
    });
  };

  const selectedPanelCopy =
    formatSelectedPanelCopy(selectedEvent);

  // Handle change of the calendar view mode
  const handleViewChange = (nextView: CalendarViewMode) => {
    setViewMode(nextView);
    calendarRef.current?.getApi().changeView(nextView);
  };

  // Render the content of each calendar event
  const renderEventContent = (args: EventContentArg) => {
    const rawEvent = args.event.extendedProps
      .calendarEvent as
      AdminCalendarEventResponse | undefined;
    const isCompleted = rawEvent?.status === 'completed';
    const isCancelled = rawEvent?.status === 'cancelled';
    const eventTypeLabel = rawEvent
      ? getEventTypeLabel(rawEvent.eventType)
      : 'Inspection';
    const accentClass = rawEvent
      ? getEventAccentClass(rawEvent.colorToken)
      : getEventAccentClass('amber');

    return (
      <div
        className={`group min-w-0 px-2.5 py-2 transition-all ${isCancelled ? 'opacity-55' : ''} ${isCompleted ? 'saturate-75' : ''}`}
      >
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-80" />
            <span className="truncate text-[10px] font-mono font-semibold uppercase tracking-[0.08em] text-current/75">
              {args.event.start
                ? formatDate(args.event.start.toISOString())
                : 'Scheduled'}
            </span>
          </div>
          {rawEvent?.canEdit &&
            !isCompleted &&
            !isCancelled && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleUpdateStatus(rawEvent, 'completed');
                }}
                className="shrink-0 px-1 text-[11px] font-semibold text-teal-700 opacity-0 transition-opacity hover:text-teal-900 group-hover:opacity-100"
                title="Mark completed"
              >
                <EcorideCheckIcon sx={{ fontSize: 14 }} />
              </button>
            )}
        </div>
        <div
          className={`mt-1 truncate text-[12px] font-semibold leading-4 ${isCancelled ? 'line-through' : ''} ${isCompleted ? 'text-muted-foreground' : ''}`}
        >
          {args.event.title}
        </div>
        {args.view.type !== 'dayGridMonth' && rawEvent ? (
          <div
            className={`mt-0.5 flex min-w-0 items-center justify-between gap-2 text-[11px] leading-4 ${isCompleted ? 'text-muted-foreground' : 'text-current/80'}`}
          >
            <span className="truncate">
              {rawEvent.locationName}
            </span>
            <span
              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-[0.06em] ${accentClass}`}
            >
              {eventTypeLabel}
            </span>
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <div className="admin-calendar-page mx-auto flex w-full max-w-[1760px] flex-col gap-4 p-0">
      <section className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 xl:flex-row xl:items-end xl:justify-between">
          <PageHeader
            title="Verification Calendar"
            subtitle="Track verification meetings and internal admin tasks in one focused operations schedule."
          />

          {/* <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:w-[460px]">
            {summaryItems.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-border bg-white px-3 py-2 shadow-sm dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)]"
              >
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground dark:text-white/45">{item.label}</p>
                <p className={`mt-1 text-xl font-semibold ${item.tone}`}>{item.value}</p>
              </div>
            ))}
          </div> */}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              setMeetingDrawerState({
                initialDate:
                  buildDefaultDrawerDate(selectedDate),
              })
            }
            className="inline-flex h-8 items-center gap-2 rounded-md border border-border bg-white px-3 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50 hover:text-foreground dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:text-white/80 dark:hover:text-white"
          >
            <EcorideAddIcon sx={{ fontSize: 20 }} />
            New inspection
          </button>
          <button
            type="button"
            onClick={() =>
              setTaskDrawerState({
                mode: 'create',
                initialDate:
                  buildDefaultDrawerDate(selectedDate),
              })
            }
            className="inline-flex h-8 items-center gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 text-xs font-semibold text-sky-700 shadow-sm hover:bg-sky-100 hover:text-sky-800 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-200"
          >
            <EcorideAddIcon sx={{ fontSize: 20 }} />
            New task
          </button>
          <Link
            to="/pending-approvals?tab=vehicles"
            className="inline-flex h-8 items-center gap-2 rounded-md bg-red-600 px-3 text-xs font-semibold text-white shadow-[0_18px_36px_-26px_rgba(220,38,38,0.75)] hover:bg-red-700"
          >
            Review vehicle queue
            <EcorideArrowRightIcon sx={{ fontSize: 20 }} />
          </Link>
        </div>
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="rounded-lg border border-border bg-white p-4 shadow-sm dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)]">
          <div className="flex flex-col gap-4 border-b border-gray-100 pb-4 dark:border-[var(--admin-dark-border)]">
            <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex min-w-0 items-center gap-2">
                {/* <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  <EcorideCalendarIcon sx={{ fontSize: 20 }} />
                </span> */}
                <div className="min-w-0">
                  <p className="text-base font-semibold">
                    Calendar window
                  </p>
                  <h2 className="truncate text-xs font-semibold text-foreground dark:text-white">
                    {calendarTitle}
                  </h2>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    calendarRef.current?.getApi().prev()
                  }
                  className="h-8 rounded-md border border-border bg-white px-3 text-xs font-semibold text-gray-700 shadow-sm hover:border-gray-300 hover:bg-gray-50 hover:text-foreground dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:text-white/80 dark:hover:text-white"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => {
                    calendarRef.current?.getApi().today();
                    setSelectedDate(new Date());
                  }}
                  className="h-8 rounded-md border border-amber-200 bg-amber-50 px-3 text-xs font-semibold text-amber-700 shadow-sm hover:bg-amber-100 hover:text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() =>
                    calendarRef.current?.getApi().next()
                  }
                  className="h-8 rounded-md border border-border bg-white px-3 text-xs font-semibold text-gray-700 shadow-sm hover:border-gray-300 hover:bg-gray-50 hover:text-foreground dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:text-white/80 dark:hover:text-white"
                >
                  Next
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void calendarWindowQuery.refetch()
                  }
                  className="h-8 rounded-md border border-teal-200 bg-teal-50 px-3 text-xs font-semibold text-teal-700 shadow-sm hover:bg-teal-100 hover:text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/10 dark:text-teal-200"
                >
                  {calendarWindowQuery.isFetching
                    ? 'Refreshing...'
                    : 'Refresh'}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 xl:flex-row xl:items-center xl:justify-between">
              <ScrollableTabNav
                items={viewItems}
                activeValue={viewMode}
                onChange={handleViewChange}
                className="rounded-lg border border-border bg-slate-50 p-1 dark:border-[var(--admin-dark-border)] dark:bg-slate-950/40"
                buttonClassName="rounded-md"
                activeButtonClassName="bg-white text-foreground shadow-sm dark:bg-white/10 dark:text-white"
                inactiveButtonClassName="text-muted-foreground hover:bg-white/80 hover:text-foreground dark:text-white/60 dark:hover:bg-white/5 dark:hover:text-white"
              />
              <div className="flex w-full flex-col gap-2 xl:w-auto xl:flex-row xl:items-center justify-end">
                <div className="relative min-w-0 xl:w-[320px]">
                  <EcorideSearchIcon
                    sx={{ fontSize: 16 }}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground dark:text-white/40"
                  />
                  <InputControl
                    type="search"
                    value={searchQuery}
                    onChange={(event) =>
                      setSearchQuery(event.target.value)
                    }
                    placeholder="Search title, driver, status, location..."
                    className="w-full rounded-md border border-border bg-white py-2 pl-10 pr-4 text-xs text-gray-700 shadow-sm outline-none transition focus:border-teal-300 focus:ring-2 focus:ring-teal-100 dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:text-white/80 dark:placeholder:text-white/35"
                  />
                </div>
                <ScrollableTabNav
                  items={statusItems}
                  activeValue={statusFilter}
                  onChange={setStatusFilter}
                  className="rounded-lg border border-border bg-slate-50 p-1 dark:border-[var(--admin-dark-border)] dark:bg-slate-950/40"
                  buttonClassName="rounded-md"
                  activeButtonClassName="bg-white text-foreground shadow-sm dark:bg-white/10 dark:text-white"
                  inactiveButtonClassName="text-muted-foreground hover:bg-white/80 hover:text-foreground dark:text-white/60 dark:hover:bg-white/5 dark:hover:text-white"
                />
              </div>
            </div>
          </div>

          <div className="mt-4 overflow-hidden rounded-lg bg-white p-0 dark:bg-slate-950/40">
            {calendarWindowQuery.isLoading ? (
              <div className="grid min-h-[720px] place-items-center rounded-[24px] border border-dashed border-gray-200 bg-white/70 text-xs text-muted-foreground dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:text-white/60">
                Loading calendar feed...
              </div>
            ) : (
              <FullCalendar
                ref={calendarRef}
                plugins={[
                  dayGridPlugin,
                  timeGridPlugin,
                  interactionPlugin,
                ]}
                initialView={viewMode}
                events={fullCalendarEvents}
                editable
                eventDurationEditable
                eventResizableFromStart={false}
                allDaySlot={false}
                height="auto"
                contentHeight={480}
                firstDay={1}
                dayMaxEventRows={5}
                slotMinTime="04:00:00"
                slotMaxTime="22:00:00"
                headerToolbar={false}
                eventClick={handleEventClick}
                eventDrop={handleCalendarItemMove}
                eventResize={handleCalendarItemMove}
                datesSet={handleDatesSet}
                eventContent={renderEventContent}
                eventTimeFormat={{
                  hour: 'numeric',
                  minute: '2-digit',
                  meridiem: 'short',
                }}
              />
            )}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-muted-foreground dark:text-white/50">
            <span>
              Hydrated window:{' '}
              {formatEventDateLabel(hydratedRange.fromDate)}{' '}
              to{' '}
              {formatEventDateLabel(hydratedRange.toDate)}
            </span>
            {deferredSearchQuery ? (
              <span>
                Filtering loaded data for “
                {searchQuery.trim()}”
              </span>
            ) : null}
          </div>

          {calendarWindowQuery.isError ? (
            <div className="mt-4 rounded-[22px] border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200">
              Unable to load the calendar feed. Refresh and
              retry.
            </div>
          ) : null}
        </div>

        <aside className="space-y-4">
          <div className="rounded-lg border border-border bg-white p-4 shadow-sm dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)]">
            <div className="border-b border-border pb-3 dark:border-[var(--admin-dark-border)]">
              <p className="text-xs font-semibold text-muted-foreground dark:text-white/50">
                Schedule helpers
              </p>
              <h3 className="mt-1 text-xs font-semibold text-foreground dark:text-white">
                Queue and date navigator
              </h3>
            </div>

            <div className="pt-3">
              <ScrollableTabNav
                items={railItems}
                activeValue={railMode}
                onChange={setRailMode}
                className="rounded-lg border border-border bg-slate-50 p-1 dark:border-[var(--admin-dark-border)] dark:bg-slate-950/40"
                buttonClassName="rounded-md px-3"
                activeButtonClassName="bg-white text-foreground shadow-sm dark:bg-white/10 dark:text-white"
                inactiveButtonClassName="text-muted-foreground hover:bg-white/80 hover:text-foreground dark:text-white/60 dark:hover:bg-white/5 dark:hover:text-white"
              />
            </div>

            {railMode === 'upcoming' ? (
              <div className="mt-4 space-y-2">
                {calendarWindowQuery.isLoading ? (
                  <div className="rounded-lg border border-dashed border-gray-200 px-4 py-4 text-center text-xs text-muted-foreground dark:border-[var(--admin-dark-border)] dark:text-white/55">
                    Loading upcoming items...
                  </div>
                ) : upcomingEvents.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-gray-200 px-4 py-4 text-center text-xs text-muted-foreground dark:border-[var(--admin-dark-border)] dark:text-white/55">
                    No upcoming items in the active queue.
                  </div>
                ) : (
                  upcomingEvents.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => focusEvent(event)}
                      className="w-full rounded-lg border border-border bg-white px-3 py-3 text-left shadow-sm transition hover:border-gray-300 hover:bg-gray-50 dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:hover:bg-white/5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={`h-2 w-2 shrink-0 rounded-full border ${getEventAccentClass(event.colorToken)}`}
                            />
                            <p className="truncate text-xs font-semibold text-foreground dark:text-white">
                              {event.title}
                            </p>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground dark:text-white/55">
                            {formatEventDateLabel(
                              event.startAt,
                            )}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${getStatusTone(event.status)}`}
                        >
                          {formatStatusLabel(event.status)}
                        </span>
                      </div>
                      <div className="mt-3 space-y-2 text-xs text-muted-foreground dark:text-white/65">
                        <div className="flex items-center gap-2">
                          <EcorideTimeIcon
                            sx={{ fontSize: 15 }}
                          />
                          <span>
                            {formatEventTimeLabel(
                              event.startAt,
                              event.endAt,
                            )}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <EcorideLocationOnIcon
                            sx={{ fontSize: 15 }}
                          />
                          <span className="truncate">
                            {formatCalendarContextLabel(
                              event,
                            )}
                          </span>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2 border-t border-gray-100 pt-2 text-[11px] font-semibold text-muted-foreground dark:border-white/10 dark:text-white/45">
                        <span>
                          {getEventTypeLabel(
                            event.eventType,
                          )}
                        </span>
                        <span>
                          {event.scheduledByAdminName ??
                            'Admin team'}
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="admin-day-picker mt-4 space-y-0">
                <div className="rounded-lg border border-border bg-gray-50 p-2 text-xs dark:border-[var(--admin-dark-border)] dark:bg-slate-950/40">
                  <div>
                    <DayPicker
                      mode="single"
                      selected={selectedDate}
                      onSelect={(date) =>
                        date && focusDate(date)
                      }
                    />
                  </div>
                </div>
              </div>
            )}
          </div>

          <div className="rounded-lg border border-border bg-white px-4 py-4 shadow-sm dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-muted-foreground dark:text-white/50">
                  Day agenda
                </p>
                <h4 className="mt-1 text-xs font-semibold text-foreground dark:text-white">
                  {formatEventDateLabel(selectedDate)}
                </h4>
              </div>
              <span className="rounded-md border border-border bg-slate-50 px-2 py-0.5 text-xs font-semibold text-slate-700 dark:border-[var(--admin-dark-border)] dark:bg-white/5 dark:text-white/70">
                {selectedDateEvents.length} item
                {selectedDateEvents.length === 1 ? '' : 's'}
              </span>
            </div>

            <div className="mt-3 space-y-3">
              {selectedDateEvents.length === 0 ? (
                <p className="rounded-lg border border-dashed border-gray-200 px-4 py-2 text-xs text-muted-foreground dark:border-[var(--admin-dark-border)] dark:text-white/55">
                  No calendar items scheduled for this day.
                </p>
              ) : (
                selectedDateEvents.map((event) => (
                  <button
                    key={event.id}
                    type="button"
                    onClick={() =>
                      setSelectedEventId(event.id)
                    }
                    className="w-full rounded-lg border border-border px-3 py-3 text-left hover:border-gray-300 hover:bg-slate-50 dark:border-[var(--admin-dark-border)] dark:hover:bg-white/5"
                  >
                    <p className="text-xs font-semibold text-foreground dark:text-white">
                      {event.title}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground dark:text-white/55">
                      {formatEventTimeLabel(
                        event.startAt,
                        event.endAt,
                      )}
                    </p>
                    <p className="mt-2 truncate text-xs text-muted-foreground dark:text-white/65">
                      {formatCalendarContextLabel(event)}
                    </p>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="rounded-lg border border-border bg-white p-4 shadow-sm dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)]">
            <div className="border-b border-gray-100 pb-4 dark:border-[var(--admin-dark-border)]">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground dark:text-white/50">
                    {selectedPanelCopy.heading}
                  </p>
                  <h3 className="mt-1 mb-2 text-xs font-semibold text-foreground dark:text-white">
                    {selectedEvent?.title ??
                      'Choose an event'}
                  </h3>
                </div>
              </div>
              {/* Edit button */}
              {selectedEvent?.canEdit ? (
                <div className="flex flex-wrap items-center gap-2">
                  {!['completed', 'cancelled'].includes(
                    selectedEvent.status,
                  ) && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateStatus(
                            selectedEvent,
                            'completed',
                          )
                        }
                        disabled={
                          updateStatusMutation.isPending
                        }
                        className="inline-flex items-center gap-1.5 rounded-md bg-teal-600 px-3 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-teal-700 disabled:opacity-50"
                      >
                        ✓ Mark Completed
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateStatus(
                            selectedEvent,
                            'cancelled',
                          )
                        }
                        disabled={
                          updateStatusMutation.isPending
                        }
                        className="inline-flex items-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold text-muted-foreground transition-colors hover:bg-gray-100 hover:text-foreground dark:hover:bg-white/10 dark:hover:text-white disabled:opacity-50"
                      >
                        Cancel{' '}
                        {selectedEvent.eventType ===
                        'admin_task'
                          ? 'Task'
                          : 'Inspection'}
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={openSelectedEditor}
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-sm hover:border-gray-300 hover:bg-gray-50 hover:text-foreground dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)] dark:text-white/80 dark:hover:text-white"
                  >
                    <EcorideEditIcon
                      sx={{ fontSize: 14 }}
                    />
                    {selectedEvent.eventType ===
                    'admin_task'
                      ? 'Edit task'
                      : 'Edit inspection'}
                  </button>
                </div>
              ) : null}
            </div>

            {selectedEvent ? (
              selectedEvent.eventType === 'admin_task' ? (
                <div className="mt-4 space-y-4 text-xs text-gray-700 dark:text-white/70">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${getStatusTone(selectedEvent.status)}`}
                    >
                      {formatStatusLabel(
                        selectedEvent.status,
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground dark:text-white/55">
                      Internal task
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <EcorideTimeIcon
                        sx={{ fontSize: 16 }}
                      />
                      <span>
                        {formatEventTimeLabel(
                          selectedEvent.startAt,
                          selectedEvent.endAt,
                        )}
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <EcorideLocationOnIcon
                        sx={{ fontSize: 16 }}
                      />
                      <div>
                        <p>
                          Owner:{' '}
                          {selectedEvent.locationName}
                        </p>
                        {selectedEvent.subtitle ? (
                          <p className="mt-1 text-xs text-muted-foreground dark:text-white/55">
                            {selectedEvent.subtitle}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border bg-slate-50/80 px-4 py-4 dark:border-[var(--admin-dark-border)] dark:bg-slate-950/40">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted-foreground dark:text-white/45">
                      Created by
                    </p>
                    <p className="mt-2 font-medium text-foreground dark:text-white">
                      {selectedEvent.scheduledByAdminName ??
                        'Admin team'}
                    </p>
                    <p className="mt-3 text-xs text-muted-foreground dark:text-white/55">
                      This task is only visible to its
                      creator, owner, watchers, and super
                      admins.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="mt-4 space-y-4 text-xs text-gray-700 dark:text-white/70">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${getStatusTone(selectedEvent.status)}`}
                    >
                      {formatStatusLabel(
                        selectedEvent.status,
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground dark:text-white/55">
                      {selectedEvent.driverNotificationChannel ??
                        'push'}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <EcorideTimeIcon
                        sx={{ fontSize: 16 }}
                      />
                      <span>
                        {formatEventTimeLabel(
                          selectedEvent.startAt,
                          selectedEvent.endAt,
                        )}
                      </span>
                    </div>
                    <div className="flex items-start gap-2">
                      <EcorideLocationOnIcon
                        sx={{ fontSize: 16 }}
                      />
                      <div>
                        <p>{selectedEvent.locationName}</p>
                        {selectedEvent.locationAddress ? (
                          <p className="mt-1 text-xs text-muted-foreground dark:text-white/55">
                            {selectedEvent.locationAddress}
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-lg border border-border bg-slate-50 px-3 py-2 dark:border-[var(--admin-dark-border)] dark:bg-white/5">
                      <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground dark:text-white/45">
                        Invited
                      </p>
                      <p className="mt-1 text-xl font-semibold text-foreground dark:text-white">
                        {selectedEvent.invitedCount}
                      </p>
                    </div>
                    {/* <div className="rounded-[18px] bg-slate-50 px-3 py-2 dark:bg-white/5">
                      <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground dark:text-white/45">Confirmed</p>
                      <p className="mt-2 text-xl font-semibold text-foreground dark:text-white">{selectedEvent.confirmedCount}</p>
                    </div> */}
                    <div className="rounded-lg border border-border bg-slate-50 px-3 py-2 dark:border-[var(--admin-dark-border)] dark:bg-white/5">
                      <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground dark:text-white/45">
                        Attended
                      </p>
                      <p className="mt-1 text-xl font-semibold text-foreground dark:text-white">
                        {selectedEvent.attendedCount}
                      </p>
                    </div>
                  </div>

                  {/* <div className="rounded-[22px] border border-border bg-slate-50/80 px-4 py-4 dark:border-[var(--admin-dark-border)] dark:bg-slate-950/40">
                    <p className="text-xs font-semibold text-muted-foreground dark:text-white/45">Activity</p>
                    <p className="mt-1 text-lg font-medium text-foreground dark:text-white">{selectedEvent.inspectionReason ?? 'Vehicle inspection'}</p>
                    <p className="mt-1 text-xs text-muted-foreground dark:text-white/55">
                      Scheduled by {selectedEvent.scheduledByAdminName ?? 'Admin team'}
                    </p>
                  </div> */}
                </div>
              )
            ) : (
              <div className="mt-4 rounded-lg border border-dashed border-gray-200 px-4 py-5 text-xs text-muted-foreground dark:border-[var(--admin-dark-border)] dark:text-white/55">
                {selectedPanelCopy.empty}
              </div>
            )}
          </div>

          {mutationMessage ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
              {mutationMessage}
            </div>
          ) : null}
        </aside>
      </section>

      {meetingDrawerState && typeof document !== 'undefined'
        ? createPortal(
            <SchedulingPanel
              meetingId={
                meetingDrawerState.meetingId ?? undefined
              }
              initialDate={
                meetingDrawerState.initialDate ??
                selectedDate
              }
              driverOptions={meetingDriverOptions}
              driverOptionsLoading={
                pendingDriversQuery.isLoading ||
                pendingDriversQuery.isFetching
              }
              driverOptionsError={
                pendingDriversQuery.isError
                  ? (pendingDriversQuery.error as Error)
                      .message
                  : null
              }
              onClose={() => setMeetingDrawerState(null)}
              onScheduled={() => {
                setMeetingDrawerState(null);
                void queryClient.invalidateQueries({
                  queryKey: adminQueryKeys.calendar.all,
                });
              }}
            />,
            document.body,
          )
        : null}

      {taskDrawerState && typeof document !== 'undefined'
        ? createPortal(
            <CalendarTaskDrawer
              mode={taskDrawerState.mode}
              taskId={taskDrawerState.taskId ?? undefined}
              initialDate={
                taskDrawerState.initialDate ?? selectedDate
              }
              onClose={() => setTaskDrawerState(null)}
              onSaved={() => {
                setTaskDrawerState(null);
                void queryClient.invalidateQueries({
                  queryKey: adminQueryKeys.calendar.all,
                });
              }}
            />,
            document.body,
          )
        : null}
    </div>
  );
}

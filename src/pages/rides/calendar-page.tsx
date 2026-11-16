import { SearchInputControl } from '../../components/form-controls';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
  ActionSnackbar,
  type ActionSnackbarMessage,
} from '../../components/action-snackbar';
import { BorderedPageSection } from '../../components/bordered-page-section';
import { DataState } from '../../components/data-state';
import { MetricCard } from '../../components/data-page-primitives';
import { InlineNotice } from '../../components/inline-notice';
import { CARDED_NUMBERS } from '../../components/shared-classes-2';
import { StatusPill } from '../../components/status-pill';
import { adminPollingTiers, adminQueryKeys } from '../../utils/admin-query';
import { formatDate } from '../../utils/formatters';
import {
  EcorideAddIcon,
  EcorideArrowRightIcon,
  EcorideCheckIcon,
  EcorideEditIcon,
  EcorideLocationOnIcon,
  EcorideTimeIcon,
} from '@/icons-barrel';
import './calendar-page.css';

type CalendarViewMode = 'dayGridMonth' | 'timeGridWeek' | 'timeGridDay';
type CalendarRailMode = 'upcoming' | 'date';
type CalendarStatusFilter = 'all' | 'scheduled' | 'completed' | 'cancelled';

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

const viewItems: Array<ScrollableTabNavItem<CalendarViewMode>> = [
  { value: 'dayGridMonth', label: 'Month' },
  { value: 'timeGridWeek', label: 'Week' },
  { value: 'timeGridDay', label: 'Day' },
];

const railItems: Array<ScrollableTabNavItem<CalendarRailMode>> = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'date', label: 'Date navigator' },
];

const statusItems: Array<ScrollableTabNavItem<CalendarStatusFilter>> = [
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
  return formatDate(new Date(date).toISOString(), { mode: 'date' });
}

function formatEventTimeLabel(start: Date | string, end: Date | string) {
  return `${formatDate(new Date(start).toISOString())} - ${formatDate(new Date(end).toISOString())}`;
}

function formatStatusLabel(status: string) {
  if (!status) {
    return 'Scheduled';
  }

  return status
    .split('_')
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join(' ');
}

function getEventTypeLabel(eventType: string) {
  return eventType === 'admin_task' ? 'Task' : 'Inspection';
}

function isSameDay(date: Date | string, selectedDate: Date) {
  return (
    dayjs(date).format('YYYY-MM-DD') ===
    dayjs(selectedDate).format('YYYY-MM-DD')
  );
}

function compareEventStarts(
  left: AdminCalendarEventResponse,
  right: AdminCalendarEventResponse,
) {
  return dayjs(left.startAt).valueOf() - dayjs(right.startAt).valueOf();
}

function isRangeCovered(
  hydratedRange: CalendarRangeState,
  requestedRange: CalendarRangeState,
) {
  const hydratedStart = dayjs(hydratedRange.fromDate).startOf('day');
  const hydratedEnd = dayjs(hydratedRange.toDate).endOf('day');
  const requestedStart = dayjs(requestedRange.fromDate).startOf('day');
  const requestedEnd = dayjs(requestedRange.toDate).endOf('day');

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

  const toDate = dayjs(nextRange.toDate).isAfter(dayjs(currentRange.toDate))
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

  return !eventEnd.isBefore(rangeStart) && !eventStart.isAfter(rangeEnd);
}

function matchesStatusFilter(
  event: AdminCalendarEventResponse,
  statusFilter: CalendarStatusFilter,
) {
  return statusFilter === 'all' || event.status === statusFilter;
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
      calendarColorMap[event.colorToken] ?? calendarColorMap.amber,
    borderColor: calendarColorMap[event.colorToken] ?? calendarColorMap.amber,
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
  return dayjs(seedDate).hour(9).minute(0).second(0).millisecond(0).toDate();
}

function formatCalendarContextLabel(event: AdminCalendarEventResponse) {
  if (event.eventType === 'admin_task') {
    return `Owner: ${event.locationName}`;
  }

  return event.locationName;
}

function formatSelectedPanelCopy(event: AdminCalendarEventResponse | null) {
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
  const isPhone = useMediaQuery('(max-width: 639px)', { noSsr: true });
  const [viewMode, setViewMode] = useState<CalendarViewMode>('dayGridMonth');
  const [railMode, setRailMode] = useState<CalendarRailMode>('upcoming');
  const [statusFilter, setStatusFilter] = useState<CalendarStatusFilter>('all');
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [visibleRange, setVisibleRange] =
    useState<CalendarRangeState>(getInitialRange);
  const [hydratedRange, setHydratedRange] =
    useState<CalendarRangeState>(getInitialRange);
  const [searchQuery, setSearchQuery] = useState('');
  const [calendarTitle, setCalendarTitle] = useState(
    formatDate(new Date().toISOString(), { mode: 'date' }),
  );
  const [mutationNotice, setMutationNotice] = useState<
    (ActionSnackbarMessage & { id: number }) | null
  >(null);
  const dismissMutationNotice = useCallback(() => setMutationNotice(null), []);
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

      return mergeCalendarRanges(currentRange, visibleRange);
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
        .filter((event) => eventIntersectsRange(event, visibleRange))
        .sort(compareEventStarts),
    [filteredHydratedEvents, visibleRange],
  );

  const upcomingEvents = useMemo(() => {
    const now = dayjs();

    return filteredHydratedEvents
      .filter((event) => dayjs(event.endAt || event.startAt).isAfter(now))
      .sort(compareEventStarts)
      .slice(0, 8);
  }, [filteredHydratedEvents]);

  const fullCalendarEvents = useMemo(
    () => buildCalendarEventInputs(calendarEvents),
    [calendarEvents],
  );

  const selectedEvent = useMemo(() => {
    return hydratedEvents.find((event) => event.id === selectedEventId) ?? null;
  }, [hydratedEvents, selectedEventId]);

  const selectedDateEvents = useMemo(() => {
    return [...filteredHydratedEvents]
      .filter((event) => isSameDay(event.startAt, selectedDate))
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
        variables.status === 'completed' ? 'completed' : 'cancelled';
      const label =
        variables.event.eventType === 'admin_task' ? 'Task' : 'Inspection';
      setMutationNotice({
        id: Date.now(),
        tone: 'success',
        title: 'Calendar updated',
        description: `${label} marked as ${action}.`,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.all,
      });
    },
    onError: () => {
      setMutationNotice({
        id: Date.now(),
        tone: 'error',
        title: 'Update failed',
        description: 'Unable to update the status right now.',
      });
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
          startAt: dayjs(start).format('YYYY-MM-DDTHH:mm:ss'),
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
        variables.event.eventType === 'admin_task' ? 'Task' : 'Meeting';
      setMutationNotice({
        id: Date.now(),
        tone: 'success',
        title: 'Calendar updated',
        description: `${label} moved to ${formatEventDateLabel(variables.start)} at ${formatEventTimeLabel(variables.start, variables.end)}.`,
      });
      void queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.all,
      });
      setSelectedEventId(variables.event.id);
    },
    onError: () => {
      setMutationNotice({
        id: Date.now(),
        tone: 'error',
        title: 'Reschedule failed',
        description: 'Unable to reschedule this calendar item right now.',
      });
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

  const focusEvent = (event: AdminCalendarEventResponse) => {
    setSelectedEventId(event.id);
    focusDate(dayjs(event.startAt).toDate());
  };

  const handleDatesSet = (args: DatesSetArg) => {
    setCalendarTitle(
      `${formatDate(args.view.currentStart.toISOString(), { mode: 'date' })} - ${formatDate(args.view.currentEnd.toISOString(), { mode: 'date' })}`,
    );
    setVisibleRange({
      fromDate: dayjs(args.start).format('YYYY-MM-DD'),
      toDate: dayjs(args.end).subtract(1, 'day').format('YYYY-MM-DD'),
    });
  };

  const handleEventClick = (args: EventClickArg) => {
    const rawEvent = args.event.extendedProps.calendarEvent as
      AdminCalendarEventResponse | undefined;
    if (!rawEvent) {
      return;
    }

    setSelectedEventId(rawEvent.id);
    setSelectedDate(dayjs(rawEvent.startAt).toDate());
    setRailMode('date');
  };

  const handleCalendarItemMove = (args: RescheduleEventArg) => {
    const rawEvent = args.event.extendedProps.calendarEvent as
      AdminCalendarEventResponse | undefined;
    if (!rawEvent || !rawEvent.canEdit || !args.event.start) {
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
    const nextEnd = args.event.end ?? dayjs(nextStart).add(1, 'hour').toDate();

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

  const selectedPanelCopy = formatSelectedPanelCopy(selectedEvent);

  // Handle change of the calendar view mode
  const handleViewChange = (nextView: CalendarViewMode) => {
    setViewMode(nextView);
    calendarRef.current?.getApi().changeView(nextView);
  };

  // Render the content of each calendar event
  const renderEventContent = (args: EventContentArg) => {
    const rawEvent = args.event.extendedProps.calendarEvent as
      AdminCalendarEventResponse | undefined;
    const isCompleted = rawEvent?.status === 'completed';
    const isCancelled = rawEvent?.status === 'cancelled';
    const eventTypeLabel = rawEvent
      ? getEventTypeLabel(rawEvent.eventType)
      : 'Inspection';

    return (
      <div
        className={`group min-w-0 px-2.5 py-2 transition-all ${isCancelled ? 'opacity-55' : ''} ${isCompleted ? 'saturate-75' : ''}`}
      >
        <div className="flex min-w-0 items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-80" />
            <span className="admin-text-badge truncate font-mono uppercase tracking-wide text-current/75">
              {args.event.start
                ? formatDate(args.event.start.toISOString())
                : 'Scheduled'}
            </span>
          </div>
          {rawEvent?.canEdit && !isCompleted && !isCancelled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleUpdateStatus(rawEvent, 'completed');
              }}
              className="shrink-0 px-1 text-teal-700 opacity-0 transition-opacity hover:text-teal-900 group-hover:opacity-100"
              title="Mark completed"
            >
              <EcorideCheckIcon sx={{ fontSize: 16 }} />
            </button>
          )}
        </div>
        <div
          className={`mt-1 truncate text-xs font-medium leading-4 ${isCancelled ? 'line-through' : ''} ${isCompleted ? 'text-muted-foreground' : ''}`}
        >
          {args.event.title}
        </div>
        {args.view.type !== 'dayGridMonth' && rawEvent ? (
          <div
            className={`mt-0.5 flex min-w-0 items-center justify-between gap-2 text-xs leading-4 ${isCompleted ? 'text-muted-foreground' : 'text-current/80'}`}
          >
            <span className="truncate">{rawEvent.locationName}</span>
            <span className="admin-text-badge shrink-0 uppercase tracking-wide">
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
        <PageHeader
          title="Verification Calendar"
          subtitle="Track verification meetings and internal admin tasks in one focused operations schedule."
          right={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setMeetingDrawerState({
                    initialDate: buildDefaultDrawerDate(selectedDate),
                  })
                }
                className="btn-secondary"
              >
                <EcorideAddIcon sx={{ fontSize: 16 }} />
                New inspection
              </button>
              <button
                type="button"
                onClick={() =>
                  setTaskDrawerState({
                    mode: 'create',
                    initialDate: buildDefaultDrawerDate(selectedDate),
                  })
                }
                className="btn-green"
              >
                <EcorideAddIcon sx={{ fontSize: 16 }} />
                New task
              </button>
              <Link
                to="/pending-approvals?tab=vehicles"
                className="btn-secondary"
              >
                Review vehicle queue
                <EcorideArrowRightIcon sx={{ fontSize: 16 }} />
              </Link>
            </div>
          }
        />

        {/* <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:w-[460px]">
          {summaryItems.map((item) => (
            <div
              key={item.label}
              className="rounded-lg border border-border bg-white px-3 py-2 shadow-sm dark:border-[var(--admin-dark-border)] dark:bg-[var(--admin-dark-surface)]"
            >
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground dark:text-white/45">{item.label}</p>
              <p className={`mt-1 text-xl font-medium ${item.tone}`}>{item.value}</p>
            </div>
          ))}
        </div> */}
      </section>

      <BorderedPageSection padding="y">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            <div className="flex flex-col gap-4 border-b border-border pb-4">
              <div className="flex flex-col gap-2 xl:flex-row xl:items-center xl:justify-between">
                <div className="flex min-w-0 items-center gap-2">
                  {/* <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  <EcorideCalendarIcon sx={{ fontSize: 20 }} />
                </span> */}
                  <div className="min-w-0">
                    <h2 className="admin-text-section">Calendar window</h2>
                    <p className="admin-text-caption truncate">
                      {calendarTitle}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => calendarRef.current?.getApi().prev()}
                    className="btn-secondary"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      calendarRef.current?.getApi().today();
                      setSelectedDate(new Date());
                    }}
                    className="btn-secondary"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={() => calendarRef.current?.getApi().next()}
                    className="btn-secondary"
                  >
                    Next
                  </button>
                  <button
                    type="button"
                    onClick={() => void calendarWindowQuery.refetch()}
                    className="btn-secondary"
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
                  ariaLabel="Calendar view"
                />
                <div className="flex w-full flex-col gap-2 xl:w-auto xl:flex-row xl:items-center justify-end">
                  <SearchInputControl
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder="Search title, driver, status, location..."
                    wrapperClassName="min-w-0 xl:w-[320px]"
                  />
                  <ScrollableTabNav
                    items={statusItems}
                    activeValue={statusFilter}
                    onChange={setStatusFilter}
                    ariaLabel="Status filter"
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 overflow-hidden">
              {calendarWindowQuery.isLoading ? (
                <DataState
                  kind="loading"
                  label="Loading calendar feed..."
                />
              ) : (
                <FullCalendar
                  ref={calendarRef}
                  plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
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
                  dateClick={
                    isPhone ? (args) => setSelectedDate(args.date) : undefined
                  }
                  dayCellClassNames={(args) =>
                    isPhone && dayjs(args.date).isSame(selectedDate, 'day')
                      ? ['admin-calendar-day--selected']
                      : []
                  }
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

            <div className="admin-text-caption mt-2 flex flex-wrap items-center justify-between gap-2">
              <span>
                Hydrated window: {formatEventDateLabel(hydratedRange.fromDate)}{' '}
                to {formatEventDateLabel(hydratedRange.toDate)}
              </span>
              {deferredSearchQuery ? (
                <span>Filtering loaded data for “{searchQuery.trim()}”</span>
              ) : null}
            </div>

            {calendarWindowQuery.isError ? (
              <InlineNotice
                tone="error"
                className="mt-4"
              >
                Unable to load the calendar feed. Refresh and retry.
              </InlineNotice>
            ) : null}
          </div>

          <aside className="min-w-0 divide-y divide-border border-t border-border pt-4 xl:border-l xl:border-t-0 xl:pl-4 xl:pt-0">
            <div className="py-4 first:pt-0 xl:pt-4 xl:first:pt-0">
              <div className="border-b border-border pb-3">
                <p className="admin-text-caption">Schedule helpers</p>
                <h3 className="admin-text-section mt-1">
                  Queue and date navigator
                </h3>
              </div>

              <div className="pt-3">
                <ScrollableTabNav
                  items={railItems}
                  activeValue={railMode}
                  onChange={setRailMode}
                  ariaLabel="Schedule helpers"
                />
              </div>

              {railMode === 'upcoming' ? (
                <div className="mt-4 divide-y divide-border">
                  {calendarWindowQuery.isLoading ? (
                    <DataState
                      kind="loading"
                      label="Loading upcoming items..."
                    />
                  ) : upcomingEvents.length === 0 ? (
                    <DataState
                      kind="empty"
                      title="No upcoming items in the active queue."
                    />
                  ) : (
                    upcomingEvents.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        onClick={() => focusEvent(event)}
                        className="w-full py-3 text-left transition hover:bg-muted"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex min-w-0 items-center gap-2">
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{
                                  backgroundColor:
                                    calendarColorMap[event.colorToken] ??
                                    calendarColorMap.amber,
                                }}
                              />
                              <p className="truncate text-xs font-medium text-foreground">
                                {event.title}
                              </p>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {formatEventDateLabel(event.startAt)}
                            </p>
                          </div>
                          <StatusPill
                            status={event.status || 'scheduled'}
                            className="shrink-0"
                          >
                            {formatStatusLabel(event.status)}
                          </StatusPill>
                        </div>
                        <div className="mt-3 space-y-2 text-xs text-muted-foreground">
                          <div className="flex items-center gap-2">
                            <EcorideTimeIcon sx={{ fontSize: 16 }} />
                            <span>
                              {formatEventTimeLabel(event.startAt, event.endAt)}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <EcorideLocationOnIcon sx={{ fontSize: 16 }} />
                            <span className="truncate">
                              {formatCalendarContextLabel(event)}
                            </span>
                          </div>
                        </div>
                        <div className="admin-text-badge mt-3 flex items-center justify-between gap-2 text-muted-foreground">
                          <span>{getEventTypeLabel(event.eventType)}</span>
                          <span>
                            {event.scheduledByAdminName ?? 'Admin team'}
                          </span>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              ) : (
                <div className="admin-day-picker mt-4 space-y-0">
                  <div className="text-xs">
                    <DayPicker
                      mode="single"
                      selected={selectedDate}
                      onSelect={(date) => date && focusDate(date)}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="py-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="admin-text-caption">Day agenda</p>
                  <h4 className="admin-text-section mt-1">
                    {formatEventDateLabel(selectedDate)}
                  </h4>
                </div>
                <span className={CARDED_NUMBERS}>
                  {selectedDateEvents.length} item
                  {selectedDateEvents.length === 1 ? '' : 's'}
                </span>
              </div>

              <div className="mt-3 divide-y divide-border">
                {selectedDateEvents.length === 0 ? (
                  <DataState
                    kind="empty"
                    title="No calendar items scheduled for this day."
                  />
                ) : (
                  selectedDateEvents.map((event) => (
                    <button
                      key={event.id}
                      type="button"
                      onClick={() => setSelectedEventId(event.id)}
                      className="w-full py-3 text-left hover:bg-muted"
                    >
                      <p className="text-xs font-medium text-foreground">
                        {event.title}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {formatEventTimeLabel(event.startAt, event.endAt)}
                      </p>
                      <p className="mt-2 truncate text-xs text-muted-foreground">
                        {formatCalendarContextLabel(event)}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>

            <div className="py-4 last:pb-0">
              <div className="border-b border-border pb-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="admin-text-caption">
                      {selectedPanelCopy.heading}
                    </p>
                    <h3 className="admin-text-section mt-1 mb-2">
                      {selectedEvent?.title ?? 'Choose an event'}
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
                            handleUpdateStatus(selectedEvent, 'completed')
                          }
                          disabled={updateStatusMutation.isPending}
                          className="btn-green"
                        >
                          <EcorideCheckIcon sx={{ fontSize: 16 }} />
                          Mark Completed
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateStatus(selectedEvent, 'cancelled')
                          }
                          disabled={updateStatusMutation.isPending}
                          className="btn-secondary"
                        >
                          Cancel{' '}
                          {selectedEvent.eventType === 'admin_task'
                            ? 'Task'
                            : 'Inspection'}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={openSelectedEditor}
                      className="btn-secondary"
                    >
                      <EcorideEditIcon sx={{ fontSize: 16 }} />
                      {selectedEvent.eventType === 'admin_task'
                        ? 'Edit task'
                        : 'Edit inspection'}
                    </button>
                  </div>
                ) : null}
              </div>

              {selectedEvent ? (
                selectedEvent.eventType === 'admin_task' ? (
                  <div className="mt-4 space-y-4 text-xs text-foreground">
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill status={selectedEvent.status || 'scheduled'}>
                        {formatStatusLabel(selectedEvent.status)}
                      </StatusPill>
                      <span className="text-xs text-muted-foreground">
                        Internal task
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <EcorideTimeIcon sx={{ fontSize: 16 }} />
                        <span>
                          {formatEventTimeLabel(
                            selectedEvent.startAt,
                            selectedEvent.endAt,
                          )}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <EcorideLocationOnIcon sx={{ fontSize: 16 }} />
                        <div>
                          <p>Owner: {selectedEvent.locationName}</p>
                          {selectedEvent.subtitle ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {selectedEvent.subtitle}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-border pt-4">
                      <p className="admin-text-caption">Created by</p>
                      <p className="mt-2 font-medium text-foreground">
                        {selectedEvent.scheduledByAdminName ?? 'Admin team'}
                      </p>
                      <p className="mt-3 text-xs text-muted-foreground">
                        This task is only visible to its creator, owner,
                        watchers, and super admins.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-4 text-xs text-foreground">
                    <div className="flex items-center justify-between gap-2">
                      <StatusPill status={selectedEvent.status || 'scheduled'}>
                        {formatStatusLabel(selectedEvent.status)}
                      </StatusPill>
                      <span className="text-xs text-muted-foreground">
                        {selectedEvent.driverNotificationChannel ?? 'push'}
                      </span>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <EcorideTimeIcon sx={{ fontSize: 16 }} />
                        <span>
                          {formatEventTimeLabel(
                            selectedEvent.startAt,
                            selectedEvent.endAt,
                          )}
                        </span>
                      </div>
                      <div className="flex items-start gap-2">
                        <EcorideLocationOnIcon sx={{ fontSize: 16 }} />
                        <div>
                          <p>{selectedEvent.locationName}</p>
                          {selectedEvent.locationAddress ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              {selectedEvent.locationAddress}
                            </p>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <MetricCard
                        label="Invited"
                        value={selectedEvent.invitedCount}
                      />
                      {/* <div className="rounded-[18px] bg-slate-50 px-3 py-2 dark:bg-white/5">
                      <p className="text-[11px] uppercase tracking-[0.12em] text-muted-foreground dark:text-white/45">Confirmed</p>
                      <p className="mt-2 text-xl font-medium text-foreground dark:text-white">{selectedEvent.confirmedCount}</p>
                    </div> */}
                      <MetricCard
                        label="Attended"
                        value={selectedEvent.attendedCount}
                      />
                    </div>

                    {/* <div className="rounded-[22px] border border-border bg-slate-50/80 px-4 py-4 dark:border-[var(--admin-dark-border)] dark:bg-slate-950/40">
                    <p className="text-xs font-medium text-muted-foreground dark:text-white/45">Activity</p>
                    <p className="mt-1 text-lg font-medium text-foreground dark:text-white">{selectedEvent.inspectionReason ?? 'Vehicle inspection'}</p>
                    <p className="mt-1 text-xs text-muted-foreground dark:text-white/55">
                      Scheduled by {selectedEvent.scheduledByAdminName ?? 'Admin team'}
                    </p>
                  </div> */}
                  </div>
                )
              ) : (
                <DataState
                  kind="empty"
                  title={selectedPanelCopy.empty}
                />
              )}
            </div>
          </aside>
        </div>
      </BorderedPageSection>

      {mutationNotice ? (
        <ActionSnackbar
          key={mutationNotice.id}
          tone={mutationNotice.tone}
          title={mutationNotice.title}
          description={mutationNotice.description}
          onDismiss={dismissMutationNotice}
        />
      ) : null}

      {meetingDrawerState && typeof document !== 'undefined'
        ? createPortal(
            <SchedulingPanel
              meetingId={meetingDrawerState.meetingId ?? undefined}
              initialDate={meetingDrawerState.initialDate ?? selectedDate}
              driverOptions={meetingDriverOptions}
              driverOptionsLoading={
                pendingDriversQuery.isLoading || pendingDriversQuery.isFetching
              }
              driverOptionsError={
                pendingDriversQuery.isError
                  ? (pendingDriversQuery.error as Error).message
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
              initialDate={taskDrawerState.initialDate ?? selectedDate}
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

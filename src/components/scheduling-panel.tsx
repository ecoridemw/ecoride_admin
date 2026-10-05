import { useId } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import {
  useState,
  useCallback,
  useEffect,
  useMemo,
} from 'react';
import {
  GoogleMap,
  MarkerF,
  useJsApiLoader,
} from '@react-google-maps/api';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  createVerificationMeeting,
  getVerificationMeeting,
  inviteDriversToMeeting,
  removeDriversFromMeeting,
  updateVerificationMeeting,
} from '../api';
import type {
  CreateVerificationMeetingRequest,
  PendingDriverInfo,
  VerificationMeetingResponse,
} from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import { EcorideCloseIcon } from '@/icons-barrel';
import {
  InputControl,
  TextAreaControl,
} from './form-controls';
import { DateInputField } from './date-controls';

type CityKey =
  'blantyre' | 'lilongwe' | 'zomba' | 'mzuzu' | 'mangochi';

interface CityConfig {
  key: CityKey;
  label: string;
  center: google.maps.LatLngLiteral;
  zoom: number;
}

const CITY_CONFIGS: CityConfig[] = [
  {
    key: 'blantyre',
    label: 'Blantyre',
    center: { lat: -15.786, lng: 35.005 },
    zoom: 13,
  },
  {
    key: 'lilongwe',
    label: 'Lilongwe',
    center: { lat: -13.962, lng: 33.779 },
    zoom: 13,
  },
  {
    key: 'zomba',
    label: 'Zomba',
    center: { lat: -15.386, lng: 35.338 },
    zoom: 14,
  },
  {
    key: 'mzuzu',
    label: 'Mzuzu',
    center: { lat: -11.455, lng: 34.018 },
    zoom: 14,
  },
  {
    key: 'mangochi',
    label: 'Mangochi',
    center: { lat: -14.479, lng: 35.264 },
    zoom: 14,
  },
];

const DEFAULT_CITY = CITY_CONFIGS[0];
const GOOGLE_MAPS_API_KEY =
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';

function buildGoogleMapsLink(lat: number, lng: number) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

function formatLabelValue(value: string) {
  return value
    .split('_')
    .filter(Boolean)
    .map(
      (part) =>
        `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`,
    )
    .join(' ');
}

interface SchedulingPanelProps {
  driverIds?: string[];
  driverNames?: string[];
  driverOptions?: PendingDriverInfo[];
  driverOptionsLoading?: boolean;
  driverOptionsError?: string | null;
  meetingId?: string | null;
  initialDate?: Date | null;
  onClose: () => void;
  onScheduled?: () => void;
}

function buildInitialSchedule(initialDate?: Date | null) {
  const seed = initialDate ? dayjs(initialDate) : dayjs();
  return {
    meetingDate: seed.format('YYYY-MM-DD'),
    meetingTime: '09:00',
    meetingEndTime: '10:00',
  };
}

export function SchedulingPanel({
  driverIds = [],
  driverNames,
  driverOptions,
  driverOptionsLoading = false,
  driverOptionsError = null,
  meetingId,
  initialDate,
  onClose,
  onScheduled,
}: SchedulingPanelProps) {
  const panelTitleId = useId();
  const queryClient = useQueryClient();
  const isEditMode = Boolean(meetingId);
  const meetingQuery = useQuery({
    queryKey: adminQueryKeys.calendar.meeting(
      meetingId ?? '',
    ),
    queryFn: () => getVerificationMeeting(meetingId!),
    enabled: isEditMode,
  });
  const { isLoaded: isMapLoaded, loadError } =
    useJsApiLoader({
      id: 'verification-meeting-google-map',
      googleMapsApiKey: GOOGLE_MAPS_API_KEY,
    });

  const initialSchedule = useMemo(
    () => buildInitialSchedule(initialDate),
    [initialDate],
  );
  const today = dayjs().format('YYYY-MM-DD');

  const [meetingDate, setMeetingDate] = useState(
    initialSchedule.meetingDate,
  );
  const [meetingTime, setMeetingTime] = useState(
    initialSchedule.meetingTime,
  );
  const [meetingEndTime, setMeetingEndTime] = useState(
    initialSchedule.meetingEndTime,
  );
  const [locationName, setLocationName] = useState('');
  const [locationAddress, setLocationAddress] =
    useState('');
  const [inspectionReason, setInspectionReason] = useState(
    'Vehicle inspection',
  );
  const [notes, setNotes] = useState('');
  const [
    driverNotificationChannel,
    setDriverNotificationChannel,
  ] = useState<'push' | 'email'>('push');
  const [selectedCity, setSelectedCity] = useState<CityKey>(
    DEFAULT_CITY.key,
  );
  const [lat, setLat] = useState(DEFAULT_CITY.center.lat);
  const [lng, setLng] = useState(DEFAULT_CITY.center.lng);
  const [mapZoom, setMapZoom] = useState(DEFAULT_CITY.zoom);
  const [pinSet, setPinSet] = useState(false);
  const [selectedDriverIds, setSelectedDriverIds] =
    useState<string[]>(driverIds);
  const [errorMsg, setErrorMsg] = useState('');

  const mergedDriverOptions = useMemo(() => {
    const rows = new Map<
      string,
      {
        driverId: string;
        name: string;
        approvalStatus?: string;
        alreadyInvited: boolean;
        lastMeetingInvitedTo: string | null;
        isExistingAttendee: boolean;
      }
    >();

    (meetingQuery.data?.attendees ?? []).forEach(
      (attendee) => {
        rows.set(attendee.driverId, {
          driverId: attendee.driverId,
          name: attendee.driverName,
          approvalStatus: undefined,
          alreadyInvited: true,
          lastMeetingInvitedTo: null,
          isExistingAttendee: true,
        });
      },
    );

    (driverOptions ?? []).forEach((driver) => {
      const existing = rows.get(driver.driverId);
      rows.set(driver.driverId, {
        driverId: driver.driverId,
        name: driver.name,
        approvalStatus: driver.approvalStatus,
        alreadyInvited:
          driver.alreadyInvited || Boolean(existing),
        lastMeetingInvitedTo: driver.lastMeetingInvitedTo,
        isExistingAttendee:
          existing?.isExistingAttendee ?? false,
      });
    });

    return [...rows.values()].sort((a, b) =>
      a.name.localeCompare(b.name),
    );
  }, [driverOptions, meetingQuery.data?.attendees]);

  useEffect(() => {
    if (!meetingQuery.data) {
      if (!isEditMode) {
        setMeetingDate(initialSchedule.meetingDate);
        setMeetingTime(initialSchedule.meetingTime);
        setMeetingEndTime(initialSchedule.meetingEndTime);
        setLocationName('');
        setLocationAddress('');
        setInspectionReason('Vehicle inspection');
        setNotes('');
        setDriverNotificationChannel('push');
        setSelectedCity(DEFAULT_CITY.key);
        setLat(DEFAULT_CITY.center.lat);
        setLng(DEFAULT_CITY.center.lng);
        setMapZoom(DEFAULT_CITY.zoom);
        setPinSet(false);
        setSelectedDriverIds(driverIds);
      }

      return;
    }

    const meeting = meetingQuery.data;
    setMeetingDate(meeting.meetingDate);
    setMeetingTime(meeting.meetingTime.slice(0, 5));
    setMeetingEndTime(meeting.meetingEndTime.slice(0, 5));
    setLocationName(meeting.locationName);
    setLocationAddress(meeting.locationAddress ?? '');
    setInspectionReason(
      meeting.inspectionReason ?? 'Vehicle inspection',
    );
    setNotes(meeting.notes ?? '');
    setDriverNotificationChannel(
      meeting.driverNotificationChannel ?? 'push',
    );
    setSelectedDriverIds(
      meeting.attendees.map(
        (attendee) => attendee.driverId,
      ),
    );

    if (
      meeting.locationLatitude != null &&
      meeting.locationLongitude != null
    ) {
      setLat(meeting.locationLatitude);
      setLng(meeting.locationLongitude);
      setPinSet(true);
    } else {
      setLat(DEFAULT_CITY.center.lat);
      setLng(DEFAULT_CITY.center.lng);
      setPinSet(false);
    }
  }, [
    driverIds,
    initialSchedule.meetingDate,
    initialSchedule.meetingEndTime,
    initialSchedule.meetingTime,
    isEditMode,
    meetingQuery.data,
  ]);

  const handleMapChange = useCallback(
    (newLat: number, newLng: number) => {
      setLat(newLat);
      setLng(newLng);
      setPinSet(true);
    },
    [],
  );

  const handleCitySelect = useCallback(
    (cityKey: CityKey) => {
      const city = CITY_CONFIGS.find(
        (candidate) => candidate.key === cityKey,
      );
      if (!city) return;

      setSelectedCity(city.key);
      setLat(city.center.lat);
      setLng(city.center.lng);
      setMapZoom(city.zoom);
      setPinSet(true);
    },
    [],
  );

  const mutation = useMutation<
    {
      meeting: VerificationMeetingResponse;
      removeWarning?: string;
    },
    Error,
    CreateVerificationMeetingRequest
  >({
    mutationFn: async (
      req: CreateVerificationMeetingRequest,
    ) => {
      if (meetingId && meetingQuery.data) {
        const updatedMeeting =
          await updateVerificationMeeting(meetingId, {
            meetingDate: req.meetingDate,
            meetingTime: req.meetingTime,
            meetingEndTime: req.meetingEndTime,
            locationName: req.locationName,
            locationAddress: req.locationAddress,
            inspectionReason: req.inspectionReason,
            locationLatitude: req.locationLatitude,
            locationLongitude: req.locationLongitude,
            notes: req.notes,
            driverNotificationChannel:
              req.driverNotificationChannel,
          });

        const existingDriverIds = new Set(
          meetingQuery.data.attendees.map(
            (attendee) => attendee.driverId,
          ),
        );
        const nextDriverIds = (req.driverIds ?? []).filter(
          (driverId) => !existingDriverIds.has(driverId),
        );

        if (nextDriverIds.length > 0) {
          await inviteDriversToMeeting(meetingId, {
            driverIds: nextDriverIds,
            sendNotifications: true,
          });
        }

        const removedDriverIds = meetingQuery.data.attendees
          .map((attendee) => attendee.driverId)
          .filter(
            (driverId) =>
              !(req.driverIds ?? []).includes(driverId),
          );

        let removeWarning: string | undefined;
        if (removedDriverIds.length > 0) {
          try {
            await removeDriversFromMeeting(meetingId, {
              driverIds: removedDriverIds,
              sendNotifications: false,
            });
          } catch (error) {
            const message =
              error instanceof Error ? error.message : '';
            if (
              message.includes(
                'not supported by the current backend API',
              )
            ) {
              removeWarning =
                'Meeting details were saved, but removing invitees is not supported by the current backend API.';
            } else {
              throw error;
            }
          }
        }

        return { meeting: updatedMeeting, removeWarning };
      }

      const createdMeeting =
        await createVerificationMeeting(req);
      return { meeting: createdMeeting };
    },
    onSuccess: async ({ meeting, removeWarning }) => {
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.all,
      });
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.pendingDrivers,
      });
      await queryClient.invalidateQueries({
        queryKey: adminQueryKeys.calendar.meeting(
          meeting.id,
        ),
      });

      if (removeWarning) {
        setErrorMsg(removeWarning);
        return;
      }

      onScheduled?.();
    },
    onError: (err: Error) => {
      setErrorMsg(
        err.message || 'Failed to schedule meeting.',
      );
    },
  });

  const resolvedDriverNames = useMemo(() => {
    const lookup = new Map<string, string>();

    driverIds.forEach((driverId, index) => {
      const name = driverNames?.[index];
      if (name) {
        lookup.set(driverId, name);
      }
    });

    driverOptions?.forEach((driver) => {
      lookup.set(driver.driverId, driver.name);
    });

    meetingQuery.data?.attendees.forEach((attendee) => {
      lookup.set(attendee.driverId, attendee.driverName);
    });

    return selectedDriverIds.map(
      (driverId) => lookup.get(driverId) ?? driverId,
    );
  }, [
    driverIds,
    driverNames,
    driverOptions,
    meetingQuery.data?.attendees,
    selectedDriverIds,
  ]);

  const remainingSelectedDrivers = Math.max(
    0,
    resolvedDriverNames.length - 5,
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!meetingDate) {
      setErrorMsg('Meeting date is required.');
      return;
    }

    if (!meetingTime || !meetingEndTime) {
      setErrorMsg('Start and end times are required.');
      return;
    }

    if (!isEditMode && meetingDate < today) {
      setErrorMsg(
        'New meetings must be scheduled for today or a future date.',
      );
      return;
    }

    if (!locationName.trim()) {
      setErrorMsg('Location name is required.');
      return;
    }

    if (!inspectionReason.trim()) {
      setErrorMsg('Inspection reason is required.');
      return;
    }

    if (meetingEndTime <= meetingTime) {
      setErrorMsg('End time must be after start time.');
      return;
    }

    const finalDriverIds = Array.from(
      new Set(selectedDriverIds),
    );
    if (finalDriverIds.length === 0) {
      setErrorMsg(
        'Select at least one driver for this meeting.',
      );
      return;
    }

    const req: CreateVerificationMeetingRequest = {
      meetingDate,
      meetingTime,
      meetingEndTime,
      locationName: locationName.trim(),
      locationAddress: locationAddress.trim() || undefined,
      inspectionReason: inspectionReason.trim(),
      locationLatitude: pinSet ? lat : undefined,
      locationLongitude: pinSet ? lng : undefined,
      notes: notes.trim() || undefined,
      driverNotificationChannel,
      driverIds: finalDriverIds,
    };
    mutation.mutate(req);
  };

  // Close on Escape

  const displayNames = resolvedDriverNames.slice(0, 5);

  return (
    <>
      {/* Backdrop */}

      {/* Panel */}
      <AdminSidePanel
        labelledBy={panelTitleId}
        onClose={onClose}
        closeDisabled={mutation.isPending}
        size="md"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border pl-4 pr-2 py-2 dark:border-gray-700">
          <h2
            id={panelTitleId}
            className="text-lg font-semibold text-foreground dark:text-gray-100"
          >
            {isEditMode
              ? 'Edit Verification Appointment'
              : 'Schedule Verification Appointment'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-gray-100 hover:text-foreground dark:hover:bg-gray-800 dark:text-muted-foreground"
            aria-label="Close panel"
          >
            <EcorideCloseIcon sx={{ fontSize: 24 }} />
          </button>
        </div>

        {/* Driver summary */}
        <div className="border-b border-gray-100 bg-blue-50 px-4 py-2 dark:border-gray-700 dark:bg-blue-950/30">
          <p className="text-xs font-medium text-blue-800 dark:text-blue-300">
            {selectedDriverIds.length} driver
            {selectedDriverIds.length !== 1 ? 's' : ''}{' '}
            selected
          </p>
          {displayNames.length > 0 && (
            <p className="mt-0.5 text-xs text-blue-600 dark:text-blue-400">
              {displayNames.join(', ')}
              {remainingSelectedDrivers > 0 &&
                ` and ${remainingSelectedDrivers} more`}
            </p>
          )}
        </div>

        {/* Form */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex flex-1 flex-col gap-3 px-4 py-2"
        >
          {errorMsg && (
            <div className="rounded-md bg-red-50 p-3 text-xs text-red-800 dark:bg-red-900/30 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {meetingQuery.isLoading ? (
            <div className="rounded-md bg-gray-50 p-3 text-xs text-muted-foreground dark:bg-gray-800 dark:text-gray-300">
              Loading meeting details...
            </div>
          ) : null}

          {driverOptionsLoading ? (
            <div className="rounded-md bg-gray-50 p-3 text-xs text-muted-foreground dark:bg-gray-800 dark:text-gray-300">
              Loading available drivers...
            </div>
          ) : driverOptionsError ? (
            <div className="rounded-md bg-red-50 p-3 text-xs text-red-800 dark:bg-red-900/30 dark:text-red-300">
              Unable to load available drivers right now.{' '}
              {driverOptionsError}
            </div>
          ) : driverOptions ? (
            <div>
              <div className="mb-4 flex items-center justify-between gap-3">
                {/* Drivers header */}
                <div>
                  <p className="text-base mb-1 font-semibold text-gray-700 dark:text-gray-300">
                    Drivers
                  </p>
                  <p className="text-xs text-muted-foreground dark:text-muted-foreground max-w-[220px] lg:max-w-[280px]">
                    {isEditMode
                      ? 'Update invitees for this meeting. Uncheck a current attendee to remove them on save.'
                      : 'Choose which drivers should be invited from the calendar.'}
                  </p>
                </div>
                <span className="rounded-full text-sm bg-slate-100 px-3 py-2 text-[11px] font-semibold text-slate-700 dark:bg-white/5 dark:text-white/70">
                  {selectedDriverIds.length} selected
                </span>
              </div>

              <div className="max-h-44 space-y-2 overflow-y-auto rounded-[22px] border border-border bg-slate-50/70 px-1 py-1 dark:border-gray-700 dark:bg-gray-800/60">
                {mergedDriverOptions.length === 0 ? (
                  <p className="text-xs text-muted-foreground dark:text-muted-foreground">
                    No inspection-eligible drivers are
                    currently available.
                  </p>
                ) : (
                  mergedDriverOptions.map((driver) => {
                    const checked =
                      selectedDriverIds.includes(
                        driver.driverId,
                      );
                    const pendingRemoval =
                      driver.isExistingAttendee && !checked;

                    return (
                      <label
                        key={driver.driverId}
                        className="flex cursor-pointer items-center gap-2 rounded-[18px] border border-transparent bg-white px-2 py-0.5.5 hover:bg-red-600/20 dark:bg-gray-900/60 dark:hover:bg-gray-600"
                      >
                        <InputControl
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setSelectedDriverIds(
                              (current) =>
                                current.includes(
                                  driver.driverId,
                                )
                                  ? current.filter(
                                      (driverId) =>
                                        driverId !==
                                        driver.driverId,
                                    )
                                  : [
                                      ...current,
                                      driver.driverId,
                                    ],
                            );
                          }}
                          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                        />
                        <span className="min-w-0">
                          <span className="block text-xs font-medium text-foreground dark:text-gray-100">
                            {driver.name}
                          </span>
                          <span className="block text-xs text-muted-foreground dark:text-muted-foreground">
                            {driver.approvalStatus
                              ? formatLabelValue(
                                  driver.approvalStatus,
                                )
                              : 'Invited attendee'}
                            {driver.alreadyInvited &&
                            driver.lastMeetingInvitedTo
                              ? ` · already invited to ${driver.lastMeetingInvitedTo}`
                              : ''}
                            {driver.isExistingAttendee &&
                            checked
                              ? ' · currently invited'
                              : ''}
                            {pendingRemoval
                              ? ' · will be removed on save'
                              : ''}
                          </span>
                        </span>
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-md bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-900/20 dark:text-amber-300">
              Driver options are not available in this
              context. Selected drivers will still be
              scheduled.
            </div>
          )}

          {/* Date & Time */}
          <div className="grid grid-cols-3 gap-4">
            <DateInputField
              id="sp-date"
              label="Date *"
              required
              min={isEditMode ? undefined : today}
              value={meetingDate}
              onChange={setMeetingDate}
              inputClassName="w-full"
            />
            <DateInputField
              id="sp-time"
              type="time"
              label="Start *"
              required
              value={meetingTime}
              onChange={setMeetingTime}
              inputClassName="w-full"
            />
            <DateInputField
              id="sp-end-time"
              type="time"
              label="End *"
              required
              value={meetingEndTime}
              onChange={setMeetingEndTime}
              inputClassName="w-full"
            />
          </div>

          <div>
            <label
              className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
              htmlFor="sp-reason"
            >
              Inspection Reason{' '}
              <span className="text-red-500">*</span>
            </label>
            <InputControl
              id="sp-reason"
              type="text"
              required
              maxLength={160}
              placeholder="e.g. Vehicle inspection"
              value={inspectionReason}
              onChange={(e) =>
                setInspectionReason(e.target.value)
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>

          {/* Location name */}
          <div>
            <label
              className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
              htmlFor="sp-location"
            >
              Location Name{' '}
              <span className="text-red-500">*</span>
            </label>
            <InputControl
              id="sp-location"
              type="text"
              required
              placeholder="e.g. Ecoride HQ — Boardroom 2"
              value={locationName}
              onChange={(e) =>
                setLocationName(e.target.value)
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>

          {/* Address */}
          <div>
            <label
              className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
              htmlFor="sp-address"
            >
              Address (optional)
            </label>
            <InputControl
              id="sp-address"
              type="text"
              placeholder="Street address or landmark"
              value={locationAddress}
              onChange={(e) =>
                setLocationAddress(e.target.value)
              }
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>

          <div>
            <p className="mb-1 text-xs font-medium text-gray-700 dark:text-gray-300">
              Driver Notification Channel{' '}
              <span className="text-red-500">*</span>
            </p>
            <div className="inline-flex overflow-hidden rounded-md border border-gray-300 dark:border-gray-600">
              {(['push', 'email'] as const).map(
                (channel) => {
                  const selected =
                    driverNotificationChannel === channel;
                  return (
                    <button
                      key={channel}
                      type="button"
                      onClick={() =>
                        setDriverNotificationChannel(
                          channel,
                        )
                      }
                      className={`px-3 py-2 text-xs font-medium transition-colors ${
                        selected
                          ? 'bg-blue-600 text-white'
                          : 'bg-white text-muted-foreground hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                      }`}
                    >
                      {channel === 'push'
                        ? 'Push to phone'
                        : 'Email only'}
                    </button>
                  );
                },
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Choose exactly one driver-facing delivery
              channel. Push is intended for the in-app home
              banner flow.
            </p>
          </div>

          {/* Map */}
          <div>
            <p className="mb-1 text-xs font-medium text-gray-700 dark:text-gray-300">
              Google Maps Location{' '}
              <span className="font-normal text-muted-foreground">
                (click map or drag marker)
              </span>
            </p>
            <div className="mb-2 flex items-center gap-2 flex-wrap">
              <span className="text-xs font-medium text-muted-foreground">
                Quick jump:
              </span>
              {CITY_CONFIGS.map((city) => (
                <button
                  key={city.key}
                  type="button"
                  onClick={() => handleCitySelect(city.key)}
                  className={`px-2 py-0.5 rounded-full text-xs font-medium transition-colors ${
                    selectedCity === city.key
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'bg-gray-100 text-muted-foreground hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:hover:bg-gray-700'
                  }`}
                >
                  {city.label}
                </button>
              ))}
            </div>
            <div className="h-[240px] overflow-hidden rounded-lg border border-border dark:border-gray-700">
              {!GOOGLE_MAPS_API_KEY ? (
                <div className="flex h-full items-center justify-center bg-gray-50 px-4 text-center text-xs text-muted-foreground dark:bg-gray-800 dark:text-muted-foreground">
                  Add{' '}
                  <span className="mx-1 font-semibold">
                    VITE_GOOGLE_MAPS_API_KEY
                  </span>{' '}
                  to enable Google Maps in the scheduler.
                </div>
              ) : loadError ? (
                <div className="flex h-full items-center justify-center bg-red-50 px-4 text-center text-xs text-red-600 dark:bg-red-950/30 dark:text-red-300">
                  Failed to load Google Maps. Check the API
                  key and allowed referrers.
                </div>
              ) : !isMapLoaded ? (
                <div className="flex h-full items-center justify-center bg-gray-50 px-4 text-center text-xs text-muted-foreground dark:bg-gray-800 dark:text-muted-foreground">
                  Loading Google Maps…
                </div>
              ) : (
                <GoogleMap
                  mapContainerStyle={{
                    height: '100%',
                    width: '100%',
                  }}
                  center={{ lat, lng }}
                  zoom={mapZoom}
                  onClick={(event) => {
                    const nextLat = event.latLng?.lat();
                    const nextLng = event.latLng?.lng();
                    if (nextLat == null || nextLng == null)
                      return;
                    handleMapChange(nextLat, nextLng);
                  }}
                  options={{
                    streetViewControl: false,
                    mapTypeControl: false,
                    fullscreenControl: false,
                    gestureHandling: 'greedy',
                  }}
                >
                  {pinSet && (
                    <MarkerF
                      position={{ lat, lng }}
                      draggable
                      onDragEnd={(event) => {
                        const nextLat = event.latLng?.lat();
                        const nextLng = event.latLng?.lng();
                        if (
                          nextLat == null ||
                          nextLng == null
                        )
                          return;
                        handleMapChange(nextLat, nextLng);
                      }}
                    />
                  )}
                </GoogleMap>
              )}
            </div>
            <div className="mt-1 flex items-center justify-between gap-3">
              {pinSet ? (
                <p className="text-xs text-muted-foreground">
                  Pin: {lat.toFixed(5)}, {lng.toFixed(5)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Pick a point on the map or use a city
                  preset to attach a Google Maps link.
                </p>
              )}
              {pinSet && (
                <a
                  href={buildGoogleMapsLink(lat, lng)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-xs font-medium text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                >
                  Open in Google Maps
                </a>
              )}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label
              className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
              htmlFor="sp-notes"
            >
              Notes (optional)
            </label>
            <TextAreaControl
              id="sp-notes"
              rows={3}
              placeholder="Any additional info sent to the drivers…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full resize-none rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>

          <p className="text-xs text-muted-foreground dark:text-muted-foreground">
            {isEditMode
              ? 'Saving updates will sync invitees. New invitees are added and unchecked current invitees are removed when supported by backend.'
              : 'After scheduling, drivers will receive either a push notification or an email based on the selected channel.'}
          </p>

          {/* Actions */}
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
              disabled={
                mutation.isPending ||
                meetingQuery.isLoading ||
                driverOptionsLoading
              }
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending
                ? isEditMode
                  ? 'Saving…'
                  : 'Scheduling…'
                : isEditMode
                  ? 'Save Schedule'
                  : 'Schedule & Notify'}
            </button>
          </div>
        </form>
      </AdminSidePanel>
    </>
  );
}

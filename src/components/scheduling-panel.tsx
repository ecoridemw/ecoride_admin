import { useId } from 'react';
import { AdminSidePanel } from './admin-side-panel';
import {
  CARDED_NUMBERS,
  LINK_STYLE_1,
  PANEL_BOTTOM_STYLE,
} from './shared-classes-2';
import { useState, useCallback, useEffect, useMemo } from 'react';
import { GoogleMap, MarkerF, useJsApiLoader } from '@react-google-maps/api';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import dayjs from 'dayjs';
import {
  createVerificationMeeting,
  getVerificationMeeting,
  inviteDriversToMeeting,
  removeDriversFromMeeting,
  updateVerificationMeeting,
  getUserFacingError,
} from '../api';
import type {
  CreateVerificationMeetingRequest,
  PendingDriverInfo,
  VerificationMeetingResponse,
} from '../api';
import { adminQueryKeys } from '../utils/admin-query';
import { EcorideCloseIcon } from '@/icons-barrel';
import {
  CheckboxField,
  FORM_LABEL_CLASS,
  TextAreaField,
  TextInputField,
} from './form-controls';
import { PageHeader } from './data-page-primitives';
import { DataState } from './data-state';
import { InlineNotice } from './inline-notice';
import {
  ScrollableTabNav,
  type ScrollableTabNavItem,
} from './scrollable-tab-nav';
import { DateInputField } from './date-controls';

type CityKey = 'blantyre' | 'lilongwe' | 'zomba' | 'mzuzu' | 'mangochi';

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

const notificationChannelItems: Array<ScrollableTabNavItem<'push' | 'email'>> =
  [
    { value: 'push', label: 'Push to phone' },
    { value: 'email', label: 'Email only' },
  ];
const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY ?? '';

function buildGoogleMapsLink(lat: number, lng: number) {
  return `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
}

function formatLabelValue(value: string) {
  return value
    .split('_')
    .filter(Boolean)
    .map(
      (part) => `${part.charAt(0).toUpperCase()}${part.slice(1).toLowerCase()}`,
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
    queryKey: adminQueryKeys.calendar.meeting(meetingId ?? ''),
    queryFn: () => getVerificationMeeting(meetingId!),
    enabled: isEditMode,
  });
  const { isLoaded: isMapLoaded, loadError } = useJsApiLoader({
    id: 'verification-meeting-google-map',
    googleMapsApiKey: GOOGLE_MAPS_API_KEY,
  });

  const initialSchedule = useMemo(
    () => buildInitialSchedule(initialDate),
    [initialDate],
  );
  const today = dayjs().format('YYYY-MM-DD');

  const [meetingDate, setMeetingDate] = useState(initialSchedule.meetingDate);
  const [meetingTime, setMeetingTime] = useState(initialSchedule.meetingTime);
  const [meetingEndTime, setMeetingEndTime] = useState(
    initialSchedule.meetingEndTime,
  );
  const [locationName, setLocationName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [inspectionReason, setInspectionReason] =
    useState('Vehicle inspection');
  const [notes, setNotes] = useState('');
  const [driverNotificationChannel, setDriverNotificationChannel] = useState<
    'push' | 'email'
  >('push');
  const [selectedCity, setSelectedCity] = useState<CityKey>(DEFAULT_CITY.key);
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

    (meetingQuery.data?.attendees ?? []).forEach((attendee) => {
      rows.set(attendee.driverId, {
        driverId: attendee.driverId,
        name: attendee.driverName,
        approvalStatus: undefined,
        alreadyInvited: true,
        lastMeetingInvitedTo: null,
        isExistingAttendee: true,
      });
    });

    (driverOptions ?? []).forEach((driver) => {
      const existing = rows.get(driver.driverId);
      rows.set(driver.driverId, {
        driverId: driver.driverId,
        name: driver.name,
        approvalStatus: driver.approvalStatus,
        alreadyInvited: driver.alreadyInvited || Boolean(existing),
        lastMeetingInvitedTo: driver.lastMeetingInvitedTo,
        isExistingAttendee: existing?.isExistingAttendee ?? false,
      });
    });

    return [...rows.values()].sort((a, b) => a.name.localeCompare(b.name));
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
    setInspectionReason(meeting.inspectionReason ?? 'Vehicle inspection');
    setNotes(meeting.notes ?? '');
    setDriverNotificationChannel(meeting.driverNotificationChannel ?? 'push');
    setSelectedDriverIds(
      meeting.attendees.map((attendee) => attendee.driverId),
    );

    if (meeting.locationLatitude != null && meeting.locationLongitude != null) {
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

  const handleMapChange = useCallback((newLat: number, newLng: number) => {
    setLat(newLat);
    setLng(newLng);
    setPinSet(true);
  }, []);

  const handleCitySelect = useCallback((cityKey: CityKey) => {
    const city = CITY_CONFIGS.find((candidate) => candidate.key === cityKey);
    if (!city) return;

    setSelectedCity(city.key);
    setLat(city.center.lat);
    setLng(city.center.lng);
    setMapZoom(city.zoom);
    setPinSet(true);
  }, []);

  const mutation = useMutation<
    {
      meeting: VerificationMeetingResponse;
      removeWarning?: string;
    },
    Error,
    CreateVerificationMeetingRequest
  >({
    mutationFn: async (req: CreateVerificationMeetingRequest) => {
      if (meetingId && meetingQuery.data) {
        const updatedMeeting = await updateVerificationMeeting(meetingId, {
          meetingDate: req.meetingDate,
          meetingTime: req.meetingTime,
          meetingEndTime: req.meetingEndTime,
          locationName: req.locationName,
          locationAddress: req.locationAddress,
          inspectionReason: req.inspectionReason,
          locationLatitude: req.locationLatitude,
          locationLongitude: req.locationLongitude,
          notes: req.notes,
          driverNotificationChannel: req.driverNotificationChannel,
        });

        const existingDriverIds = new Set(
          meetingQuery.data.attendees.map((attendee) => attendee.driverId),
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
          .filter((driverId) => !(req.driverIds ?? []).includes(driverId));

        let removeWarning: string | undefined;
        if (removedDriverIds.length > 0) {
          try {
            await removeDriversFromMeeting(meetingId, {
              driverIds: removedDriverIds,
              sendNotifications: false,
            });
          } catch (error) {
            const message = error instanceof Error ? error.message : '';
            if (message.includes('not supported by the current backend API')) {
              removeWarning =
                'Meeting details were saved, but removing invitees is not supported by the current backend API.';
            } else {
              throw error;
            }
          }
        }

        return { meeting: updatedMeeting, removeWarning };
      }

      const createdMeeting = await createVerificationMeeting(req);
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
        queryKey: adminQueryKeys.calendar.meeting(meeting.id),
      });

      if (removeWarning) {
        setErrorMsg(removeWarning);
        return;
      }

      onScheduled?.();
    },
    onError: (err) => {
      setErrorMsg(getUserFacingError(err, 'Failed to schedule meeting.'));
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

  const remainingSelectedDrivers = Math.max(0, resolvedDriverNames.length - 5);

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
      setErrorMsg('New meetings must be scheduled for today or a future date.');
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

    const finalDriverIds = Array.from(new Set(selectedDriverIds));
    if (finalDriverIds.length === 0) {
      setErrorMsg('Select at least one driver for this meeting.');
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
        <div className="border-b border-border px-4 pt-4 pb-2 max-sm:px-gutter">
          <div className="relative max-sm:[&_h1]:pr-12">
            <PageHeader
              title={
                <span id={panelTitleId}>
                  {isEditMode
                    ? 'Edit Verification Appointment'
                    : 'Schedule Verification Appointment'}
                </span>
              }
              right={
                <button
                  type="button"
                  onClick={onClose}
                  className="btn-secondary-round transition max-sm:absolute max-sm:right-0 max-sm:top-0 max-sm:w-11"
                  aria-label="Close panel"
                >
                  <EcorideCloseIcon sx={{ fontSize: 16 }} />
                </button>
              }
            />
          </div>
        </div>

        {/* Driver summary */}
        <div className="border-b border-border px-4 py-2 max-sm:px-gutter">
          <p className="text-xs font-medium text-foreground">
            {selectedDriverIds.length} driver
            {selectedDriverIds.length !== 1 ? 's' : ''} selected
          </p>
          {displayNames.length > 0 && (
            <p className="mt-0.5 text-xs text-muted-foreground">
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
          className="flex flex-1 flex-col gap-2 px-4 pt-2 max-sm:px-gutter"
        >
          {errorMsg && <InlineNotice tone="error">{errorMsg}</InlineNotice>}

          {meetingQuery.isLoading ? (
            <DataState
              kind="loading"
              label="Loading meeting details..."
            />
          ) : null}

          {driverOptionsLoading ? (
            <DataState
              kind="loading"
              label="Loading available drivers..."
            />
          ) : driverOptionsError ? (
            <InlineNotice tone="error">
              Unable to load available drivers right now. {driverOptionsError}
            </InlineNotice>
          ) : driverOptions ? (
            <div>
              <div className="mb-4 flex items-center justify-between gap-2">
                {/* Drivers header */}
                <div>
                  <p className="admin-text-section mb-1">Drivers</p>
                  <p className="text-xs text-muted-foreground max-w-[220px] lg:max-w-[280px]">
                    {isEditMode
                      ? 'Update invitees for this meeting. Uncheck a current attendee to remove them on save.'
                      : 'Choose which drivers should be invited from the calendar.'}
                  </p>
                </div>
                <span className={CARDED_NUMBERS}>
                  {selectedDriverIds.length} selected
                </span>
              </div>

              <div className="max-h-44 divide-y divide-border overflow-y-auto border-y border-border">
                {mergedDriverOptions.length === 0 ? (
                  <p className="py-2 text-xs text-muted-foreground">
                    No inspection-eligible drivers are currently available.
                  </p>
                ) : (
                  mergedDriverOptions.map((driver) => {
                    const checked = selectedDriverIds.includes(driver.driverId);
                    const pendingRemoval =
                      driver.isExistingAttendee && !checked;

                    return (
                      <CheckboxField
                        key={driver.driverId}
                        className="py-2"
                        checked={checked}
                        onChange={() => {
                          setSelectedDriverIds((current) =>
                            current.includes(driver.driverId)
                              ? current.filter(
                                  (driverId) => driverId !== driver.driverId,
                                )
                              : [...current, driver.driverId],
                          );
                        }}
                        label={
                          <>
                            <span className="block font-medium">
                              {driver.name}
                            </span>
                            <span className="block text-muted-foreground">
                              {driver.approvalStatus
                                ? formatLabelValue(driver.approvalStatus)
                                : 'Invited attendee'}
                              {driver.alreadyInvited &&
                              driver.lastMeetingInvitedTo
                                ? ` · already invited to ${driver.lastMeetingInvitedTo}`
                                : ''}
                              {driver.isExistingAttendee && checked
                                ? ' · currently invited'
                                : ''}
                              {pendingRemoval
                                ? ' · will be removed on save'
                                : ''}
                            </span>
                          </>
                        }
                      />
                    );
                  })
                )}
              </div>
            </div>
          ) : (
            <InlineNotice tone="warning">
              Driver options are not available in this context. Selected drivers
              will still be scheduled.
            </InlineNotice>
          )}

          {/* Date & Time */}
          <div className="grid grid-cols-3 gap-4 max-sm:grid-cols-2 max-sm:gap-3 max-sm:[&>:first-child]:col-span-2">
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

          <TextInputField
            id="sp-reason"
            label="Inspection Reason *"
            required
            maxLength={160}
            placeholder="e.g. Vehicle inspection"
            value={inspectionReason}
            onChange={setInspectionReason}
          />

          {/* Location name */}
          <TextInputField
            id="sp-location"
            label="Location Name *"
            required
            placeholder="e.g. Ecoride HQ — Boardroom 2"
            value={locationName}
            onChange={setLocationName}
          />

          {/* Address */}
          <TextInputField
            id="sp-address"
            label="Address (optional)"
            placeholder="Street address or landmark"
            value={locationAddress}
            onChange={setLocationAddress}
          />

          <div>
            <p className={`mb-1 ${FORM_LABEL_CLASS}`}>
              Driver Notification Channel *
            </p>
            <ScrollableTabNav
              items={notificationChannelItems}
              activeValue={driverNotificationChannel}
              onChange={setDriverNotificationChannel}
              ariaLabel="Driver notification channel"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Choose exactly one driver-facing delivery channel. Push is
              intended for the in-app home banner flow.
            </p>
          </div>

          {/* Map */}
          <div>
            <p className={`mb-1 ${FORM_LABEL_CLASS}`}>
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
                  className={
                    selectedCity === city.key ? 'btn-green' : 'btn-secondary'
                  }
                >
                  {city.label}
                </button>
              ))}
            </div>
            <div className="h-[240px] overflow-hidden border-y border-border">
              {!GOOGLE_MAPS_API_KEY ? (
                <div className="flex h-full items-center justify-center">
                  <DataState
                    kind="empty"
                    title={
                      <>
                        Add{' '}
                        <span className="mx-1 font-medium">
                          VITE_GOOGLE_MAPS_API_KEY
                        </span>{' '}
                        to enable Google Maps in the scheduler.
                      </>
                    }
                  />
                </div>
              ) : loadError ? (
                <div className="flex h-full items-center justify-center">
                  <DataState
                    kind="error"
                    message="Failed to load Google Maps. Check the API key and allowed referrers."
                  />
                </div>
              ) : !isMapLoaded ? (
                <div className="flex h-full items-center justify-center">
                  <DataState
                    kind="loading"
                    label="Loading Google Maps…"
                  />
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
                    if (nextLat == null || nextLng == null) return;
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
                        if (nextLat == null || nextLng == null) return;
                        handleMapChange(nextLat, nextLng);
                      }}
                    />
                  )}
                </GoogleMap>
              )}
            </div>
            <div className="mt-1 flex items-center justify-between gap-2">
              {pinSet ? (
                <p className="text-xs text-muted-foreground">
                  Pin: {lat.toFixed(5)}, {lng.toFixed(5)}
                </p>
              ) : (
                <p className="text-xs text-muted-foreground">
                  Pick a point on the map or use a city preset to attach a
                  Google Maps link.
                </p>
              )}
              {pinSet && (
                <a
                  href={buildGoogleMapsLink(lat, lng)}
                  target="_blank"
                  rel="noreferrer"
                  className={`${LINK_STYLE_1} max-sm:inline-flex max-sm:min-h-11 max-sm:items-center`}
                >
                  Open in Google Maps
                </a>
              )}
            </div>
          </div>

          {/* Notes */}
          <TextAreaField
            id="sp-notes"
            label="Notes (optional)"
            rows={3}
            placeholder="Any additional info sent to the drivers…"
            value={notes}
            onChange={setNotes}
            inputClassName="resize-none"
          />

          <p className="text-xs text-muted-foreground">
            {isEditMode
              ? 'Saving updates will sync invitees. New invitees are added and unchecked current invitees are removed when supported by backend.'
              : 'After scheduling, drivers will receive either a push notification or an email based on the selected channel.'}
          </p>

          {/* Actions */}
          <div className={`${PANEL_BOTTOM_STYLE} mt-auto`}>
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary flex-1"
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
              className="btn-green flex-1"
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

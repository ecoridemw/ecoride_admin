import { useState, useCallback, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createVerificationMeeting } from '../api';
import type { CreateVerificationMeetingRequest } from '../api';
import { getLeafletTileConfig } from '../utils/map-tiles';
import { useDarkMode } from '../hooks/use-dark-mode';

// Default center: Lilongwe, Malawi
const DEFAULT_LAT = -13.9626;
const DEFAULT_LNG = 33.7741;
const DEFAULT_ZOOM = 13;

const pinIcon = L.divIcon({
  className: '',
  html: `<div style="width:28px;height:28px;border-radius:50% 50% 50% 0;background:#3b82f6;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.4);transform:rotate(-45deg)"></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 28],
});

interface MapPickerProps {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}

function MapPicker({ lat, lng, onChange }: MapPickerProps) {
  useMapEvents({
    click(e) {
      onChange(e.latlng.lat, e.latlng.lng);
    },
  });
  return <Marker position={[lat, lng]} icon={pinIcon} />;
}

interface SchedulingPanelProps {
  driverIds: string[];
  driverNames?: string[];
  onClose: () => void;
  onScheduled?: () => void;
}

export function SchedulingPanel({ driverIds, driverNames, onClose, onScheduled }: SchedulingPanelProps) {
  const isDark = useDarkMode();
  const tileConfig = getLeafletTileConfig(isDark);
  const queryClient = useQueryClient();

  const today = new Date().toISOString().slice(0, 10);
  const defaultTime = '09:00';

  const [meetingDate, setMeetingDate] = useState(today);
  const [meetingTime, setMeetingTime] = useState(defaultTime);
  const [locationName, setLocationName] = useState('');
  const [locationAddress, setLocationAddress] = useState('');
  const [notes, setNotes] = useState('');
  const [lat, setLat] = useState(DEFAULT_LAT);
  const [lng, setLng] = useState(DEFAULT_LNG);
  const [pinSet, setPinSet] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleMapChange = useCallback((newLat: number, newLng: number) => {
    setLat(newLat);
    setLng(newLng);
    setPinSet(true);
  }, []);

  const mutation = useMutation({
    mutationFn: (req: CreateVerificationMeetingRequest) => createVerificationMeeting(req),
    onSuccess: () => {
      setSuccessMsg(`Verification meeting scheduled for ${driverIds.length} driver${driverIds.length !== 1 ? 's' : ''}. Email and SMS notifications are being sent.`);
      queryClient.invalidateQueries({ queryKey: ['verificationMeetings'] });
      queryClient.invalidateQueries({ queryKey: ['pendingDrivers'] });
      onScheduled?.();
    },
    onError: (err: Error) => {
      setErrorMsg(err.message || 'Failed to schedule meeting.');
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!locationName.trim()) {
      setErrorMsg('Location name is required.');
      return;
    }
    const req: CreateVerificationMeetingRequest = {
      meetingDate,
      meetingTime,
      locationName: locationName.trim(),
      locationAddress: locationAddress.trim() || undefined,
      locationLatitude: pinSet ? lat : undefined,
      locationLongitude: pinSet ? lng : undefined,
      notes: notes.trim() || undefined,
      driverIds,
    };
    mutation.mutate(req);
  };

  // Close on Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const displayNames = driverNames?.slice(0, 5) ?? [];
  const remaining = driverIds.length - displayNames.length;

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/40"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Schedule Verification Appointment"
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-lg flex-col bg-white shadow-2xl dark:bg-gray-900 overflow-y-auto"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4 dark:border-gray-700">
          <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
            Schedule Verification Appointment
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-gray-500 hover:bg-gray-100 hover:text-gray-900 dark:hover:bg-gray-800 dark:text-gray-400"
            aria-label="Close panel"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Driver summary */}
        <div className="border-b border-gray-100 bg-blue-50 px-6 py-3 dark:border-gray-700 dark:bg-blue-950/30">
          <p className="text-xs font-medium text-blue-800 dark:text-blue-300">
            {driverIds.length} driver{driverIds.length !== 1 ? 's' : ''} selected
          </p>
          {displayNames.length > 0 && (
            <p className="mt-0.5 text-xs text-blue-600 dark:text-blue-400">
              {displayNames.join(', ')}
              {remaining > 0 && ` and ${remaining} more`}
            </p>
          )}
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col gap-5 px-6 py-5">
          {successMsg && (
            <div className="rounded-md bg-green-50 p-3 text-xs text-green-800 dark:bg-green-900/30 dark:text-green-300">
              {successMsg}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-md bg-red-50 p-3 text-xs text-red-800 dark:bg-red-900/30 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Date & Time */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="sp-date">
                Date <span className="text-red-500">*</span>
              </label>
              <input
                id="sp-date"
                type="date"
                required
                min={today}
                value={meetingDate}
                onChange={e => setMeetingDate(e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="sp-time">
                Time <span className="text-red-500">*</span>
              </label>
              <input
                id="sp-time"
                type="time"
                required
                value={meetingTime}
                onChange={e => setMeetingTime(e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
              />
            </div>
          </div>

          {/* Location name */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="sp-location">
              Location Name <span className="text-red-500">*</span>
            </label>
            <input
              id="sp-location"
              type="text"
              required
              placeholder="e.g. Ecoride HQ — Boardroom 2"
              value={locationName}
              onChange={e => setLocationName(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>

          {/* Address */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="sp-address">
              Address (optional)
            </label>
            <input
              id="sp-address"
              type="text"
              placeholder="Street address or landmark"
              value={locationAddress}
              onChange={e => setLocationAddress(e.target.value)}
              className="w-full rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>

          {/* Map */}
          <div>
            <p className="mb-1 text-xs font-medium text-gray-700 dark:text-gray-300">
              Pin Location on Map{' '}
              <span className="font-normal text-gray-400">(click to place pin)</span>
            </p>
            <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-700" style={{ height: 240 }}>
              <MapContainer
                center={[lat, lng]}
                zoom={DEFAULT_ZOOM}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom
              >
                <TileLayer url={tileConfig.url} attribution={tileConfig.attribution} />
                <MapPicker lat={lat} lng={lng} onChange={handleMapChange} />
              </MapContainer>
            </div>
            {pinSet && (
              <p className="mt-1 text-xs text-gray-400">
                Pin: {lat.toFixed(5)}, {lng.toFixed(5)}
              </p>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300" htmlFor="sp-notes">
              Notes (optional)
            </label>
            <textarea
              id="sp-notes"
              rows={3}
              placeholder="Any additional info sent to the drivers…"
              value={notes}
              onChange={e => setNotes(e.target.value)}
              className="w-full resize-none rounded-md border border-gray-300 px-3 py-2 text-xs dark:border-gray-600 dark:bg-gray-800 dark:text-gray-100"
            />
          </div>

          <p className="text-xs text-gray-400 dark:text-gray-500">
            After scheduling, drivers will receive an email and SMS with the appointment details.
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
              disabled={mutation.isPending || !!successMsg}
              className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-xs font-medium text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {mutation.isPending ? 'Scheduling…' : 'Schedule & Notify'}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}

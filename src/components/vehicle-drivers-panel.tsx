import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import type { VehicleRegisterDriver, VehicleRegisterItem } from '../types';
import { AdminSidePanel } from './admin-side-panel';
import { ActiveContactDetails } from './active-contact-details';
import { LINK_STYLE_1, TITLE_STYLE_1 } from './shared-classes-2';
import { DataState } from './data-state';

export function VehicleDriverRow({
  driver,
}: {
  driver: VehicleRegisterDriver;
}) {
  const { name, profilePhotoUrl, driverId, email, phoneNumber, role } = driver;
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0))
    .join('')
    .toUpperCase();
  return (
    <li className="relative flex items-center gap-3 py-3">
      {profilePhotoUrl && failedPhoto !== profilePhotoUrl ? (
        <img
          src={profilePhotoUrl}
          alt=""
          className="h-11 w-11 shrink-0 rounded-full object-cover"
          onError={() => setFailedPhoto(profilePhotoUrl)}
        />
      ) : (
        <span
          aria-hidden="true"
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground"
        >
          {initials}
        </span>
      )}
      <div className="min-w-0">
        <h3 className="text-sm font-medium text-foreground [overflow-wrap:anywhere]">
          <Link
            to={`/drivers/${encodeURIComponent(driverId)}`}
            className={`text-left after:absolute after:inset-0 ${LINK_STYLE_1}`}
          >
            {name}
          </Link>
          <span className="ml-2 text-xs text-muted-foreground">
            {role === 'primary' ? 'Primary' : 'Guest'}
          </span>
        </h3>
        <ActiveContactDetails
          showEmail={Boolean(email?.trim())}
          showPhone={Boolean(phoneNumber?.trim())}
          email={email}
          phone={phoneNumber}
        />
      </div>
    </li>
  );
}

export function VehicleDriversPanel({
  vehicle,
  onClose,
}: {
  vehicle: VehicleRegisterItem;
  onClose: () => void;
}) {
  const title = useId();
  const { drivers, licensePlate, make, model } = vehicle;
  return (
    <AdminSidePanel
      labelledBy={title}
      onClose={onClose}
      size="sm"
    >
      <div className="flex min-h-full flex-col bg-card text-card-foreground">
        <header className="flex min-w-0 items-start justify-between gap-4 border-b border-border px-4 py-4 sm:px-6 sm:py-5">
          <div className="min-w-0">
            <h2
              id={title}
              className={TITLE_STYLE_1}
            >
              Vehicle drivers
            </h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {licensePlate} · {make} {model} · {drivers.length} driver
              {drivers.length === 1 ? '' : 's'}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close vehicle drivers"
            onClick={onClose}
            className="admin-icon-button max-sm:h-11 max-sm:w-11"
          >
            <CloseOutlinedIcon sx={{ fontSize: 16 }} />
          </button>
        </header>
        {drivers.length ? (
          <ul className="divide-y divide-border overflow-y-auto px-4 sm:px-6">
            {drivers.map((driver) => (
              <VehicleDriverRow
                key={driver.driverId}
                driver={driver}
              />
            ))}
          </ul>
        ) : (
          <DataState
            kind="empty"
            title="No authorised drivers"
          />
        )}
      </div>
    </AdminSidePanel>
  );
}

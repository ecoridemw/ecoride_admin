import { useId, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import CloseOutlinedIcon from '@mui/icons-material/CloseOutlined';
import { getUserFacingError, updateDriver } from '../../../api';
import { DateInputField, InlineNotice } from '../../../components';
import { AdminSidePanel } from '../../../components/admin-side-panel';
import {
  FORM_LABEL_CLASS,
  InputControl,
} from '../../../components/form-controls';
import { PhoneInputControl } from '../../../components/phone-input-control';
import { PANEL_BOTTOM_STYLE } from '../../../components/shared-classes-2';
import type { Driver, UpdateDriverRequest } from '../../../types';

export function EditDriverPanel({
  driver,
  onClose,
  onSaved,
}: {
  driver: Driver;
  onClose: () => void;
  onSaved: () => void;
}) {
  const formId = useId();
  const titleId = `${formId}-title`;
  const queryClient = useQueryClient();
  const [form, setForm] = useState<UpdateDriverRequest>(() => ({
    email: driver.email,
    phone: driver.phone || '',
    firstName: driver.firstName,
    lastName: driver.lastName,
    licenseNumber: driver.licenseNumber,
    licenseExpiry: driver.licenseExpiry
      ? new Date(driver.licenseExpiry).toISOString().split('T')[0]
      : '',
    isCorporateDriver: Boolean(driver.isCorporateDriver),
  }));
  const change = (patch: UpdateDriverRequest) =>
    setForm((current) => ({ ...current, ...patch }));
  const save = useMutation({
    mutationFn: () => updateDriver(driver.id, form),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['driver', driver.id] });
      onSaved();
    },
  });
  const field = (
    key: 'firstName' | 'lastName' | 'email' | 'licenseNumber',
    label: string,
    type = 'text',
  ) => (
    <div>
      <label
        htmlFor={`${formId}-${key}`}
        className={`${FORM_LABEL_CLASS} mb-1`}
      >
        {label}
      </label>
      <InputControl
        id={`${formId}-${key}`}
        type={type}
        value={form[key] || ''}
        onChange={(event) => change({ [key]: event.target.value })}
        disabled={save.isPending}
        className="input"
      />
    </div>
  );

  return (
    <AdminSidePanel
      labelledBy={titleId}
      onClose={onClose}
      closeDisabled={save.isPending}
      size="md"
    >
      <form
        className="flex min-h-full flex-col bg-card px-4 text-card-foreground"
        onSubmit={(event) => {
          event.preventDefault();
          if (!save.isPending) save.mutate();
        }}
      >
        <div className="-mx-4 flex items-center justify-between gap-4 border-b border-border px-4 py-5">
          <div>
            <h2
              id={titleId}
              className="text-lg font-medium max-sm:text-base"
            >
              Edit Driver
            </h2>
            <p className="text-xs text-muted-foreground">{driver.fullName}</p>
          </div>
          <button
            type="button"
            className="admin-icon-button max-sm:!h-11 max-sm:!w-11"
            onClick={onClose}
            disabled={save.isPending}
            aria-label="Close edit driver"
          >
            <CloseOutlinedIcon sx={{ fontSize: 18 }} />
          </button>
        </div>
        <div className="space-y-4 py-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {field('firstName', 'First Name')}
            {field('lastName', 'Last Name')}
          </div>
          {field('email', 'Email', 'email')}
          <div>
            <span className={`${FORM_LABEL_CLASS} mb-1`}>Phone</span>
            <PhoneInputControl
              aria-label="Phone number"
              value={form.phone || ''}
              onChange={(phone) => change({ phone })}
              className="input"
            />
          </div>
          {field('licenseNumber', 'Licence Number')}
          <DateInputField
            label="Licence Expiry"
            value={form.licenseExpiry || ''}
            onChange={(licenseExpiry) => change({ licenseExpiry })}
            inputClassName="input"
          />
          <label className="flex items-center gap-2 border-y border-border py-3">
            <InputControl
              type="checkbox"
              checked={Boolean(form.isCorporateDriver)}
              onChange={(event) =>
                change({ isCorporateDriver: event.target.checked })
              }
              disabled={save.isPending}
              className="h-4 w-4"
            />
            <span>
              <span className="block text-xs font-medium text-foreground">
                Corporate driver
              </span>
              <span className="block text-xs text-muted-foreground">
                Receives corporate ride requests
              </span>
            </span>
          </label>
          {save.isError ? (
            <InlineNotice tone="error">
              {getUserFacingError(
                save.error,
                'The driver details could not be updated. Try again.',
              )}
            </InlineNotice>
          ) : null}
        </div>
        <div className={`${PANEL_BOTTOM_STYLE} mt-auto max-sm:flex-wrap`}>
          <button
            type="button"
            className="btn-secondary"
            disabled={save.isPending}
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={save.isPending}
          >
            {save.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </AdminSidePanel>
  );
}

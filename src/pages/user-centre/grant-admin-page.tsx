import { AdminSidePanel } from '../../components/admin-side-panel';
import {
  InputControl,
  TextInputField,
} from '../../components/form-controls';
import { useEffect, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  grantAdminAccess,
  getCompanies,
  getFleets,
  previewGrantAdminAccess,
  requestGrantAdminOtp,
  uploadAdminProfilePicture,
} from '../../api';
import { OtpCodeInput, PageHeader } from '../../components';
import { SelectorMenu } from '../../components/selector-menu';
import { useAuth } from '../../context/auth-context';
import { useDropdownMenu } from '../../hooks/use-dropdown-menu';
import type {
  GrantAdminAccessPreviewResponse,
  GrantAdminAccessRequest,
  GrantAdminAccessResponse,
  GrantAdminAccessOtpResponse,
} from '../../types';
import {
  hasAdminTier,
  getPrimaryAdminRole,
} from '../../utils/admin-access';
import {
  toTitleCase,
  toLowerCase,
} from '../../utils/input-formatters';
import {
  MAX_ADMIN_PROFILE_PICTURE_LABEL,
  validateAdminProfileImageFile,
} from '../../utils/profile-picture.ts';

type AdminRoleType =
  | 'admin'
  | 'super_admin'
  | 'corporate_admin'
  | 'fleet_manager';

const adminRoleOptions: Array<{
  value: AdminRoleType;
  label: string;
}> = [
  { value: 'admin', label: 'Admin' },
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'fleet_manager', label: 'Fleet Manager' },
  { value: 'corporate_admin', label: 'Corporate Admin' },
];

function getRequestErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (!error || typeof error !== 'object') return fallback;
  const requestError = error as {
    message?: string;
    response?: { data?: { error?: string } };
  };
  return (
    requestError.response?.data?.error ??
    requestError.message ??
    fallback
  );
}

export default function GrantAdminPage() {
  const { user } = useAuth();
  const primaryAdminRole = getPrimaryAdminRole(user);
  const isCorporateAdmin =
    primaryAdminRole === 'corporate_admin';
  const isSuperAdmin = hasAdminTier(user, 'super_admin');

  const [email, setEmail] = useState('');
  const [adminRole, setAdminRole] = useState<AdminRoleType>(
    isCorporateAdmin ? 'corporate_admin' : 'admin',
  );
  const [companyId, setCompanyId] = useState<string>(
    isCorporateAdmin && user?.companyId
      ? user.companyId
      : '',
  );
  const [fleetId, setFleetId] = useState<string>('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [isUnlockedManually, setIsUnlockedManually] =
    useState(false);
  const [profilePictureFile, setProfilePictureFile] =
    useState<File | null>(null);

  useEffect(() => {
    setIsUnlockedManually(false);
  }, [email]);

  useEffect(() => {
    if (isCorporateAdmin) {
      setAdminRole('corporate_admin');
      if (user?.companyId) {
        setCompanyId(user.companyId);
      }
    }
  }, [isCorporateAdmin, user?.companyId]);
  const adminRoleMenu = useDropdownMenu();
  const fleetMenu = useDropdownMenu();
  const companyMenu = useDropdownMenu();
  const profilePictureInputRef =
    useRef<HTMLInputElement>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] =
    useState<GrantAdminAccessResponse | null>(null);
  const [resultNote, setResultNote] = useState('');
  const [pendingGrant, setPendingGrant] =
    useState<GrantAdminAccessRequest | null>(null);
  const [otpChallenge, setOtpChallenge] =
    useState<GrantAdminAccessOtpResponse | null>(null);
  const [otpDigits, setOtpDigits] = useState<string[]>(
    Array(6).fill(''),
  );

  // Fetch companies for corporate_admin selection
  const { data: companies = [] } = useQuery({
    queryKey: ['companies'],
    queryFn: getCompanies,
    enabled: isSuperAdmin,
  });

  // Fetch fleets for fleet_manager selection
  const { data: fleets = [] } = useQuery({
    queryKey: ['fleets'],
    queryFn: getFleets,
    enabled: isSuperAdmin,
  });

  // const: reference to the computePassword function is immutable
  // cannot reassign but can mutate internal state
  const computePassword = () => {
    const initial = firstName
      .trim()
      .charAt(0)
      .toLocaleLowerCase();
    const surname = lastName
      .trim()
      .toLocaleLowerCase()
      .replace(/[^a-z0-9]/g, '');
    const digits = phone.replace(/\D/g, '');
    if (!initial || !surname) return null;
    if (phone.trim() && digits.length < 4) return null;
    if (digits.length >= 4) {
      const last4 = digits.slice(-4);
      return `${initial}.${surname}-${last4}@ecoride`;
    }
    return adminRole === 'corporate_admin'
      ? `${initial}.${surname}-[4 email characters]@ecoride`
      : null;
  };

  const passwordPreview = computePassword();
  const hasAnyNewAdminIdentityField = Boolean(
    firstName.trim() || lastName.trim() || phone.trim(),
  );
  const hasCompleteNewAdminIdentity = Boolean(
    firstName.trim() &&
    lastName.trim() &&
    (adminRole === 'corporate_admin' || phone.trim()),
  );
  const adminRoleLabel =
    adminRoleOptions.find(
      (option) => option.value === adminRole,
    )?.label ?? 'admin';
  const fleetOptions = fleets.map((fleet) => ({
    value: fleet.id,
    label: `${fleet.fleetName} (${fleet.fleetCode})`,
  }));
  const companyOptions = companies.map((company) => ({
    value: company.id,
    label: company.companyName,
  }));
  const fleetLabel =
    fleetOptions.find((option) => option.value === fleetId)
      ?.label ?? 'Select a fleet...';
  const companyLabel =
    companyOptions.find(
      (option) => option.value === companyId,
    )?.label ?? 'Select a company...';
  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPhone = phone.trim();
  const previewReady =
    normalizedEmail.includes('@') ||
    normalizedPhone.replace(/\D/g, '').length >= 8;

  const previewQuery = useQuery({
    queryKey: [
      'grantAdminPreview',
      normalizedEmail,
      normalizedPhone,
      adminRole,
    ],
    queryFn: () =>
      previewGrantAdminAccess({
        email: normalizedEmail,
        adminRole,
        phone: normalizedPhone || undefined,
        companyId:
          adminRole === 'corporate_admin'
            ? companyId
            : undefined,
        fleetId:
          adminRole === 'fleet_manager'
            ? fleetId
            : undefined,
      }),
    enabled:
      (isSuperAdmin || isCorporateAdmin) && previewReady,
    staleTime: 15000,
  });

  const preview = previewQuery.data as
    GrantAdminAccessPreviewResponse | undefined;
  const isPreviewLocked =
    preview?.lockIdentityFields === true;
  const identityFieldsLocked =
    isPreviewLocked && !isUnlockedManually;

  useEffect(() => {
    if (
      !isPreviewLocked ||
      isUnlockedManually ||
      !preview
    ) {
      return;
    }

    if (preview.suggestedFirstName) {
      setFirstName(preview.suggestedFirstName);
    }
    if (preview.suggestedLastName) {
      setLastName(preview.suggestedLastName);
    }
    if (preview.suggestedPhone) {
      setPhone(preview.suggestedPhone);
    }
  }, [
    isPreviewLocked,
    isUnlockedManually,
    preview?.suggestedFirstName,
    preview?.suggestedLastName,
    preview?.suggestedPhone,
  ]);

  if (!isSuperAdmin && !isCorporateAdmin) {
    return (
      <Navigate
        to="/"
        replace
      />
    );
  }

  const completeGrant = async (
    request: GrantAdminAccessRequest,
  ) => {
    setIsSubmitting(true);
    try {
      const response = await grantAdminAccess(request);

      let nextResultNote = '';
      if (profilePictureFile) {
        try {
          await uploadAdminProfilePicture(
            response.userId,
            profilePictureFile,
          );
          nextResultNote = 'Profile picture uploaded.';
        } catch (err) {
          const uploadError = getRequestErrorMessage(
            err,
            '',
          );
          nextResultNote = uploadError
            ? `Admin access was granted, but the profile picture upload failed: ${uploadError}`
            : 'Admin access was granted, but the profile picture upload failed.';
        }
      }

      setResult(response);
      setResultNote(nextResultNote);
      // Reset form on success
      setEmail('');
      setAdminRole(
        isCorporateAdmin ? 'corporate_admin' : 'admin',
      );
      setCompanyId(
        isCorporateAdmin && user?.companyId
          ? user.companyId
          : '',
      );
      setFleetId('');
      setFirstName('');
      setLastName('');
      setPhone('');
      setProfilePictureFile(null);
      setPendingGrant(null);
      setOtpChallenge(null);
      setOtpDigits(Array(6).fill(''));
      if (profilePictureInputRef.current) {
        profilePictureInputRef.current.value = '';
      }
    } catch (err) {
      setError(
        getRequestErrorMessage(
          err,
          'Failed to grant admin access',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setResultNote('');

    if (!email.trim()) {
      setError('Email is required');
      return;
    }

    if (
      hasAnyNewAdminIdentityField &&
      !hasCompleteNewAdminIdentity
    ) {
      setError(
        adminRole === 'corporate_admin'
          ? 'First name and last name must both be provided when creating a new corporate admin user.'
          : 'First name, last name, and phone must all be provided when creating a new admin user.',
      );
      return;
    }

    if (adminRole === 'corporate_admin' && !companyId) {
      setError(
        'Company must be selected for corporate admin',
      );
      return;
    }

    if (adminRole === 'fleet_manager' && !fleetId) {
      setError('Fleet must be selected for fleet manager');
      return;
    }

    const request: GrantAdminAccessRequest = {
      email: email.trim(),
      adminRole,
      firstName: firstName.trim() || undefined,
      lastName: lastName.trim() || undefined,
      phone: phone.trim() || undefined,
      companyId:
        adminRole === 'corporate_admin'
          ? companyId
          : undefined,
      fleetId:
        adminRole === 'fleet_manager' ? fleetId : undefined,
    };

    if (!isCorporateAdmin) {
      await completeGrant(request);
      return;
    }

    setIsSubmitting(true);
    try {
      const challenge = await requestGrantAdminOtp(request);
      setPendingGrant(request);
      setOtpChallenge(challenge);
      setOtpDigits(Array(6).fill(''));
    } catch (err) {
      setError(
        getRequestErrorMessage(
          err,
          'Failed to send verification code',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClear = () => {
    setEmail('');
    setAdminRole(
      isCorporateAdmin ? 'corporate_admin' : 'admin',
    );
    setCompanyId(
      isCorporateAdmin && user?.companyId
        ? user.companyId
        : '',
    );
    setFleetId('');
    setFirstName('');
    setLastName('');
    setPhone('');
    setProfilePictureFile(null);
    if (profilePictureInputRef.current) {
      profilePictureInputRef.current.value = '';
    }
    setError('');
    setResult(null);
    setResultNote('');
    setPendingGrant(null);
    setOtpChallenge(null);
    setOtpDigits(Array(6).fill(''));
  };

  return (
    <div>
      <div className="border-b border-border pb-3 px-5 -mx-5">
        <PageHeader
          title="Grant Admin"
          subtitle="Grant and manage admin access for platform administration."
        />

        {error && (
          <div className="my-4 p-4 bg-red-50 border border-red-200 rounded-lg">
            <p className="text-xs text-red-600">{error}</p>
          </div>
        )}

        {result && (
          <div className="my-4 p-4 bg-green-50 border border-green-200 rounded-lg">
            <p className="text-xs text-green-700">
              {result.created
                ? 'Admin account created.'
                : 'Admin access granted.'}{' '}
              ({result.email})
            </p>
            {result.temporaryPassword && (
              <p className="mt-2 text-xs text-green-700">
                Temporary password:{' '}
                <span className="font-mono">
                  {result.temporaryPassword}
                </span>
              </p>
            )}
            {resultNote && (
              <p className="mt-2 text-xs text-green-700">
                {resultNote}
              </p>
            )}
            {result.linkedConsumerLinked ? (
              <p className="mt-2 text-xs text-green-700">
                Linked to consumer account{' '}
                {result.linkedConsumerName ||
                  result.linkedConsumerEmail ||
                  result.linkedConsumerPhone ||
                  result.linkedConsumerUserId}
                .
              </p>
            ) : null}
            {result.notice ? (
              <p className="mt-2 text-xs text-green-700">
                {result.notice}
              </p>
            ) : null}
          </div>
        )}

        {preview?.notice ? (
          <div className="my-4 rounded-lg border border-amber-200 bg-amber-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-amber-800">
                {preview.notice}
              </p>
              {isPreviewLocked ? (
                <button
                  type="button"
                  onClick={() =>
                    setIsUnlockedManually(
                      !isUnlockedManually,
                    )
                  }
                  className="btn-secondary text-xs px-2 py-0.5 flex items-center gap-1.5 font-semibold text-amber-900 border-amber-300 bg-amber-100 hover:bg-amber-200"
                >
                  {isUnlockedManually
                    ? '🔒 Relock Consumer Identity Fields'
                    : '🔓 Unlock Fields to Edit'}
                </button>
              ) : null}
            </div>
            {preview.linkedConsumerMatchFound ? (
              <p className="mt-2 text-xs text-amber-700">
                Consumer match:{' '}
                {preview.linkedConsumerName ||
                  'Existing consumer account'}
                {preview.linkedConsumerPhone
                  ? ` · ${preview.linkedConsumerPhone}`
                  : ''}
                {preview.linkedConsumerRoles?.length
                  ? ` · Roles: ${preview.linkedConsumerRoles.join(', ')}`
                  : ''}
              </p>
            ) : null}
          </div>
        ) : null}

        {preview?.existingAdminAccountFound ? (
          <div className="my-4 rounded-lg border border-sky-200 bg-sky-50 p-4">
            <p className="text-xs text-sky-800">
              An admin account already exists for this
              person
              {preview.existingAdminEmail
                ? ` (${preview.existingAdminEmail})`
                : ''}
              . Submitting will update access instead of
              creating a new admin row.
            </p>
          </div>
        ) : null}
      </div>

      {/* Form To Grant Admin Access */}
      <form
        id="table-granted-admin-accounts"
        onSubmit={onSubmit}
        className="space-y-4 max-w-2xl my-4"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <TextInputField
              label="Email *"
              type="email"
              required
              value={email}
              onChange={(val) => setEmail(toLowerCase(val))}
              placeholder="admin@example.com"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Admin Tier *
            </label>
            {isCorporateAdmin ? (
              <InputControl
                type="text"
                className="input bg-gray-100 cursor-not-allowed"
                value="Corporate Admin"
                disabled
              />
            ) : (
              <SelectorMenu
                menuRef={adminRoleMenu.menuRef}
                isOpen={adminRoleMenu.isOpen}
                selectedLabel={adminRoleLabel}
                options={adminRoleOptions}
                onToggle={adminRoleMenu.toggleMenu}
                onSelect={(value) => {
                  setAdminRole(value as AdminRoleType);
                  if (value !== 'corporate_admin') {
                    setCompanyId('');
                  }
                  if (value !== 'fleet_manager') {
                    setFleetId('');
                  }
                  adminRoleMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
            )}
          </div>

          {adminRole === 'fleet_manager' && (
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Fleet *
              </label>
              <SelectorMenu
                menuRef={fleetMenu.menuRef}
                isOpen={fleetMenu.isOpen}
                selectedLabel={fleetLabel}
                options={fleetOptions}
                onToggle={fleetMenu.toggleMenu}
                onSelect={(value) => {
                  setFleetId(value);
                  fleetMenu.closeMenu();
                }}
                wrapperClassName="w-full"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Fleet managers can manage drivers and
                vehicles for their assigned fleet
              </p>
            </div>
          )}

          {adminRole === 'corporate_admin' && (
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-gray-700 mb-1">
                Company *
              </label>
              {isCorporateAdmin ? (
                <InputControl
                  type="text"
                  className="input bg-gray-100 cursor-not-allowed"
                  value={
                    user?.companyName || 'Your Company'
                  }
                  disabled
                />
              ) : (
                <SelectorMenu
                  menuRef={companyMenu.menuRef}
                  isOpen={companyMenu.isOpen}
                  selectedLabel={companyLabel}
                  options={companyOptions}
                  onToggle={companyMenu.toggleMenu}
                  onSelect={(value) => {
                    setCompanyId(value);
                    companyMenu.closeMenu();
                  }}
                  wrapperClassName="w-full"
                />
              )}
              <p className="mt-1 text-xs text-muted-foreground">
                Corporate admins can only view data for
                their assigned company
              </p>
            </div>
          )}

          <div>
            <TextInputField
              label="First Name"
              value={firstName}
              onChange={(val) =>
                setFirstName(toTitleCase(val))
              }
              isLocked={identityFieldsLocked}
              onUnlock={
                isPreviewLocked
                  ? () => setIsUnlockedManually(true)
                  : undefined
              }
              placeholder="Required when creating a new admin user"
            />
            {identityFieldsLocked ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Prefilled from the matched consumer account.
              </p>
            ) : null}
          </div>

          <div>
            <TextInputField
              label="Last Name"
              value={lastName}
              onChange={(val) =>
                setLastName(toTitleCase(val))
              }
              isLocked={identityFieldsLocked}
              onUnlock={
                isPreviewLocked
                  ? () => setIsUnlockedManually(true)
                  : undefined
              }
              placeholder="Required when creating a new admin user"
            />
            {identityFieldsLocked ? (
              <p className="mt-1 text-xs text-muted-foreground">
                Locked to keep sibling account identity
                aligned.
              </p>
            ) : null}
          </div>

          <div className="md:col-span-2">
            <TextInputField
              label={
                adminRole === 'corporate_admin'
                  ? 'Phone (Optional)'
                  : 'Phone'
              }
              type="tel"
              value={phone}
              onChange={setPhone}
              isLocked={identityFieldsLocked}
              onUnlock={
                isPreviewLocked
                  ? () => setIsUnlockedManually(true)
                  : undefined
              }
              placeholder="+265912345678"
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {identityFieldsLocked
                ? 'This phone number was pulled from the matched consumer account and is locked for sibling-account linking.'
                : adminRole === 'corporate_admin'
                  ? 'Optional for corporate admins. If omitted, the temporary password uses four securely selected email characters.'
                  : 'Type starting with the first non-zero digit (e.g. 912345678) and it will be auto-formatted'}
            </p>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Profile Picture
            </label>
            <InputControl
              ref={profilePictureInputRef}
              type="file"
              accept="image/png,image/jpeg,.jpg,.jpeg"
              className="hidden"
              onChange={(event) => {
                const nextFile =
                  event.target.files?.[0] ?? null;
                if (!nextFile) {
                  return;
                }

                const validationError =
                  validateAdminProfileImageFile(nextFile);
                if (validationError) {
                  event.target.value = '';
                  setProfilePictureFile(null);
                  setError(validationError);
                  return;
                }

                setError('');
                setProfilePictureFile(nextFile);
              }}
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  profilePictureInputRef.current?.click()
                }
              >
                {profilePictureFile
                  ? 'Replace Picture'
                  : 'Choose Picture'}
              </button>
              {profilePictureFile ? (
                <>
                  <span className="text-xs text-muted-foreground">
                    {profilePictureFile.name}
                  </span>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => {
                      setProfilePictureFile(null);
                      if (profilePictureInputRef.current) {
                        profilePictureInputRef.current.value =
                          '';
                      }
                    }}
                  >
                    Remove
                  </button>
                </>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Optional. Upload after access is granted
                  in the same flow.
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Single PNG or JPEG image only. Max{' '}
              {MAX_ADMIN_PROFILE_PICTURE_LABEL}.
            </p>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Initial Password
            </label>
            <InputControl
              type="text"
              className="input placeholder-sm"
              value={passwordPreview ?? ''}
              readOnly
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {passwordPreview
                ? phone.trim()
                  ? 'Pattern: initial.surname-last4phonedigits@ecoride'
                  : 'The API replaces the bracketed placeholder with four securely selected characters from the email.'
                : adminRole === 'corporate_admin'
                  ? 'Preview appears when first name and last name are filled.'
                  : 'Preview appears when first name, last name, and phone are all filled for a new admin account.'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            className="btn-secondary"
            onClick={handleClear}
            disabled={isSubmitting}
          >
            Clear Fields
          </button>
          <button
            type="submit"
            className="btn-primary"
            disabled={isSubmitting}
          >
            {isSubmitting
              ? isCorporateAdmin
                ? 'Sending code…'
                : 'Granting…'
              : 'Grant Admin'}
          </button>
        </div>
      </form>

      {pendingGrant && otpChallenge ? (
        <AdminSidePanel
          labelledBy="grant-admin-otp-title"
          onClose={() => {
            if (!isSubmitting) {
              setPendingGrant(null);
              setOtpChallenge(null);
              setOtpDigits(Array(6).fill(''));
            }
          }}
          size="md"
          closeDisabled={isSubmitting}
        >
          <section
            className="w-full overflow-y-auto border border-border bg-card p-6 text-card-foreground space-y-4 min-h-full"

            onClick={(event) => event.stopPropagation()}
          >
            <div>
              <h2
                id="grant-admin-otp-title"
                className="text-base font-semibold text-foreground"
              >
                Verify this corporate admin grant
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {otpChallenge.message} Destination:{' '}
                {otpChallenge.emailHint}. The code verifies
                the corporate admin who is granting access.
              </p>
            </div>
            {error ? (
              <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {error}
              </p>
            ) : null}
            <OtpCodeInput
              digits={otpDigits}
              onDigitsChange={setOtpDigits}
              autoFocusKey={otpChallenge.emailHint}
              disabled={isSubmitting}
              extraClasses="otp-code-input-alt"
            />
            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
              <button
                type="button"
                className="btn-secondary"
                disabled={isSubmitting}
                onClick={async () => {
                  setError('');
                  setIsSubmitting(true);
                  try {
                    setOtpChallenge(
                      await requestGrantAdminOtp(
                        pendingGrant,
                      ),
                    );
                    setOtpDigits(Array(6).fill(''));
                  } catch (err) {
                    setError(
                      getRequestErrorMessage(
                        err,
                        'Failed to resend verification code',
                      ),
                    );
                  } finally {
                    setIsSubmitting(false);
                  }
                }}
              >
                Resend code
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={isSubmitting}
                onClick={() => {
                  setPendingGrant(null);
                  setOtpChallenge(null);
                  setOtpDigits(Array(6).fill(''));
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                disabled={
                  isSubmitting ||
                  otpDigits.join('').length !== 6
                }
                onClick={() =>
                  void completeGrant({
                    ...pendingGrant,
                    otpCode: otpDigits.join(''),
                  })
                }
              >
                {isSubmitting
                  ? 'Verifying…'
                  : 'Verify and grant admin'}
              </button>
            </div>
          </section>
        </AdminSidePanel>
      ) : null}
    </div>
  );
}

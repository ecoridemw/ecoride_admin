import { TextInputField } from '@/components/form-controls';
import { InputControl } from '../../components/form-controls';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  changeAdminPassword,
  editAdminContactDetails,
  getAdminMe,
  requestAdminPasswordResetOtp,
  resetAdminPassword,
  updateAdminMe,
  uploadAdminMyProfilePicture,
} from '../../api';
import { PageHeader } from '../../components';
import OtpCodeInput, {
  OTP_LENGTH,
  formatOtpCountdown,
} from '../../components/otp-code-input';
import { useAuth } from '../../context/auth-context';
import type { User } from '../../types';
import {
  hasAdminTier,
  getPrimaryAdminRole,
} from '../../utils/admin-access';
import { getPasswordStrengthUI } from '../../utils/password-strength';
import {
  MAX_ADMIN_PROFILE_PICTURE_LABEL,
  validateAdminProfileImageFile,
} from '../../utils/profile-picture.ts';
import {
  EcorideBackButtonIcon,
  EcorideExitButtonIcon,
} from '@/icons-barrel';

const PRIVACY_MASK_KEY =
  'ecoride_admin_privacy_mask_my_details';

function maskEmail(email: string) {
  const atIndex = email.indexOf('@');
  if (atIndex <= 1) return '***';
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex);
  return `${local[0]}***${local[local.length - 1]}${domain}`;
}

function getInitials(firstName: string, lastName: string) {
  const first = firstName.trim().charAt(0);
  const last = lastName.trim().charAt(0);
  return `${first}${last}`.trim().toUpperCase() || 'AD';
}

function getErrorMessage(
  error: unknown,
  fallback: string,
): string {
  return error instanceof Error && error.message
    ? error.message
    : fallback;
}

export default function AccountSettingsPage() {
  const navigate = useNavigate();
  const { user, updateUser, logout } = useAuth();

  const isSuperAdmin = hasAdminTier(user, 'super_admin');
  const primaryAdminRole = getPrimaryAdminRole(user);
  const isCorporateAdmin =
    primaryAdminRole === 'corporate_admin';
  const canGrantAdmin = isSuperAdmin || isCorporateAdmin;

  const [maskMyDetails, setMaskMyDetails] = useState(() => {
    return (
      localStorage.getItem(PRIVACY_MASK_KEY) === 'true'
    );
  });

  useEffect(() => {
    localStorage.setItem(
      PRIVACY_MASK_KEY,
      maskMyDetails ? 'true' : 'false',
    );
  }, [maskMyDetails]);

  const { data: me, refetch: refetchMe } = useQuery({
    queryKey: ['adminMe'],
    queryFn: getAdminMe,
    refetchOnWindowFocus: false,
  });

  useEffect(() => {
    if (!me) {
      return;
    }

    const currentAdminRoles =
      user?.adminRoles?.join(',') ?? user?.adminRole ?? '';
    const nextAdminRoles =
      me.adminRoles?.join(',') ?? me.adminRole ?? '';

    if (
      user?.id !== me.id ||
      user?.email !== me.email ||
      user?.phone !== me.phone ||
      user?.accountContext !== me.accountContext ||
      user?.firstName !== me.firstName ||
      user?.lastName !== me.lastName ||
      user?.profilePictureUrl !== me.profilePictureUrl ||
      currentAdminRoles !== nextAdminRoles ||
      user?.kycStatus !== me.kycStatus
    ) {
      updateUser(user ? { ...user, ...me } : me);
    }
  }, [me, updateUser, user]);

  const effectiveUser = user ?? me;

  const [firstName, setFirstName] = useState(
    effectiveUser?.firstName ?? '',
  );
  const [lastName, setLastName] = useState(
    effectiveUser?.lastName ?? '',
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingPicture, setUploadingPicture] =
    useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileSuccess, setProfileSuccess] = useState('');
  const profilePictureInputRef =
    useRef<HTMLInputElement>(null);

  const [contactField, setContactField] = useState<
    'email' | 'phone' | null
  >(null);
  const [pendingContactValue, setPendingContactValue] =
    useState('');
  const [contactOtpSentTo, setContactOtpSentTo] =
    useState('');
  const [contactOtpDigits, setContactOtpDigits] = useState<
    string[]
  >(() => Array(OTP_LENGTH).fill(''));
  const [requestingContactOtp, setRequestingContactOtp] =
    useState(false);
  const [confirmingContactOtp, setConfirmingContactOtp] =
    useState(false);
  const [contactError, setContactError] = useState('');
  const [contactSuccess, setContactSuccess] = useState('');

  const [currentPassword, setCurrentPassword] =
    useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] =
    useState('');
  const [savingPassword, setSavingPassword] =
    useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [passwordSuccess, setPasswordSuccess] =
    useState('');
  const [showResetPasswordFlow, setShowResetPasswordFlow] =
    useState(false);
  const [resetOtpDigits, setResetOtpDigits] = useState<
    string[]
  >(() => Array(OTP_LENGTH).fill(''));
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] =
    useState('');
  const [resetOtpRequestedAt, setResetOtpRequestedAt] =
    useState<number | null>(null);
  const [resetFlowError, setResetFlowError] = useState('');
  const [resetFlowSuccess, setResetFlowSuccess] =
    useState('');
  const [isRequestingResetOtp, setIsRequestingResetOtp] =
    useState(false);
  const [
    isSubmittingResetPassword,
    setIsSubmittingResetPassword,
  ] = useState(false);
  const [resetClock, setResetClock] = useState(() =>
    Date.now(),
  );

  useEffect(() => {
    setFirstName(effectiveUser?.firstName ?? '');
    setLastName(effectiveUser?.lastName ?? '');
  }, [effectiveUser?.firstName, effectiveUser?.lastName]);

  const firstNameLocked = Boolean(
    effectiveUser?.firstName?.trim(),
  );
  const lastNameLocked = Boolean(
    effectiveUser?.lastName?.trim(),
  );
  const canEditNames = !firstNameLocked || !lastNameLocked;
  const namesReadyToSave =
    (firstNameLocked || Boolean(firstName.trim())) &&
    (lastNameLocked || Boolean(lastName.trim()));
  const hasNameChanges =
    (!firstNameLocked && Boolean(firstName.trim())) ||
    (!lastNameLocked && Boolean(lastName.trim()));

  const displayEmail = useMemo(() => {
    const email = effectiveUser?.email ?? '';
    if (!email) return '—';
    return maskMyDetails ? maskEmail(email) : email;
  }, [effectiveUser?.email, maskMyDetails]);

  const contactOtpValue = contactOtpDigits.join('');
  const contactFieldLabel =
    contactField === 'email'
      ? 'email address'
      : 'phone number';
  const resetOtpValue = resetOtpDigits.join('');
  const resetPasswordStrength = useMemo(
    () => getPasswordStrengthUI(resetPassword),
    [resetPassword],
  );
  const resetResendAvailableInSeconds = resetOtpRequestedAt
    ? Math.max(
        0,
        Math.ceil(
          (resetOtpRequestedAt + 30 * 1000 - resetClock) /
            1000,
        ),
      )
    : 0;
  const resetChallengeExpiresInSeconds = resetOtpRequestedAt
    ? Math.max(
        0,
        Math.ceil(
          (resetOtpRequestedAt +
            5 * 60 * 1000 -
            resetClock) /
            1000,
        ),
      )
    : 0;

  const applyAdminUser = (nextUser: User) => {
    updateUser(
      effectiveUser
        ? { ...effectiveUser, ...nextUser }
        : nextUser,
    );
  };

  useEffect(() => {
    if (!resetOtpRequestedAt || !showResetPasswordFlow) {
      return undefined;
    }

    setResetClock(Date.now());
    const timerId = window.setInterval(() => {
      setResetClock(Date.now());
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [resetOtpRequestedAt, showResetPasswordFlow]);

  const refreshAdminUser = async () => {
    const refreshed =
      (await refetchMe()).data ?? (await getAdminMe());
    applyAdminUser(refreshed);
    return refreshed;
  };

  const resetContactOtpDigits = () => {
    setContactOtpDigits(Array(OTP_LENGTH).fill(''));
  };

  const clearContactFlow = ({
    clearSuccess = false,
  }: { clearSuccess?: boolean } = {}) => {
    setContactField(null);
    setPendingContactValue('');
    setContactOtpSentTo('');
    resetContactOtpDigits();
    setContactError('');
    if (clearSuccess) {
      setContactSuccess('');
    }
  };

  const resetPasswordRecoveryFlow = ({
    clearSuccess = false,
  }: { clearSuccess?: boolean } = {}) => {
    setResetOtpDigits(Array(OTP_LENGTH).fill(''));
    setResetPassword('');
    setResetConfirmPassword('');
    setResetOtpRequestedAt(null);
    setResetFlowError('');
    if (clearSuccess) {
      setResetFlowSuccess('');
    }
  };

  const handleRequestPasswordResetOtp = async () => {
    const email = effectiveUser?.email?.trim();

    if (!email) {
      setResetFlowError(
        'This admin account does not have an email address available for recovery.',
      );
      return;
    }

    setIsRequestingResetOtp(true);
    setResetFlowError('');
    setResetFlowSuccess('');

    try {
      await requestAdminPasswordResetOtp(email);
      setResetOtpRequestedAt(Date.now());
      setResetOtpDigits(Array(OTP_LENGTH).fill(''));
      setResetPassword('');
      setResetConfirmPassword('');
      setResetFlowSuccess(
        `We sent a 6-digit reset code to ${email}.`,
      );
    } catch (err) {
      setResetFlowError(
        getErrorMessage(
          err,
          'Unable to send the password reset OTP right now.',
        ),
      );
    } finally {
      setIsRequestingResetOtp(false);
    }
  };

  const handleResetPasswordFromAccount = async () => {
    const email = effectiveUser?.email?.trim();

    setResetFlowError('');
    setResetFlowSuccess('');

    if (!email) {
      setResetFlowError(
        'This admin account does not have an email address available for recovery.',
      );
      return;
    }

    if (!resetOtpRequestedAt) {
      setResetFlowError(
        'Send a reset code before trying to reset your password.',
      );
      return;
    }

    if (resetChallengeExpiresInSeconds <= 0) {
      setResetFlowError(
        'This reset code has expired. Request a new code to continue.',
      );
      return;
    }

    if (resetOtpValue.length !== OTP_LENGTH) {
      setResetFlowError(
        'Enter the full 6-digit reset code.',
      );
      return;
    }

    if (!resetPassword || resetPassword.length < 8) {
      setResetFlowError(
        'New password must be at least 8 characters long.',
      );
      return;
    }

    if (resetPassword !== resetConfirmPassword) {
      setResetFlowError(
        'The password confirmation does not match.',
      );
      return;
    }

    setIsSubmittingResetPassword(true);

    try {
      await resetAdminPassword({
        email,
        otpCode: resetOtpValue,
        newPassword: resetPassword,
      });
      resetPasswordRecoveryFlow();
      setShowResetPasswordFlow(false);
      setResetFlowSuccess(
        'Password reset completed successfully. Your current session remains active.',
      );
    } catch (err) {
      setResetFlowError(
        getErrorMessage(
          err,
          'Unable to reset the password right now.',
        ),
      );
    } finally {
      setIsSubmittingResetPassword(false);
    }
  };

  const startContactChange = (field: 'email' | 'phone') => {
    setContactField(field);
    setPendingContactValue(
      field === 'email'
        ? (effectiveUser?.email ?? '')
        : (effectiveUser?.phone ?? ''),
    );
    setContactOtpSentTo('');
    resetContactOtpDigits();
    setContactError('');
    setContactSuccess('');
  };

  const handleProfilePictureSelection = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0] ?? null;
    event.target.value = '';

    if (!file) {
      return;
    }

    setProfileError('');
    setProfileSuccess('');

    const validationError =
      validateAdminProfileImageFile(file);
    if (validationError) {
      setProfileError(validationError);
      return;
    }

    setUploadingPicture(true);
    try {
      await uploadAdminMyProfilePicture(file);
      await refreshAdminUser();
      setProfileSuccess('Profile picture updated.');
    } catch (err) {
      setProfileError(
        getErrorMessage(
          err,
          'Failed to upload profile picture',
        ),
      );
    } finally {
      setUploadingPicture(false);
    }
  };

  const handleSaveNames = async () => {
    setProfileError('');
    setProfileSuccess('');

    if (!canEditNames) {
      setProfileError(
        'Your first and last names are already set and cannot be changed.',
      );
      return;
    }

    if (!namesReadyToSave || !hasNameChanges) {
      setProfileError(
        'Fill every unlocked name field before saving.',
      );
      return;
    }

    setSavingProfile(true);
    try {
      await updateAdminMe({
        firstName: firstNameLocked
          ? undefined
          : firstName.trim(),
        lastName: lastNameLocked
          ? undefined
          : lastName.trim(),
      });
      await refreshAdminUser();
      setProfileSuccess('Account details updated.');
    } catch (err) {
      setProfileError(
        getErrorMessage(
          err,
          'Failed to update account details',
        ),
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRequestContactOtp = async () => {
    if (!contactField) {
      return;
    }

    const currentValue =
      contactField === 'email'
        ? (effectiveUser?.email ?? '')
        : (effectiveUser?.phone ?? '');
    const nextValue =
      contactField === 'email'
        ? pendingContactValue.trim().toLowerCase()
        : pendingContactValue.trim();
    const normalizedCurrentValue =
      contactField === 'email'
        ? currentValue.trim().toLowerCase()
        : currentValue.trim();

    setContactError('');
    setContactSuccess('');

    if (!nextValue) {
      setContactError(
        `Enter the new ${contactFieldLabel} first.`,
      );
      return;
    }

    if (nextValue === normalizedCurrentValue) {
      setContactError(
        `Enter a different ${contactFieldLabel}.`,
      );
      return;
    }

    setRequestingContactOtp(true);
    try {
      const response = await editAdminContactDetails(
        contactField === 'email'
          ? { email: nextValue }
          : { phone: nextValue },
      );

      if (!response.requiresOtp) {
        await refreshAdminUser();
        clearContactFlow();
        setContactSuccess(
          response.message ||
            `Your ${contactFieldLabel} was updated.`,
        );
        return;
      }

      setContactOtpSentTo(response.otpSentTo ?? nextValue);
      resetContactOtpDigits();
      setContactSuccess(
        `Verification code sent to ${response.otpSentTo ?? nextValue}.`,
      );
    } catch (err) {
      setContactError(
        getErrorMessage(
          err,
          `Failed to start ${contactFieldLabel} change`,
        ),
      );
    } finally {
      setRequestingContactOtp(false);
    }
  };

  const handleConfirmContactChange = async () => {
    if (!contactField) {
      return;
    }

    const nextValue =
      contactField === 'email'
        ? pendingContactValue.trim().toLowerCase()
        : pendingContactValue.trim();

    setContactError('');
    setContactSuccess('');

    if (!nextValue) {
      setContactError(
        `Enter the new ${contactFieldLabel} first.`,
      );
      return;
    }

    if (contactOtpValue.length !== OTP_LENGTH) {
      setContactError('Enter the full 6-digit OTP.');
      return;
    }

    setConfirmingContactOtp(true);
    try {
      const response = await editAdminContactDetails(
        contactField === 'email'
          ? { email: nextValue, otpCode: contactOtpValue }
          : { phone: nextValue, otpCode: contactOtpValue },
      );
      await refreshAdminUser();
      clearContactFlow();
      setContactSuccess(
        response.message ||
          `Your ${contactFieldLabel} was updated.`,
      );
    } catch (err) {
      setContactError(
        getErrorMessage(
          err,
          `Failed to verify the new ${contactFieldLabel}`,
        ),
      );
    } finally {
      setConfirmingContactOtp(false);
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="space-y-4">
      <div className="gap-4">
        {/* <div> */}
        <PageHeader
          title="Account Settings"
          subtitle="Manage your account, password, and privacy preferences."
          right={
            <button
              type="button"
              className="btn-secondary flex items-center gap-2"
              onClick={() => navigate(-1)}
            >
              <EcorideBackButtonIcon
                sx={{ fontSize: 20 }}
              />
              Back
            </button>
          }
        />
        {/* </div> */}
      </div>

      {/* Account Details */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 border-t border-border pt-5 px-5 -mx-5">
        <div className="border-r border-border py-5 -my-5 pr-5">
          <h2 className="mb-2 text-base font-semibold text-foreground">
            Account Details
          </h2>

          {(profileError || profileSuccess) && (
            <div
              className={`mb-4 rounded-lg border p-3 ${
                profileError
                  ? 'border-red-200 bg-red-50'
                  : 'border-green-200 bg-green-50'
              }`}
            >
              <p
                className={`text-xs ${profileError ? 'text-red-600' : 'text-green-700'}`}
              >
                {profileError || profileSuccess}
              </p>
            </div>
          )}

          <div className="flex flex-col gap-4 bg-muted p-2 rounded-lg sm:flex-row sm:items-center">
            {/* Profile Picture */}
            <div className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-gray-200 text-xl font-semibold text-muted-foreground">
              {effectiveUser?.profilePictureUrl ? (
                <img
                  src={effectiveUser.profilePictureUrl}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span>
                  {getInitials(firstName, lastName)}
                </span>
              )}
            </div>

            <div className="flex-1 space-y-2 p-4">
              <div>
                <div className="text-xs text-foreground">
                  Profile picture
                </div>
                <div className="mt-1 text-xs text-muted-foreground">
                  Upload one PNG or JPEG image for your
                  admin profile.
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <InputControl
                  ref={profilePictureInputRef}
                  type="file"
                  aria-label="Upload admin profile picture"
                  accept="image/png,image/jpeg,.jpg,.jpeg"
                  className="hidden"
                  onChange={(event) => {
                    void handleProfilePictureSelection(
                      event,
                    );
                  }}
                />
                <button
                  type="button"
                  className="btn-secondary"
                  disabled={uploadingPicture}
                  onClick={() =>
                    profilePictureInputRef.current?.click()
                  }
                >
                  {uploadingPicture
                    ? 'Uploading...'
                    : effectiveUser?.profilePictureUrl
                      ? 'Replace picture'
                      : 'Upload picture'}
                </button>
                <span className="text-xs text-muted-foreground">
                  Single file only. Max{' '}
                  {MAX_ADMIN_PROFILE_PICTURE_LABEL}.
                </span>
              </div>
            </div>
          </div>

          <div className="mt-2 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label
                htmlFor="account-first-name"
                className="mb-1 block text-xs text-foreground"
              >
                First name
              </label>
              <InputControl
                id="account-first-name"
                className="input"
                value={firstName}
                disabled={firstNameLocked}
                onChange={(event) =>
                  setFirstName(event.target.value)
                }
                placeholder={
                  firstNameLocked ? '' : 'Fill once'
                }
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {firstNameLocked
                  ? 'Locked after the first save.'
                  : 'You can set this once. After that it becomes read-only.'}
              </p>
            </div>

            <div>
              <label
                htmlFor="account-last-name"
                className="mb-1 block text-xs text-foreground"
              >
                Last name
              </label>
              <InputControl
                id="account-last-name"
                className="input"
                value={lastName}
                disabled={lastNameLocked}
                onChange={(event) =>
                  setLastName(event.target.value)
                }
                placeholder={
                  lastNameLocked ? '' : 'Fill once'
                }
              />
              <p className="mt-1 text-xs text-muted-foreground">
                {lastNameLocked
                  ? 'Locked after the first save.'
                  : 'You can set this once. After that it becomes read-only.'}
              </p>
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              className="btn-green"
              disabled={
                savingProfile ||
                !canEditNames ||
                !namesReadyToSave ||
                !hasNameChanges
              }
              onClick={() => {
                void handleSaveNames();
              }}
            >
              {savingProfile ? 'Saving...' : 'Save Names'}
            </button>
          </div>

          {/* {!canEditNames && (
            <p className="mt-3 text-xs text-muted-foreground">
              Your first and last names are already set, so this form is now locked.
            </p>
          )} */}
        </div>

        {/* Change Password */}
        <div className="py-5 -my-5 pl-6 -ml-5">
          <h2 className="mb-2 text-base font-semibold text-foreground">
            Change Password
          </h2>

          {(passwordError || passwordSuccess) && (
            <div
              className={`mb-4 rounded-lg border p-3 ${
                passwordError
                  ? 'border-red-200 bg-red-50'
                  : 'border-green-200 bg-green-50'
              }`}
            >
              <p
                className={`text-xs ${passwordError ? 'text-red-600' : 'text-green-700'}`}
              >
                {passwordError || passwordSuccess}
              </p>
            </div>
          )}

          <div className="space-y-4">
            <div>
              <label
                htmlFor="account-current-password"
                className="mb-1 block text-xs text-foreground"
              >
                Current password
              </label>
              <InputControl
                id="account-current-password"
                type="password"
                autoComplete="current-password"
                className="input"
                value={currentPassword}
                onChange={(event) =>
                  setCurrentPassword(event.target.value)
                }
              />
            </div>

            <div>
              <label
                htmlFor="account-new-password"
                className="mb-1 block text-xs text-foreground"
              >
                New password
              </label>
              <InputControl
                id="account-new-password"
                type="password"
                autoComplete="new-password"
                className="input"
                value={newPassword}
                onChange={(event) =>
                  setNewPassword(event.target.value)
                }
              />
            </div>

            <div>
              <label
                htmlFor="account-confirm-password"
                className="mb-1 block text-xs text-foreground"
              >
                Confirm new password
              </label>
              <InputControl
                id="account-confirm-password"
                type="password"
                autoComplete="new-password"
                className="input"
                value={confirmPassword}
                onChange={(event) =>
                  setConfirmPassword(event.target.value)
                }
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className="btn-green"
                disabled={savingPassword}
                onClick={async () => {
                  setPasswordError('');
                  setPasswordSuccess('');

                  if (
                    !newPassword ||
                    newPassword.length < 8
                  ) {
                    setPasswordError(
                      'New password must be at least 8 characters',
                    );
                    return;
                  }
                  if (newPassword !== confirmPassword) {
                    setPasswordError(
                      'New passwords do not match',
                    );
                    return;
                  }

                  setSavingPassword(true);
                  try {
                    await changeAdminPassword({
                      currentPassword,
                      newPassword,
                    });
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                    setPasswordSuccess('Password updated.');
                  } catch (err) {
                    setPasswordError(
                      getErrorMessage(
                        err,
                        'Failed to change password',
                      ),
                    );
                  } finally {
                    setSavingPassword(false);
                  }
                }}
              >
                {savingPassword
                  ? 'Updating...'
                  : 'Update Password'}
              </button>
            </div>

            <div className="rounded-2xl p-0">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-foreground">
                    Forgot your password?
                  </div>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Reset it here with a one-time code sent
                    to your admin email, without leaving
                    your current session.
                  </p>
                </div>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setShowResetPasswordFlow((current) => {
                      const next = !current;
                      if (!next) {
                        resetPasswordRecoveryFlow();
                      }
                      return next;
                    });
                  }}
                >
                  {showResetPasswordFlow
                    ? 'Hide Reset Flow'
                    : 'Reset It Here'}
                </button>
              </div>

              {resetFlowSuccess ? (
                <div className="mt-4 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700">
                  {resetFlowSuccess}
                </div>
              ) : null}

              {showResetPasswordFlow ? (
                <div className="mt-4 space-y-4 border-t border-border pt-4">
                  {resetFlowError ? (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                      {resetFlowError}
                    </div>
                  ) : null}

                  <div>
                    <label
                      htmlFor="account-reset-recovery-email"
                      className="mb-1 block text-xs text-foreground"
                    >
                      Recovery email
                    </label>
                    <InputControl
                      id="account-reset-recovery-email"
                      type="email"
                      className="input"
                      value={effectiveUser?.email ?? ''}
                      disabled
                    />
                    <p className="mt-1 text-xs text-muted-foreground">
                      This reset flow always uses the email
                      linked to your admin account.
                    </p>
                  </div>

                  {!resetOtpRequestedAt ? (
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        className="btn-green"
                        disabled={isRequestingResetOtp}
                        onClick={() => {
                          void handleRequestPasswordResetOtp();
                        }}
                      >
                        {isRequestingResetOtp
                          ? 'Sending...'
                          : 'Send Reset Code'}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-primary-100 bg-primary-50/40 px-3 py-2 text-xs text-gray-700">
                        <span>
                          Reset code expires in{' '}
                          {formatOtpCountdown(
                            resetChallengeExpiresInSeconds,
                          )}
                          .
                        </span>
                        <button
                          type="button"
                          className="text-xs font-semibold text-primary-700 disabled:text-muted-foreground"
                          disabled={
                            isRequestingResetOtp ||
                            resetResendAvailableInSeconds >
                              0
                          }
                          onClick={() => {
                            void handleRequestPasswordResetOtp();
                          }}
                        >
                          {resetResendAvailableInSeconds > 0
                            ? `Resend in ${formatOtpCountdown(resetResendAvailableInSeconds)}`
                            : 'Resend code'}
                        </button>
                      </div>

                      <div>
                        <label className="mb-2 block text-xs text-foreground">
                          Reset code
                        </label>
                        <OtpCodeInput
                          digits={resetOtpDigits}
                          onDigitsChange={setResetOtpDigits}
                          autoFocusKey={resetOtpRequestedAt}
                          disabled={
                            isSubmittingResetPassword
                          }
                          extraClasses="otp-code-input-alt"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="account-reset-password"
                          className="mb-1 block text-xs text-foreground"
                        >
                          New password
                        </label>
                        <InputControl
                          id="account-reset-password"
                          type="password"
                          autoComplete="new-password"
                          className="input"
                          value={resetPassword}
                          disabled={
                            isSubmittingResetPassword
                          }
                          onChange={(event) =>
                            setResetPassword(
                              event.target.value,
                            )
                          }
                        />
                        {resetPassword ? (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Strength:{' '}
                            {resetPasswordStrength.label}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <label
                          htmlFor="account-reset-confirm-password"
                          className="mb-1 block text-xs text-foreground"
                        >
                          Confirm new password
                        </label>
                        <InputControl
                          id="account-reset-confirm-password"
                          type="password"
                          autoComplete="new-password"
                          className="input"
                          value={resetConfirmPassword}
                          disabled={
                            isSubmittingResetPassword
                          }
                          onChange={(event) =>
                            setResetConfirmPassword(
                              event.target.value,
                            )
                          }
                        />
                      </div>

                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          className="btn-outline"
                          disabled={
                            isSubmittingResetPassword
                          }
                          onClick={() =>
                            resetPasswordRecoveryFlow({
                              clearSuccess: true,
                            })
                          }
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          className="btn-green"
                          disabled={
                            isSubmittingResetPassword
                          }
                          onClick={() => {
                            void handleResetPasswordFromAccount();
                          }}
                        >
                          {isSubmittingResetPassword
                            ? 'Resetting...'
                            : 'Reset Password'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        {/* Contact Details */}
        <div className="border-r border-b border-t border-border pt-5 -mt-5 pr-5 pl-5 -ml-5">
          <h2 className="mb-2 text-base font-semibold text-foreground">
            Contact Details
          </h2>

          {(contactError || contactSuccess) && (
            <div
              className={`mb-4 rounded-lg border p-3 ${
                contactError
                  ? 'border-red-200 bg-red-50'
                  : 'border-green-200 bg-green-50'
              }`}
            >
              <p
                className={`text-xs ${contactError ? 'text-red-600' : 'text-green-700'}`}
              >
                {contactError || contactSuccess}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-gray-50/70 py-2">
              <div>
                <div className="text-xs text-foreground">
                  Email
                </div>
                <div className="text-sm text-foreground">
                  {displayEmail}
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                disabled={Boolean(
                  contactField && contactField !== 'email',
                )}
                onClick={() => startContactChange('email')}
              >
                Change Email
              </button>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-gray-50/70 pt-2">
              <div>
                <div className="text-xs text-foreground">
                  Phone Number
                </div>
                <div className="text-sm text-foreground">
                  {effectiveUser?.phone?.trim() || '—'}
                </div>
              </div>
              <button
                type="button"
                className="btn-secondary"
                disabled={Boolean(
                  contactField && contactField !== 'phone',
                )}
                onClick={() => startContactChange('phone')}
              >
                Change Phone Number
              </button>
            </div>

            {contactField && (
              <div className="rounded-2xl border border-primary-100 bg-primary-50/40 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold text-foreground">
                      Verify your new {contactFieldLabel}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      We only send this OTP to the new{' '}
                      {contactFieldLabel}. Finish this
                      change before starting another one.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      clearContactFlow({
                        clearSuccess: true,
                      })
                    }
                  >
                    Cancel
                  </button>
                </div>

                <div className="mt-4">
                  <TextInputField
                    id="account-contact-value"
                    label={
                      contactField === 'email'
                        ? 'New email address'
                        : 'New phone number'
                    }
                    type={
                      contactField === 'email'
                        ? 'email'
                        : 'tel'
                    }
                    inputClassName="input"
                    value={pendingContactValue}
                    disabled={
                      requestingContactOtp ||
                      confirmingContactOtp
                    }
                    onChange={(value) => {
                      setPendingContactValue(value);
                      if (contactOtpSentTo) {
                        setContactOtpSentTo('');
                        resetContactOtpDigits();
                      }
                    }}
                  />
                </div>

                {!contactOtpSentTo ? (
                  <div className="mt-4 flex justify-end gap-2">
                    <button
                      type="button"
                      className="btn-green"
                      disabled={requestingContactOtp}
                      onClick={() => {
                        void handleRequestContactOtp();
                      }}
                    >
                      {requestingContactOtp
                        ? 'Sending...'
                        : 'Send OTP'}
                    </button>
                  </div>
                ) : (
                  <>
                    <p className="mt-4 text-xs text-muted-foreground">
                      Code sent to {contactOtpSentTo}.
                    </p>

                    <div className="mt-4">
                      <OtpCodeInput
                        digits={contactOtpDigits}
                        onDigitsChange={setContactOtpDigits}
                        autoFocusKey={contactOtpSentTo}
                        disabled={
                          requestingContactOtp ||
                          confirmingContactOtp
                        }
                        extraClasses="otp-code-input-alt"
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={
                          requestingContactOtp ||
                          confirmingContactOtp
                        }
                        onClick={() => {
                          void handleRequestContactOtp();
                        }}
                      >
                        {requestingContactOtp
                          ? 'Resending...'
                          : 'Resend OTP'}
                      </button>
                      <button
                        type="button"
                        className="btn-green"
                        disabled={confirmingContactOtp}
                        onClick={() => {
                          void handleConfirmContactChange();
                        }}
                      >
                        {confirmingContactOtp
                          ? 'Verifying...'
                          : 'Verify and Save'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Settings */}
        <div className="border-t border-b border-border py-5 pl-5 -ml-4 pr-5 -mr-5">
          <h2 className="mb-2 text-base font-semibold text-foreground">
            Privacy Settings
          </h2>
          <div className="flex items-start justify-between gap-3 rounded-2xl bg-gray-50/70 py-2">
            <div>
              <div className="text-sm font-semibold text-foreground">
                Mask my details on this device
              </div>
              <div className="mt-0 text-xs text-muted-foreground">
                Masks your email display in the admin portal
                UI.
              </div>
            </div>
            <button
              type="button"
              className={
                maskMyDetails ? 'btn-red' : 'btn-blue'
              }
              onClick={() =>
                setMaskMyDetails((value) => !value)
              }
            >
              {maskMyDetails
                ? 'Unmask Details'
                : 'Mask Details'}
            </button>
          </div>
          {/* <h2 className="my-2 text-base font-semibold text-foreground">Grant Admin Access</h2> */}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-2xl bg-gray-50/70">
            <div>
              <div className="text-sm font-semibold text-foreground">
                Grant Admin Access
              </div>
              <div className="text-xs text-muted-foreground">
                {isSuperAdmin
                  ? 'Grant admin access to another user to access the portal'
                  : isCorporateAdmin
                    ? 'Grant corporate admin access to another user in your company'
                    : 'Only super admins can grant admin access.'}
              </div>
            </div>
            {canGrantAdmin && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => navigate('/grant-admin')}
              >
                Grant Admin
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="mt-8 flex items-center justify-end">
        <button
          type="button"
          className="btn-secondary flex items-center gap-2"
          onClick={handleLogout}
        >
          <EcorideExitButtonIcon sx={{ fontSize: 20 }} />
          Logout
        </button>
      </div>
    </div>
  );
}

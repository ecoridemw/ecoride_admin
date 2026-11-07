import { ADMIN_APP_VERSION } from '../../utils/app-release';
import { InputControl } from '../../components/form-controls';
import { useEffect, useMemo, useState } from 'react';
import type { SvgIconProps } from '@mui/material/SvgIcon';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/data-page-primitives';
import OtpCodeInput, {
  OTP_LENGTH,
  formatOtpCountdown,
} from '../../components/otp-code-input';
import {
  clearAdminSessionStorage,
  requestAdminPasswordResetOtp,
  resetAdminPassword,
} from '../../api';
import { useAuth } from '../../context/auth-context';
import { getPasswordStrengthUI } from '../../utils/password-strength';
import logo from '@/assets/ecoride-logo.webp';
import {
  EcorideEmailIcon,
  EcoridePasswordIcon,
  EcoridePinIcon,
  EcorideFieldOnIcon,
  EcorideFieldOffIcon,
  EcorideBackButtonIcon,
} from '@/icons-barrel';

const OTP_RESEND_COOLDOWN_SECONDS = 30;
const OTP_EXPIRY_SECONDS = 5 * 60;

const EcorideIcon = () => (
  <img
    src={logo}
    alt="Ecoride"
    className="w-12 h-12 object-contain"
  />
);

const EmailIcon = (props: SvgIconProps) => (
  <EcorideEmailIcon
    sx={{ color: 'gray', fontSize: 20 }}
    {...props}
  />
);

const BackIcon = (props: SvgIconProps) => (
  <EcorideBackButtonIcon
    sx={{ color: 'gray', fontSize: 20 }}
    {...props}
  />
);

const LockIcon = (props: SvgIconProps) => (
  <EcoridePasswordIcon
    sx={{ color: 'gray', fontSize: 20 }}
    {...props}
  />
);

const PinIcon = (props: SvgIconProps) => (
  <EcoridePinIcon
    sx={{ color: 'gray', fontSize: 20 }}
    {...props}
  />
);

const EyeIcon = ({ open }: { open: boolean }) => (
  <>
    {open ? (
      <EcorideFieldOnIcon
        sx={{ color: 'gray', fontSize: 20 }}
      />
    ) : (
      <EcorideFieldOffIcon
        sx={{ color: 'gray', fontSize: 20 }}
      />
    )}
  </>
);

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(() =>
    Array(OTP_LENGTH).fill(''),
  );
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] =
    useState('');
  const [showNewPassword, setShowNewPassword] =
    useState(false);
  const [showConfirmPassword, setShowConfirmPassword] =
    useState(false);
  const [otpRequestedAt, setOtpRequestedAt] = useState<
    number | null
  >(null);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [isRequestingOtp, setIsRequestingOtp] =
    useState(false);
  const [isSubmittingReset, setIsSubmittingReset] =
    useState(false);
  const [isResetComplete, setIsResetComplete] =
    useState(false);
  const [currentTime, setCurrentTime] = useState(() =>
    Date.now(),
  );
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (!otpRequestedAt || isResetComplete) {
      return undefined;
    }

    setCurrentTime(Date.now());
    const timerId = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [otpRequestedAt, isResetComplete]);

  if (isAuthenticated) {
    return null;
  }

  const otpValue = otpDigits.join('');
  const resendAvailableInSeconds = otpRequestedAt
    ? Math.max(
        0,
        Math.ceil(
          (otpRequestedAt +
            OTP_RESEND_COOLDOWN_SECONDS * 1000 -
            currentTime) /
            1000,
        ),
      )
    : 0;
  const challengeExpiresInSeconds = otpRequestedAt
    ? Math.max(
        0,
        Math.ceil(
          (otpRequestedAt +
            OTP_EXPIRY_SECONDS * 1000 -
            currentTime) /
            1000,
        ),
      )
    : 0;
  const passwordStrength = useMemo(
    () => getPasswordStrengthUI(newPassword),
    [newPassword],
  );

  const requestOtp = async () => {
    if (!email.trim()) {
      setError('Please enter your admin email');
      return;
    }

    setIsRequestingOtp(true);
    setError('');

    try {
      await requestAdminPasswordResetOtp(email.trim());
      setOtpRequestedAt(Date.now());
      setOtpDigits(Array(OTP_LENGTH).fill(''));
      setNewPassword('');
      setConfirmPassword('');
      setInfoMessage(
        `We sent a 6-digit reset code to ${email.trim()}`,
      );
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(
          'Unable to send the password reset OTP right now',
        );
      }
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleResetPassword = async (
    event: React.FormEvent,
  ) => {
    event.preventDefault();
    setError('');

    if (!otpRequestedAt) {
      setError('Request a password reset OTP first');
      return;
    }

    if (challengeExpiresInSeconds <= 0) {
      setError(
        'This OTP has expired. Request a new one to continue',
      );
      return;
    }

    if (otpValue.length !== OTP_LENGTH) {
      setError('Enter the full 6-digit OTP');
      return;
    }

    if (!newPassword) {
      setError('Enter a new password');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('The password confirmation does not match');
      return;
    }

    setIsSubmittingReset(true);

    try {
      await resetAdminPassword({
        email: email.trim(),
        otpCode: otpValue,
        newPassword,
      });
      clearAdminSessionStorage();
      setIsResetComplete(true);
      setInfoMessage(
        'Password updated successfully. Sign in with your new password',
      );
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to reset the password right now');
      }
    } finally {
      setIsSubmittingReset(false);
    }
  };

  const resetRequestState = () => {
    setOtpRequestedAt(null);
    setOtpDigits(Array(OTP_LENGTH).fill(''));
    setNewPassword('');
    setConfirmPassword('');
    setError('');
    setInfoMessage('');
    setIsRequestingOtp(false);
    setIsSubmittingReset(false);
  };

  return (
    <div className="min-h-screen lg:flex flex">
      <div className="hidden lg:flex lg:w-[42%] p-10 xl:p-12 flex-col justify-between relative overflow-hidden">
        <div className="relative z-10">
          <div className="flex items-center gap-4 mb-6">
            <EcorideIcon />
            <div>
              <span className="text-3xl font-semibold text-white">
                Ecoride
              </span>
              <span className="text-white/80 text-xl ml-2">
                Admin
              </span>
            </div>
          </div>
          <p className="max-w-sm text-red-50/90 text-lg leading-relaxed">
            Reset admin access by changing your password
            using the OTP sent to your email
          </p>
        </div>

        <div className="relative z-10 space-y-5">
          <div className="flex items-start gap-4 rounded-[20px] border border-white/12 bg-white/10 p-4 backdrop-blur-md">
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
              <EmailIcon
                sx={{ color: 'white', fontSize: 24 }}
              />
            </div>
            <div>
              <h3 className="text-white font-semibold text-lg">
                Email-based recovery
              </h3>
              <p className="text-red-100 mt-1">
                Admins reset access from the email tied to
                their admin account
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4 rounded-[20px] border border-white/12 bg-white/10 p-4 backdrop-blur-md">
            <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
              <PinIcon
                sx={{ color: 'white', fontSize: 24 }}
              />
            </div>
            <div>
              <h3 className="text-white font-semibold text-lg">
                OTP protected
              </h3>
              <p className="text-red-100 mt-1">
                A password reset only completes after the
                6-digit OTP is verified
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <p className="text-red-100 text-sm">
            © 2026 Ecoride - Admin Portal v
            {ADMIN_APP_VERSION}. All rights reserved.
          </p>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center p-6 sm:p-6">
        <div className="w-full max-w-md">
          <div className="relative z-10 lg:hidden flex flex-col items-center justify-center mb-6 rounded-[20px] border border-white/15 bg-white/10 px-6 py-5 backdrop-blur-md">
            <img
              src={logo}
              alt="Ecoride"
              className="w-12 h-12 object-contain mb-1"
            />
            <div className="text-center">
              <span className="text-2xl font-semibold text-white block">
                Ecoride
              </span>
              <span className="text-white/80 text-xl block">
                Admin
              </span>
            </div>
          </div>

          <div className="border border-white/70 bg-white/95 rounded-[28px] shadow-[0_45px_120px_-55px_rgba(15,23,42,0.75)] backdrop-blur-xl p-6 sm:p-6">
            <div className="text-center mb-6">
              <PageHeader title="Forgot Password" />
              <p className="text-muted-foreground">
                {isResetComplete
                  ? 'Your admin password has been updated'
                  : otpRequestedAt
                    ? 'Enter the OTP and choose a new password'
                    : 'Request a password reset OTP for your admin account'}
              </p>
            </div>

            {error && (
              <div className="mb-4 p-4 bg-red-50 border border-red-100 rounded-xl">
                <p className="text-red-700 text-sm">
                  {error}
                </p>
              </div>
            )}

            {infoMessage && (
              <div className="mb-4 p-4 bg-green-50 border border-green-100 rounded-xl">
                <p className="text-green-700 text-sm">
                  {infoMessage}
                </p>
              </div>
            )}

            {isResetComplete ? (
              <div className="space-y-2">
                <div className="rounded-[24px] border border-green-100 bg-green-50 p-6 text-sm text-green-800">
                  Your password reset is complete. Return to
                  the sign-in screen and continue with your
                  new password.
                </div>
                <Link
                  to="/login"
                  className="btn-primary w-full inline-flex items-center justify-center gap-2"
                >
                  Back to sign in
                </Link>
              </div>
            ) : otpRequestedAt ? (
              <form
                onSubmit={handleResetPassword}
                className="space-y-2"
              >
                <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium text-slate-700">
                        OTP Entry
                      </p>
                      {/* <p className="text-xs text-slate-500 mt-1">Purpose: password reset</p> */}
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">
                        Timeout
                      </p>
                      <p className="text-sm font-semibold text-slate-900">
                        5 minutes
                      </p>
                    </div>
                  </div>

                  <div className="mt-4">
                    <OtpCodeInput
                      digits={otpDigits}
                      onDigitsChange={setOtpDigits}
                      autoFocusKey={otpRequestedAt}
                      disabled={isSubmittingReset}
                    />
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="text-slate-500">
                      {challengeExpiresInSeconds > 0
                        ? `This code expires in ${formatOtpCountdown(challengeExpiresInSeconds)}`
                        : 'This code has expired - please request a new one to continue'}
                    </div>
                    <button
                      type="button"
                      onClick={requestOtp}
                      disabled={
                        isRequestingOtp ||
                        resendAvailableInSeconds > 0
                      }
                      className="btn-blue inline-flex items-center rounded-full disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {isRequestingOtp
                        ? 'Resending...'
                        : resendAvailableInSeconds > 0
                          ? `Resend in ${formatOtpCountdown(resendAvailableInSeconds)}`
                          : 'Resend OTP'}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2 pt-2">
                    New password
                  </label>
                  <div className="relative">
                    <InputControl
                      type={
                        showNewPassword
                          ? 'text'
                          : 'password'
                      }
                      value={newPassword}
                      onChange={(event) =>
                        setNewPassword(event.target.value)
                      }
                      className="input-login"
                      style={{ paddingLeft: '2.6rem' }}
                      autoComplete="new-password"
                    />
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <LockIcon />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setShowNewPassword(
                          (previous) => !previous,
                        )
                      }
                      aria-label={
                        showNewPassword
                          ? 'Hide password'
                          : 'Show password'
                      }
                      className="absolute inset-y-0 right-0 pr-4 flex items-center hover:opacity-70 transition"
                    >
                      <EyeIcon open={showNewPassword} />
                    </button>
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="flex gap-2">
                      <div
                        className={`h-1.5 flex-1 rounded-full ${passwordStrength.score >= 1 ? 'bg-red-500' : 'bg-gray-200'}`}
                      ></div>
                      <div
                        className={`h-1.5 flex-1 rounded-full ${passwordStrength.score >= 2 ? 'bg-amber-500' : 'bg-gray-200'}`}
                      ></div>
                      <div
                        className={`h-1.5 flex-1 rounded-full ${passwordStrength.score >= 3 ? 'bg-green-500' : 'bg-gray-200'}`}
                      ></div>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Strength: {passwordStrength.label}
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Confirm new password
                  </label>
                  <div className="relative">
                    <InputControl
                      type={
                        showConfirmPassword
                          ? 'text'
                          : 'password'
                      }
                      value={confirmPassword}
                      onChange={(event) =>
                        setConfirmPassword(
                          event.target.value,
                        )
                      }
                      className="input-login"
                      style={{ paddingLeft: '2.6rem' }}
                      autoComplete="new-password"
                    />
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <LockIcon />
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(
                          (previous) => !previous,
                        )
                      }
                      aria-label={
                        showConfirmPassword
                          ? 'Hide password confirmation'
                          : 'Show password confirmation'
                      }
                      className="absolute inset-y-0 right-0 pr-4 flex items-center hover:opacity-70 transition"
                    >
                      <EyeIcon open={showConfirmPassword} />
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row pt-2">
                  <button
                    type="submit"
                    disabled={isSubmittingReset}
                    className="btn-login w-full inline-flex items-center justify-center gap-2"
                  >
                    {isSubmittingReset
                      ? 'Updating password...'
                      : 'Reset password'}
                  </button>
                  <button
                    type="button"
                    onClick={resetRequestState}
                    className="w-full rounded-[20px] border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    Use another email
                  </button>
                </div>
              </form>
            ) : (
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Email Address
                  </label>
                  <div className="relative">
                    <InputControl
                      type="email"
                      value={email}
                      onChange={(event) =>
                        setEmail(event.target.value)
                      }
                      className="input-login"
                      style={{ paddingLeft: '2.6rem' }}
                      autoComplete="email"
                    />
                    <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                      <EmailIcon />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={requestOtp}
                  disabled={isRequestingOtp}
                  className="btn-login w-full inline-flex items-center justify-center gap-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <PinIcon
                    sx={{ color: 'white', fontSize: 20 }}
                  />
                  {isRequestingOtp
                    ? 'Sending OTP...'
                    : 'Send reset OTP'}
                </button>

                <Link
                  to="/login"
                  className="w-full inline-flex gap-2 items-center justify-center rounded-[32px] border border-slate-200 px-3 py-2.5 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <BackIcon
                    sx={{ color: 'gray', fontSize: 20 }}
                  />
                  Back to sign in
                </Link>
              </div>
            )}
          </div>

          {/* <p className="mt-5 text-center text-base text-white/80">Ecoride Admin Portal v0.9.9.95</p> */}
        </div>
      </div>
    </div>
  );
}

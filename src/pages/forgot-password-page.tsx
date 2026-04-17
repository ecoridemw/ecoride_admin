import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import OtpCodeInput, { OTP_LENGTH, formatOtpCountdown } from '../components/otp-code-input';
import { clearAdminSessionStorage, requestAdminPasswordResetOtp, resetAdminPassword } from '../api';
import { useAuth } from '../context/auth-context';
import { getPasswordStrengthUI } from '../utils/password-strength';
import logo from '@/assets/ecoride.svg';
import background from '@/assets/background.png';

const OTP_RESEND_COOLDOWN_SECONDS = 30;
const OTP_EXPIRY_SECONDS = 5 * 60;

const EcorideIcon = () => (
  <img src={logo} alt="Ecoride" className="w-12 h-12 object-contain" />
);

const EmailIcon = () => (
  <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M16 12a4 4 0 10-8 0 4 4 0 008 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-9 9m4.5-1.206a8.959 8.959 0 01-4.5 1.207" />
  </svg>
);

const LockIcon = () => (
  <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
  </svg>
);

const EyeIcon = ({ open }: { open: boolean }) => (
  <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
    {open ? (
      <>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
      </>
    ) : (
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
    )}
  </svg>
);

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(''));
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [otpRequestedAt, setOtpRequestedAt] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [infoMessage, setInfoMessage] = useState('');
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);
  const [isSubmittingReset, setIsSubmittingReset] = useState(false);
  const [isResetComplete, setIsResetComplete] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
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
    ? Math.max(0, Math.ceil(((otpRequestedAt + (OTP_RESEND_COOLDOWN_SECONDS * 1000)) - currentTime) / 1000))
    : 0;
  const challengeExpiresInSeconds = otpRequestedAt
    ? Math.max(0, Math.ceil(((otpRequestedAt + (OTP_EXPIRY_SECONDS * 1000)) - currentTime) / 1000))
    : 0;
  const passwordStrength = useMemo(() => getPasswordStrengthUI(newPassword), [newPassword]);

  const requestOtp = async () => {
    if (!email.trim()) {
      setError('Please enter your admin email.');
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
      setInfoMessage(`We sent a 6-digit reset code to ${email.trim()}.`);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to send the password reset OTP right now.');
      }
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleResetPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');

    if (!otpRequestedAt) {
      setError('Request a password reset OTP first.');
      return;
    }

    if (challengeExpiresInSeconds <= 0) {
      setError('This OTP has expired. Request a new one to continue.');
      return;
    }

    if (otpValue.length !== OTP_LENGTH) {
      setError('Enter the full 6-digit OTP.');
      return;
    }

    if (!newPassword) {
      setError('Enter a new password.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('The password confirmation does not match.');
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
      setInfoMessage('Password updated successfully. Sign in with your new password.');
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to reset the password right now.');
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
    <div className="relative min-h-screen overflow-hidden">
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img src={background} alt="" className="w-full h-full object-cover" aria-hidden="true" />
      </div>

      <div className="relative z-10 min-h-screen lg:flex flex">
        <div className="hidden lg:flex lg:w-[42%] p-10 xl:p-12 flex-col justify-between relative overflow-hidden">
          <div className="relative z-10">
            <div className="flex items-center gap-4 mb-6">
              <EcorideIcon />
              <div>
                <span className="text-3xl font-bold text-white">Ecoride</span>
                <span className="text-white/80 text-xl ml-2">Admin</span>
              </div>
            </div>
            <p className="max-w-sm text-red-50/90 text-lg leading-relaxed">Reset admin access with the same OTP-backed flow used by the rest of the platform.</p>
          </div>

          <div className="relative z-10 space-y-5">
            <div className="flex items-start gap-4 rounded-[20px] border border-white/12 bg-white/10 p-4 backdrop-blur-md">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 11c0-1.657 1.343-3 3-3h1V7a4 4 0 10-8 0v1h1c1.657 0 3 1.343 3 3zm0 0v3m-6 7h12a2 2 0 002-2v-7a2 2 0 00-2-2H6a2 2 0 00-2 2v7a2 2 0 002 2z" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-semibold text-lg">Email-based recovery</h3>
                <p className="text-red-100 mt-1">Admins reset access from the email tied to their admin account.</p>
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-[20px] border border-white/12 bg-white/10 p-4 backdrop-blur-md">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-semibold text-lg">OTP protected</h3>
                <p className="text-red-100 mt-1">A password reset only completes after the 6-digit OTP is verified.</p>
              </div>
            </div>
          </div>

          <div className="relative z-10">
            <p className="text-red-100 text-sm">© 2026 Ecoride. All rights reserved.</p>
          </div>
        </div>

        <div className="flex-1 flex items-center justify-center p-6 sm:p-6">
          <div className="w-full max-w-md">
            <div className="relative z-10 lg:hidden flex flex-col items-center justify-center mb-6 rounded-[20px] border border-white/15 bg-white/10 px-6 py-5 backdrop-blur-md">
              <img src={logo} alt="Ecoride" className="w-12 h-12 object-contain mb-1" />
              <div className="text-center">
                <span className="text-2xl font-bold text-white block">Ecoride</span>
                <span className="text-white/80 text-xl block">Admin</span>
              </div>
            </div>

            <div className="border border-white/70 bg-white/95 rounded-[28px] shadow-[0_45px_120px_-55px_rgba(15,23,42,0.75)] backdrop-blur-xl p-6 sm:p-6">
              <div className="text-center mb-6">
                <h1 className="text-2xl sm:text-xl font-bold text-gray-900">Forgot password</h1>
                <p className="text-gray-500">
                  {isResetComplete
                    ? 'Your admin password has been updated.'
                    : otpRequestedAt
                      ? 'Enter the OTP and choose a new password.'
                      : 'Request a password reset OTP for your admin account.'}
                </p>
              </div>

              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-xl">
                  <p className="text-red-700 text-sm">{error}</p>
                </div>
              )}

              {infoMessage && (
                <div className="mb-6 p-4 bg-green-50 border border-green-100 rounded-xl">
                  <p className="text-green-700 text-sm">{infoMessage}</p>
                </div>
              )}

              {isResetComplete ? (
                <div className="space-y-4">
                  <div className="rounded-[24px] border border-green-100 bg-green-50 p-6 text-sm text-green-800">
                    Your password reset is complete. Return to the sign-in screen and continue with your new password.
                  </div>
                  <Link to="/login" className="btn-primary w-full inline-flex items-center justify-center gap-2">
                    Back to sign in
                  </Link>
                </div>
              ) : otpRequestedAt ? (
                <form onSubmit={handleResetPassword} className="space-y-4">
                  <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-6">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-medium text-slate-700">One-time password</p>
                        <p className="text-xs text-slate-500 mt-1">Purpose: password reset</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Timeout</p>
                        <p className="text-sm font-semibold text-slate-900">5 minutes</p>
                      </div>
                    </div>

                    <div className="mt-5">
                      <OtpCodeInput
                        digits={otpDigits}
                        onDigitsChange={setOtpDigits}
                        autoFocusKey={otpRequestedAt}
                        disabled={isSubmittingReset}
                      />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
                      <div className="text-slate-500">
                        {challengeExpiresInSeconds > 0
                          ? `This code expires in ${formatOtpCountdown(challengeExpiresInSeconds)}.`
                          : 'This code has expired. Request a new one to continue.'}
                      </div>
                      <button
                        type="button"
                        onClick={requestOtp}
                        disabled={isRequestingOtp || resendAvailableInSeconds > 0}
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
                    <label className="block text-sm font-medium text-gray-700 mb-2">New password</label>
                    <div className="relative">
                      <input
                        type={showNewPassword ? 'text' : 'password'}
                        value={newPassword}
                        onChange={(event) => setNewPassword(event.target.value)}
                        className="input w-full pr-4"
                        style={{ paddingLeft: '2.6rem' }}
                        autoComplete="new-password"
                      />
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <LockIcon />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowNewPassword((previous) => !previous)}
                        aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                        className="absolute inset-y-0 right-0 pr-4 flex items-center hover:opacity-70 transition"
                      >
                        <EyeIcon open={showNewPassword} />
                      </button>
                    </div>
                    <div className="mt-3 space-y-2">
                      <div className="flex gap-2">
                        <div className={`h-1.5 flex-1 rounded-full ${passwordStrength.score >= 1 ? 'bg-red-500' : 'bg-gray-200'}`}></div>
                        <div className={`h-1.5 flex-1 rounded-full ${passwordStrength.score >= 2 ? 'bg-amber-500' : 'bg-gray-200'}`}></div>
                        <div className={`h-1.5 flex-1 rounded-full ${passwordStrength.score >= 3 ? 'bg-green-500' : 'bg-gray-200'}`}></div>
                      </div>
                      <p className="text-xs text-gray-500">Strength: {passwordStrength.label}</p>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Confirm new password</label>
                    <div className="relative">
                      <input
                        type={showConfirmPassword ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(event) => setConfirmPassword(event.target.value)}
                        className="input w-full pr-4"
                        style={{ paddingLeft: '2.6rem' }}
                        autoComplete="new-password"
                      />
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <LockIcon />
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((previous) => !previous)}
                        aria-label={showConfirmPassword ? 'Hide password confirmation' : 'Show password confirmation'}
                        className="absolute inset-y-0 right-0 pr-4 flex items-center hover:opacity-70 transition"
                      >
                        <EyeIcon open={showConfirmPassword} />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3 sm:flex-row">
                    <button
                      type="submit"
                      disabled={isSubmittingReset}
                      className="btn-primary w-full inline-flex items-center justify-center gap-2"
                    >
                      {isSubmittingReset ? 'Updating password...' : 'Reset password'}
                    </button>
                    <button
                      type="button"
                      onClick={resetRequestState}
                      className="w-full rounded-[20px] border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      Use another email
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">Admin email</label>
                    <div className="relative">
                      <input
                        type="email"
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                        className="input pl-12 w-full"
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
                    className="btn-primary w-full inline-flex items-center justify-center gap-2"
                  >
                    {isRequestingOtp ? 'Sending OTP...' : 'Send reset OTP'}
                  </button>

                  <Link
                    to="/login"
                    className="w-full inline-flex items-center justify-center rounded-[20px] border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                  >
                    Back to sign in
                  </Link>
                </div>
              )}
            </div>

            <p className="mt-5 text-center text-base text-white/80">Ecoride Admin Portal v0.9.0.11</p>
          </div>
        </div>
      </div>
    </div>
  );
}
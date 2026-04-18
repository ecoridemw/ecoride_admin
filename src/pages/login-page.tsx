import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import OtpCodeInput, { OTP_LENGTH, formatOtpCountdown } from '../components/otp-code-input';
import { useAuth } from '../context/auth-context';
import type { AdminLoginChallenge } from '../types';
import logo from '@/assets/ecoride.svg';
import background from '@/assets/background.png';
import { EcorideEmailIcon, 
  EcoridePasswordIcon, EcorideNotificationsActiveIcon,
  EcorideFieldOnIcon, EcorideFieldOffIcon,
  EcorideForwardIcon, EcorideDashboardIcon } from '@/icons-barrel';

// Icons as Image components
const EcorideIcon = () => (
  <img src={logo} alt="Ecoride" className="w-12 h-12 object-contain" />
);

const EmailIcon = (props: any) => (
  <EcorideEmailIcon sx={{ color: 'gray', fontSize: 20 }} {...props} />
);

const ForwardIcon = (props: any) => (
  <EcorideForwardIcon sx={{ color: 'gray', fontSize: 20 }} {...props} />
);

const LockIcon = (props: any) => (
  <EcoridePasswordIcon sx={{ color: 'gray', fontSize: 20 }} {...props} />
);

const EyeIcon = ({ open }: { open: boolean }) => (
  <>{open ? <EcorideFieldOnIcon sx={{ color: 'gray', fontSize: 20 }} /> : <EcorideFieldOffIcon sx={{ color: 'gray', fontSize: 20 }} />}</>
);

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(() => Array(OTP_LENGTH).fill(''));
  const [loginChallenge, setLoginChallenge] = useState<AdminLoginChallenge | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [currentTime, setCurrentTime] = useState(() => Date.now());
  const { login, verifyLoginOtp, resendLoginOtp, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (!loginChallenge) {
      return undefined;
    }

    setCurrentTime(Date.now());
    const timerId = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [loginChallenge]);

  if (isAuthenticated) {
    return null;
  }

  const otpValue = otpDigits.join('');
  const resendAvailableInSeconds = loginChallenge
    ? Math.max(0, Math.ceil((new Date(loginChallenge.resendAvailableAt).getTime() - currentTime) / 1000))
    : 0;
  const challengeExpiresInSeconds = loginChallenge
    ? Math.max(0, Math.ceil((new Date(loginChallenge.expiresAt).getTime() - currentTime) / 1000))
    : 0;
  const challengeDestination = loginChallenge?.deliveryDestination ?? email.trim();

  const resetOtpDigits = () => {
    setOtpDigits(Array(OTP_LENGTH).fill(''));
  };

  const resetLoginChallenge = () => {
    setLoginChallenge(null);
    resetOtpDigits();
    setPassword('');
    setShowPassword(false);
    setIsLoading(false);
    setIsResending(false);
    setCurrentTime(Date.now());
  };

  const handleCredentialSubmit = async () => {
    if (!email.trim()) {
      setError('Please enter your email');
      return;
    }

    if (!password) {
      setError('Please enter your password');
      return;
    }

    setIsLoading(true);

    try {
      const result = await login(email.trim(), password);

      if (result.status === 'authenticated') {
        navigate('/');
        return;
      }

      setLoginChallenge(result.challenge);
      resetOtpDigits();
      setPassword('');
      setShowPassword(false);
      setCurrentTime(Date.now());
      setError('');
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Login failed. Please check your credentials');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpSubmit = async () => {
    if (!loginChallenge) {
      return;
    }

    if (challengeExpiresInSeconds <= 0) {
      setError('This OTP has expired. Sign in again to request a new code');
      return;
    }

    if (otpValue.length !== OTP_LENGTH) {
      setError('Enter the full 6-digit OTP');
      return;
    }

    setIsLoading(true);

    try {
      await verifyLoginOtp(loginChallenge.challengeToken, otpValue);
      navigate('/');
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('OTP verification failed. Please try again');
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!loginChallenge || resendAvailableInSeconds > 0 || challengeExpiresInSeconds <= 0) {
      return;
    }

    setIsResending(true);
    setError('');

    try {
      const refreshedChallenge = await resendLoginOtp(loginChallenge.challengeToken);
      setLoginChallenge(refreshedChallenge);
      resetOtpDigits();
      setCurrentTime(Date.now());
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to resend the OTP right now');
      }
    } finally {
      setIsResending(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (loginChallenge) {
      await handleOtpSubmit();
      return;
    }

    await handleCredentialSubmit();
  };

  return (
    <div className="relative min-h-screen overflow-hidden">
      {/* Background layer */}
      <div className="fixed inset-0 z-0 pointer-events-none">
        <img
          src={background}
          alt=""
          className="w-full h-full object-cover"
          aria-hidden="true"
        />
      </div>

      {/* Foreground layer */}
      <div className="relative z-10 min-h-screen lg:flex flex">
        {/* Left Panel - Branding */}
        <div className="hidden lg:flex lg:w-[42%] p-10 xl:p-12 flex-col justify-between relative overflow-hidden">

          <div className="relative z-10">
            <div className="flex items-center gap-4 mb-6">
              <EcorideIcon />
              <div>
                <span className="text-3xl font-bold text-white">Ecoride</span>
                <span className="text-white/80 text-xl ml-2">Admin</span>
              </div>
            </div>
            <p className="max-w-sm text-red-50/90 text-lg leading-relaxed">Manage approvals, live operations, and reporting from one calmer control room</p>
          </div>

          <div className="relative z-10 space-y-5">
            <div className="flex items-start gap-4 rounded-[20px] border border-white/12 bg-white/10 p-4 backdrop-blur-md">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-semibold text-lg">Driver Management</h3>
                <p className="text-red-100 mt-1">Approve, monitor, and manage drivers</p>
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-[20px] border border-white/12 bg-white/10 p-4 backdrop-blur-md">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                <EcorideDashboardIcon sx={{ color: 'white', fontSize: 24 }} />
              </div>
              <div>
                <h3 className="text-white font-semibold text-lg">Analytics Dashboard</h3>
                <p className="text-red-100 mt-1">Real-time insights and reports on driver behavior</p>
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-[20px] border border-white/12 bg-white/10 p-4 backdrop-blur-md">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                <EcorideNotificationsActiveIcon sx={{ color: 'white', fontSize: 24 }} />
              </div>
              <div>
                <h3 className="text-white font-semibold text-lg">Real-time Notifications</h3>
                <p className="text-red-100 mt-1">Instant alerts for pending approvals of new registrants</p>
              </div>
            </div>
          </div>

          <div className="relative z-10">
            <p className="text-red-100 text-sm">© 2026 Ecoride - Admin Portal v0.9.1.0. All rights reserved.</p>
          </div>
        </div>

        {/* Right Panel - Login Form */}
        <div className="flex-1 flex items-center justify-center p-6 sm:p-6">
          <div className="w-full max-w-md">
            {/* Mobile Logo */}
            <div className="relative z-10 lg:hidden flex flex-col items-center justify-center mb-6 rounded-[20px] border border-white/15 bg-white/10 px-6 py-5 backdrop-blur-md">
              <img src={logo} alt="Ecoride" className="w-12 h-12 object-contain mb-1" />
              <div className="text-center">
                <span className="text-2xl font-bold text-white block">Ecoride</span>
                <span className="text-white/80 text-xl block">Admin</span>
              </div>
            </div>

            <div className="border border-white/70 bg-white/95 rounded-[28px] shadow-[0_45px_120px_-55px_rgba(15,23,42,0.75)] backdrop-blur-xl p-6 sm:p-6">
              <div className="text-center mb-6">
                <h1 className="text-2xl sm:text-xl font-bold text-gray-900">Admin Portal</h1>
                {loginChallenge ? (
                  <div className="space-y-2">
                    <p className="text-gray-600 pb-2">
                      Verify your login attempt by entering the OTP we sent to <span className="font-medium text-gray-900">{challengeDestination}</span>
                    </p>
                    <div className="inline-flex items-center gap-2 rounded-full border border-primary-100 bg-primary-50 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-primary-700">
                      <span>Code expires in {formatOtpCountdown(challengeExpiresInSeconds)}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-gray-500">Sign in to manage your fleet</p>
                )}
              </div>

              {error && (
                <div className="mb-4 p-4 bg-red-50 border border-red-100 rounded-xl">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center flex-shrink-0">
                      <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                    <p className="text-red-700 text-sm">{error}</p>
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-2">
                {loginChallenge ? (
                  <>
                    <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-4">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-700">OTP Entry</p>
                          {/* <p className="text-xs text-slate-500 mt-1">Purpose: login</p> */}
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Timeout</p>
                          <p className="text-sm font-semibold text-slate-900">5 minutes</p>
                        </div>
                      </div>

                      <div className="mt-4">
                        <OtpCodeInput
                          digits={otpDigits}
                          onDigitsChange={setOtpDigits}
                          autoFocusKey={loginChallenge.challengeToken}
                          disabled={isLoading || challengeExpiresInSeconds <= 0}
                        />
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="text-slate-500">
                          {challengeExpiresInSeconds > 0
                            ? `This code expires in ${formatOtpCountdown(challengeExpiresInSeconds)}`
                            : 'This code has expired. Sign in again to request a new one'}
                        </div>
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={isResending || resendAvailableInSeconds > 0 || challengeExpiresInSeconds <= 0}
                          className="btn-blue inline-flex items-center rounded-full disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isResending
                            ? 'Resending...'
                            : resendAvailableInSeconds > 0
                              ? `Resend in ${formatOtpCountdown(resendAvailableInSeconds)}`
                              : 'Resend OTP'}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row mb-2 pt-2">
                      <button
                        type="submit"
                        disabled={isLoading || challengeExpiresInSeconds <= 0}
                        className="btn-login w-full flex items-center justify-center gap-2"
                      >
                        {isLoading ? (
                          <>
                            <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></div>
                            <span>Verifying OTP...</span>
                          </>
                        ) : (
                          'Verify OTP'
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={resetLoginChallenge}
                        className="w-full rounded-[30px] border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                      >
                        Use another email
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Email Address
                      </label>
                      <div className="relative">
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="input-login"
                          style={{ paddingLeft: '2.6rem' }}
                          placeholder=""
                          autoComplete="email"
                        />
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <EmailIcon />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Password
                      </label>
                      <div className="relative">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="input-login"
                          style={{ paddingLeft: '2.6rem' }}
                          placeholder=""
                          autoComplete="current-password"
                        />
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <LockIcon />
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute inset-y-0 right-0 pr-4 flex items-center hover:opacity-70 transition"
                        >
                          <EyeIcon open={showPassword} />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-end">
                      <Link
                        to="/forgot-password"
                        className="text-sm font-medium text-primary-600 transition hover:text-primary-700"
                      >
                        Forgot password?
                      </Link>
                    </div>

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="btn-login w-full inline-flex items-center justify-center gap-2"
                    >
                      {isLoading ? (
                        <>
                          <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></div>
                          <span>Signing in...</span>
                        </>
                      ) : (
                        <>
                        <ForwardIcon sx={{ color: 'white', fontSize: 20 }} />
                        Sign In
                        </>
                      )}
                    </button>
                  </>
                )}
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

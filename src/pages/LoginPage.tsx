import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import type { AdminLoginChallenge } from '../types';
import logo from '@/assets/ecoride.svg';
import background from '@/assets/background.png';

const OTP_LENGTH = 6;

function formatCountdown(totalSeconds: number) {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

// Icons as Image components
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
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);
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

  const focusOtpInput = (index: number) => {
    window.requestAnimationFrame(() => {
      otpInputRefs.current[index]?.focus();
      otpInputRefs.current[index]?.select();
    });
  };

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

  const applyOtpString = (value: string) => {
    const digits = value.replace(/\D/g, '').slice(0, OTP_LENGTH).split('');
    const nextDigits = Array.from({ length: OTP_LENGTH }, (_, index) => digits[index] ?? '');
    setOtpDigits(nextDigits);

    const nextFocusIndex = Math.min(digits.length, OTP_LENGTH - 1);
    focusOtpInput(nextFocusIndex);
  };

  const handleOtpChange = (index: number, value: string) => {
    const digitsOnly = value.replace(/\D/g, '');

    if (digitsOnly.length > 1) {
      applyOtpString(digitsOnly);
      return;
    }

    const nextDigits = [...otpDigits];
    nextDigits[index] = digitsOnly;
    setOtpDigits(nextDigits);

    if (digitsOnly && index < OTP_LENGTH - 1) {
      focusOtpInput(index + 1);
    }
  };

  const handleOtpKeyDown = (index: number, event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace') {
      event.preventDefault();
      const nextDigits = [...otpDigits];

      if (nextDigits[index]) {
        nextDigits[index] = '';
        setOtpDigits(nextDigits);
        return;
      }

      if (index > 0) {
        nextDigits[index - 1] = '';
        setOtpDigits(nextDigits);
        focusOtpInput(index - 1);
      }
      return;
    }

    if (event.key === 'ArrowLeft' && index > 0) {
      event.preventDefault();
      focusOtpInput(index - 1);
      return;
    }

    if (event.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      event.preventDefault();
      focusOtpInput(index + 1);
    }
  };

  const handleOtpPaste = (event: React.ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    applyOtpString(event.clipboardData.getData('text'));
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
      focusOtpInput(0);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Login failed. Please check your credentials.');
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
      setError('This OTP has expired. Sign in again to request a new code.');
      return;
    }

    if (otpValue.length !== OTP_LENGTH) {
      setError('Enter the full 6-digit OTP.');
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
        setError('OTP verification failed. Please try again.');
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
      focusOtpInput(0);
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to resend the OTP right now.');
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
            <p className="max-w-sm text-red-50/90 text-lg leading-relaxed">Manage approvals, live operations, and reporting from one calmer control room.</p>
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
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-semibold text-lg">Analytics Dashboard</h3>
                <p className="text-red-100 mt-1">Real-time insights and reports on driver behavior</p>
              </div>
            </div>

            <div className="flex items-start gap-4 rounded-[20px] border border-white/12 bg-white/10 p-4 backdrop-blur-md">
              <div className="w-12 h-12 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <div>
                <h3 className="text-white font-semibold text-lg">Real-time Notifications</h3>
                <p className="text-red-100 mt-1">Instant alerts for pending approvals of new registrants</p>
              </div>
            </div>
          </div>

          <div className="relative z-10">
            <p className="text-red-100 text-sm">© 2025 Ecoride. All rights reserved.</p>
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
                  <div className="mt-3 space-y-2">
                    <p className="text-gray-600">
                      Verify your login attempt by entering the OTP we sent to <span className="font-medium text-gray-900">{challengeDestination}</span>
                    </p>
                    <div className="inline-flex items-center gap-2 rounded-full border border-primary-100 bg-primary-50 px-4 py-2 text-xs font-semibold uppercase tracking-[0.24em] text-primary-700">
                      <span>Code expires in {formatCountdown(challengeExpiresInSeconds)}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-gray-500 mt-2">Sign in to manage your fleet</p>
                )}
              </div>

              {error && (
                <div className="mb-6 p-4 bg-red-50 border border-red-100 rounded-xl">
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

              <form onSubmit={handleSubmit} className="space-y-4">
                {loginChallenge ? (
                  <>
                    <div className="rounded-[24px] border border-slate-200 bg-slate-50 p-6">
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-medium text-slate-700">One-time password</p>
                          <p className="text-xs text-slate-500 mt-1">Purpose: login</p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500">Timeout</p>
                          <p className="text-sm font-semibold text-slate-900">5 minutes</p>
                        </div>
                      </div>

                      <div className="mt-5 grid grid-cols-6 gap-2 sm:gap-3">
                        {otpDigits.map((digit, index) => (
                          <input
                            key={index}
                            ref={(node) => {
                              otpInputRefs.current[index] = node;
                            }}
                            type="text"
                            inputMode="numeric"
                            autoComplete="one-time-code"
                            maxLength={OTP_LENGTH}
                            value={digit}
                            onChange={(event) => handleOtpChange(index, event.target.value)}
                            onKeyDown={(event) => handleOtpKeyDown(index, event)}
                            onPaste={handleOtpPaste}
                            className="h-12 w-full min-w-0 rounded-[18px] border border-slate-200 bg-white px-0 text-center text-lg font-semibold text-slate-900 outline-none transition focus:border-primary-500 focus:bg-primary-50/40 focus:shadow-[0_0_0_4px_rgba(239,68,68,0.12)] sm:h-16 sm:rounded-[20px] sm:text-xl"
                            aria-label={`OTP digit ${index + 1}`}
                          />
                        ))}
                      </div>

                      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm">
                        <div className="text-slate-500">
                          {challengeExpiresInSeconds > 0
                            ? `This code expires in ${formatCountdown(challengeExpiresInSeconds)}.`
                            : 'This code has expired. Sign in again to request a new one.'}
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
                              ? `Resend in ${formatCountdown(resendAvailableInSeconds)}`
                              : 'Resend OTP'}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row">
                      <button
                        type="submit"
                        disabled={isLoading || challengeExpiresInSeconds <= 0}
                        className="btn-primary w-full flex items-center justify-center gap-2"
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
                        className="w-full rounded-[20px] border border-slate-200 px-5 py-3 text-sm font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
                      >
                        Use another email
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Email address
                      </label>
                      <div className="relative">
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="input pl-12 w-full"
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
                          className="input w-full pr-4"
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

                    <button
                      type="submit"
                      disabled={isLoading}
                      className="btn-primary w-full inline-flex items-center justify-center gap-2"
                    >
                      {isLoading ? (
                        <>
                          <div className="spinner" style={{ width: 20, height: 20, borderWidth: 2 }}></div>
                          <span>Signing in...</span>
                        </>
                      ) : (
                        <>
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m0 0l-6-6m6 6l-6 6" />
                        </svg>
                        Sign In
                        </>
                      )}
                    </button>
                  </>
                )}
              </form>
            </div>

            <p className="mt-5 text-center text-base text-white/80">
              Ecoride Admin Portal v0.9.0.3
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

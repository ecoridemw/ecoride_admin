import { ADMIN_APP_VERSION } from '../../utils/app-release';
import { InputControl } from '../../components/form-controls';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/data-page-primitives';
import OtpCodeInput, {
  OTP_LENGTH,
  formatOtpCountdown,
} from '../../components/otp-code-input';
import { isCorporatePortal } from '../../config/portal-scope';
import { useAuth } from '../../context/auth-context';
import type { AdminLoginChallenge } from '../../types';
import logo from '@/assets/ecoride-logo.webp';
import adminBackground from '@/assets/background.webp';
import corporateBackground from '@/assets/background-corporate.webp';
import {
  EcorideFieldOnIcon,
  EcorideFieldOffIcon,
  EcorideForwardIcon,
} from '@/icons-barrel';

// Icons as Image components
const EcorideIcon = () => (
  <img
    src={logo}
    alt="Ecoride"
    className="w-16 h-16 object-contain"
  />
);

const INPUT_LABEL_CLASS =
  'block text-xs font-semibold text-foreground mb-1.5';

// const EmailIcon = (props: any) => (
//   <EcorideEmailIcon sx={{ color: 'gray', fontSize: 16 }} {...props} />
// );

const ForwardIcon = () => (
  <EcorideForwardIcon
    sx={{ color: 'white', fontSize: 16 }}
  />
);

// const LockIcon = (props: any) => (
//   <EcoridePasswordIcon sx={{ color: 'gray', fontSize: 16 }} {...props} />
// );

const EyeIcon = ({ open }: { open: boolean }) => (
  <>
    {open ? (
      <EcorideFieldOnIcon
        sx={{ color: 'currentColor', fontSize: 16 }}
      />
    ) : (
      <EcorideFieldOffIcon
        sx={{ color: 'currentColor', fontSize: 16 }}
      />
    )}
  </>
);

export default function LoginPage() {
  const portalName = isCorporatePortal
    ? 'Corporate'
    : 'Admin';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [otpDigits, setOtpDigits] = useState<string[]>(() =>
    Array(OTP_LENGTH).fill(''),
  );
  const [loginChallenge, setLoginChallenge] =
    useState<AdminLoginChallenge | null>(null);
  const [
    pendingExistingChallenge,
    setPendingExistingChallenge,
  ] = useState<AdminLoginChallenge | null>(null);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [currentTime, setCurrentTime] = useState(() =>
    Date.now(),
  );
  const {
    login,
    verifyLoginOtp,
    resendLoginOtp,
    isAuthenticated,
  } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const activeChallenge =
    loginChallenge ?? pendingExistingChallenge;

  useEffect(() => {
    if (!activeChallenge) {
      return undefined;
    }

    setCurrentTime(Date.now());
    const timerId = window.setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => window.clearInterval(timerId);
  }, [activeChallenge]);

  if (isAuthenticated) {
    return null;
  }

  const otpValue = otpDigits.join('');
  const resendAvailableInSeconds = activeChallenge
    ? Math.max(
        0,
        Math.ceil(
          (new Date(
            activeChallenge.resendAvailableAt,
          ).getTime() -
            currentTime) /
            1000,
        ),
      )
    : 0;
  const challengeExpiresInSeconds = activeChallenge
    ? Math.max(
        0,
        Math.ceil(
          (new Date(activeChallenge.expiresAt).getTime() -
            currentTime) /
            1000,
        ),
      )
    : 0;
  const challengeDestination =
    activeChallenge?.deliveryDestination ?? email.trim();

  const resetOtpDigits = () => {
    setOtpDigits(Array(OTP_LENGTH).fill(''));
  };

  const resetLoginChallenge = () => {
    setLoginChallenge(null);
    setPendingExistingChallenge(null);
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

      if (result.challenge.usesExistingOtp) {
        setPendingExistingChallenge(result.challenge);
        setLoginChallenge(null);
      } else {
        setLoginChallenge(result.challenge);
        setPendingExistingChallenge(null);
      }
      resetOtpDigits();
      setPassword('');
      setShowPassword(false);
      setCurrentTime(Date.now());
      setError('');
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(
          'Login failed. Please check your credentials',
        );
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
      setError(
        'This OTP has expired. Sign in again to request a new code',
      );
      return;
    }

    if (otpValue.length !== OTP_LENGTH) {
      setError('Enter the full 6-digit OTP');
      return;
    }

    setIsLoading(true);

    try {
      await verifyLoginOtp(
        loginChallenge.challengeToken,
        otpValue,
      );
      navigate('/');
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError(
          'OTP verification failed. Please try again',
        );
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyExistingOtp = () => {
    if (
      !pendingExistingChallenge ||
      challengeExpiresInSeconds <= 0
    ) {
      return;
    }

    setLoginChallenge(pendingExistingChallenge);
    setPendingExistingChallenge(null);
    setError('');
    setCurrentTime(Date.now());
  };

  const handleResendOtp = async () => {
    if (!loginChallenge || resendAvailableInSeconds > 0) {
      return;
    }

    setIsResending(true);
    setError('');

    try {
      const refreshedChallenge = await resendLoginOtp(
        loginChallenge.challengeToken,
      );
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

  // the login page is a two-panel layout with branding on the left and the login form on the right
  return (
    <div className="relative isolate flex min-h-screen flex-col bg-muted p-3 text-foreground md:p-4 lg:flex-row">
      {/* Inset branding card */}
      <div className="relative hidden min-h-[calc(100vh-2rem)] flex-col justify-between overflow-hidden rounded-[24px] bg-[#17202e] p-12 text-white lg:flex lg:w-1/2 lg:shrink-0 xl:p-16">
        <img
          src={
            isCorporatePortal
              ? corporateBackground
              : adminBackground
          }
          alt=""
          aria-hidden="true"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="relative z-10 flex items-center gap-2">
          <EcorideIcon />
          <div>
            <span className="block font-poppins text-4xl font-semibold tracking-tight">
              ecoride
            </span>
            <span className="text-sm text-slate-200">
              {portalName} portal
            </span>
          </div>
        </div>

        <div className="relative z-10 mt-16">
          <div className="mb-6 h-1 w-8 rounded-full bg-[var(--brand)]" />
          <h2 className="max-w-md text-2xl font-semibold leading-snug tracking-tight xl:text-3xl">
            {isCorporatePortal
              ? 'Your team has places to be.'
              : 'Keep the day moving.'}
          </h2>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-200">
            {isCorporatePortal
              ? 'Arrange rides for your team and keep track of travel spending.'
              : 'See how rides are going and help drivers get on the road.'}
          </p>
          <p className="mt-12 text-sm leading-relaxed text-slate-50">
            © 2026 Ecoride · {portalName} Portal v
            {ADMIN_APP_VERSION}. All rights reserved.
          </p>
        </div>
      </div>

      {/* Right Panel - Login Form */}
      <div className="relative flex flex-1 items-center justify-center px-4 py-10 sm:p-12 lg:p-16">
        <div className="w-full max-w-[380px]">
          {/* Mobile Logo */}
          <div className="mb-10 flex items-center gap-2 lg:hidden">
            <img
              src={logo}
              alt="Ecoride"
              className="w-12 h-12 object-contain"
            />
            <div className="text-start">
              <span className="text-2xl font-semibold text-foreground block font-poppins">
                Ecoride
              </span>
              <span className="text-muted-foreground text-sm block">
                {portalName}
              </span>
            </div>
          </div>

          <div className="w-full">
            <div className="mb-8">
              {!loginChallenge ? (
                <PageHeader
                  title={`Ecoride ${portalName} Portal`}
                  subtitle="Sign in to continue to your workspace."
                  props={{
                    className: '!text-2xl text-foreground',
                  }}
                  microProps={{
                    className:
                      'mt-2 text-muted-foreground text-sm',
                  }}
                  align="left"
                />
              ) : (
                <PageHeader
                  title={`Ecoride ${portalName} Portal`}
                  subtitle={`Verify your login attempt by entering the OTP we sent to ${challengeDestination}`}
                  props={{
                    className: '!text-2xl text-foreground',
                  }}
                  microProps={{
                    className:
                      'mt-2 text-muted-foreground text-sm',
                  }}
                  align="left"
                />
              )}
            </div>

            {pendingExistingChallenge && (
              <div className="mb-4 rounded-[12px] border border-red-100 bg-red-50 p-4">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-[12px] bg-red-100">
                      <svg
                        className="h-5 w-5 text-red-600"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                        aria-hidden="true"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                        />
                      </svg>
                    </div>
                    <p className="text-sm text-red-700">
                      An OTP has already been sent.{' '}
                      {resendAvailableInSeconds > 0
                        ? `You can request a new code in ${resendAvailableInSeconds} ${
                            resendAvailableInSeconds === 1
                              ? 'second'
                              : 'seconds'
                          }.`
                        : 'You can request a new code now.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleVerifyExistingOtp}
                    disabled={
                      challengeExpiresInSeconds <= 0
                    }
                    className="btn-login inline-flex flex-shrink-0 items-center justify-center px-5 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Verify
                  </button>
                </div>
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="mb-4 p-4 bg-red-50 border border-red-100 rounded-[12px]">
                <div className="flex items-center gap-2">
                  <div className="w-10 h-10 bg-red-100 rounded-[12px] flex items-center justify-center flex-shrink-0">
                    <svg
                      className="w-5 h-5 text-red-600"
                      fill="none"
                      stroke="currentColor"
                      viewBox="0 0 24 24"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="2"
                        d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                      />
                    </svg>
                  </div>
                  <p className="text-red-700 text-sm">
                    {error}
                  </p>
                </div>
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-4"
            >
              {loginChallenge ? (
                <>
                  <div className="rounded-[12px] border border-slate-200 bg-slate-50 p-4">
                    <div className="flex items-center justify-center gap-2">
                      <div>
                        {/* <p className="text-sm font-semibold text-slate-700">
                          OTP Entry
                        </p> */}
                        {/* <p className="text-xs text-slate-500 mt-1">Purpose: login</p> */}
                      </div>
                      {/* <div className="text-right"> */}
                      {/* <p className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-500"></p> */}
                      {/* <p className="text-sm font-semibold text-slate-900">Timeout in 5 minutes</p> */}
                      {/* </div> */}
                    </div>

                    <div className="mt-4">
                      <OtpCodeInput
                        digits={otpDigits}
                        onDigitsChange={setOtpDigits}
                        autoFocusKey={
                          loginChallenge.challengeToken
                        }
                        disabled={
                          isLoading ||
                          challengeExpiresInSeconds <= 0
                        }
                        extraClasses="otp-code-input"
                      />
                    </div>

                    <div className="mt-4 flex flex-col items-center justify-center gap-2 text-xs space-y-0">
                      <div className="text-slate-500 text-center">
                        {challengeExpiresInSeconds > 0
                          ? `This code expires in ${formatOtpCountdown(challengeExpiresInSeconds)}`
                          : 'This code has expired. Sign in again to request a new one'}
                      </div>
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        disabled={
                          isResending ||
                          resendAvailableInSeconds > 0
                        }
                        className="btn-blue inline-flex items-center justify-center rounded-[12px] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {isResending
                          ? 'Resending...'
                          : resendAvailableInSeconds > 0
                            ? `Resend in ${formatOtpCountdown(resendAvailableInSeconds)}`
                            : 'Resend OTP'}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row mb-2 pt-2">
                    <button
                      type="submit"
                      disabled={
                        isLoading ||
                        challengeExpiresInSeconds <= 0
                      }
                      className="btn-login w-full flex items-center justify-center gap-2"
                    >
                      {isLoading ? (
                        <>
                          <div
                            className="spinner"
                            style={{
                              width: 20,
                              height: 20,
                              borderWidth: 2,
                            }}
                          ></div>
                          <span>Verifying OTP...</span>
                        </>
                      ) : (
                        'Verify OTP'
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={resetLoginChallenge}
                      className="btn-login-white w-full flex items-center justify-center gap-2"
                    >
                      Use another email
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="login-email"
                      className={INPUT_LABEL_CLASS}
                    >
                      Email Address
                    </label>
                    <div className="relative">
                      <InputControl
                        id="login-email"
                        title="email"
                        type="email"
                        value={email}
                        onChange={(e) =>
                          setEmail(e.target.value)
                        }
                        className="text-sm"
                        // style={{ paddingLeft: '0.7rem' }}
                        placeholder=""
                        autoComplete="email"
                      />
                      {/* <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <EmailIcon />
                        </div> */}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className={INPUT_LABEL_CLASS}
                    >
                      Password
                    </label>
                    <div className="relative">
                      <InputControl
                        id="login-password"
                        title="password"
                        type={
                          showPassword ? 'text' : 'password'
                        }
                        value={password}
                        onChange={(e) =>
                          setPassword(e.target.value)
                        }
                        className="text-sm"
                        style={{ paddingRight: '2.5rem' }}
                        // style={{ paddingLeft: '0.7rem' }}
                        placeholder=""
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setShowPassword(!showPassword)
                        }
                        aria-label={
                          showPassword
                            ? 'Hide password'
                            : 'Show password'
                        }
                        className="text-muted-foreground absolute inset-y-0 right-0 px-3 flex items-center hover:text-foreground transition"
                      >
                        <EyeIcon open={showPassword} />
                      </button>
                      {/* <button
                          type="button"
                          onClick={() => setShowPassword(!showPassword)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute inset-y-0 right-0 pr-4 flex items-center hover:opacity-70 transition"
                        >
                          <EyeIcon open={showPassword} />
                        </button> */}
                    </div>
                  </div>

                  <div className="flex items-center justify-end">
                    <Link
                      to="/forgot-password"
                      className="text-xs font-medium text-muted-foreground transition hover:text-foreground underline"
                    >
                      Forgot Password?
                    </Link>
                  </div>

                  <button
                    type="submit"
                    disabled={isLoading}
                    className="btn-primary !bg-[#17202e] hover:!bg-[#253040] !px-5 !h-10 !text-sm !shadow-none"
                  >
                    {isLoading ? (
                      <>
                        <div
                          className="spinner"
                          style={{
                            width: 20,
                            height: 20,
                            borderWidth: 2,
                          }}
                        ></div>
                        <span>Signing in...</span>
                      </>
                    ) : (
                      <>
                        Sign In
                        <ForwardIcon />
                      </>
                    )}
                  </button>
                </>
              )}
            </form>
            <div className="mt-8 border-t border-border pt-6 text-xs leading-relaxed text-muted-foreground">
              <p>Need access or help signing in?</p>
              <p className="mt-1 font-medium text-foreground">
                Contact your workspace administrator.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

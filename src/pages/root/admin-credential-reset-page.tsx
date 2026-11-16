import axios from 'axios';
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { TextInputField } from '../../components/form-controls';
import { redeemAdminCredentialReset } from '../../api';
import { useAuth } from '../../context/auth-context';
import logo from '@/assets/ecoride-logo.webp';

export default function AdminCredentialResetPage() {
  const [link] = useState(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    return {
      resetId: params.get('resetId') ?? '',
      token: params.get('token') ?? '',
    };
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const [complete, setComplete] = useState(false);
  const { logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    // Keep the one-time token out of browser history and subsequent referrers.
    if (link.token) {
      window.history.replaceState(
        window.history.state,
        '',
        '/login/reset-credentials',
      );
    }
  }, [link.token]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!link.resetId || !link.token || pending) return;
    if (password.length < 8 || password.length > 128) {
      setError('Password must be between 8 and 128 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setPending(true);
    setError('');
    try {
      await redeemAdminCredentialReset(link.resetId, link.token, password);
      setPassword('');
      setConfirmPassword('');
      logout();
      setComplete(true);
    } catch (value) {
      setError(
        axios.isAxiosError<{ error?: string }>(value)
          ? (value.response?.data?.error ??
              'Could not set your password. Request a new reset link.')
          : 'Could not set your password. Request a new reset link.',
      );
    } finally {
      setPending(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8 max-sm:items-start max-sm:px-0 max-sm:py-0">
      <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 shadow-lg max-sm:min-h-screen max-sm:!rounded-none max-sm:border-0 max-sm:px-gutter max-sm:shadow-none">
        <img
          src={logo}
          alt="Ecoride"
          className="mb-4 h-12 w-12"
        />
        <h1 className="text-xl max-sm:text-base font-medium text-foreground">
          Set your admin password
        </h1>
        {complete ? (
          <div className="mt-4 space-y-4">
            <p
              role="status"
              className="text-sm max-sm:text-xs text-foreground"
            >
              Your password is set. You can now sign in with it.
            </p>
            <button
              type="button"
              className="btn-primary"
              onClick={() => navigate('/login', { replace: true })}
            >
              Continue to login
            </button>
          </div>
        ) : !link.resetId || !link.token ? (
          <div className="mt-4 space-y-4">
            <p
              role="alert"
              className="text-sm max-sm:text-xs text-red-700"
            >
              This reset link is incomplete. Ask a super admin for a new one.
            </p>
            <Link
              to="/login"
              className="btn-secondary inline-flex"
            >
              Back to login
            </Link>
          </div>
        ) : (
          <form
            className="mt-4 space-y-4"
            onSubmit={(event) => void submit(event)}
          >
            <p className="text-sm max-sm:text-xs text-muted-foreground">
              Choose a new password to restore your admin access. This link can
              be used once.
            </p>
            <TextInputField
              label="New password"
              labelClassName="block text-xs font-medium text-foreground mb-1"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={setPassword}
              minLength={8}
              maxLength={128}
              required
              disabled={pending}
              allowClear={false}
            />
            <TextInputField
              label="Confirm new password"
              labelClassName="block text-xs font-medium text-foreground mb-1"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={setConfirmPassword}
              minLength={8}
              maxLength={128}
              required
              disabled={pending}
              allowClear={false}
            />
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 max-sm:!rounded-none max-sm:border-0 max-sm:bg-transparent max-sm:p-0"
              >
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Link
                to="/login"
                className="btn-secondary inline-flex"
              >
                Back to login
              </Link>
              <button
                type="submit"
                className="btn-primary"
                disabled={pending}
              >
                {pending ? 'Setting password…' : 'Set password'}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

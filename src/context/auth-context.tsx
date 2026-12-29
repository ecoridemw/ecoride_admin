import { useContext, useState, useEffect, useRef, ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  clearAdminSessionStorage,
  getAdminMe,
  getStoredAdminExpiresAt,
  getStoredAdminLoginSessionId,
  getStoredAdminRefreshToken,
  getStoredAdminToken,
  getStoredAdminUser,
  login as apiLogin,
  persistAdminSession,
  persistAdminUser,
  refreshAdminSession,
  subscribeAdminLoginChanges,
  resendAdminLoginOtp as apiResendAdminLoginOtp,
  verifyAdminLoginOtp as apiVerifyAdminLoginOtp,
} from '../api';
import type { AuthResponse, LoginResult, User } from '../types';
import { forgetUnsentMessages } from '../live-chat/unsent-messages';
import { isAdminPortalUser } from '../utils/admin-access';
import { isPortalCompatibleUser } from '../config/portal-scope';

// Keep context identity outside the provider module so hot reloads cannot split providers and consumers.
import { AuthContext } from './auth-context-state';

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  /** The person whose answers our query cache holds. */
  const cachedFor = useRef<string | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const syncFromStorage = () => {
      if (!isMounted) return;

      const storedToken = getStoredAdminToken();
      const storedUser = getStoredAdminUser();

      if (
        storedToken &&
        isAdminPortalUser(storedUser) &&
        isPortalCompatibleUser(storedUser)
      ) {
        // Another tab can sign a different person in. The answers we kept are not for that person.
        if (cachedFor.current && cachedFor.current !== storedUser?.id)
          queryClient.clear();
        setToken(storedToken);
        setUser(storedUser);
        return;
      }

      setToken(null);
      setUser(null);
    };

    const handleSessionExpired = () => {
      if (!isMounted) return;
      setToken(null);
      setUser(null);
      setIsLoading(false);
    };

    const bootstrap = async () => {
      const storedToken = getStoredAdminToken();
      const storedRefreshToken = getStoredAdminRefreshToken();
      const storedExpiresAt = getStoredAdminExpiresAt();
      const storedUser = getStoredAdminUser();
      const loginScope = getStoredAdminLoginSessionId();

      try {
        if (
          !storedToken || !storedRefreshToken || !isAdminPortalUser(storedUser) ||
          !isPortalCompatibleUser(storedUser)
        ) {
          if (storedToken) await clearAdminSessionStorage(storedToken);
          return;
        }

        syncFromStorage();
        const expiresAtMs = storedExpiresAt ? Date.parse(storedExpiresAt) : Number.NaN;
        if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now() + 60_000) {
          await refreshAdminSession(storedRefreshToken, loginScope);
        }
        if (!isMounted || getStoredAdminLoginSessionId() !== loginScope) return;

        const refreshedUser = await getAdminMe();
        if (!isMounted || getStoredAdminLoginSessionId() !== loginScope) return;
        if (!isPortalCompatibleUser(refreshedUser)) {
          await clearAdminSessionStorage(getStoredAdminToken());
          return;
        }
        await persistAdminUser(refreshedUser, loginScope);
      } catch {
        await clearAdminSessionStorage(storedToken).catch(() => false);
      } finally {
        if (isMounted) {
          syncFromStorage();
          setIsLoading(false);
        }
      }
    };

    const unsubscribe = subscribeAdminLoginChanges(syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    window.addEventListener('admin-auth-expired', handleSessionExpired);
    void bootstrap();

    return () => {
      isMounted = false;
      unsubscribe();
      window.removeEventListener('storage', syncFromStorage);
      window.removeEventListener('admin-auth-expired', handleSessionExpired);
    };
  }, []);

  useEffect(() => {
    if (user) cachedFor.current = user.id;
  }, [user]);

  const applyAuthenticatedSession = async (response: AuthResponse) => {
    if (
      !response.accessToken ||
      !isAdminPortalUser(response.user) ||
      !isPortalCompatibleUser(response.user)
    ) {
      throw new Error(
        'Access denied. This account is not permitted in this portal.',
      );
    }

    const loginScope = await persistAdminSession(response);
    if (getStoredAdminLoginSessionId() === loginScope) {
      setToken(response.accessToken);
      setUser(response.user);
      queryClient.clear();
    }
    return loginScope;
  };

  const loadAuthenticatedUser = async (response: AuthResponse) => {
    const loginScope = await applyAuthenticatedSession(response);
    if (getStoredAdminLoginSessionId() !== loginScope) return response.user;
    const adminUser = await getAdminMe();
    if (getStoredAdminLoginSessionId() !== loginScope) return response.user;
    if (!isPortalCompatibleUser(adminUser)) {
      await clearAdminSessionStorage(getStoredAdminToken());
      throw new Error('Access denied. This account is not permitted in this portal.');
    }
    if (await persistAdminUser(adminUser, loginScope) && getStoredAdminLoginSessionId() === loginScope) {
      setUser(adminUser);
    }
    return adminUser;
  };

  const login = async (
    email: string,
    password: string,
  ): Promise<LoginResult> => {
    const response = await apiLogin(email, password);

    if (response.requiresTwoFactorVerification) {
      if (!response.loginChallenge) {
        throw new Error(
          'Login challenge could not be created. Please try again.',
        );
      }
      if (!isPortalCompatibleUser(response.user)) {
        throw new Error(
          'Access denied. This account is not permitted in this portal.',
        );
      }

      return {
        status: 'otp_required',
        user: response.user,
        challenge: response.loginChallenge,
      };
    }

    const adminUser = await loadAuthenticatedUser(response);

    return {
      status: 'authenticated',
      user: adminUser,
    };
  };

  const verifyLoginOtp = async (challengeToken: string, otpCode: string) => {
    const response = await apiVerifyAdminLoginOtp(challengeToken, otpCode);
    await loadAuthenticatedUser(response);
  };

  const resendLoginOtp = async (challengeToken: string) => {
    return apiResendAdminLoginOtp(challengeToken);
  };

  const logout = () => {
    // Listeners (Live Chat push clean-up) run now, while the session is
    // still readable; none of them delays sign-out.
    window.dispatchEvent(new Event('admin-logout'));
    setToken(null);
    setUser(null);
    void clearAdminSessionStorage().catch(() => undefined);
    queryClient.clear();
  };

  const updateUser = (updatedUser: User) => {
    if (!isPortalCompatibleUser(updatedUser)) {
      logout();
      throw new Error(
        'Access denied. This account is not permitted in this portal.',
      );
    }
    setUser(updatedUser);
    void persistAdminUser(updatedUser).catch(() => undefined);
  };

  const isAuthenticated =
    !!token && isAdminPortalUser(user) && isPortalCompatibleUser(user);
  // Live Chat is not on the page when a session has expired during a reload, so its texts end here.
  useEffect(() => {
    if (isLoading || isAuthenticated) return;
    try {
      forgetUnsentMessages(window.sessionStorage);
    } catch {
      // Without storage there is nothing to forget.
    }
  }, [isLoading, isAuthenticated]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated,
        isLoading,
        login,
        verifyLoginOtp,
        resendLoginOtp,
        logout,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

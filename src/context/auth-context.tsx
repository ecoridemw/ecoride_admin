import {
  useContext,
  useState,
  useEffect,
  ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  clearAdminSessionStorage,
  getAdminMe,
  getStoredAdminExpiresAt,
  getStoredAdminRefreshToken,
  getStoredAdminToken,
  getStoredAdminUser,
  login as apiLogin,
  persistAdminSession,
  persistAdminUser,
  refreshAdminSession,
  resendAdminLoginOtp as apiResendAdminLoginOtp,
  verifyAdminLoginOtp as apiVerifyAdminLoginOtp,
} from '../api';
import type {
  AuthResponse,
  LoginResult,
  User,
} from '../types';
import { isAdminPortalUser } from '../utils/admin-access';
import { isPortalCompatibleUser } from '../config/portal-scope';

// Keep context identity outside the provider module so hot reloads cannot split providers and consumers.
import { AuthContext } from './auth-context-state';

export function AuthProvider({
  children,
}: {
  children: ReactNode;
}) {
  const queryClient = useQueryClient();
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
      const storedRefreshToken =
        getStoredAdminRefreshToken();
      const storedExpiresAt = getStoredAdminExpiresAt();
      const storedUser = getStoredAdminUser();

      if (
        !storedToken ||
        !storedRefreshToken ||
        !storedUser ||
        !isAdminPortalUser(storedUser) ||
        !isPortalCompatibleUser(storedUser)
      ) {
        clearAdminSessionStorage();
        if (isMounted) {
          setToken(null);
          setUser(null);
          setIsLoading(false);
        }
        return;
      }

      if (isMounted) {
        setToken(storedToken);
        setUser(storedUser);
      }

      try {
        const expiresAtMs = storedExpiresAt
          ? Date.parse(storedExpiresAt)
          : Number.NaN;

        if (
          !Number.isFinite(expiresAtMs) ||
          expiresAtMs <= Date.now() + 60_000
        ) {
          const refreshed = await refreshAdminSession(
            storedRefreshToken,
          );
          if (!isMounted) return;

          setToken(refreshed.accessToken);
          const refreshedUser = await getAdminMe();
          if (!isMounted) return;

          if (!isPortalCompatibleUser(refreshedUser))
            throw new Error(
              'Account is not permitted in this portal.',
            );
          persistAdminUser(refreshedUser);
          setUser(refreshedUser);
        } else {
          const refreshedUser = await getAdminMe();
          if (!isMounted) return;

          if (!isPortalCompatibleUser(refreshedUser))
            throw new Error(
              'Account is not permitted in this portal.',
            );
          persistAdminUser(refreshedUser);
          setUser(refreshedUser);
        }
      } catch {
        clearAdminSessionStorage();
        if (isMounted) {
          setToken(null);
          setUser(null);
        }
      } finally {
        if (isMounted) {
          setIsLoading(false);
        }
      }
    };

    void bootstrap();

    window.addEventListener('storage', syncFromStorage);
    window.addEventListener(
      'admin-auth-expired',
      handleSessionExpired,
    );

    return () => {
      isMounted = false;
      window.removeEventListener(
        'storage',
        syncFromStorage,
      );
      window.removeEventListener(
        'admin-auth-expired',
        handleSessionExpired,
      );
    };
  }, []);

  const applyAuthenticatedSession = (
    response: AuthResponse,
  ) => {
    if (
      !response.accessToken ||
      !isAdminPortalUser(response.user) ||
      !isPortalCompatibleUser(response.user)
    ) {
      throw new Error(
        'Access denied. This account is not permitted in this portal.',
      );
    }

    persistAdminSession(response);
    setToken(response.accessToken);
    setUser(response.user);
    queryClient.clear();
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

    applyAuthenticatedSession(response);
    const adminUser = await getAdminMe();
    updateUser(adminUser);

    return {
      status: 'authenticated',
      user: adminUser,
    };
  };

  const verifyLoginOtp = async (
    challengeToken: string,
    otpCode: string,
  ) => {
    const response = await apiVerifyAdminLoginOtp(
      challengeToken,
      otpCode,
    );
    applyAuthenticatedSession(response);
    const adminUser = await getAdminMe();
    updateUser(adminUser);
  };

  const resendLoginOtp = async (challengeToken: string) => {
    return apiResendAdminLoginOtp(challengeToken);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    clearAdminSessionStorage();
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
    persistAdminUser(updatedUser);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated:
          !!token &&
          isAdminPortalUser(user) &&
          isPortalCompatibleUser(user),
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
    throw new Error(
      'useAuth must be used within an AuthProvider',
    );
  }
  return context;
}

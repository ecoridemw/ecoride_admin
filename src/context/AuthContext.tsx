import { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  login as apiLogin,
  resendAdminLoginOtp as apiResendAdminLoginOtp,
  verifyAdminLoginOtp as apiVerifyAdminLoginOtp,
} from '../api';
import type { AdminLoginChallenge, AuthResponse, LoginResult, User } from '../types';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginResult>;
  verifyLoginOtp: (challengeToken: string, otpCode: string) => Promise<void>;
  resendLoginOtp: (challengeToken: string) => Promise<AdminLoginChallenge>;
  logout: () => void;
  updateUser: (user: User) => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check for existing auth on mount
    const savedToken = localStorage.getItem('admin_token');
    const savedUser = localStorage.getItem('admin_user');
    
    if (savedToken && savedUser) {
      try {
        const parsedUser = JSON.parse(savedUser);
        if (parsedUser.role === 'admin') {
          setToken(savedToken);
          setUser(parsedUser);
        } else {
          // Not an admin, clear storage
          localStorage.removeItem('admin_token');
          localStorage.removeItem('admin_user');
        }
      } catch {
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
      }
    }
    setIsLoading(false);
  }, []);

  const applyAuthenticatedSession = (response: AuthResponse) => {
    if (!response.accessToken || response.user.role !== 'admin') {
      throw new Error('Access denied. Admin privileges required.');
    }

    setToken(response.accessToken);
    setUser(response.user);

    localStorage.setItem('admin_token', response.accessToken);
    localStorage.setItem('admin_user', JSON.stringify(response.user));
  };

  const login = async (email: string, password: string): Promise<LoginResult> => {
    const response = await apiLogin(email, password);

    if (response.requiresTwoFactorVerification) {
      if (!response.loginChallenge) {
        throw new Error('Login challenge could not be created. Please try again.');
      }

      return {
        status: 'otp_required',
        user: response.user,
        challenge: response.loginChallenge,
      };
    }

    applyAuthenticatedSession(response);

    return {
      status: 'authenticated',
      user: response.user,
    };
  };

  const verifyLoginOtp = async (challengeToken: string, otpCode: string) => {
    const response = await apiVerifyAdminLoginOtp(challengeToken, otpCode);
    applyAuthenticatedSession(response);
  };

  const resendLoginOtp = async (challengeToken: string) => {
    return apiResendAdminLoginOtp(challengeToken);
  };

  const logout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('admin_token');
    localStorage.removeItem('admin_user');
  };

  const updateUser = (updatedUser: User) => {
    setUser(updatedUser);
    localStorage.setItem('admin_user', JSON.stringify(updatedUser));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!token && user?.role === 'admin',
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

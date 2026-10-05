import { createContext } from 'react';
import type {
  AdminLoginChallenge,
  LoginResult,
  User,
} from '../types';

interface AuthContextType {
  user: User | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (
    email: string,
    password: string,
  ) => Promise<LoginResult>;
  verifyLoginOtp: (
    challengeToken: string,
    otpCode: string,
  ) => Promise<void>;
  resendLoginOtp: (
    challengeToken: string,
  ) => Promise<AdminLoginChallenge>;
  logout: () => void;
  updateUser: (user: User) => void;
}

export const AuthContext = createContext<
  AuthContextType | undefined
>(undefined);

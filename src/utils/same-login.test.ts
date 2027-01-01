import axios from 'axios';
import { beforeEach, expect, it, vi } from 'vitest';

const stored = vi.hoisted(() => ({
  token: 'a' as string | null,
  login: 'login-1' as string | null,
}));
vi.mock('../api', () => ({
  getStoredAdminToken: () => stored.token,
  getStoredAdminLoginSessionId: () => stored.login,
}));

import { bindToLogin } from './same-login';

beforeEach(() => {
  stored.token = 'a';
  stored.login = 'login-1';
});

const stops = (check: () => void) => {
  try {
    check();
    return false;
  } catch (error) {
    return axios.isCancel(error);
  }
};

it('lets the next request go out during the same sign-in, also with a renewed token', () => {
  const check = bindToLogin();
  expect(stops(check)).toBe(false);
  stored.token = 'b';
  expect(stops(check)).toBe(false);
});

it('stops the next request after we signed out', () => {
  const check = bindToLogin();
  stored.token = null;
  expect(stops(check)).toBe(true);
});

it('stops the next request when another person has signed in', () => {
  const check = bindToLogin();
  stored.token = 'c';
  stored.login = 'login-2';
  expect(stops(check)).toBe(true);
  expect(stops(bindToLogin())).toBe(false);
});

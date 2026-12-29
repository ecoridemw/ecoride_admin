import axios from 'axios';
import { getStoredAdminLoginSessionId, getStoredAdminToken } from '../api';

/**
 * An action belongs to the sign-in that started it. The function it returns says whether that sign-in still runs, for
 * a late answer that would change what the next person has open.
 */
export function followLogin(): () => boolean {
  const login = getStoredAdminLoginSessionId();
  return () =>
    Boolean(getStoredAdminToken()) && getStoredAdminLoginSessionId() === login;
}

/**
 * For an action that sends several requests one after another. Call the returned function before each further request:
 * it throws when the sign-in has ended, so the rest never goes out in the name of the next person.
 */
export function bindToLogin(): () => void {
  const isSameLogin = followLogin();
  return () => {
    if (!isSameLogin()) throw new axios.CanceledError();
  };
}

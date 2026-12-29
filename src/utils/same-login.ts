import axios from 'axios';
import { getStoredAdminLoginSessionId, getStoredAdminToken } from '../api';

/**
 * For an action that sends several requests one after another. All of them belong to the sign-in that started it.
 * Call the returned function before each further request: it throws when that sign-in has ended, so the rest never
 * goes out in the name of the next person.
 */
export function bindToLogin(): () => void {
  const login = getStoredAdminLoginSessionId();
  return () => {
    if (!getStoredAdminToken() || getStoredAdminLoginSessionId() !== login)
      throw new axios.CanceledError();
  };
}

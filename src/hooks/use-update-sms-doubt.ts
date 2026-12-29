import { useQueryClient } from '@tanstack/react-query';
import { getStoredAdminLoginSessionId } from '../api';
import { useAdminDialog } from '../context/admin-dialog-context';
import { stillUnclear } from '../utils/update-sms';

/**
 * The drivers who may have an update SMS that we do not know about: one is under way, or its answer was lost. Every
 * action that sends one shares this list for the whole sign-in, also after its panel or its page is closed.
 */
export function useUpdateSmsDoubt() {
  const queryClient = useQueryClient();
  const dialog = useAdminDialog();
  const queryKey = ['driverUpdateSmsUnclear', getStoredAdminLoginSessionId()];
  const read = () => queryClient.getQueryData<string[]>(queryKey) ?? [];
  const write = (driverIds: string[]) => {
    queryClient.setQueryDefaults(queryKey, { gcTime: Infinity });
    queryClient.setQueryData(queryKey, driverIds);
  };

  return {
    /** Asks first when one of these drivers could get a second SMS. */
    maySend: async (driverIds: string[], hint = '') =>
      !read().some((id) => driverIds.includes(id)) ||
      (await dialog.confirm(
        `We don't know whether the last update SMS arrived. The same driver can get a second one. Send it again?${hint}`,
        { confirmLabel: 'Send again' },
      )) === true,
    /** Call this before the SMS goes out, and the function it returns with the result. */
    start: (driverIds: string[]) => {
      const before = read();
      write([...new Set([...before, ...driverIds])]);
      return (outcome: { sentIds: string[]; unknownIds: string[] }) =>
        write(stillUnclear(read(), before, driverIds, outcome));
    },
  };
}

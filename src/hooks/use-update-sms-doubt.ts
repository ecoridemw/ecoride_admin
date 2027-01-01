import { useQueryClient } from '@tanstack/react-query';
import { getStoredAdminLoginSessionId } from '../api';
import { useAdminDialog } from '../context/admin-dialog-context';
import { afterSms, type SmsDoubt } from '../utils/update-sms';

/**
 * The drivers with an update SMS that is under way, or whose answer was lost. Every action that sends one shares this
 * for the whole sign-in, also after its panel or its page is closed.
 */
export function useUpdateSmsDoubt() {
  const queryClient = useQueryClient();
  const dialog = useAdminDialog();
  const queryKey = ['driverUpdateSmsDoubt', getStoredAdminLoginSessionId()];
  const read = () =>
    queryClient.getQueryData<SmsDoubt>(queryKey) ?? {
      underWay: [],
      unclear: [],
    };
  const write = (doubt: SmsDoubt) => {
    queryClient.setQueryDefaults(queryKey, { gcTime: Infinity });
    queryClient.setQueryData(queryKey, doubt);
  };

  return {
    /** No second SMS to a driver while one is under way, and only after a question while the last one is unclear. */
    maySend: async (driverIds: string[], hint = ''): Promise<boolean> => {
      const has = (field: keyof SmsDoubt) =>
        read()[field].some((id) => driverIds.includes(id));
      if (has('underWay')) {
        await dialog.alert(
          `An update SMS is still under way. Wait for its result before you send another one.${hint}`,
        );
        return false;
      }
      return (
        !has('unclear') ||
        ((await dialog.confirm(
          `We don't know whether the last update SMS arrived. The same driver can get a second one. Send it again?${hint}`,
          { confirmLabel: 'Send again' },
        )) === true &&
          !has('underWay'))
      );
    },
    /** Call this before the SMS goes out, and the function it returns with the result. */
    start: (driverIds: string[]) => {
      const before = read();
      write({ ...before, underWay: [...before.underWay, ...driverIds] });
      return (outcome: { sentIds: string[]; unknownIds: string[] }) =>
        write(afterSms(read(), driverIds, outcome));
    },
  };
}

import {
  HubConnectionState,
  type HubConnection,
} from '@microsoft/signalr';

type RecoveryConnection = Pick<
  HubConnection,
  'state' | 'start' | 'stop' | 'invoke' | 'onclose'
>;

/** Owns initial connection, room membership and recovery with one pending attempt. */
export function createAdminRealtimeRecovery(
  connection: RecoveryConnection,
  onState: (state: HubConnectionState) => void,
  delays: readonly number[] = [
    0, 2_000, 5_000, 10_000, 30_000,
  ],
  onJoined?: () => void,
) {
  let disposed = false;
  let connecting = false;
  let attempted = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const clearRetry = () => {
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  };

  const recover = async () => {
    if (
      disposed ||
      connecting ||
      connection.state !== HubConnectionState.Disconnected
    )
      return;
    clearRetry();
    connecting = true;
    onState(
      attempted
        ? HubConnectionState.Reconnecting
        : HubConnectionState.Connecting,
    );
    attempted = true;
    try {
      await connection.start();
      if (disposed) {
        await connection.stop();
        return;
      }
      await connection.invoke('JoinAdminRoom');
      if (!disposed) {
        failures = 0;
        onState(HubConnectionState.Connected);
        onJoined?.();
      }
    } catch (error) {
      // A failed room join must recover membership, not leave a falsely live socket.
      await connection.stop();
      if (disposed) return;
      const statusCode =
        typeof error === 'object' &&
        error !== null &&
        'statusCode' in error
          ? error.statusCode
          : undefined;
      const message =
        error instanceof Error ? error.message : '';
      if (
        statusCode === 401 ||
        statusCode === 403 ||
        /Unauthorized|Forbidden|session expired/i.test(
          message,
        )
      ) {
        onState(HubConnectionState.Disconnected);
        return;
      }
      onState(HubConnectionState.Reconnecting);
      const delay =
        delays[Math.min(failures++, delays.length - 1)] ??
        30_000;
      timer = setTimeout(() => {
        void recover();
      }, delay);
    } finally {
      connecting = false;
    }
  };

  connection.onclose(() => {
    if (!disposed && !connecting) void recover();
  });

  return {
    recover,
    dispose: () => {
      disposed = true;
      clearRetry();
      void connection.stop();
    },
  };
}

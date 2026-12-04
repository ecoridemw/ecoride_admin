import type { MessageDraftState } from './message-draft';
import {
  ANDROID_DRIVER_APP_DOWNLOAD_URL,
  IOS_DRIVER_APP_DOWNLOAD_URL,
  formatAppVersion,
} from './version-utils';

export function createDriverUpdateMessageDraft(
  userIds: string[],
  targetVersion: string | null,
): MessageDraftState {
  const version = targetVersion?.trim();
  return {
    audience: 'driver',
    channels: ['email', 'push'],
    routes: { driver: '', rider: '' },
    riderAction: { type: 'route', externalUrl: '' },
    widget: {
      blocks: [],
      actionKind: 'dismiss',
      dismissLabel: '',
      routeLabel: '',
      route: '',
    },
    title: 'Update your Ecoride Driver app',
    body: [
      version
        ? `Please update your Ecoride Driver app to ${formatAppVersion(version)} or later.`
        : 'Please update your Ecoride Driver app to the latest version.',
      '',
      `Android: ${ANDROID_DRIVER_APP_DOWNLOAD_URL}`,
      `iPhone: ${IOS_DRIVER_APP_DOWNLOAD_URL}`,
    ].join('\n'),
    recipients: {
      mode: 'rules',
      scopes: [],
      extraIds: { driver: [...new Set(userIds)], rider: [] },
    },
  };
}

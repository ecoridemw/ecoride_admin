import { describe, expect, it } from 'vitest';
import { createDriverUpdateMessageDraft } from './driver-update-message-draft';
import {
  ANDROID_DRIVER_APP_DOWNLOAD_URL,
  IOS_DRIVER_APP_DOWNLOAD_URL,
} from './version-utils';

describe('bulk driver update message', () => {
  it('prepares editable email and push for exactly the selected driver users', () => {
    const draft = createDriverUpdateMessageDraft(
      ['first-user', 'first-user', 'second-user'],
      '1.0.42',
    );
    expect(draft.audience).toBe('driver');
    expect(draft.channels).toEqual(['email', 'push']);
    expect(draft.recipients).toEqual({
      mode: 'rules',
      scopes: [],
      extraIds: { driver: ['first-user', 'second-user'], rider: [] },
    });
    expect(draft.routes.driver).toBe('');
    expect(draft.body).toContain('1.0.42');
    expect(draft.body).toContain(ANDROID_DRIVER_APP_DOWNLOAD_URL);
    expect(draft.body).toContain(IOS_DRIVER_APP_DOWNLOAD_URL);
  });

  it('offers the latest release when no target version is configured', () => {
    expect(createDriverUpdateMessageDraft(['driver'], null).body).toContain(
      'latest version',
    );
  });
});

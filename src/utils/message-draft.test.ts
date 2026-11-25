import { describe, expect, it } from 'vitest';
import {
  parseMessageDraft,
  recipientRuleFromSelection,
  serializeMessageDraft,
  type MessageDraftState,
} from './message-draft';

const baseState = (): MessageDraftState => ({
  audience: 'rider',
  channels: ['push', 'email'],
  routes: { driver: '/earnings', rider: '/wallet' },
  riderAction: { type: 'widget', externalUrl: 'https://ecoride.example/promo' },
  widget: {
    blocks: [
      { type: 'text', style: 'heading', text: 'Weekend offer' },
      {
        type: 'image',
        url: 'https://cdn.example/widget.webp',
        alt: 'A city ride',
        details: { width: 1200, height: 800, bytes: 48213 },
      },
      { type: 'image', url: 'https://cdn.example/second.webp', alt: '' },
      {
        type: 'list',
        items: [
          { text: 'Ride twice', detail: 'Any day' },
          { text: 'Get a credit', detail: '' },
        ],
      },
    ],
    actionKind: 'route',
    dismissLabel: 'Got it',
    routeLabel: 'Open wallet',
    route: '/wallet',
  },
  title: 'Weekend offer',
  body: 'Two rides earn a credit.',
  recipients: {
    mode: 'all',
    filters: { audience: 'rider', search: 'lilongwe' },
    includeInactive: true,
    excludedIds: ['u-3', 'u-9'],
  },
});

const explicitState = (): MessageDraftState => ({
  ...baseState(),
  recipients: {
    mode: 'explicit',
    ids: { driver: ['d-1', 'd-2'], rider: ['r-1'] },
  },
});

/** Stores and reloads a payload the way the draft API does. */
const throughJson = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value));

/** A valid stored payload with one change applied. */
function tampered(change: (payload: Record<string, any>) => void) {
  const payload = throughJson(serializeMessageDraft(baseState())) as Record<
    string,
    any
  >;
  change(payload);
  return parseMessageDraft(payload);
}

describe('serializeMessageDraft', () => {
  it('writes payload version 1', () => {
    expect(serializeMessageDraft(baseState()).v).toBe(1);
  });

  it('round-trips an "all" recipients rule through JSON', () => {
    const result = parseMessageDraft(
      throughJson(serializeMessageDraft(baseState())),
    );
    expect(result).toEqual({ ok: true, state: baseState() });
  });

  it('round-trips an explicit recipients rule through JSON', () => {
    const result = parseMessageDraft(
      throughJson(serializeMessageDraft(explicitState())),
    );
    expect(result).toEqual({ ok: true, state: explicitState() });
  });

  it('stores recipients as a rule with no recipient details', () => {
    const all = serializeMessageDraft(baseState()).recipients;
    expect(Object.keys(all).sort()).toEqual([
      'excludedIds',
      'filters',
      'includeInactive',
      'mode',
    ]);
    const explicit = serializeMessageDraft(explicitState()).recipients;
    expect(Object.keys(explicit).sort()).toEqual(['ids', 'mode']);
  });

  it('copies the state instead of sharing its arrays', () => {
    const state = baseState();
    const payload = serializeMessageDraft(state);
    expect(payload.widget.blocks).not.toBe(state.widget.blocks);
    expect(payload.widget.blocks[0]).not.toBe(state.widget.blocks[0]);
    expect(payload.channels).not.toBe(state.channels);
  });

  it('stores channels once each, in a fixed order', () => {
    const payload = serializeMessageDraft({
      ...baseState(),
      channels: ['email', 'push', 'email'],
    });
    expect(payload.channels).toEqual(['push', 'email']);
  });

  it('does not store widget block ids', () => {
    const state = baseState();
    // The editor's blocks carry ids; a caller that passes them must not leak them.
    (state.widget.blocks[0] as Record<string, unknown>).id = 'widget-7';
    const payload = serializeMessageDraft(state);
    expect(JSON.stringify(payload)).not.toContain('widget-7');
  });
});

describe('parseMessageDraft rejections', () => {
  it.each([null, undefined, 'draft', 7, true, [], [{ v: 1 }]])(
    'rejects a non-object payload: %j',
    (input) => {
      expect(parseMessageDraft(input)).toEqual({
        ok: false,
        reason: 'not_an_object',
      });
    },
  );

  it.each([undefined, 0, 2, '1', null])(
    'rejects an unknown version: %j',
    (version) => {
      expect(tampered((payload) => (payload.v = version))).toEqual({
        ok: false,
        reason: 'unsupported_version',
      });
    },
  );

  it.each([
    'audience',
    'channels',
    'routes',
    'riderAction',
    'widget',
    'title',
    'body',
    'recipients',
  ])('rejects a payload without %s', (field) => {
    const result = tampered((payload) => delete payload[field]);
    expect(result.ok).toBe(false);
    expect(result).toMatchObject({ reason: 'invalid_field' });
  });

  it.each<[string, (payload: Record<string, any>) => void]>([
    ['audience', (p) => (p.audience = 'admin')],
    ['channels', (p) => (p.channels = 'push')],
    ['channels[1]', (p) => (p.channels[1] = 'fax')],
    ['routes.driver', (p) => (p.routes.driver = 4)],
    ['routes.rider', (p) => delete p.routes.rider],
    ['riderAction.type', (p) => (p.riderAction.type = 'deeplink')],
    ['riderAction.externalUrl', (p) => (p.riderAction.externalUrl = null)],
    ['title', (p) => (p.title = ['Weekend offer'])],
    ['body', (p) => (p.body = 12)],
    ['widget.blocks', (p) => (p.widget.blocks = {})],
    ['widget.blocks[0]', (p) => (p.widget.blocks[0] = 'text')],
    ['widget.blocks[0].type', (p) => (p.widget.blocks[0].type = 'video')],
    ['widget.blocks[0].style', (p) => (p.widget.blocks[0].style = 'huge')],
    ['widget.blocks[0].text', (p) => delete p.widget.blocks[0].text],
    ['widget.blocks[1].url', (p) => (p.widget.blocks[1].url = 5)],
    [
      'widget.blocks[1].details.bytes',
      (p) => (p.widget.blocks[1].details.bytes = '48213'),
    ],
    ['widget.blocks[3].items', (p) => (p.widget.blocks[3].items = null)],
    [
      'widget.blocks[3].items[1].detail',
      (p) => delete p.widget.blocks[3].items[1].detail,
    ],
    ['widget.actionKind', (p) => (p.widget.actionKind = 'open')],
    ['widget.route', (p) => (p.widget.route = false)],
    ['recipients', (p) => (p.recipients = [])],
    ['recipients.mode', (p) => (p.recipients.mode = 'everyone')],
    ['recipients.filters', (p) => delete p.recipients.filters],
    [
      'recipients.filters.audience',
      (p) => (p.recipients.filters.audience = 'admin'),
    ],
    ['recipients.filters.search', (p) => (p.recipients.filters.search = null)],
    [
      'recipients.includeInactive',
      (p) => (p.recipients.includeInactive = 'yes'),
    ],
    ['recipients.excludedIds', (p) => (p.recipients.excludedIds = 'u-3')],
    ['recipients.excludedIds[1]', (p) => (p.recipients.excludedIds[1] = 9)],
    ['recipients.excludedIds[0]', (p) => (p.recipients.excludedIds[0] = '')],
    ['recipients.ids', (p) => (p.recipients = { mode: 'explicit' })],
    [
      'recipients.ids.rider',
      (p) => (p.recipients = { mode: 'explicit', ids: { driver: [] } }),
    ],
    [
      'recipients.ids.driver[0]',
      (p) =>
        (p.recipients = {
          mode: 'explicit',
          ids: { driver: [{ userId: 'd-1' }], rider: [] },
        }),
    ],
  ])('names the bad field %s', (field, change) => {
    expect(tampered(change)).toEqual({
      ok: false,
      reason: 'invalid_field',
      field,
    });
  });

  it('never returns a partly filled state', () => {
    const result = tampered((payload) => delete payload.recipients);
    expect(result).not.toHaveProperty('state');
  });

  it('does not throw on a payload whose fields throw when read', () => {
    const hostile = new Proxy(
      { v: 1 },
      {
        get(_target, key) {
          if (key === 'v') return 1;
          throw new Error('boom');
        },
      },
    );
    expect(parseMessageDraft(hostile)).toEqual({
      ok: false,
      reason: 'invalid_field',
    });
  });
});

describe('parseMessageDraft clean-up', () => {
  it('drops unknown fields, including widget block ids', () => {
    const result = tampered((payload) => {
      payload.extra = 'x';
      payload.widget.blocks[0].id = 'widget-1';
      payload.recipients.recipients = [{ fullName: 'Leaked Name' }];
    });
    expect(result).toEqual({ ok: true, state: baseState() });
  });

  it('removes repeated ids and channels', () => {
    const result = tampered((payload) => {
      payload.channels = ['email', 'push', 'email'];
      payload.recipients.excludedIds = ['u-3', 'u-3', 'u-9'];
    });
    expect(result).toEqual({ ok: true, state: baseState() });
  });
});

describe('recipientRuleFromSelection', () => {
  const allMatching = {
    audience: 'driver' as const,
    search: 'blantyre',
    includeInactive: false,
    userIds: ['d-1', 'd-2', 'd-3', 'd-4'],
  };
  const drivers = (...ids: string[]) =>
    ids.map((userId) => ({ audience: 'driver' as const, userId }));

  it('saves a full "Select all" as a rule without ids', () => {
    expect(
      recipientRuleFromSelection({
        selected: drivers('d-1', 'd-2', 'd-3', 'd-4'),
        allMatching,
      }),
    ).toEqual({
      mode: 'all',
      filters: { audience: 'driver', search: 'blantyre' },
      includeInactive: false,
      excludedIds: [],
    });
  });

  it('records recipients unticked after "Select all" as exclusions', () => {
    expect(
      recipientRuleFromSelection({
        selected: drivers('d-1', 'd-2', 'd-4'),
        allMatching,
      }),
    ).toMatchObject({ mode: 'all', excludedIds: ['d-3'] });
  });

  it('saves hand-picked recipients as an explicit list', () => {
    expect(
      recipientRuleFromSelection({
        selected: [...drivers('d-1'), { audience: 'rider', userId: 'r-1' }],
        allMatching: null,
      }),
    ).toEqual({ mode: 'explicit', ids: { driver: ['d-1'], rider: ['r-1'] } });
  });

  it('falls back to an explicit list when a recipient is outside "Select all"', () => {
    expect(
      recipientRuleFromSelection({
        selected: [
          ...drivers('d-1', 'd-2', 'd-3', 'd-4'),
          { audience: 'rider', userId: 'd-1' },
        ],
        allMatching,
      }),
    ).toEqual({
      mode: 'explicit',
      ids: { driver: ['d-1', 'd-2', 'd-3', 'd-4'], rider: ['d-1'] },
    });
  });

  it('falls back to an explicit list when most of "Select all" was unticked', () => {
    expect(
      recipientRuleFromSelection({ selected: drivers('d-2'), allMatching }),
    ).toEqual({ mode: 'explicit', ids: { driver: ['d-2'], rider: [] } });
  });

  it('saves an empty selection as an empty explicit list', () => {
    expect(recipientRuleFromSelection({ selected: [], allMatching })).toEqual({
      mode: 'explicit',
      ids: { driver: [], rider: [] },
    });
  });
});

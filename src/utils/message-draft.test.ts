import { describe, expect, it } from 'vitest';
import {
  addSelectAllScope,
  emptyRecipientRule,
  MESSAGE_DRAFT_MAX_BYTES,
  parseMessageDraft,
  pruneSelectAllScopes,
  recipientIdChunks,
  recipientRuleFromSelection,
  restoreRecipientRule,
  serializeMessageDraft,
  type MessageDraftAudience,
  type MessageDraftPayload,
  type MessageDraftSelectAllScope,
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
    mode: 'rules',
    scopes: [
      {
        audience: 'rider',
        search: 'lilongwe',
        includeInactive: true,
        excludedIds: ['u-3', 'u-9'],
      },
      {
        audience: 'driver',
        search: '',
        includeInactive: false,
        excludedIds: [],
      },
    ],
    extraIds: { driver: ['d-7'], rider: [] },
  },
});

const handPickedState = (): MessageDraftState => ({
  ...baseState(),
  recipients: {
    mode: 'rules',
    scopes: [],
    extraIds: { driver: ['d-1', 'd-2'], rider: ['r-1'] },
  },
});

/** The payload of a serialization that must succeed. */
function payloadOf(state: MessageDraftState): MessageDraftPayload {
  const result = serializeMessageDraft(state);
  if (!result.ok) throw new Error('draft unexpectedly too large');
  return result.payload;
}

/** Stores and reloads a payload the way the draft API does. */
const throughJson = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value));

/** A valid stored payload with one change applied. */
function tampered(change: (payload: Record<string, any>) => void) {
  const payload = throughJson(payloadOf(baseState())) as Record<string, any>;
  change(payload);
  return parseMessageDraft(payload);
}

describe('serializeMessageDraft', () => {
  it('writes payload version 1', () => {
    expect(payloadOf(baseState()).v).toBe(1);
  });

  it('round-trips scopes plus hand-picked ids through JSON', () => {
    const result = parseMessageDraft(throughJson(payloadOf(baseState())));
    expect(result).toEqual({ ok: true, state: baseState() });
  });

  it('round-trips hand-picked ids only through JSON', () => {
    const result = parseMessageDraft(throughJson(payloadOf(handPickedState())));
    expect(result).toEqual({ ok: true, state: handPickedState() });
  });

  it('round-trips the empty selection through JSON', () => {
    const state = { ...baseState(), recipients: emptyRecipientRule() };
    expect(parseMessageDraft(throughJson(payloadOf(state)))).toEqual({
      ok: true,
      state,
    });
  });

  it('returns the stored JSON text and its size in bytes', () => {
    const state = { ...baseState(), title: 'Offre spéciale' };
    const result = serializeMessageDraft(state);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(JSON.parse(result.json)).toEqual(result.payload);
    // "é" is two bytes in UTF-8.
    expect(result.bytes).toBe(result.json.length + 1);
  });

  it('stores recipients as a rule with no recipient details', () => {
    const rule = payloadOf(baseState()).recipients;
    expect(Object.keys(rule).sort()).toEqual(['extraIds', 'mode', 'scopes']);
    expect(Object.keys(rule.scopes[0]).sort()).toEqual([
      'audience',
      'excludedIds',
      'includeInactive',
      'search',
    ]);
  });

  it('copies the state instead of sharing its arrays', () => {
    const state = baseState();
    const payload = payloadOf(state);
    expect(payload.widget.blocks).not.toBe(state.widget.blocks);
    expect(payload.widget.blocks[0]).not.toBe(state.widget.blocks[0]);
    expect(payload.channels).not.toBe(state.channels);
    expect(payload.recipients.scopes[0].excludedIds).not.toBe(
      state.recipients.scopes[0].excludedIds,
    );
    expect(payload.recipients.extraIds.driver).not.toBe(
      state.recipients.extraIds.driver,
    );
  });

  it('stores channels once each, in a fixed order', () => {
    const payload = payloadOf({
      ...baseState(),
      channels: ['email', 'push', 'email'],
    });
    expect(payload.channels).toEqual(['push', 'email']);
  });

  it('does not store widget block ids', () => {
    const state = baseState();
    // The editor's blocks carry ids; a caller that passes them must not leak them.
    (state.widget.blocks[0] as Record<string, unknown>).id = 'widget-7';
    expect(JSON.stringify(payloadOf(state))).not.toContain('widget-7');
  });
});

describe('serializeMessageDraft size limit', () => {
  /** A state whose hand-picked rider ids make the JSON about `bytes` long. */
  const stateOfSize = (bytes: number): MessageDraftState => {
    const base = JSON.stringify(payloadOf(handPickedState())).length;
    // Each id 'r-000000' adds 11 bytes: 8 characters, 2 quotes and a comma.
    const count = Math.ceil((bytes - base) / 11);
    const rider = Array.from(
      { length: count },
      (_, index) => `r-${String(index).padStart(6, '0')}`,
    );
    return {
      ...handPickedState(),
      recipients: {
        mode: 'rules',
        scopes: [],
        extraIds: { driver: [], rider },
      },
    };
  };

  it('keeps the limit under the 262144-byte API cap', () => {
    expect(MESSAGE_DRAFT_MAX_BYTES).toBe(250_000);
    expect(MESSAGE_DRAFT_MAX_BYTES).toBeLessThan(262_144);
  });

  it('accepts a draft just under the limit', () => {
    const result = serializeMessageDraft(stateOfSize(249_000));
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.bytes).toBeLessThanOrEqual(250_000);
  });

  it('returns a typed failure, not a payload, over the limit', () => {
    const result = serializeMessageDraft(stateOfSize(251_000));
    expect(result).toEqual({
      ok: false,
      reason: 'too_large',
      bytes: expect.any(Number),
      limit: 250_000,
    });
    expect(result).not.toHaveProperty('payload');
    if (!result.ok) expect(result.bytes).toBeGreaterThan(250_000);
  });

  it('counts UTF-8 bytes, not characters', () => {
    // 90000 three-byte characters are 270000 bytes but only 90000 characters.
    const result = serializeMessageDraft({
      ...handPickedState(),
      body: '€'.repeat(90_000),
    });
    expect(result).toMatchObject({ ok: false, reason: 'too_large' });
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

  it.each([undefined, 0, 3, '1', null])(
    'rejects an unknown version: %j',
    (version) => {
      expect(tampered((payload) => (payload.v = version))).toEqual({
        ok: false,
        reason: 'unsupported_version',
      });
    },
  );

  it('rejects rate_app inside a v1 payload', () => {
    expect(
      tampered((payload) => {
        payload.v = 1;
        payload.riderAction.type = 'rate_app';
      }),
    ).toEqual({
      ok: false,
      reason: 'invalid_field',
      field: 'riderAction.type',
    });
  });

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
    ['recipients.mode', (p) => (p.recipients.mode = 'all')],
    ['recipients.mode', (p) => (p.recipients.mode = 'explicit')],
    ['recipients.scopes', (p) => delete p.recipients.scopes],
    ['recipients.scopes', (p) => (p.recipients.scopes = {})],
    ['recipients.scopes[1]', (p) => (p.recipients.scopes[1] = 'driver')],
    [
      'recipients.scopes[0].audience',
      (p) => (p.recipients.scopes[0].audience = 'admin'),
    ],
    [
      'recipients.scopes[0].search',
      (p) => (p.recipients.scopes[0].search = null),
    ],
    [
      'recipients.scopes[1].includeInactive',
      (p) => (p.recipients.scopes[1].includeInactive = 'yes'),
    ],
    [
      'recipients.scopes[0].excludedIds',
      (p) => (p.recipients.scopes[0].excludedIds = 'u-3'),
    ],
    [
      'recipients.scopes[0].excludedIds[1]',
      (p) => (p.recipients.scopes[0].excludedIds[1] = 9),
    ],
    [
      'recipients.scopes[0].excludedIds[0]',
      (p) => (p.recipients.scopes[0].excludedIds[0] = ''),
    ],
    ['recipients.extraIds', (p) => delete p.recipients.extraIds],
    ['recipients.extraIds.rider', (p) => delete p.recipients.extraIds.rider],
    [
      'recipients.extraIds.driver[0]',
      (p) => (p.recipients.extraIds.driver = [{ userId: 'd-1' }]),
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
      payload.recipients.scopes[0].fullName = 'Leaked Name';
    });
    expect(result).toEqual({ ok: true, state: baseState() });
  });

  it('removes repeated ids and channels', () => {
    const result = tampered((payload) => {
      payload.channels = ['email', 'push', 'email'];
      payload.recipients.scopes[0].excludedIds = ['u-3', 'u-3', 'u-9'];
      payload.recipients.extraIds.driver = ['d-7', 'd-7'];
    });
    expect(result).toEqual({ ok: true, state: baseState() });
  });
});

const pick = (audience: MessageDraftAudience, ...ids: string[]) =>
  ids.map((userId) => ({ audience, userId }));

/** A "Select all" the admin just ran. */
const selectAll = (
  audience: MessageDraftAudience,
  matchedIds: string[],
  search = '',
  includeInactive = false,
): MessageDraftSelectAllScope => ({
  audience,
  search,
  includeInactive,
  matchedIds,
  savedExcludedIds: [],
  keepWhenEmpty: false,
});

const DRIVERS = ['d-1', 'd-2', 'd-3', 'd-4'];
const RIDERS = ['r-1', 'r-2', 'r-3'];

describe('recipientRuleFromSelection', () => {
  it('saves a full "Select all" as one scope without ids', () => {
    expect(
      recipientRuleFromSelection({
        selected: pick('driver', ...DRIVERS),
        scopes: [selectAll('driver', DRIVERS, 'blantyre')],
      }),
    ).toEqual({
      mode: 'rules',
      scopes: [
        {
          audience: 'driver',
          search: 'blantyre',
          includeInactive: false,
          excludedIds: [],
        },
      ],
      extraIds: { driver: [], rider: [] },
    });
  });

  it('saves "Select all" drivers plus "Select all" riders as two scopes', () => {
    let scopes = addSelectAllScope([], selectAll('driver', DRIVERS));
    scopes = addSelectAllScope(scopes, selectAll('rider', RIDERS, '', true));
    expect(
      recipientRuleFromSelection({
        selected: [...pick('driver', ...DRIVERS), ...pick('rider', ...RIDERS)],
        scopes,
      }),
    ).toEqual({
      mode: 'rules',
      scopes: [
        {
          audience: 'driver',
          search: '',
          includeInactive: false,
          excludedIds: [],
        },
        {
          audience: 'rider',
          search: '',
          includeInactive: true,
          excludedIds: [],
        },
      ],
      extraIds: { driver: [], rider: [] },
    });
  });

  it('saves "Select all" riders plus a hand-picked driver as a scope and one id', () => {
    expect(
      recipientRuleFromSelection({
        selected: [...pick('rider', ...RIDERS), ...pick('driver', 'd-2')],
        scopes: [selectAll('rider', RIDERS)],
      }),
    ).toEqual({
      mode: 'rules',
      scopes: [
        {
          audience: 'rider',
          search: '',
          includeInactive: false,
          excludedIds: [],
        },
      ],
      extraIds: { driver: ['d-2'], rider: [] },
    });
  });

  it('keeps one broad scope after "Select all", a narrower search and "Select all" again', () => {
    // Select all drivers, untick d-3, search "bla" (d-2, d-3), Select all again.
    let scopes = addSelectAllScope([], selectAll('driver', DRIVERS));
    scopes = addSelectAllScope(
      scopes,
      selectAll('driver', ['d-2', 'd-3'], 'bla'),
    );
    expect(scopes).toHaveLength(2);
    expect(
      recipientRuleFromSelection({
        selected: pick('driver', ...DRIVERS),
        scopes,
      }),
    ).toEqual({
      mode: 'rules',
      scopes: [
        {
          audience: 'driver',
          search: '',
          includeInactive: false,
          excludedIds: [],
        },
      ],
      extraIds: { driver: [], rider: [] },
    });
  });

  it('replaces a narrower scope when a broader "Select all" contains it', () => {
    let scopes = addSelectAllScope(
      [],
      selectAll('driver', ['d-2', 'd-3'], 'bla'),
    );
    scopes = addSelectAllScope(scopes, selectAll('driver', DRIVERS));
    expect(scopes.map((scope) => scope.search)).toEqual(['']);
  });

  it('keeps both scopes when matches overlap but neither search contains the other', () => {
    // Today "john" matches only someone "smith" also matches; a later "john" may not.
    let scopes = addSelectAllScope([], selectAll('driver', ['d-1'], 'john'));
    scopes = addSelectAllScope(
      scopes,
      selectAll('driver', ['d-1', 'd-2'], 'smith'),
    );
    expect(scopes.map((scope) => scope.search)).toEqual(['john', 'smith']);
    expect(
      recipientRuleFromSelection({
        selected: pick('driver', 'd-1', 'd-2'),
        scopes,
      }).scopes,
    ).toEqual([
      {
        audience: 'driver',
        search: 'john',
        includeInactive: false,
        excludedIds: [],
      },
      {
        audience: 'driver',
        search: 'smith',
        includeInactive: false,
        excludedIds: [],
      },
    ]);
  });

  it('replaces a scope whose search contains the new search, ignoring case', () => {
    let scopes = addSelectAllScope(
      [],
      selectAll('driver', ['d-1'], 'John Banda'),
    );
    scopes = addSelectAllScope(
      scopes,
      selectAll('driver', ['d-1', 'd-2'], 'john'),
    );
    expect(scopes.map((scope) => scope.search)).toEqual(['john']);
  });

  it('keeps a narrower search when the inactive filter differs', () => {
    let scopes = addSelectAllScope(
      [],
      selectAll('driver', ['d-1'], 'bla', true),
    );
    scopes = addSelectAllScope(scopes, selectAll('driver', DRIVERS));
    expect(scopes).toHaveLength(2);
  });

  it('replaces a scope with the same filters', () => {
    let scopes = addSelectAllScope([], selectAll('driver', ['d-1', 'd-2']));
    scopes = addSelectAllScope(scopes, selectAll('driver', ['d-3']));
    expect(scopes).toEqual([selectAll('driver', ['d-3'])]);
  });

  it('keeps partly overlapping scopes and saves each one exactly', () => {
    let scopes = addSelectAllScope([], selectAll('driver', ['d-1', 'd-2']));
    scopes = addSelectAllScope(
      scopes,
      selectAll('driver', ['d-2', 'd-3'], '', true),
    );
    expect(
      recipientRuleFromSelection({
        selected: pick('driver', 'd-1', 'd-3'),
        scopes,
      }).scopes,
    ).toEqual([
      {
        audience: 'driver',
        search: '',
        includeInactive: false,
        excludedIds: ['d-2'],
      },
      {
        audience: 'driver',
        search: '',
        includeInactive: true,
        excludedIds: ['d-2'],
      },
    ]);
  });

  it('records every unticked recipient as an exclusion, however many', () => {
    // No "half kept" cut-off: one kept out of four is still a scope.
    expect(
      recipientRuleFromSelection({
        selected: pick('driver', 'd-2'),
        scopes: [selectAll('driver', DRIVERS)],
      }),
    ).toEqual({
      mode: 'rules',
      scopes: [
        {
          audience: 'driver',
          search: '',
          includeInactive: false,
          excludedIds: ['d-1', 'd-3', 'd-4'],
        },
      ],
      extraIds: { driver: [], rider: [] },
    });
  });

  it('records a narrower "deselect all" as exclusions of the broad scope', () => {
    expect(
      recipientRuleFromSelection({
        selected: pick('driver', 'd-1', 'd-4'),
        scopes: [selectAll('driver', DRIVERS)],
      }).scopes[0].excludedIds,
    ).toEqual(['d-2', 'd-3']);
  });

  it('saves hand-picked recipients as ids only', () => {
    expect(
      recipientRuleFromSelection({
        selected: [...pick('driver', 'd-1'), ...pick('rider', 'r-1')],
        scopes: [],
      }),
    ).toEqual({
      mode: 'rules',
      scopes: [],
      extraIds: { driver: ['d-1'], rider: ['r-1'] },
    });
  });

  it('never covers an id of the other app', () => {
    expect(
      recipientRuleFromSelection({
        selected: [...pick('driver', ...DRIVERS), ...pick('rider', 'd-1')],
        scopes: [selectAll('driver', DRIVERS)],
      }).extraIds,
    ).toEqual({ driver: [], rider: ['d-1'] });
  });

  it('leaves out a scope that no longer covers anyone selected', () => {
    expect(
      recipientRuleFromSelection({
        selected: pick('rider', 'r-1'),
        scopes: [selectAll('driver', DRIVERS)],
      }),
    ).toEqual({
      mode: 'rules',
      scopes: [],
      extraIds: { driver: [], rider: ['r-1'] },
    });
  });

  it('saves an empty selection as the empty rule', () => {
    expect(recipientRuleFromSelection({ selected: [], scopes: [] })).toEqual(
      emptyRecipientRule(),
    );
  });

  it('keeps a restored scope that selected nobody, with its saved exclusions', () => {
    const restored: MessageDraftSelectAllScope = {
      ...selectAll('rider', ['r-1'], 'zomba'),
      savedExcludedIds: ['r-9', 'r-1'],
      keepWhenEmpty: true,
    };
    expect(
      recipientRuleFromSelection({
        selected: pick('driver', 'd-1'),
        scopes: [restored],
      }),
    ).toEqual({
      mode: 'rules',
      scopes: [
        {
          audience: 'rider',
          search: 'zomba',
          includeInactive: false,
          excludedIds: ['r-9', 'r-1'],
        },
      ],
      extraIds: { driver: ['d-1'], rider: [] },
    });
  });

  it('keeps saved exclusions that no longer match, unless ticked again', () => {
    const restored: MessageDraftSelectAllScope = {
      ...selectAll('rider', ['r-1', 'r-2']),
      savedExcludedIds: ['r-9', 'r-8'],
    };
    expect(
      recipientRuleFromSelection({
        selected: pick('rider', 'r-1', 'r-2', 'r-8'),
        scopes: [restored],
      }),
    ).toMatchObject({
      scopes: [{ excludedIds: ['r-9'] }],
      extraIds: { rider: ['r-8'] },
    });
  });
});

describe('pruneSelectAllScopes', () => {
  it('drops a scope once nobody it matched is selected', () => {
    const scopes = [selectAll('driver', DRIVERS), selectAll('rider', RIDERS)];
    expect(pruneSelectAllScopes(scopes, pick('rider', 'r-2'))).toEqual([
      selectAll('rider', RIDERS),
    ]);
  });

  it('drops every scope when the selection is cleared', () => {
    expect(
      pruneSelectAllScopes(
        [selectAll('driver', DRIVERS), selectAll('rider', RIDERS)],
        [],
      ),
    ).toEqual([]);
  });

  it('keeps a restored scope that selected nobody', () => {
    const restored = { ...selectAll('rider', []), keepWhenEmpty: true };
    expect(pruneSelectAllScopes([restored], [])).toEqual([restored]);
  });

  it('returns the same array when nothing changes', () => {
    const scopes = [selectAll('driver', DRIVERS)];
    expect(pruneSelectAllScopes(scopes, pick('driver', 'd-1'))).toBe(scopes);
  });
});

describe('restoreRecipientRule', () => {
  it('selects each scope minus its exclusions, plus hand-picked ids that still exist', () => {
    const restored = restoreRecipientRule(
      baseState().recipients,
      [
        ['r-1', 'u-3', 'r-new'],
        ['d-1', 'd-2'],
      ],
      { driver: ['d-7'], rider: [] },
    );
    expect(restored.selected).toEqual([
      ...pick('driver', 'd-1', 'd-2', 'd-7'),
      ...pick('rider', 'r-1', 'r-new'),
    ]);
    expect(restored.scopes).toEqual([
      {
        audience: 'rider',
        search: 'lilongwe',
        includeInactive: true,
        matchedIds: ['r-1', 'u-3', 'r-new'],
        savedExcludedIds: ['u-3', 'u-9'],
        keepWhenEmpty: false,
      },
      {
        audience: 'driver',
        search: '',
        includeInactive: false,
        matchedIds: ['d-1', 'd-2'],
        savedExcludedIds: [],
        keepWhenEmpty: false,
      },
    ]);
  });

  it('drops a hand-picked id whose account no longer exists', () => {
    expect(
      restoreRecipientRule(handPickedState().recipients, [], {
        driver: ['d-2'],
        rider: ['r-1'],
      }).selected,
    ).toEqual([...pick('driver', 'd-2'), ...pick('rider', 'r-1')]);
  });

  it('marks a scope that matches nobody, or only excluded ids, to be kept', () => {
    const rule = baseState().recipients;
    const restored = restoreRecipientRule(rule, [['u-3', 'u-9'], []], {
      driver: [],
      rider: [],
    });
    expect(restored.selected).toEqual([]);
    expect(restored.scopes.map((scope) => scope.keepWhenEmpty)).toEqual([
      true,
      true,
    ]);
    // Saved again unchanged, so an empty restore never empties the rule.
    expect(recipientRuleFromSelection(restored).scopes).toEqual(rule.scopes);
  });

  it('saves a restored selection back to the same rule', () => {
    const rule = baseState().recipients;
    const restored = restoreRecipientRule(
      rule,
      [['r-1', 'u-3', 'u-9'], ['d-1']],
      { driver: ['d-7'], rider: [] },
    );
    expect(recipientRuleFromSelection(restored)).toEqual(rule);
  });
});

describe('recipientIdChunks', () => {
  it('splits ids into lookups of at most the given size, in saved order', () => {
    const ids = Array.from({ length: 301 }, (_, index) => `id-${index}`);
    const chunks = recipientIdChunks(ids, 150);
    expect(chunks.map((chunk) => chunk.length)).toEqual([150, 150, 1]);
    expect(chunks.flat()).toEqual(ids);
  });

  it('keeps exactly one lookup for exactly the size', () => {
    const ids = Array.from({ length: 150 }, (_, index) => `id-${index}`);
    expect(recipientIdChunks(ids, 150)).toEqual([ids]);
  });

  it('sends each id once', () => {
    expect(recipientIdChunks(['a', 'b', 'a', 'c', 'b'], 2)).toEqual([
      ['a', 'b'],
      ['c'],
    ]);
  });

  it('makes no lookup for no ids', () => {
    expect(recipientIdChunks([], 150)).toEqual([]);
  });

  it('rejects a size that is not a positive integer', () => {
    expect(() => recipientIdChunks(['a'], 0)).toThrow(RangeError);
    expect(() => recipientIdChunks(['a'], 1.5)).toThrow(RangeError);
  });
});

describe('driverAction, driverWidget and rateAppExclusions draft fields', () => {
  const extendedState = (): MessageDraftState => ({
    ...baseState(),
    riderAction: { type: 'rate_app', externalUrl: '' },
    driverAction: {
      type: 'widget',
      externalUrl: 'https://ecoride.example/driver-bonus',
    },
    driverWidget: {
      blocks: [
        { type: 'text', style: 'emphasis', text: 'Drive this weekend' },
        {
          type: 'image',
          url: 'https://cdn.example/driver.webp',
          alt: 'Driver offer',
          details: { width: 1200, height: 800, bytes: 32_100 },
        },
        {
          type: 'list',
          items: [{ text: 'Bonus tier', detail: '10 trips' }],
        },
      ],
      actionKind: 'route',
      dismissLabel: 'Got it',
      routeLabel: 'Open dashboard',
      route: '/dashboard',
    },
    rateAppExclusions: {
      excludePositive: true,
      excludeFrictionCooldown: false,
    },
  });

  it('writes payload version 2 when new driver or rate-app actions are used', () => {
    expect(payloadOf(extendedState()).v).toBe(2);
    expect(
      payloadOf({
        ...baseState(),
        driverAction: { type: 'url', externalUrl: 'https://ecoride.mw/guide' },
      }).v,
    ).toBe(2);
    expect(
      payloadOf({
        ...baseState(),
        riderAction: { type: 'rate_app', externalUrl: '' },
      }).v,
    ).toBe(2);
  });

  it('round-trips driverAction, driverWidget, rate_app and rateAppExclusions through JSON', () => {
    const state = extendedState();
    const result = parseMessageDraft(throughJson(payloadOf(state)));
    expect(result).toEqual({ ok: true, state });
  });

  it('copies driverWidget blocks without leaking editor block ids', () => {
    const state = extendedState();
    (state.driverWidget!.blocks[0] as Record<string, unknown>).id = 'driver-w-9';
    const payload = payloadOf(state);
    expect(payload.driverWidget?.blocks).not.toBe(state.driverWidget?.blocks);
    expect(JSON.stringify(payload)).not.toContain('driver-w-9');
  });

  it.each<[string, (payload: Record<string, any>) => void]>([
    ['driverAction.type', (p) => (p.driverAction.type = 'invalid')],
    ['driverAction.externalUrl', (p) => (p.driverAction.externalUrl = 42)],
    ['driverWidget.blocks', (p) => (p.driverWidget.blocks = 'bad')],
    ['driverWidget.actionKind', (p) => (p.driverWidget.actionKind = 'url')],
    ['driverWidget.route', (p) => (p.driverWidget.route = null)],
    [
      'rateAppExclusions.excludePositive',
      (p) => (p.rateAppExclusions.excludePositive = 'yes'),
    ],
    [
      'rateAppExclusions.excludeFrictionCooldown',
      (p) => delete p.rateAppExclusions.excludeFrictionCooldown,
    ],
  ])('rejects invalid optional draft field %s', (field, change) => {
    const payload = throughJson(payloadOf(extendedState())) as Record<
      string,
      any
    >;
    change(payload);
    expect(parseMessageDraft(payload)).toEqual({
      ok: false,
      reason: 'invalid_field',
      field,
    });
  });
});

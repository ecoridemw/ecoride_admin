/**
 * Versioned draft model for the Compose Message dialog.
 *
 * The compose state is stored as plain JSON so it can be saved as a shared
 * creation draft and restored later. Recipients are stored as a rule, never as
 * recipient objects: each "Select all" is saved as its filters plus the ids
 * unticked since, and only hand-picked recipients are listed by id. The draft
 * stays under the 262144-byte payload cap and a "Select all" picks up new
 * recipients when the draft is resumed.
 *
 * This module is pure (no React, no API calls) so it can be unit tested.
 */

export const MESSAGE_DRAFT_V1_VERSION = 1;
export const MESSAGE_DRAFT_VERSION = 2;
export type MessageDraftVersion =
  | typeof MESSAGE_DRAFT_V1_VERSION
  | typeof MESSAGE_DRAFT_VERSION;

export type MessageDraftAudience = 'driver' | 'rider';
export type MessageDraftChannel = 'push' | 'sms' | 'email';
export type MessageDraftActionType = 'route' | 'url' | 'widget' | 'rate_app';
export type MessageDraftRiderActionType = MessageDraftActionType;
export type MessageDraftTextStyle = 'heading' | 'body' | 'emphasis';

const AUDIENCES: readonly MessageDraftAudience[] = ['driver', 'rider'];
const CHANNELS: readonly MessageDraftChannel[] = ['push', 'sms', 'email'];
const V1_ACTION_TYPES: readonly MessageDraftActionType[] = [
  'route',
  'url',
  'widget',
];
const ACTION_TYPES: readonly MessageDraftActionType[] = [
  'route',
  'url',
  'widget',
  'rate_app',
];
const TEXT_STYLES: readonly MessageDraftTextStyle[] = [
  'heading',
  'body',
  'emphasis',
];

/** A widget block without its editor id; ids are regenerated on load. */
export type MessageDraftWidgetBlock =
  | {
      type: 'image';
      url: string;
      alt: string;
      details?: { width: number; height: number; bytes: number };
    }
  | { type: 'text'; style: MessageDraftTextStyle; text: string }
  | { type: 'list'; items: Array<{ text: string; detail: string }> };

export interface MessageDraftWidget {
  blocks: MessageDraftWidgetBlock[];
  actionKind: 'dismiss' | 'route';
  dismissLabel: string;
  routeLabel: string;
  route: string;
}

/**
 * One "Select all": everyone in one app matching the search and the inactive
 * filter when the draft is resumed, minus the listed user ids.
 */
export interface MessageDraftRecipientScope {
  audience: MessageDraftAudience;
  search: string;
  includeInactive: boolean;
  excludedIds: string[];
}

/**
 * The selection as a rule: the union of every scope, plus hand-picked user ids
 * grouped by app. An empty rule has no scopes and no ids.
 */
export interface MessageDraftRecipients {
  mode: 'rules';
  scopes: MessageDraftRecipientScope[];
  extraIds: Record<MessageDraftAudience, string[]>;
}

export interface MessageDraftRateAppExclusions {
  excludePositive: boolean;
  excludeFrictionCooldown: boolean;
}

export interface MessageDraftState {
  /** The recipient tab that was open. */
  audience: MessageDraftAudience;
  channels: MessageDraftChannel[];
  /** Page each app opens from a push notification; '' is the app home. */
  routes: Record<MessageDraftAudience, string>;
  riderAction: { type: MessageDraftActionType; externalUrl: string };
  driverAction?: { type: MessageDraftActionType; externalUrl: string };
  widget: MessageDraftWidget;
  driverWidget?: MessageDraftWidget;
  rateAppExclusions?: MessageDraftRateAppExclusions;
  title: string;
  body: string;
  recipients: MessageDraftRecipients;
}

export type MessageDraftPayload = {
  v: MessageDraftVersion;
} & MessageDraftState;

export type MessageDraftParseFailureReason =
  'not_an_object' | 'unsupported_version' | 'invalid_field';

export type MessageDraftParseResult =
  | { ok: true; state: MessageDraftState }
  | {
      ok: false;
      reason: MessageDraftParseFailureReason;
      /** Dotted path of the first field that failed, for `invalid_field`. */
      field?: string;
    };

/** Largest serialized draft, in UTF-8 bytes; the API cap is 262144. */
export const MESSAGE_DRAFT_MAX_BYTES = 250_000;

export type MessageDraftSerializeResult =
  | {
      ok: true;
      payload: MessageDraftPayload;
      /** `payload` as the JSON text to store. */
      json: string;
      bytes: number;
    }
  | { ok: false; reason: 'too_large'; bytes: number; limit: number };

/**
 * Builds the payload to store. The payload shares no references with `state`.
 * A payload over `MESSAGE_DRAFT_MAX_BYTES` is a failure, so it is never saved.
 */
export function serializeMessageDraft(
  state: MessageDraftState,
): MessageDraftSerializeResult {
  const payload = buildPayload(state);
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json).length;
  if (bytes > MESSAGE_DRAFT_MAX_BYTES)
    return {
      ok: false,
      reason: 'too_large',
      bytes,
      limit: MESSAGE_DRAFT_MAX_BYTES,
    };
  return { ok: true, payload, json, bytes };
}

function copyWidget(widget: MessageDraftWidget): MessageDraftWidget {
  return {
    blocks: widget.blocks.map(copyBlock),
    actionKind: widget.actionKind,
    dismissLabel: widget.dismissLabel,
    routeLabel: widget.routeLabel,
    route: widget.route,
  };
}

function requiresDraftV2(state: MessageDraftState): boolean {
  return (
    state.riderAction.type === 'rate_app' ||
    state.driverAction !== undefined ||
    state.driverWidget !== undefined ||
    state.rateAppExclusions !== undefined
  );
}

function buildPayload(state: MessageDraftState): MessageDraftPayload {
  const version: MessageDraftVersion = requiresDraftV2(state)
    ? MESSAGE_DRAFT_VERSION
    : MESSAGE_DRAFT_V1_VERSION;
  return {
    v: version,
    audience: state.audience,
    channels: CHANNELS.filter((channel) => state.channels.includes(channel)),
    routes: { driver: state.routes.driver, rider: state.routes.rider },
    riderAction: {
      type: state.riderAction.type,
      externalUrl: state.riderAction.externalUrl,
    },
    ...(state.driverAction
      ? {
          driverAction: {
            type: state.driverAction.type,
            externalUrl: state.driverAction.externalUrl,
          },
        }
      : {}),
    widget: copyWidget(state.widget),
    ...(state.driverWidget
      ? { driverWidget: copyWidget(state.driverWidget) }
      : {}),
    ...(state.rateAppExclusions
      ? {
          rateAppExclusions: {
            excludePositive: state.rateAppExclusions.excludePositive,
            excludeFrictionCooldown:
              state.rateAppExclusions.excludeFrictionCooldown,
          },
        }
      : {}),
    title: state.title,
    body: state.body,
    recipients: {
      mode: 'rules',
      scopes: state.recipients.scopes.map((scope) => ({
        audience: scope.audience,
        search: scope.search,
        includeInactive: scope.includeInactive,
        excludedIds: [...scope.excludedIds],
      })),
      extraIds: {
        driver: [...state.recipients.extraIds.driver],
        rider: [...state.recipients.extraIds.rider],
      },
    },
  };
}

function copyBlock(block: MessageDraftWidgetBlock): MessageDraftWidgetBlock {
  if (block.type === 'image')
    return {
      type: 'image',
      url: block.url,
      alt: block.alt,
      ...(block.details
        ? {
            details: {
              width: block.details.width,
              height: block.details.height,
              bytes: block.details.bytes,
            },
          }
        : {}),
    };
  if (block.type === 'text')
    return { type: 'text', style: block.style, text: block.text };
  return {
    type: 'list',
    items: block.items.map((item) => ({
      text: item.text,
      detail: item.detail,
    })),
  };
}

/** Raised inside `parseMessageDraft` only; never escapes the module. */
class InvalidField extends Error {
  constructor(readonly field: string) {
    super(field);
  }
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function object(value: unknown, field: string): JsonObject {
  if (!isObject(value)) throw new InvalidField(field);
  return value;
}

function string(value: unknown, field: string): string {
  if (typeof value !== 'string') throw new InvalidField(field);
  return value;
}

function boolean(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new InvalidField(field);
  return value;
}

function finiteNumber(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw new InvalidField(field);
  return value;
}

function oneOf<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string,
): T {
  if (typeof value !== 'string' || !allowed.includes(value as T))
    throw new InvalidField(field);
  return value as T;
}

function array(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw new InvalidField(field);
  return value;
}

/** A list of distinct, non-empty id strings. */
function idList(value: unknown, field: string): string[] {
  const ids = array(value, field).map((id, index) => {
    if (typeof id !== 'string' || !id)
      throw new InvalidField(`${field}[${index}]`);
    return id;
  });
  return [...new Set(ids)];
}

function parseBlock(value: unknown, field: string): MessageDraftWidgetBlock {
  const block = object(value, field);
  const type = oneOf(
    block.type,
    ['image', 'text', 'list'] as const,
    `${field}.type`,
  );
  if (type === 'image') {
    const parsed: MessageDraftWidgetBlock = {
      type,
      url: string(block.url, `${field}.url`),
      alt: string(block.alt, `${field}.alt`),
    };
    if (block.details !== undefined) {
      const details = object(block.details, `${field}.details`);
      parsed.details = {
        width: finiteNumber(details.width, `${field}.details.width`),
        height: finiteNumber(details.height, `${field}.details.height`),
        bytes: finiteNumber(details.bytes, `${field}.details.bytes`),
      };
    }
    return parsed;
  }
  if (type === 'text')
    return {
      type,
      style: oneOf(block.style, TEXT_STYLES, `${field}.style`),
      text: string(block.text, `${field}.text`),
    };
  return {
    type,
    items: array(block.items, `${field}.items`).map((value, index) => {
      const item = object(value, `${field}.items[${index}]`);
      return {
        text: string(item.text, `${field}.items[${index}].text`),
        detail: string(item.detail, `${field}.items[${index}].detail`),
      };
    }),
  };
}

function parseRecipients(value: unknown): MessageDraftRecipients {
  const rule = object(value, 'recipients');
  oneOf(rule.mode, ['rules'] as const, 'recipients.mode');
  const extraIds = object(rule.extraIds, 'recipients.extraIds');
  return {
    mode: 'rules',
    scopes: array(rule.scopes, 'recipients.scopes').map((value, index) => {
      const field = `recipients.scopes[${index}]`;
      const scope = object(value, field);
      return {
        audience: oneOf(scope.audience, AUDIENCES, `${field}.audience`),
        search: string(scope.search, `${field}.search`),
        includeInactive: boolean(
          scope.includeInactive,
          `${field}.includeInactive`,
        ),
        excludedIds: idList(scope.excludedIds, `${field}.excludedIds`),
      };
    }),
    extraIds: {
      driver: idList(extraIds.driver, 'recipients.extraIds.driver'),
      rider: idList(extraIds.rider, 'recipients.extraIds.rider'),
    },
  };
}

function parseWidget(value: unknown, field: string): MessageDraftWidget {
  const widget = object(value, field);
  return {
    blocks: array(widget.blocks, `${field}.blocks`).map((block, index) =>
      parseBlock(block, `${field}.blocks[${index}]`),
    ),
    actionKind: oneOf(
      widget.actionKind,
      ['dismiss', 'route'] as const,
      `${field}.actionKind`,
    ),
    dismissLabel: string(widget.dismissLabel, `${field}.dismissLabel`),
    routeLabel: string(widget.routeLabel, `${field}.routeLabel`),
    route: string(widget.route, `${field}.route`),
  };
}

function parseAction(
  value: unknown,
  field: string,
  allowedTypes: readonly MessageDraftActionType[],
): { type: MessageDraftActionType; externalUrl: string } {
  const action = object(value, field);
  return {
    type: oneOf(action.type, allowedTypes, `${field}.type`),
    externalUrl: string(action.externalUrl, `${field}.externalUrl`),
  };
}

function parseRateAppExclusions(
  value: unknown,
  field: string,
): MessageDraftRateAppExclusions {
  const exclusions = object(value, field);
  return {
    excludePositive: boolean(
      exclusions.excludePositive,
      `${field}.excludePositive`,
    ),
    excludeFrictionCooldown: boolean(
      exclusions.excludeFrictionCooldown,
      `${field}.excludeFrictionCooldown`,
    ),
  };
}

function parseState(
  input: JsonObject,
  version: MessageDraftVersion,
): MessageDraftState {
  const routes = object(input.routes, 'routes');
  const channels = array(input.channels, 'channels').map((channel, index) =>
    oneOf(channel, CHANNELS, `channels[${index}]`),
  );
  const allowedActionTypes =
    version === MESSAGE_DRAFT_V1_VERSION ? V1_ACTION_TYPES : ACTION_TYPES;
  const state: MessageDraftState = {
    audience: oneOf(input.audience, AUDIENCES, 'audience'),
    channels: CHANNELS.filter((channel) => channels.includes(channel)),
    routes: {
      driver: string(routes.driver, 'routes.driver'),
      rider: string(routes.rider, 'routes.rider'),
    },
    riderAction: parseAction(
      input.riderAction,
      'riderAction',
      allowedActionTypes,
    ),
    widget: parseWidget(input.widget, 'widget'),
    title: string(input.title, 'title'),
    body: string(input.body, 'body'),
    recipients: parseRecipients(input.recipients),
  };
  if (version === MESSAGE_DRAFT_VERSION) {
    if (input.driverAction !== undefined) {
      state.driverAction = parseAction(
        input.driverAction,
        'driverAction',
        ACTION_TYPES,
      );
    }
    if (input.driverWidget !== undefined) {
      state.driverWidget = parseWidget(input.driverWidget, 'driverWidget');
    }
    if (input.rateAppExclusions !== undefined) {
      state.rateAppExclusions = parseRateAppExclusions(
        input.rateAppExclusions,
        'rateAppExclusions',
      );
    }
  }
  return state;
}

/**
 * Reads a stored payload. The input is untrusted JSON: an unknown version, a
 * wrong type or a missing field returns a failure. It never throws and never
 * returns a partly filled state. Unknown extra fields are dropped.
 */
export function parseMessageDraft(input: unknown): MessageDraftParseResult {
  try {
    if (!isObject(input)) return { ok: false, reason: 'not_an_object' };
    if (
      input.v !== MESSAGE_DRAFT_V1_VERSION &&
      input.v !== MESSAGE_DRAFT_VERSION
    )
      return { ok: false, reason: 'unsupported_version' };
    return { ok: true, state: parseState(input, input.v) };
  } catch (error) {
    // Hostile input (a throwing getter or proxy) is also only a failure.
    return {
      ok: false,
      reason: 'invalid_field',
      ...(error instanceof InvalidField ? { field: error.field } : {}),
    };
  }
}

type SelectedRecipient = { audience: MessageDraftAudience; userId: string };

/** The empty selection. */
export function emptyRecipientRule(): MessageDraftRecipients {
  return { mode: 'rules', scopes: [], extraIds: { driver: [], rider: [] } };
}

/** A "Select all" the dialog ran or restored, with every user id it matched. */
export interface MessageDraftSelectAllScope {
  audience: MessageDraftAudience;
  search: string;
  includeInactive: boolean;
  matchedIds: string[];
  /** Exclusions read from a restored draft; empty for a new "Select all". */
  savedExcludedIds: string[];
  /**
   * A restored scope that selected nobody (it matched nobody, or everyone it
   * matched was excluded). It stays in the rule until the admin replaces it
   * with a new "Select all" for the same filters or clears the selection.
   */
  keepWhenEmpty: boolean;
}

/** The dialog's selection, reduced to what a rule needs. */
export interface MessageDraftSelection {
  selected: SelectedRecipient[];
  /** The "Select all" scopes still in effect, oldest first. */
  scopes: MessageDraftSelectAllScope[];
}

/**
 * True when the filters of `inner` can only match people `outer` also matches:
 * the same app and inactive filter, and an `outer` search that is empty or
 * part of the `inner` search (ignoring case). Matches loaded today are not
 * enough, because a scope is resolved again when the draft is resumed.
 */
function filterWithin(
  inner: Pick<
    MessageDraftSelectAllScope,
    'audience' | 'search' | 'includeInactive'
  >,
  outer: Pick<
    MessageDraftSelectAllScope,
    'audience' | 'search' | 'includeInactive'
  >,
) {
  return (
    inner.audience === outer.audience &&
    inner.includeInactive === outer.includeInactive &&
    (outer.search === '' ||
      inner.search.toLowerCase().includes(outer.search.toLowerCase()))
  );
}

function selectedIdsByApp(selected: SelectedRecipient[]) {
  const ids: Record<MessageDraftAudience, Set<string>> = {
    driver: new Set(),
    rider: new Set(),
  };
  for (const recipient of selected)
    ids[recipient.audience].add(recipient.userId);
  return ids;
}

/**
 * Records a new "Select all". It replaces any scope whose filters are the same
 * or provably narrower (see `filterWithin`); every other scope is kept.
 */
export function addSelectAllScope(
  scopes: MessageDraftSelectAllScope[],
  scope: MessageDraftSelectAllScope,
): MessageDraftSelectAllScope[] {
  return [...scopes.filter((current) => !filterWithin(current, scope)), scope];
}

/**
 * Drops the scopes that no longer cover any selected recipient, so a recipient
 * ticked again later is not read as everyone in that scope. Returns `scopes`
 * itself when nothing changed.
 */
export function pruneSelectAllScopes(
  scopes: MessageDraftSelectAllScope[],
  selected: SelectedRecipient[],
): MessageDraftSelectAllScope[] {
  const ids = selectedIdsByApp(selected);
  const kept = scopes.filter(
    (scope) =>
      scope.keepWhenEmpty ||
      scope.matchedIds.some((id) => ids[scope.audience].has(id)),
  );
  return kept.length === scopes.length ? scopes : kept;
}

/**
 * Turns a selection into a rule that resolves to exactly the same recipients
 * today. Each scope that still covers a selected recipient is saved with the
 * ids it matched but are not selected as exclusions. A scope whose filters are
 * provably narrower than another kept scope's adds nothing and is left out. Selected recipients
 * that no scope covers are listed by id.
 */
export function recipientRuleFromSelection({
  selected,
  scopes,
}: MessageDraftSelection): MessageDraftRecipients {
  const selectedIds = selectedIdsByApp(selected);
  const live = scopes.filter(
    (scope) =>
      scope.keepWhenEmpty ||
      scope.matchedIds.some((id) => selectedIds[scope.audience].has(id)),
  );
  const kept = live.filter(
    (scope, index) =>
      !live.some(
        (other, otherIndex) =>
          otherIndex !== index &&
          filterWithin(scope, other) &&
          // Two scopes with the same filters: keep the older one.
          (!filterWithin(other, scope) || otherIndex < index),
      ),
  );
  const covered: Record<MessageDraftAudience, Set<string>> = {
    driver: new Set(),
    rider: new Set(),
  };
  const ruleScopes = kept.map((scope) => {
    const selectedHere = selectedIds[scope.audience];
    for (const id of scope.matchedIds)
      if (selectedHere.has(id)) covered[scope.audience].add(id);
    return {
      audience: scope.audience,
      search: scope.search,
      includeInactive: scope.includeInactive,
      excludedIds: [
        ...new Set([...scope.savedExcludedIds, ...scope.matchedIds]),
      ].filter((id) => !selectedHere.has(id)),
    };
  });
  const extraIds: Record<MessageDraftAudience, string[]> = {
    driver: [],
    rider: [],
  };
  for (const audience of AUDIENCES)
    for (const id of selectedIds[audience])
      if (!covered[audience].has(id)) extraIds[audience].push(id);
  return { mode: 'rules', scopes: ruleScopes, extraIds };
}

/**
 * Rebuilds the selection from a saved rule once its recipients are loaded
 * again. `matchedIds[i]` holds every user id that `rule.scopes[i]` matches
 * today, and `existingIds` the hand-picked ids whose accounts still exist.
 */
export function restoreRecipientRule(
  rule: MessageDraftRecipients,
  matchedIds: string[][],
  existingIds: Record<MessageDraftAudience, string[]>,
): MessageDraftSelection {
  const selectedIds: Record<MessageDraftAudience, Set<string>> = {
    driver: new Set(),
    rider: new Set(),
  };
  const scopes = rule.scopes.map((scope, index) => {
    const matched = matchedIds[index] ?? [];
    const excluded = new Set(scope.excludedIds);
    const included = matched.filter((id) => !excluded.has(id));
    for (const id of included) selectedIds[scope.audience].add(id);
    return {
      audience: scope.audience,
      search: scope.search,
      includeInactive: scope.includeInactive,
      matchedIds: [...matched],
      savedExcludedIds: [...scope.excludedIds],
      keepWhenEmpty: included.length === 0,
    };
  });
  for (const audience of AUDIENCES) {
    const exists = new Set(existingIds[audience]);
    for (const id of rule.extraIds[audience])
      if (exists.has(id)) selectedIds[audience].add(id);
  }
  return {
    selected: AUDIENCES.flatMap((audience) =>
      [...selectedIds[audience]].map((userId) => ({ audience, userId })),
    ),
    scopes,
  };
}

/**
 * Splits hand-picked ids into lookups of at most `size` distinct ids each, in
 * their saved order. The recipients endpoint accepts at most 150 ids per call.
 */
export function recipientIdChunks(ids: string[], size: number): string[][] {
  if (!Number.isInteger(size) || size < 1)
    throw new RangeError('size must be a positive integer');
  const distinct = [...new Set(ids)];
  const chunks: string[][] = [];
  for (let start = 0; start < distinct.length; start += size)
    chunks.push(distinct.slice(start, start + size));
  return chunks;
}

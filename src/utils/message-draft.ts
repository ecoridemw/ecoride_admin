/**
 * Versioned draft model for the Compose Message dialog.
 *
 * The compose state is stored as plain JSON so it can be saved as a shared
 * creation draft and restored later. Recipients are stored as a rule, never as
 * recipient objects: the draft stays under the 262144-byte payload cap and a
 * "select all" draft picks up new recipients when it is resumed.
 *
 * This module is pure (no React, no API calls) so it can be unit tested.
 */

export const MESSAGE_DRAFT_VERSION = 1;

export type MessageDraftAudience = 'driver' | 'rider';
export type MessageDraftChannel = 'push' | 'sms' | 'email';
export type MessageDraftRiderActionType = 'route' | 'url' | 'widget';
export type MessageDraftTextStyle = 'heading' | 'body' | 'emphasis';

const AUDIENCES: readonly MessageDraftAudience[] = ['driver', 'rider'];
const CHANNELS: readonly MessageDraftChannel[] = ['push', 'sms', 'email'];
const RIDER_ACTION_TYPES: readonly MessageDraftRiderActionType[] = [
  'route',
  'url',
  'widget',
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

/** Everyone matching the filters, minus the listed user ids. */
export interface MessageDraftAllRecipients {
  mode: 'all';
  filters: { audience: MessageDraftAudience; search: string };
  includeInactive: boolean;
  excludedIds: string[];
}

/** A hand-picked list of user ids, grouped by app. */
export interface MessageDraftExplicitRecipients {
  mode: 'explicit';
  ids: Record<MessageDraftAudience, string[]>;
}

export type MessageDraftRecipients =
  MessageDraftAllRecipients | MessageDraftExplicitRecipients;

export interface MessageDraftState {
  /** The recipient tab that was open. */
  audience: MessageDraftAudience;
  channels: MessageDraftChannel[];
  /** Page each app opens from a push notification; '' is the app home. */
  routes: Record<MessageDraftAudience, string>;
  riderAction: { type: MessageDraftRiderActionType; externalUrl: string };
  widget: MessageDraftWidget;
  title: string;
  body: string;
  recipients: MessageDraftRecipients;
}

export type MessageDraftPayload = {
  v: typeof MESSAGE_DRAFT_VERSION;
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

/** Builds the JSON payload to store. The result shares no references with `state`. */
export function serializeMessageDraft(
  state: MessageDraftState,
): MessageDraftPayload {
  return {
    v: MESSAGE_DRAFT_VERSION,
    audience: state.audience,
    channels: CHANNELS.filter((channel) => state.channels.includes(channel)),
    routes: { driver: state.routes.driver, rider: state.routes.rider },
    riderAction: {
      type: state.riderAction.type,
      externalUrl: state.riderAction.externalUrl,
    },
    widget: {
      blocks: state.widget.blocks.map(copyBlock),
      actionKind: state.widget.actionKind,
      dismissLabel: state.widget.dismissLabel,
      routeLabel: state.widget.routeLabel,
      route: state.widget.route,
    },
    title: state.title,
    body: state.body,
    recipients:
      state.recipients.mode === 'all'
        ? {
            mode: 'all',
            filters: {
              audience: state.recipients.filters.audience,
              search: state.recipients.filters.search,
            },
            includeInactive: state.recipients.includeInactive,
            excludedIds: [...state.recipients.excludedIds],
          }
        : {
            mode: 'explicit',
            ids: {
              driver: [...state.recipients.ids.driver],
              rider: [...state.recipients.ids.rider],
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
  const mode = oneOf(
    rule.mode,
    ['all', 'explicit'] as const,
    'recipients.mode',
  );
  if (mode === 'all') {
    const filters = object(rule.filters, 'recipients.filters');
    return {
      mode,
      filters: {
        audience: oneOf(
          filters.audience,
          AUDIENCES,
          'recipients.filters.audience',
        ),
        search: string(filters.search, 'recipients.filters.search'),
      },
      includeInactive: boolean(
        rule.includeInactive,
        'recipients.includeInactive',
      ),
      excludedIds: idList(rule.excludedIds, 'recipients.excludedIds'),
    };
  }
  const ids = object(rule.ids, 'recipients.ids');
  return {
    mode,
    ids: {
      driver: idList(ids.driver, 'recipients.ids.driver'),
      rider: idList(ids.rider, 'recipients.ids.rider'),
    },
  };
}

function parseState(input: JsonObject): MessageDraftState {
  const routes = object(input.routes, 'routes');
  const riderAction = object(input.riderAction, 'riderAction');
  const widget = object(input.widget, 'widget');
  const channels = array(input.channels, 'channels').map((channel, index) =>
    oneOf(channel, CHANNELS, `channels[${index}]`),
  );
  return {
    audience: oneOf(input.audience, AUDIENCES, 'audience'),
    channels: CHANNELS.filter((channel) => channels.includes(channel)),
    routes: {
      driver: string(routes.driver, 'routes.driver'),
      rider: string(routes.rider, 'routes.rider'),
    },
    riderAction: {
      type: oneOf(riderAction.type, RIDER_ACTION_TYPES, 'riderAction.type'),
      externalUrl: string(riderAction.externalUrl, 'riderAction.externalUrl'),
    },
    widget: {
      blocks: array(widget.blocks, 'widget.blocks').map((block, index) =>
        parseBlock(block, `widget.blocks[${index}]`),
      ),
      actionKind: oneOf(
        widget.actionKind,
        ['dismiss', 'route'] as const,
        'widget.actionKind',
      ),
      dismissLabel: string(widget.dismissLabel, 'widget.dismissLabel'),
      routeLabel: string(widget.routeLabel, 'widget.routeLabel'),
      route: string(widget.route, 'widget.route'),
    },
    title: string(input.title, 'title'),
    body: string(input.body, 'body'),
    recipients: parseRecipients(input.recipients),
  };
}

/**
 * Reads a stored payload. The input is untrusted JSON: an unknown version, a
 * wrong type or a missing field returns a failure. It never throws and never
 * returns a partly filled state. Unknown extra fields are dropped.
 */
export function parseMessageDraft(input: unknown): MessageDraftParseResult {
  try {
    if (!isObject(input)) return { ok: false, reason: 'not_an_object' };
    if (input.v !== MESSAGE_DRAFT_VERSION)
      return { ok: false, reason: 'unsupported_version' };
    return { ok: true, state: parseState(input) };
  } catch (error) {
    // Hostile input (a throwing getter or proxy) is also only a failure.
    return {
      ok: false,
      reason: 'invalid_field',
      ...(error instanceof InvalidField ? { field: error.field } : {}),
    };
  }
}

/** The dialog's selection, reduced to what a rule needs. */
export interface MessageDraftSelection {
  selected: Array<{ audience: MessageDraftAudience; userId: string }>;
  /** The last "Select all" the admin ran, with every user id it matched. */
  allMatching: {
    audience: MessageDraftAudience;
    search: string;
    includeInactive: boolean;
    userIds: string[];
  } | null;
}

/**
 * Turns a selection into a rule. It is an "all" rule only when every selected
 * recipient came from the last "Select all" and at least half of that result is
 * still selected; anything else is an explicit list, so a few hand-picked
 * recipients never grow into "everyone" when the draft is resumed.
 */
export function recipientRuleFromSelection({
  selected,
  allMatching,
}: MessageDraftSelection): MessageDraftRecipients {
  if (allMatching && selected.length > 0) {
    const matching = new Set(allMatching.userIds);
    const fromSelectAll = selected.every(
      (recipient) =>
        recipient.audience === allMatching.audience &&
        matching.has(recipient.userId),
    );
    if (fromSelectAll) {
      const kept = new Set(selected.map((recipient) => recipient.userId));
      const excludedIds = [...matching].filter((userId) => !kept.has(userId));
      if (excludedIds.length <= kept.size)
        return {
          mode: 'all',
          filters: {
            audience: allMatching.audience,
            search: allMatching.search,
          },
          includeInactive: allMatching.includeInactive,
          excludedIds,
        };
    }
  }
  const ids: Record<MessageDraftAudience, string[]> = { driver: [], rider: [] };
  for (const recipient of selected)
    ids[recipient.audience].push(recipient.userId);
  return { mode: 'explicit', ids };
}

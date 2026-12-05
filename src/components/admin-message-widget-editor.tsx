import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  uploadAdminMessageWidgetImage,
  type AdminMessageWidget,
  type AdminMessageWidgetBlock,
  type AdminMessageWidgetTextStyle,
  getUserFacingError,
} from '../api';
import { ClickableSelectorTab } from './clickable-selector-tabs';
import {
  FORM_LABEL_CLASS,
  HiddenFileInput,
  InputControl,
  TextAreaControl,
} from './form-controls';
import { InlineNotice } from './inline-notice';
import { MarketingShowcaseImageCropDialog } from './marketing-showcase-image-crop-dialog';
import { SelectorMenu } from './selector-menu';
import { useDropdownMenu } from '../hooks/use-dropdown-menu';
import {
  ADMIN_MESSAGE_WIDGET_CROP,
  formatMarketingImageBytes,
  prepareMarketingImageSource,
  type MarketingImageSource,
  type ProcessedMarketingImage,
} from '../utils/marketing-showcase-image';
import type { MessageDraftWidget } from '../utils/message-draft';

/** Schema v1 limits; the API enforces the same values (AdminMessageWidgetValidator). */
export const WIDGET_LIMITS = {
  blocks: 8,
  images: 2,
  texts: 6,
  lists: 2,
  listItems: 8,
  text: 500,
  alt: 140,
  itemText: 120,
  itemDetail: 80,
  label: 24,
  renderedCharacters: 2000,
} as const;

const DEFAULT_DISMISS_LABEL = 'Got it';
const DEFAULT_ROUTE_LABEL = 'Go there';
const UPDATE_APP_LABEL = 'Update app';

interface DraftListItem {
  id: string;
  text: string;
  detail: string;
}

export type DraftWidgetBlock =
  | {
      id: string;
      type: 'image';
      url: string;
      alt: string;
      details?: {
        width: number;
        height: number;
        bytes: number;
      };
    }
  | {
      id: string;
      type: 'text';
      style: AdminMessageWidgetTextStyle;
      text: string;
    }
  | { id: string; type: 'list'; items: DraftListItem[] };

export interface WidgetDraft {
  blocks: DraftWidgetBlock[];
  actionKind: 'dismiss' | 'route';
  dismissLabel: string;
  routeLabel: string;
  route: string;
}

let draftIdCounter = 0;
const nextDraftId = () => `widget-${++draftIdCounter}`;

const emptyItem = (): DraftListItem => ({
  id: nextDraftId(),
  text: '',
  detail: '',
});

export function createWidgetDraft(): WidgetDraft {
  return {
    blocks: [
      {
        id: nextDraftId(),
        type: 'text',
        style: 'heading',
        text: '',
      },
    ],
    actionKind: 'dismiss',
    dismissLabel: DEFAULT_DISMISS_LABEL,
    routeLabel: DEFAULT_ROUTE_LABEL,
    route: '',
  };
}

/** The editor state without its ids, for a saved message draft. */
export function widgetDraftToSnapshot(draft: WidgetDraft): MessageDraftWidget {
  return {
    blocks: draft.blocks.map((block) => {
      if (block.type === 'image')
        return {
          type: 'image',
          url: block.url,
          alt: block.alt,
          ...(block.details ? { details: { ...block.details } } : {}),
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
    }),
    actionKind: draft.actionKind,
    dismissLabel: draft.dismissLabel,
    routeLabel: draft.routeLabel,
    route: draft.route,
  };
}

/**
 * Rebuilds the editor state from a saved message draft. Block and item ids come
 * from the module counter, so they are issued again here and never read from
 * the draft: a stored id could repeat one already used on this page.
 */
export function widgetDraftFromSnapshot(
  snapshot: MessageDraftWidget,
): WidgetDraft {
  return {
    blocks: snapshot.blocks.map((block): DraftWidgetBlock => {
      if (block.type === 'image')
        return {
          id: nextDraftId(),
          type: 'image',
          url: block.url,
          alt: block.alt,
          ...(block.details ? { details: { ...block.details } } : {}),
        };
      if (block.type === 'text')
        return {
          id: nextDraftId(),
          type: 'text',
          style: block.style,
          text: block.text,
        };
      return {
        id: nextDraftId(),
        type: 'list',
        items: block.items.map((item) => ({
          id: nextDraftId(),
          text: item.text,
          detail: item.detail,
        })),
      };
    }),
    actionKind: snapshot.actionKind,
    dismissLabel: snapshot.dismissLabel,
    routeLabel: snapshot.routeLabel,
    route: snapshot.route,
  };
}

function defaultWidgetRouteLabel(route: string) {
  return route === '/update-app' ? UPDATE_APP_LABEL : DEFAULT_ROUTE_LABEL;
}

function routeButtonLabel(draft: WidgetDraft) {
  return draft.routeLabel.trim() || defaultWidgetRouteLabel(draft.route);
}

export function selectWidgetRoute(draft: WidgetDraft, route: string): WidgetDraft {
  const label = draft.routeLabel.trim();
  return {
    ...draft,
    route,
    routeLabel:
      !label || label === defaultWidgetRouteLabel(draft.route)
        ? defaultWidgetRouteLabel(route)
        : draft.routeLabel,
  };
}

export function widgetDraftToRequest(draft: WidgetDraft): AdminMessageWidget {
  const blocks: AdminMessageWidgetBlock[] = draft.blocks.map((block) => {
    if (block.type === 'image')
      return {
        type: 'image',
        url: block.url,
        alt: block.alt.trim(),
        aspect: 1.5,
      };
    if (block.type === 'text')
      return {
        type: 'text',
        style: block.style,
        text: block.text.trim(),
      };
    return {
      type: 'list',
      variant: 'rows',
      items: block.items.map((item) => ({
        text: item.text.trim(),
        detail: item.detail.trim() || null,
      })),
    };
  });
  const label =
    draft.actionKind === 'route'
      ? routeButtonLabel(draft)
      : draft.dismissLabel.trim() || DEFAULT_DISMISS_LABEL;
  return {
    schemaVersion: 1,
    primaryAction:
      draft.actionKind === 'route'
        ? { kind: 'route', label, route: draft.route }
        : { kind: 'dismiss', label },
    blocks,
  };
}

export interface WidgetDraftValidation {
  valid: boolean;
  blockErrors: Record<string, string>;
  actionError: string;
  formError: string;
}

/** Field-level checks shown beside each block; the API repeats them authoritatively. */
export function validateWidgetDraft(draft: WidgetDraft): WidgetDraftValidation {
  const blockErrors: Record<string, string> = {};
  let rendered = 0;
  for (const block of draft.blocks) {
    if (block.type === 'image') {
      if (!block.url) blockErrors[block.id] = 'Upload an image.';
      else if (!block.alt.trim())
        blockErrors[block.id] = 'Describe the image for screen readers.';
    } else if (block.type === 'text') {
      const length = block.text.trim().length;
      rendered += length;
      if (length === 0)
        blockErrors[block.id] = 'Enter the text or remove this block.';
    } else {
      block.items.forEach((item) => {
        rendered += item.text.trim().length + item.detail.trim().length;
      });
      if (block.items.some((item) => !item.text.trim()))
        blockErrors[block.id] = 'Every list row needs text.';
    }
  }

  const actionError =
    draft.actionKind === 'route' && !draft.route
      ? 'Choose the page the button opens.'
      : '';
  const formError =
    draft.blocks.length === 0
      ? 'Add at least one block.'
      : rendered > WIDGET_LIMITS.renderedCharacters
        ? `Widget text is ${rendered} characters; the limit is ${WIDGET_LIMITS.renderedCharacters}.`
        : '';
  return {
    valid: Object.keys(blockErrors).length === 0 && !actionError && !formError,
    blockErrors,
    actionError,
    formError,
  };
}

const TEXT_STYLE_OPTIONS: Array<{
  value: AdminMessageWidgetTextStyle;
  label: string;
  description: string;
}> = [
  {
    value: 'heading',
    label: 'Heading',
    description: 'Bold, one step below the dialog title',
  },
  {
    value: 'body',
    label: 'Body',
    description: 'Regular muted text',
  },
  {
    value: 'emphasis',
    label: 'Emphasis',
    description: 'Bold body text',
  },
];

function TextStyleMenu({
  value,
  onChange,
}: {
  value: AdminMessageWidgetTextStyle;
  onChange: (style: AdminMessageWidgetTextStyle) => void;
}) {
  const menu = useDropdownMenu();
  return (
    <SelectorMenu
      menuRef={menu.menuRef}
      isOpen={menu.isOpen}
      selectedLabel={
        TEXT_STYLE_OPTIONS.find((option) => option.value === value)?.label ??
        'Body'
      }
      selectedValue={value}
      options={TEXT_STYLE_OPTIONS}
      onToggle={menu.toggleMenu}
      onSelect={(next) => {
        onChange(next as AdminMessageWidgetTextStyle);
        menu.closeMenu();
      }}
      showDescriptions
      ariaLabel="Text style"
    />
  );
}

const BLOCK_TITLES: Record<DraftWidgetBlock['type'], string> = {
  image: 'Image',
  text: 'Text',
  list: 'List',
};

export function AdminMessageWidgetEditor({
  draft,
  onChange,
  validation,
  routePicker,
  onUploadingChange,
}: {
  draft: WidgetDraft;
  onChange: (draft: WidgetDraft) => void;
  validation: WidgetDraftValidation;
  /** The composer's rider AppRoutePicker, for the route button. */
  routePicker: ReactNode;
  onUploadingChange?: (uploading: boolean) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<string | null>(null);
  const [cropSource, setCropSource] = useState<{
    blockId: string;
    source: MarketingImageSource;
  } | null>(null);
  const [selectionErrors, setSelectionErrors] = useState<
    Record<string, string>
  >({});

  useEffect(() => {
    onUploadingChange?.(cropSource !== null);
  }, [cropSource, onUploadingChange]);

  useEffect(() => {
    return () => {
      if (cropSource) URL.revokeObjectURL(cropSource.source.objectUrl);
    };
  }, [cropSource]);

  const counts = {
    image: draft.blocks.filter((b) => b.type === 'image').length,
    text: draft.blocks.filter((b) => b.type === 'text').length,
    list: draft.blocks.filter((b) => b.type === 'list').length,
  };
  const full = draft.blocks.length >= WIDGET_LIMITS.blocks;

  const setBlocks = (blocks: DraftWidgetBlock[]) =>
    onChange({ ...draft, blocks });
  const updateBlock = (
    id: string,
    update: (block: DraftWidgetBlock) => DraftWidgetBlock,
  ) =>
    setBlocks(
      draft.blocks.map((block) => (block.id === id ? update(block) : block)),
    );
  const moveBlock = (index: number, delta: -1 | 1) => {
    const next = [...draft.blocks];
    const [block] = next.splice(index, 1);
    next.splice(index + delta, 0, block);
    setBlocks(next);
  };
  const addBlock = (type: DraftWidgetBlock['type']) => {
    const id = nextDraftId();
    const block: DraftWidgetBlock =
      type === 'image'
        ? { id, type, url: '', alt: '' }
        : type === 'text'
          ? { id, type, style: 'body', text: '' }
          : { id, type, items: [emptyItem()] };
    setBlocks([...draft.blocks, block]);
  };

  const beginUpload = (blockId: string) => {
    setUploadTarget(blockId);
    fileInputRef.current?.click();
  };

  const beginCrop = async (file: File) => {
    const blockId = uploadTarget;
    if (!blockId) return;
    setSelectionErrors((current) => ({
      ...current,
      [blockId]: '',
    }));
    try {
      setCropSource({
        blockId,
        source: await prepareMarketingImageSource(file),
      });
    } catch (selectionError) {
      setSelectionErrors((current) => ({
        ...current,
        [blockId]: getUserFacingError(
          selectionError,
          'Unable to read the selected image.',
        ),
      }));
    }
  };

  // Upload errors are thrown back to the crop panel, which shows them and keeps the crop for retry.
  const uploadCropped = async (processed: ProcessedMarketingImage) => {
    if (!cropSource) return;
    const uploaded = await uploadAdminMessageWidgetImage(processed.file);
    const blockId = cropSource.blockId;
    setCropSource(null);
    updateBlock(blockId, (block) =>
      block.type === 'image'
        ? {
            ...block,
            url: uploaded.url,
            details: {
              width: uploaded.width,
              height: uploaded.height,
              bytes: processed.file.size,
            },
          }
        : block,
    );
  };

  const label =
    draft.actionKind === 'route' ? draft.routeLabel : draft.dismissLabel;

  return (
    <div className="space-y-4">
      <HiddenFileInput
        ref={fileInputRef}
        accept="image/jpeg,image/png,image/webp"
        onFile={(file) => void beginCrop(file)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-foreground">
          Widget blocks
          <span className="ml-2 font-normal text-muted-foreground">
            {draft.blocks.length}/{WIDGET_LIMITS.blocks}
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-secondary"
            disabled={full || counts.image >= WIDGET_LIMITS.images}
            onClick={() => addBlock('image')}
          >
            Add image
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={full || counts.text >= WIDGET_LIMITS.texts}
            onClick={() => addBlock('text')}
          >
            Add text
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={full || counts.list >= WIDGET_LIMITS.lists}
            onClick={() => addBlock('list')}
          >
            Add list
          </button>
        </div>
      </div>

      <ol className="divide-y divide-border border-y border-border -mx-4 px-4">
        {draft.blocks.map((block, index) => {
          const error =
            selectionErrors[block.id] || validation.blockErrors[block.id];
          const feedbackId = `${block.id}-feedback`;
          return (
            <li
              key={block.id}
              className="space-y-2 py-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-foreground">
                  {index + 1}. {BLOCK_TITLES[block.type]}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={index === 0}
                    aria-label={`Move block ${index + 1} up`}
                    onClick={() => moveBlock(index, -1)}
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={index === draft.blocks.length - 1}
                    aria-label={`Move block ${index + 1} down`}
                    onClick={() => moveBlock(index, 1)}
                  >
                    Down
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    aria-label={`Remove block ${index + 1}`}
                    onClick={() =>
                      setBlocks(
                        draft.blocks.filter((item) => item.id !== block.id),
                      )
                    }
                  >
                    Remove
                  </button>
                </div>
              </div>

              {block.type === 'image' ? (
                <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
                  <div>
                    {block.url ? (
                      <img
                        src={block.url}
                        alt={block.alt}
                        className="aspect-[3/2] w-full object-cover"
                      />
                    ) : (
                      <div className="flex aspect-[3/2] w-full items-center justify-center border border-dashed border-border admin-text-caption">
                        3:2 image
                      </div>
                    )}
                    <button
                      type="button"
                      className="btn-secondary mt-2 w-full"
                      onClick={() => beginUpload(block.id)}
                    >
                      {block.url ? 'Replace image' : 'Upload image'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    <label className="block">
                      <span className={`mb-1 ${FORM_LABEL_CLASS}`}>
                        Alt text
                      </span>
                      <InputControl
                        value={block.alt}
                        maxLength={WIDGET_LIMITS.alt}
                        className="w-full text-xs"
                        placeholder="What the image shows"
                        aria-invalid={Boolean(error)}
                        aria-describedby={feedbackId}
                        onChange={(event) =>
                          updateBlock(block.id, (current) =>
                            current.type === 'image'
                              ? {
                                  ...current,
                                  alt: event.target.value,
                                }
                              : current,
                          )
                        }
                      />
                    </label>
                    <span
                      id={feedbackId}
                      className={`block text-xs ${error ? 'text-destructive' : 'text-muted-foreground'}`}
                    >
                      {error ||
                        (block.details
                          ? `${block.details.width}×${block.details.height} px · ${formatMarketingImageBytes(block.details.bytes)} uploaded · WebP`
                          : 'Cropped to 3:2 and compressed before upload. JPEG, PNG or WebP.')}
                    </span>
                  </div>
                </div>
              ) : null}

              {block.type === 'text' ? (
                <div className="space-y-2">
                  <div className="max-w-[240px]">
                    <TextStyleMenu
                      value={block.style}
                      onChange={(style) =>
                        updateBlock(block.id, (current) =>
                          current.type === 'text'
                            ? { ...current, style }
                            : current,
                        )
                      }
                    />
                  </div>
                  <TextAreaControl
                    value={block.text}
                    maxLength={WIDGET_LIMITS.text}
                    rows={block.style === 'body' ? 4 : 2}
                    className="w-full text-xs"
                    placeholder="Plain text. Use {FirstName} to personalize."
                    aria-label={`Block ${index + 1} text`}
                    aria-invalid={Boolean(error)}
                    aria-describedby={feedbackId}
                    onChange={(event) =>
                      updateBlock(block.id, (current) =>
                        current.type === 'text'
                          ? {
                              ...current,
                              text: event.target.value,
                            }
                          : current,
                      )
                    }
                  />
                  <span
                    id={feedbackId}
                    className="flex justify-between text-xs"
                  >
                    <span
                      className={
                        error ? 'text-destructive' : 'text-muted-foreground'
                      }
                    >
                      {error}
                    </span>
                    <span className="text-muted-foreground">
                      {block.text.length}/{WIDGET_LIMITS.text}
                    </span>
                  </span>
                </div>
              ) : null}

              {block.type === 'list' ? (
                <div className="space-y-2">
                  {block.items.map((item, itemIndex) => (
                    <div
                      key={item.id}
                      className="grid gap-2 sm:grid-cols-[1fr_0.7fr_auto]"
                    >
                      <InputControl
                        value={item.text}
                        maxLength={WIDGET_LIMITS.itemText}
                        className="w-full text-xs"
                        placeholder="Row text"
                        aria-label={`Row ${itemIndex + 1} text`}
                        onChange={(event) =>
                          updateBlock(block.id, (current) =>
                            current.type === 'list'
                              ? {
                                  ...current,
                                  items: current.items.map((row) =>
                                    row.id === item.id
                                      ? {
                                          ...row,
                                          text: event.target.value,
                                        }
                                      : row,
                                  ),
                                }
                              : current,
                          )
                        }
                      />
                      <InputControl
                        value={item.detail}
                        maxLength={WIDGET_LIMITS.itemDetail}
                        className="w-full text-xs"
                        placeholder="Detail (optional)"
                        aria-label={`Row ${itemIndex + 1} detail`}
                        onChange={(event) =>
                          updateBlock(block.id, (current) =>
                            current.type === 'list'
                              ? {
                                  ...current,
                                  items: current.items.map((row) =>
                                    row.id === item.id
                                      ? {
                                          ...row,
                                          detail: event.target.value,
                                        }
                                      : row,
                                  ),
                                }
                              : current,
                          )
                        }
                      />
                      <button
                        type="button"
                        className="btn-secondary"
                        disabled={block.items.length === 1}
                        aria-label={`Remove row ${itemIndex + 1}`}
                        onClick={() =>
                          updateBlock(block.id, (current) =>
                            current.type === 'list'
                              ? {
                                  ...current,
                                  items: current.items.filter(
                                    (row) => row.id !== item.id,
                                  ),
                                }
                              : current,
                          )
                        }
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                  <div className="flex items-center justify-between gap-2">
                    <span
                      id={feedbackId}
                      className={`text-xs ${error ? 'text-destructive' : 'text-muted-foreground'}`}
                    >
                      {error ||
                        `${block.items.length}/${WIDGET_LIMITS.listItems} rows`}
                    </span>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={block.items.length >= WIDGET_LIMITS.listItems}
                      onClick={() =>
                        updateBlock(block.id, (current) =>
                          current.type === 'list'
                            ? {
                                ...current,
                                items: [...current.items, emptyItem()],
                              }
                            : current,
                        )
                      }
                    >
                      Add row
                    </button>
                  </div>
                </div>
              ) : null}
            </li>
          );
        })}
      </ol>
      {validation.formError ? (
        <InlineNotice tone="error">{validation.formError}</InlineNotice>
      ) : null}

      <div className="space-y-2">
        <p className="text-xs font-medium text-foreground">Button</p>
        <ClickableSelectorTab<'dismiss' | 'route'>
          ariaLabel="Widget button action"
          items={[
            { value: 'dismiss', label: 'Dismiss' },
            { value: 'route', label: 'Open a page' },
          ]}
          activeValue={draft.actionKind}
          onChange={(actionKind) => onChange({ ...draft, actionKind })}
        />
        <label className="block">
          <span className={`mb-1 ${FORM_LABEL_CLASS}`}>Button label</span>
          <InputControl
            value={label}
            maxLength={WIDGET_LIMITS.label}
            className="w-full text-xs"
            placeholder={
              draft.actionKind === 'route'
                ? defaultWidgetRouteLabel(draft.route)
                : DEFAULT_DISMISS_LABEL
            }
            onChange={(event) =>
              onChange(
                draft.actionKind === 'route'
                  ? {
                      ...draft,
                      routeLabel: event.target.value,
                    }
                  : {
                      ...draft,
                      dismissLabel: event.target.value,
                    },
              )
            }
          />
          <span className="admin-text-caption mt-1 block">
            {draft.actionKind === 'route'
              ? `Shown as “${routeButtonLabel(draft)} →”. Closes the dialog, then opens ${draft.route === '/update-app' ? 'the app store' : 'the page'}.`
              : 'Closes the dialog.'}
          </span>
        </label>
        {draft.actionKind === 'route' ? (
          <div>
            {routePicker}
            {validation.actionError ? (
              <InlineNotice
                tone="error"
                className="mt-1"
              >
                {validation.actionError}
              </InlineNotice>
            ) : null}
          </div>
        ) : null}
      </div>

      {cropSource ? (
        <MarketingShowcaseImageCropDialog
          source={cropSource.source}
          cropOptions={ADMIN_MESSAGE_WIDGET_CROP}
          title="Edit widget image"
          onCancel={() => setCropSource(null)}
          onConfirm={uploadCropped}
        />
      ) : null}
    </div>
  );
}

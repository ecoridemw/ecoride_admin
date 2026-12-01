import type { AdminMessageWidget, AdminMessageWidgetBlock } from '../api';

/** Rider app sample first name, as in the marketing showcase preview. */
const PREVIEW_FIRST_NAME = 'Paul';

export function personalizeWidgetText(value: string) {
  return value.replace(/\{FirstName\}/gi, PREVIEW_FIRST_NAME);
}

/** The rider app renders route buttons as the label followed by a right arrow. */
export function widgetButtonText(action: AdminMessageWidget['primaryAction']) {
  const label = personalizeWidgetText(action.label);
  return action.kind === 'route' ? `${label} →` : label;
}

/*
 * Mirrors the rider app's EcorideDialog (ecoride_rider/lib/src/widgets/ecoride_dialog.dart) and
 * the widget block selector: surface background, 20px corners, max 400px, 16px padding, title
 * titleMedium w600, image 1.5:1 inset with 12px corners, body bodySmall muted, list rows with
 * bottom dividers, right-aligned primary button in primaryGreen #25A794. Rider light/dark colour
 * roles: surface #FBFBFB / #141414, onPrimary #141414 / white, onSecondary #757575 / white 32%.
 * The rounded surface is the approved device-preview deviation (as RiderAppWidgetCardPreview).
 */
function PreviewBlock({ block }: { block: AdminMessageWidgetBlock }) {
  if (block.type === 'image') {
    return block.url ? (
      <img
        src={block.url}
        alt={block.alt}
        className="aspect-[3/2] w-full rounded-[12px] object-cover"
      />
    ) : (
      <div
        className="flex aspect-[3/2] w-full items-center justify-center rounded-[12px] border border-dashed border-[#E0E0E0] text-[11px] text-[#757575] dark:border-white/20 dark:text-white/40"
        aria-label="Image not uploaded yet"
      >
        Upload an image
      </div>
    );
  }

  if (block.type === 'text') {
    const className =
      block.style === 'heading'
        ? 'text-[14px] font-medium text-[#141414] dark:text-white'
        : block.style === 'emphasis'
          ? 'text-[13px] font-medium text-[#141414] dark:text-white'
          : 'text-[13px] font-medium text-[#757575] dark:text-white/[0.32]';
    return (
      <p
        className={`whitespace-pre-wrap break-words leading-snug ${className}`}
      >
        {personalizeWidgetText(block.text)}
      </p>
    );
  }

  return (
    <div>
      {block.items.map((item, index) => (
        <div
          key={index}
          className={`pb-2.5 pt-0.5 ${index < block.items.length - 1 ? 'border-b border-[#E0E0E0] dark:border-white/10' : ''}`}
        >
          <p className="break-words text-[14px] font-medium text-[#141414] dark:text-white">
            {personalizeWidgetText(item.text)}
          </p>
          {item.detail ? (
            <p className="break-words text-[13px] font-medium text-[#757575] dark:text-white/[0.32]">
              {personalizeWidgetText(item.detail)}
            </p>
          ) : null}
        </div>
      ))}
    </div>
  );
}

export function RiderWidgetDialogPreview({
  title,
  body,
  widget,
  audience = 'rider',
  className = '',
}: {
  title: string;
  body: string;
  widget: AdminMessageWidget;
  audience?: 'rider' | 'driver';
  className?: string;
}) {
  const audienceLabel = audience === 'driver' ? 'Driver' : 'Rider';
  return (
    <div className={`space-y-3 font-plusjakartasans ${className}`}>
      <div>
        <p className="mb-1 text-xs font-medium text-foreground">
          Push notification
        </p>
        <p className="truncate text-xs font-medium text-foreground">
          {personalizeWidgetText(title) || 'Title'}
        </p>
        <p className="line-clamp-2 text-xs text-muted-foreground">
          {personalizeWidgetText(body) || 'Message'}
        </p>
        <p className="mt-1 text-[11px] text-muted-foreground">
          Older {audience} apps show only this notification.
        </p>
      </div>
      <div>
        <p className="mb-1 text-xs font-medium text-foreground">
          {audienceLabel} app dialog
        </p>
        <div className="flex justify-center bg-[#7A7A7A] px-4 py-6 dark:bg-black/60">
          <div
            role="dialog"
            aria-label={`${audienceLabel} widget preview`}
            className="max-h-[560px] w-full max-w-[400px] overflow-y-auto rounded-[20px] bg-[#FBFBFB] p-4 shadow-lg dark:bg-[#141414]"
          >
            <p className="text-[14px] font-medium text-[#141414] dark:text-white">
              {personalizeWidgetText(title) || 'Title'}
            </p>
            <div className="mt-2 flex flex-col gap-3">
              {widget.blocks.map((block, index) => (
                <PreviewBlock
                  key={index}
                  block={block}
                />
              ))}
            </div>
            <div className="mt-3 flex justify-end">
              <span className="inline-flex min-h-10 items-center rounded-full bg-[#25A794] px-6 text-[13px] font-medium text-white">
                {widgetButtonText(widget.primaryAction)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';

/** An on-demand route asset: the API generates it on first view and reuses it thereafter. */
export function RouteSnapshotImage({
  src,
  className,
  openOnClick = false,
}: {
  src: string;
  className: string;
  openOnClick?: boolean;
}) {
  const [attempt, setAttempt] = useState(0);
  const [failedUrl, setFailedUrl] = useState<string>();
  const requestUrl =
    attempt === 0
      ? src
      : `${src}${src.includes('?') ? '&' : '?'}retry=${attempt}`;

  if (failedUrl === requestUrl) {
    return (
      <div
        className="space-y-2"
        role="alert"
      >
        <p className="text-xs text-muted-foreground">
          Route snapshot could not be loaded.
        </p>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setAttempt((value) => value + 1)}
        >
          Retry route snapshot
        </button>
      </div>
    );
  }

  const image = (
    <img
      key={requestUrl}
      src={requestUrl}
      alt="Ride route snapshot"
      referrerPolicy="no-referrer"
      className={className}
      loading="lazy"
      onError={() => setFailedUrl(requestUrl)}
    />
  );
  return openOnClick ? (
    <a
      href={requestUrl}
      target="_blank"
      rel="noreferrer"
      referrerPolicy="no-referrer"
      className="block max-w-sm overflow-hidden rounded-md border border-border bg-muted"
      aria-label="Open route snapshot"
    >
      {image}
    </a>
  ) : (
    image
  );
}

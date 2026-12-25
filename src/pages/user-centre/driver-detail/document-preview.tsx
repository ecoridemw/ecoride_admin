export function DocumentPreview({
  src,
  alt,
  previewFailed,
  onError,
  frameClassName,
  aspectClassName,
  imageClassName,
}: {
  src?: string | null;
  alt: string;
  previewFailed: boolean;
  onError: () => void;
  frameClassName: string;
  aspectClassName: string;
  imageClassName: string;
}) {
  if (!src) {
    return null;
  }

  if (previewFailed) {
    return (
      <p className="text-xs text-muted-foreground">
        Preview not available. Use the link below.
      </p>
    );
  }

  return (
    <div className={`overflow-hidden rounded-lg bg-card ${frameClassName}`}>
      <div className={aspectClassName}>
        <img
          src={src}
          alt={alt}
          className={imageClassName}
          onError={onError}
        />
      </div>
    </div>
  );
}

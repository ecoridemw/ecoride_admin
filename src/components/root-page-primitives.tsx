import type { ReactNode } from 'react';

export interface RootFeatureItemProps {
  /** Icon or graphic node rendered inside the leading badge container */
  icon: ReactNode;
  /** Title text or node rendered inside the item header */
  title: ReactNode;
  /** Description text or node rendered below the title */
  description: ReactNode;
  /** Optional container class overrides */
  className?: string;
  /** Optional title class overrides (defaults to standard branding title style) */
  titleClassName?: string;
  /** Optional description class overrides (defaults to standard branding description style) */
  descriptionClassName?: string;
}

/**
 * Standardized feature item primitive component used across root/auth branding panels.
 */
export function RootFeatureItem({
  icon,
  title,
  description,
  className = '',
  titleClassName = 'text-white font-medium text-lg',
  descriptionClassName = 'text-red-100 mt-1 text-base',
}: RootFeatureItemProps) {
  return (
    <div className={`flex items-start gap-4 ${className}`.trim()}>
      <div className="w-12 h-12 bg-white/0 rounded-[12px] flex items-center justify-center flex-shrink-0">
        {icon}
      </div>
      <div>
        <h3 className={titleClassName}>
          {title}
        </h3>
        <p className={descriptionClassName}>
          {description}
        </p>
      </div>
    </div>
  );
}

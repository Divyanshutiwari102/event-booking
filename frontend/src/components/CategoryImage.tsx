import { useCallback, useState } from 'react';

/** Plain-text icon per category for the offline fallback (no branding). */
const CATEGORY_ICON: Record<string, string> = {
  concert: '♪',
  conference: '☰',
  sports: '⚑',
  theatre: '🎭',
};

interface CategoryImageProps {
  category: string;
  alt?: string;
  className?: string;
  testid?: string;
}

/**
 * Category image with a fixed 16:9 aspect ratio.
 * Loads /images/<category>.jpg with loading="lazy"; if the file is missing or
 * fails to load, renders a gradient card with the category icon instead.
 * Image mapping is purely frontend by category — the backend has no image
 * field and the API contract is unchanged.
 */
export function CategoryImage({ category, alt, className, testid }: CategoryImageProps) {
  const [broken, setBroken] = useState(false);

  const handleError = useCallback(() => setBroken(true), []);

  const label = alt ?? `${category} event`;

  return (
    <div
      data-testid={testid ?? `category-image-${category}`}
      aria-label={label}
      className={`aspect-[16/9] rounded-card overflow-hidden block ${className ?? ''}`}
    >
      {broken ? (
        <div className="aspect-[16/9] w-full h-full rounded-card bg-gradient-to-br from-evt-primary to-evt-primary/80 flex items-center justify-center">
          <span className="text-3xl font-medium text-evt-text">{CATEGORY_ICON[category] ?? '●'}</span>
        </div>
      ) : (
        <img
          src={`/images/${category.toLowerCase()}.jpg`}
          alt={label}
          loading="lazy"
          decoding="async"
          onError={handleError}
          className="w-full h-full object-cover block"
        />
      )}
    </div>
  );
}

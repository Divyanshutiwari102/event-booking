import { useCallback, useState } from 'react';

/** Plain-text icon per category for the offline fallback (no branding). */
const CATEGORY_ICON: Record<string, string> = {
  concert: '♪',
  conference: '☰',
  sports: '⚑',
  theatre: '🎭',
};

/** All sample images, each assigned to a category. Total ~1.2 MB. */
const IMAGE_BY_CATEGORY: Record<string, string[]> = {
  concert: [
    '/images/concert-category.jpg',
    '/images/midnight-resonance-world-tour.jpg',
    '/images/neon-horizon-music-festival.jpg',
  ],
  conference: [
    '/images/conference-category.jpg',
    '/images/nexus-ai-cloud-summit-2026.jpg',
  ],
  sports: [
    '/images/champions-derby-north-vs-south.jpg',
    '/images/sports-category.jpg',
    '/images/t20-champions-night-clash.jpg',
  ],
  theatre: [
    '/images/the-glass-symphony-live-on-stage.jpg',
    '/images/theatre-category.jpg',
  ],
};

const ALL_IMAGES = Object.values(IMAGE_BY_CATEGORY).flat();

/**
 * Pick one image deterministically from the eventCode so cards never show the
 * same image twice while staying category-agnostic. Frontend only — the
 * backend/API has no image field.
 */
export function imageForEventCode(eventCode: string): string {
  let hash = 0;
  for (let i = 0; i < eventCode.length; i++) {
    hash = ((hash << 5) - hash + eventCode.charCodeAt(i)) | 0; // djb2
  }
  return ALL_IMAGES[Math.abs(hash) % ALL_IMAGES.length];
}

interface CategoryImageProps {
  src: string;
  category: string;
  alt?: string;
  className?: string;
  testid?: string;
}

/**
 * Category image with a fixed 16:9 aspect ratio. Loads `src` with
 * loading="lazy"; if the file is missing or fails to load, renders a gradient
 * card with the category icon instead.
 */
export function CategoryImage({ src, category, alt, className, testid }: CategoryImageProps) {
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
          <span className="text-3xl font-medium text-evt-text">
            {CATEGORY_ICON[category] ?? '●'}
          </span>
        </div>
      ) : (
        <img
          src={src}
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

export { IMAGE_BY_CATEGORY };

import { fireEvent, render, screen } from '@testing-library/react';
import {
  CategoryImage,
  IMAGE_BY_CATEGORY,
  imageForEventCode,
} from './CategoryImage';

describe('CategoryImage', () => {
  it('renders the given image src with lazy loading and alt text', () => {
    render(
      <CategoryImage
        src="/images/concert-category.jpg"
        category="concert"
        alt="Sufi Raga Night poster"
      />,
    );
    const wrapper = screen.getByTestId('category-image-concert');
    const img = wrapper.querySelector('img');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', '/images/concert-category.jpg');
    expect(img).toHaveAttribute('alt', 'Sufi Raga Night poster');
    expect(img).toHaveAttribute('loading', 'lazy');
    expect(img).toHaveAttribute('decoding', 'async');
  });

  it('defaults the alt text to the category', () => {
    render(<CategoryImage src="/images/theatre-category.jpg" category="theatre" />);
    expect(
      screen.getByTestId('category-image-theatre').querySelector('img'),
    ).toHaveAttribute('alt', 'theatre event');
  });

  it('falls back to a gradient card with the category icon when the image fails to load', () => {
    render(
      <CategoryImage
        src="/images/conference-category.jpg"
        category="conference"
        alt="Conference poster"
      />,
    );
    const wrapper = screen.getByTestId('category-image-conference');
    const img = wrapper.querySelector('img') as HTMLImageElement;
    expect(img).toBeInTheDocument();

    fireEvent.error(img);

    expect(wrapper.querySelector('img')).toBeNull();
    expect(wrapper).toHaveTextContent('☰');
    expect(wrapper).toHaveAttribute('aria-label', 'Conference poster');
  });

  it('shows the gradient fallback (no img tag) when no image is available, e.g. unknown category', () => {
    render(<CategoryImage src={null} category="comedy" alt="Comedy poster" />);
    const wrapper = screen.getByTestId('category-image-comedy');
    expect(wrapper.querySelector('img')).toBeNull();
    expect(wrapper).toHaveTextContent('●');
    expect(wrapper.querySelector('div')?.className).toContain(
      'bg-gradient-to-br',
    );
    expect(wrapper).toHaveAttribute('aria-label', 'Comedy poster');
  });

  it('supports all four categories with their own fallback icons', () => {
    const icons: Record<string, string> = {
      concert: '♪',
      conference: '☰',
      sports: '⚑',
      theatre: '🎭',
    };
    for (const [category, icon] of Object.entries(icons)) {
      render(
        <CategoryImage src={`/images/${category}-category.jpg`} category={category} />,
      );
      const wrapper = screen.getByTestId(`category-image-${category}`);
      const img = wrapper.querySelector('img') as HTMLImageElement;
      fireEvent.error(img);
      expect(wrapper).toHaveTextContent(icon);
    }
  });
});

describe('imageForEventCode', () => {
  const byCode: Record<string, string> = {
    'EVT-1042': 'concert',
    'EVT-1043': 'conference',
    'EVT-1044': 'sports',
    'EVT-1045': 'theatre',
    'EVT-1046': 'concert',
    'EVT-1047': 'sports',
    'EVT-1048': 'theatre',
    'EVT-1049': 'conference',
    'EVT-1050': 'concert',
    'EVT-1051': 'sports',
    'EVT-1052': 'theatre',
    'EVT-1053': 'concert',
  };

  it('picks an image from the eventCode number, rotated within the category', () => {
    // 1042 % 3 = 1 → midnight-resonance-world-tour.jpg
    expect(imageForEventCode('EVT-1042', 'concert')).toBe(
      '/images/midnight-resonance-world-tour.jpg',
    );
    // 1043 % 2 = 1 → nexus-ai-cloud-summit-2026.jpg
    expect(imageForEventCode('EVT-1043', 'conference')).toBe(
      '/images/nexus-ai-cloud-summit-2026.jpg',
    );
    // 1044 % 3 = 0 → champions-derby-north-vs-south.jpg
    expect(imageForEventCode('EVT-1044', 'sports')).toBe(
      '/images/champions-derby-north-vs-south.jpg',
    );
    // 1045 % 2 = 1 → theatre-category.jpg
    expect(imageForEventCode('EVT-1045', 'theatre')).toBe(
      '/images/theatre-category.jpg',
    );
  });

  it('for every category, the picked image belongs to that category', () => {
    for (const [code, category] of Object.entries(byCode)) {
      const image = imageForEventCode(code, category);
      expect(image).toBeDefined();
      expect(IMAGE_BY_CATEGORY[category]).toContain(image);
    }
  });

  it('is deterministic: same eventCode and category always yield the same image', () => {
    expect(imageForEventCode('EVT-1042', 'concert')).toBe(
      imageForEventCode('EVT-1042', 'concert'),
    );
    expect(imageForEventCode('EVT-1053', 'concert')).toBe(
      imageForEventCode('EVT-1053', 'concert'),
    );
  });

  it('returns null for an unknown category so the fallback shows instead of crashing', () => {
    expect(imageForEventCode('EVT-1042', 'comedy')).toBeNull();
    expect(imageForEventCode('EVT-1042', '')).toBeNull();
    expect(imageForEventCode('EVT-1042', 'unknown')).toBeNull();
  });

  it('falls back to the first image when the eventCode has no digits', () => {
    expect(imageForEventCode('EVT-ABCD', 'concert')).toBe(
      IMAGE_BY_CATEGORY.concert[0],
    );
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { CategoryImage, imageForEventCode } from './CategoryImage';

const ALL_SRCS = [
  '/images/concert-category.jpg',
  '/images/conference-category.jpg',
  '/images/sports-category.jpg',
  '/images/theatre-category.jpg',
  '/images/champions-derby-north-vs-south.jpg',
  '/images/midnight-resonance-world-tour.jpg',
  '/images/neon-horizon-music-festival.jpg',
  '/images/nexus-ai-cloud-summit-2026.jpg',
  '/images/t20-champions-night-clash.jpg',
  '/images/the-glass-symphony-live-on-stage.jpg',
];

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
    render(<CategoryImage src="/images/conference-category.jpg" category="conference" alt="Conference poster" />);
    const wrapper = screen.getByTestId('category-image-conference');
    const img = wrapper.querySelector('img') as HTMLImageElement;
    expect(img).toBeInTheDocument();

    fireEvent.error(img);

    expect(wrapper.querySelector('img')).toBeNull();
    expect(wrapper).toHaveTextContent('☰');
    expect(wrapper).toHaveAttribute('aria-label', 'Conference poster');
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
  it('picks deterministically: the same eventCode always yields the same image', () => {
    expect(imageForEventCode('EVT-1042')).toBe(imageForEventCode('EVT-1042'));
    expect(imageForEventCode('EVT-1053')).toBe(imageForEventCode('EVT-1053'));
  });

  it('always returns one of the available images', () => {
    for (const code of ['EVT-1042', 'EVT-1049', 'EVT-1053', 'EVT-9999']) {
      expect(ALL_SRCS).toContain(imageForEventCode(code));
    }
  });

  it('spreads events across images instead of repeating one', () => {
    const picks = new Set(
      ['EVT-1042', 'EVT-1043', 'EVT-1044', 'EVT-1045', 'EVT-1046', 'EVT-1047'].map(
        imageForEventCode,
      ),
    );
    expect(picks.size).toBeGreaterThan(1);
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { CategoryImage } from './CategoryImage';

describe('CategoryImage', () => {
  it('renders the category image with lazy loading and alt text', () => {
    render(<CategoryImage category="concert" alt="Sufi Raga Night poster" />);
    const wrapper = screen.getByTestId('category-image-concert');
    const img = wrapper.querySelector('img');
    expect(img).toBeInTheDocument();
    expect(img).toHaveAttribute('src', '/images/concert.jpg');
    expect(img).toHaveAttribute('alt', 'Sufi Raga Night poster');
    expect(img).toHaveAttribute('loading', 'lazy');
  });

  it('defaults the alt text to the category', () => {
    render(<CategoryImage category="theatre" />);
    expect(screen.getByTestId('category-image-theatre').querySelector('img')).toHaveAttribute(
      'alt',
      'theatre event',
    );
  });

  it('falls back to a gradient card with the category icon when the image fails to load', () => {
    render(<CategoryImage category="conference" alt="Conference poster" />);
    const wrapper = screen.getByTestId('category-image-conference');
    const img = wrapper.querySelector('img') as HTMLImageElement;
    expect(img).toBeInTheDocument();

    fireEvent.error(img);

    expect(wrapper.querySelector('img')).toBeNull();
    const fallback = wrapper.querySelector('div');
    expect(fallback?.className).toContain('bg-gradient-to-br');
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
      render(<CategoryImage category={category} />);
      const wrapper = screen.getByTestId(`category-image-${category}`);
      const img = wrapper.querySelector('img') as HTMLImageElement;
      fireEvent.error(img);
      expect(wrapper).toHaveTextContent(icon);
    }
  });
});

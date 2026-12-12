import { render, screen } from '@testing-library/react';
import { Layout } from './Layout';

describe('Layout', () => {
  it('renders children inside the shell and renders the footer tagline', () => {
    render(
      <Layout>
        <div data-testid="shell-children">shell content</div>
      </Layout>,
    );
    expect(screen.getByTestId('shell-children')).toBeInTheDocument();
    expect(screen.getByTestId('footer-tagline')).toBeInTheDocument();
  });
});

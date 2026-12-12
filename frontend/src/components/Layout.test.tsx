import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext';
import { Layout } from './Layout';

describe('Layout', () => {
  it('renders children inside the shell with navbar and footer tagline', () => {
    render(
      <MemoryRouter>
        <AuthProvider>
          <Layout>
            <div data-testid="shell-children">shell content</div>
          </Layout>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByTestId('shell-children')).toBeInTheDocument();
    expect(screen.getByTestId('navbar')).toBeInTheDocument();
    expect(screen.getByTestId('footer-tagline')).toBeInTheDocument();
  });
});

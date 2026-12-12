import type { ReactNode } from 'react';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

/**
 * Page shell: fixed navbar at the top, scrollable content, footer at the
 * bottom. Pages opt in by rendering inside <Layout>.
 */
export function Layout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-evt-bg flex flex-col">
      <Navbar />
      <main className="flex-1 pt-16 pb-24 max-w-7xl mx-auto px-4">
        {children}
      </main>
      <Footer />
    </div>
  );
}

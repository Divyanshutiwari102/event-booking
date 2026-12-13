import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';

/**
 * Page shell: fixed navbar at the top, scrollable content, footer at the
 * bottom. Child routes are rendered via <Outlet />. Pages opt in by nesting
 * their routes inside the layout route.
 */
export function Layout() {
  return (
    <div className="min-h-screen bg-evt-bg flex flex-col">
      <Navbar />
      <main className="flex-1 pt-16 pb-24 max-w-7xl mx-auto px-4">
        <Outlet />
      </main>
      <Footer />
    </div>
  );
}

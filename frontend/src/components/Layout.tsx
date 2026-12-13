import { Outlet } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { ToastProvider } from './useToast.tsx';
import { Toast } from './Toast';

/**
 * Page shell: fixed navbar at the top, scrollable content, footer at the
 * bottom. Child routes are rendered via <Outlet />. Pages opt in by nesting
 * their routes inside the layout route. The app-wide toast system (an
 * aria-live="polite" region) lives here so any page can show toasts via
 * useToast().
 */
function LayoutBody() {
  return (
    <div className="min-h-screen bg-evt-bg flex flex-col">
      <Navbar />
      <main className="flex-1 pt-16 pb-24 max-w-7xl mx-auto px-4">
        <Outlet />
      </main>
      <Toast />
      <Footer />
    </div>
  );
}

/**
 * Page shell: fixed navbar at the top, scrollable content, footer at the
 * bottom. Child routes are rendered via <Outlet />. Pages opt in by nesting
 * their routes inside the layout route. The app-wide toast system (an
 * aria-live="polite" region) lives here so any page can show toasts via
 * useToast().
 */
export function Layout() {
  return (
    <ToastProvider>
      <LayoutBody />
    </ToastProvider>
  );
}

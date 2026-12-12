import { Routes, Route } from 'react-router-dom';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';

/**
 * Application routes.
 * - /login and /register are public.
 * - Everything else (starting with the event dashboard at /) requires auth;
 *   the events dashboard replaces this placeholder in the next step.
 */
export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route
        path="/"
        element={
          <ProtectedRoute>
            <div className="min-h-screen p-4 text-center">
              <h1 className="text-2xl font-bold text-slate-900">Event Booking</h1>
              <p className="text-slate-600 mt-2">
                Welcome — event dashboard coming soon.
              </p>
            </div>
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}

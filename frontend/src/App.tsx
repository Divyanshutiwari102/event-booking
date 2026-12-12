import { Routes, Route } from 'react-router-dom';

// Placeholder — login/register, events list, search, book flow,
// My Bookings, and admin UI implemented in later steps.
export default function App() {
  return (
    <Routes>
      <Route
        path="/"
        element={
          <div className="min-h-screen p-4 text-center">
            <h1 className="text-2xl font-bold">Event Booking</h1>
            <p className="text-muted-foreground">Coming soon — scaffold step 1 complete.</p>
          </div>
        }
      />
    </Routes>
  );
}
export function AdminPage() {
  return (
    <div
      data-testid="admin-page"
      className="min-h-screen bg-evt-bg px-4 py-16"
    >
      <div className="max-w-3xl mx-auto">
        <h2 className="text-2xl font-bold text-evt-text mb-6">Admin Dashboard</h2>
        <p className="text-evt-secondary">
          Event management goes here (create, update, delete events).
          Create/Update/Delete are placeholder actions until implemented.
        </p>
      </div>
    </div>
  );
}

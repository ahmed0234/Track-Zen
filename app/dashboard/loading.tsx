// Suspense boundary for the dashboard page. Its auth.protect() reads the
// request, which Cache Components only allows inside a boundary.
export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-5xl px-6 py-10">
      <div className="h-9 w-48 animate-pulse rounded-md bg-muted" />
      <div className="mt-3 h-5 w-72 animate-pulse rounded-md bg-muted" />
    </main>
  );
}

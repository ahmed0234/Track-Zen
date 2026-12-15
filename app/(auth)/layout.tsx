// Shared layout for the auth pages (sign-in, sign-up). The (auth) route group
// adds no URL segment, so the pages live at /sign-in and /sign-up.
export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      {children}
    </main>
  );
}

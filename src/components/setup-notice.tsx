export function SetupNotice() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col justify-center px-6 py-16">
      <div className="rounded-lg border border-border bg-surface p-8 shadow-sm">
        <p className="text-sm font-semibold uppercase tracking-wide text-accent">
          Supabase setup required
        </p>
        <h1 className="mt-3 text-3xl font-semibold tracking-tight">
          Add Supabase environment variables to run the desk
        </h1>
        <p className="mt-4 text-muted-foreground">
          Set `NEXT_PUBLIC_SUPABASE_URL` and
          `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, then apply the migration in
          `supabase/migrations`. Server-only keys stay outside public env vars.
        </p>
      </div>
    </main>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import {
  Archive,
  BookOpen,
  ClipboardCheck,
  FilePlus2,
  FolderSearch,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  UsersRound,
} from "lucide-react";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/creatives/new", label: "New Creative", icon: FilePlus2 },
  { href: "/mcmc", label: "MCMC", icon: ClipboardCheck },
  { href: "/evidence", label: "Evidence", icon: FolderSearch },
  { href: "/vault", label: "Vault", icon: Archive },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help", icon: BookOpen },
];

const platformNavItems = [
  { href: "/super-admin", label: "Super Admin", icon: UsersRound },
];

async function signOut() {
  "use server";

  const supabase = await createSupabaseServerClient();
  await supabase?.auth.signOut();
  redirect("/login");
}

export function AppShell({
  children,
  profile,
  active,
  isPlatformAdmin = false,
}: {
  children: React.ReactNode;
  profile: Profile;
  active?: string;
  isPlatformAdmin?: boolean;
}) {
  const visibleNavItems = isPlatformAdmin
    ? [...navItems, ...platformNavItems]
    : navItems;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside className="no-print fixed inset-y-0 left-0 hidden w-72 border-r border-border bg-surface px-4 py-5 lg:block">
        <Link href="/dashboard" className="flex items-center gap-3 px-2">
          <span className="flex h-10 w-10 items-center justify-center rounded-md bg-accent text-accent-foreground">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <span>
            <span className="block text-sm font-semibold">Campaign Compliance</span>
            <span className="block text-xs text-muted-foreground">AI Desk</span>
          </span>
        </Link>

        <nav className="mt-8 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = active === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-strong hover:text-foreground",
                  isActive && "bg-surface-strong text-foreground",
                )}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="absolute inset-x-4 bottom-5 rounded-md border border-border bg-background p-3">
          <p className="truncate text-sm font-medium">
            {profile.full_name ?? "Compliance user"}
          </p>
          <p className="text-xs capitalize text-muted-foreground">{profile.role}</p>
          <form action={signOut} className="mt-3">
            <button className="inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground">
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="lg:pl-72">
        <header className="no-print sticky top-0 z-20 border-b border-border bg-background/95 px-4 py-3 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between">
            <Link href="/dashboard" className="text-sm font-semibold">
              Campaign Compliance AI Desk
            </Link>
            <form action={signOut}>
              <button aria-label="Sign out">
                <LogOut className="h-5 w-5" />
              </button>
            </form>
          </div>
          <nav className="mt-3 flex gap-2 overflow-x-auto pb-1">
            {visibleNavItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="shrink-0 rounded-md border border-border bg-surface px-3 py-1 text-xs font-medium"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Archive,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  FilePlus2,
  FolderSearch,
  Radio,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Sparkles,
  UsersRound,
  X,
} from "lucide-react";

import { signOut } from "@/actions/auth";
import { AiCommandCenter } from "@/components/ai-command-center";
import { SubmitButton } from "@/components/form-controls";
import { WebMcpTools } from "@/components/webmcp-tools";
import type { Profile } from "@/lib/types";
import { cn } from "@/lib/utils";

const navItems = [
  { href: "/copilot", label: "AI Command Center", icon: Sparkles },
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/creatives/new", label: "New Creative", icon: FilePlus2 },
  { href: "/mcmc", label: "MCMC", icon: ClipboardCheck },
  { href: "/reports", label: "Reports", icon: BarChart3 },
  { href: "/help", label: "Help", icon: BookOpen },
  { href: "/evidence", label: "Evidence", icon: FolderSearch },
  { href: "/monitoring", label: "Public Monitor", icon: Radio },
  { href: "/vault", label: "Vault", icon: Archive },
  { href: "/settings", label: "Settings", icon: Settings },
];

const platformNavItems = [
  { href: "/super-admin", label: "Super Admin", icon: UsersRound },
];

export function AppShell({
  children,
  profile,
  active: _active,
  isPlatformAdmin = false,
  topBarControls,
  webMcpDashboard,
}: {
  children: React.ReactNode;
  profile: Profile;
  active?: string;
  isPlatformAdmin?: boolean;
  topBarControls?: React.ReactNode;
  webMcpDashboard?: {
    metrics: {
      creatives: number;
      highRiskReports: number;
      mcmcItems: number;
      evidenceReports: number;
    };
    recentCreatives: Array<{ title: string; status: string }>;
  };
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const active = _active ?? pathname;

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const embedded = searchParams.get("embed") === "1";

  const visibleNavItems = isPlatformAdmin
    ? [...navItems, ...platformNavItems]
    : navItems;

  if (embedded) {
    return (
      <div className="min-h-screen bg-background text-foreground">
        <main className="mx-auto max-w-[1600px] px-4 py-5 sm:px-6">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <WebMcpTools
        dashboard={webMcpDashboard}
        isPlatformAdmin={isPlatformAdmin}
      />
      {/* Mobile backdrop overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border bg-surface px-3 py-5 transition-all duration-300",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
          // On desktop always visible, just toggles width
          "lg:translate-x-0",
          sidebarCollapsed ? "w-72 lg:w-16" : "w-72",
        )}
      >
        {/* Logo row */}
        <div className="flex items-center justify-between px-1">
          <Link
            href="/dashboard"
            className="flex items-center gap-3 overflow-hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-accent text-accent-foreground">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className={cn("truncate", sidebarCollapsed && "lg:hidden")}>
              <span className="block text-sm font-semibold">
                Campaign Compliance
              </span>
              <span className="block text-xs text-muted-foreground">
                AI Desk
              </span>
            </span>
          </Link>
          <button
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden"
            aria-label="Close sidebar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Nav links */}
        <nav className="mt-8 flex-1 space-y-1 overflow-y-auto">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              active === item.href || pathname.startsWith(item.href + "/");

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-surface-strong hover:text-foreground",
                  isActive && "bg-surface-strong text-foreground",
                  sidebarCollapsed && "lg:justify-center lg:px-2",
                )}
                title={sidebarCollapsed ? item.label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className={cn("truncate", sidebarCollapsed && "lg:hidden")}>
                  {item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Profile footer */}
        <div
          className={cn(
            "rounded-md border border-border bg-background p-3",
            sidebarCollapsed && "lg:p-2",
          )}
        >
          <p
            className={cn(
              "truncate text-sm font-medium",
              sidebarCollapsed && "lg:hidden",
            )}
          >
            {profile.full_name ?? "Compliance user"}
          </p>
          <p
            className={cn(
              "truncate text-xs capitalize text-muted-foreground",
              sidebarCollapsed && "lg:hidden",
            )}
          >
            {profile.role}
          </p>
          <form
            action={signOut}
            className={cn(
              sidebarCollapsed ? "lg:mt-1 lg:flex lg:justify-center" : "mt-3",
            )}
          >
            <SubmitButton
              pendingLabel={sidebarCollapsed ? "" : "Signing out..."}
              className={cn(
                "inline-flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground",
                sidebarCollapsed && "lg:justify-center",
              )}
              title={sidebarCollapsed ? "Sign out" : undefined}
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className={cn(sidebarCollapsed && "lg:hidden")}>
                Sign out
              </span>
            </SubmitButton>
          </form>
        </div>
      </aside>

      {/* Main content area */}
      <div
        className={cn(
          "transition-all duration-300",
          sidebarCollapsed ? "lg:pl-16" : "lg:pl-72",
        )}
      >
        {/* Top header bar */}
        <header className="no-print sticky top-0 z-20 border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen(true)}
                className="lg:hidden"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <button
                onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
                className="hidden lg:inline-flex"
                aria-label="Toggle sidebar"
              >
                <Menu className="h-5 w-5" />
              </button>
              <Link
                href="/dashboard"
                className="text-sm font-semibold lg:hidden"
              >
                Campaign Compliance AI Desk
              </Link>
            </div>
            <div className="flex items-center gap-2">
              {topBarControls}
              <AiCommandCenter />
              <form action={signOut}>
                <SubmitButton
                  pendingLabel=""
                  aria-label="Sign out"
                  className="h-9 w-9 rounded-md text-muted-foreground hover:text-foreground"
                >
                  <LogOut className="h-5 w-5" />
                </SubmitButton>
              </form>
            </div>
          </div>

          {/* Quick-nav chips on mobile */}
          <nav className="mt-3 flex gap-2 overflow-x-auto pb-1 lg:hidden">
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

        <main className="mx-auto max-w-[1600px] px-4 py-8 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}

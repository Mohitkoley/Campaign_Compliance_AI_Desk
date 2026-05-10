import Link from "next/link";

import { AppShell } from "@/components/app-shell";
import { StatusBadge } from "@/components/badge";
import { SetupNotice } from "@/components/setup-notice";
import { requireUser } from "@/lib/auth";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

type VaultItem = {
  id: string;
  title: string;
  record_type: string;
  entity_type: string | null;
  entity_id: string | null;
  summary: string | null;
  file_path: string | null;
  created_at: string;
};

type AuditLog = {
  id: string;
  actor_name: string | null;
  actor_role: string | null;
  action: string;
  entity_type: string;
  entity_id: string;
  created_at: string;
};

export default async function VaultPage() {
  const context = await requireUser();

  if (!context.configured) {
    return <SetupNotice />;
  }

  const [vaultResult, auditResult] = await Promise.all([
    context.supabase
      .from("vault_items")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
    context.supabase
      .from("audit_logs")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  const vaultItems = (vaultResult.data ?? []) as VaultItem[];
  const auditLogs = (auditResult.data ?? []) as AuditLog[];

  return (
    <AppShell profile={context.profile} isPlatformAdmin={context.isPlatformAdmin} active="/vault">
      <div className="flex flex-col gap-6">
        <div>
          <p className="text-xs md:text-sm font-semibold uppercase tracking-wide text-accent">
            Evidence Vault
          </p>
          <h1 className="mt-2 text-2xl md:text-3xl font-semibold tracking-tight">
            Audit-ready records
          </h1>
          <p className="mt-3 max-w-2xl text-sm md:text-base text-muted-foreground">
            Review stored creative reports, evidence packets, MCMC records, and
            human-review decisions with immutable audit history.
          </p>
        </div>

        <section className="rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">Vault items</h2>
          </div>
          <div className="divide-y divide-border">
            {vaultItems.length > 0 ? (
              vaultItems.map((item) => (
                <div key={item.id} className="px-4 md:px-5 py-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div>
                      <h3 className="font-medium">{item.title}</h3>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {item.summary ?? "No summary"} · {formatDate(item.created_at)}
                      </p>
                      {item.entity_type === "creative" && item.entity_id ? (
                        <Link
                          href={`/creatives/${item.entity_id}/report`}
                          className="mt-2 inline-flex text-sm font-medium text-accent"
                        >
                          Open report
                        </Link>
                      ) : null}
                    </div>
                    <StatusBadge value={item.record_type} />
                  </div>
                </div>
              ))
            ) : (
              <p className="px-4 md:px-5 py-8 text-sm text-muted-foreground">
                Vault records will appear as workflows create reports and
                reviews.
              </p>
            )}
          </div>
        </section>

        <section className="rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 md:px-5 py-4">
            <h2 className="text-sm md:text-base font-semibold">Audit logs</h2>
          </div>
          <div className="divide-y divide-border">
            {auditLogs.length > 0 ? (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="grid gap-2 px-4 md:px-5 py-4 text-sm md:grid-cols-[1fr_180px]"
                >
                  <div>
                    <p className="font-medium">{log.action}</p>
                    <p className="text-muted-foreground">
                      {log.actor_name ?? "System"} · {log.actor_role ?? "unknown"} ·{" "}
                      {log.entity_type}:{log.entity_id}
                    </p>
                  </div>
                  <p className="text-muted-foreground md:text-right">
                    {formatDate(log.created_at)}
                  </p>
                </div>
              ))
            ) : (
              <p className="px-4 md:px-5 py-8 text-sm text-muted-foreground">
                Audit logs will appear after user actions.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}

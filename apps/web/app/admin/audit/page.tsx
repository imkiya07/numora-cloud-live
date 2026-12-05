"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, EmptyState, Spinner, fmtDate } from "@/components/ui";

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.adminAudit().then(setLogs).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader title="Audit log" sub="Every sensitive admin action, recorded with the actor and timestamp." />
      {loading && <Spinner />}
      {!loading && logs.length === 0 && <EmptyState title="No audit entries yet" body={error || undefined} />}
      <div className="space-y-2">
        {logs.map((l) => (
          <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-panel/60 px-5 py-3 text-sm">
            <div>
              <span className="font-medium text-white">{l.action}</span>
              <span className="block text-xs text-mist">
                {l.actorEmail || "system"} · {l.entity}{l.entityId ? ` · ${l.entityId}` : ""}
              </span>
            </div>
            <span className="text-xs text-mist">{fmtDate(l.createdAt)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

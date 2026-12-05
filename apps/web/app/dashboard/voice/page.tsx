"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, Field, inputCls, EmptyState, Spinner, Badge, statusTone, fmtDate } from "@/components/ui";

function duration(s?: number | null) {
  if (s === null || s === undefined) return "—";
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}m ${r}s` : `${r}s`;
}

export default function VoicePage() {
  const [numbers, setNumbers] = useState<any[]>([]);
  const [numberId, setNumberId] = useState("");
  const [calls, setCalls] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.myNumbers().then((ns) => setNumbers(ns)).catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    api.calls(numberId || undefined).then(setCalls).catch(() => undefined).finally(() => setLoading(false));
  }, [numberId]);

  return (
    <div>
      <PageHeader title="Voice" sub="Call history for your numbers, fed by live carrier call events. Recording is off by default." />
      <div className="mb-5 max-w-sm">
        <Field label="Filter by number">
          <select className={inputCls} value={numberId} onChange={(e) => setNumberId(e.target.value)}>
            <option value="">All numbers</option>
            {numbers.map((n) => (
              <option key={n.id} value={n.id}>{n.phoneNumber}</option>
            ))}
          </select>
        </Field>
      </div>
      {loading && <Spinner />}
      {!loading && calls.length === 0 && (
        <EmptyState title="No calls yet" body="When calls are made or received on your numbers, they will be listed here with duration and status." />
      )}
      <div className="space-y-2">
        {calls.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-panel/60 px-5 py-3">
            <div>
              <p className="text-sm text-white">
                {c.direction === "INBOUND" ? `${c.from} → ${c.to}` : `${c.from} → ${c.to}`}
              </p>
              <p className="mt-0.5 text-xs text-mist">{fmtDate(c.startedAt)} · {c.provider}</p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-mist">{duration(c.durationSeconds)}</span>
              <Badge tone={statusTone(c.status)}>{c.status}</Badge>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

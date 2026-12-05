"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { PageHeader, EmptyState, Spinner, ErrorBox, btnPrimary, btnGhost, Badge, statusTone, money, fmtDate } from "@/components/ui";

export default function MyNumbersPage() {
  const [numbers, setNumbers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = () => {
    api.myNumbers().then(setNumbers).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const release = async (n: any) => {
    if (!window.confirm(`Release ${n.phoneNumber}? It will stop working immediately and will not renew.`)) return;
    setBusy(n.id);
    setError("");
    try {
      await api.releaseNumber(n.id);
      load();
    } catch (e: any) {
      setError(e.message || "Release failed");
    } finally {
      setBusy("");
    }
  };

  return (
    <div>
      <PageHeader title="My numbers" sub="Every number you rent, its plan and its renewal date." action={<Link href="/dashboard/buy" className={btnPrimary}>Buy a number</Link>} />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {loading && <Spinner />}
      {!loading && numbers.length === 0 && (
        <EmptyState title="No numbers yet" body="Buy your first virtual number to start sending and receiving SMS and calls." action={<Link href="/dashboard/buy" className={btnPrimary}>Browse numbers</Link>} />
      )}
      <div className="space-y-3">
        {numbers.map((n) => (
          <div key={n.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel/60 px-5 py-4">
            <div>
              <p className="text-lg font-semibold text-white">{n.phoneNumber}</p>
              <p className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-mist">
                <Badge tone={statusTone(n.status)}>{n.status}</Badge>
                <Badge tone="blue">{n.provider}</Badge>
                <Badge>{n.countryCode}</Badge>
                <Badge>{n.type}</Badge>
                {n.smsEnabled && <Badge tone="teal">SMS</Badge>}
                {n.voiceEnabled && <Badge tone="teal">Voice</Badge>}
              </p>
              <p className="mt-1 text-xs text-mist">
                {money(n.monthlyPriceCents)}/month{n.nextRenewalAt ? ` · renews ${fmtDate(n.nextRenewalAt)}` : ""}
              </p>
            </div>
            <div className="flex gap-2">
              <Link href={`/dashboard/sms?number=${n.id}`} className={btnGhost}>Inbox</Link>
              {n.status === "ACTIVE" && (
                <button className={btnGhost} disabled={busy === n.id} onClick={() => release(n)}>
                  {busy === n.id ? "Releasing…" : "Release"}
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

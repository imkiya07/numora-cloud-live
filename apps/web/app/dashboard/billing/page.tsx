"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, StatCard, EmptyState, Spinner, ErrorBox, btnPrimary, cardCls, money, fmtDate, Badge, statusTone, inputCls } from "@/components/ui";

export default function BillingPage() {
  const [wallet, setWallet] = useState<any>(null);
  const [ledger, setLedger] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [usage, setUsage] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [topupAmount, setTopupAmount] = useState("20");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = () => {
    Promise.all([api.wallet(), api.ledger(), api.invoices(), api.usage()])
      .then(([w, l, i, u]) => { setWallet(w); setLedger(l); setInvoices(i); setUsage(u); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const topup = async () => {
    const cents = Math.round(parseFloat(topupAmount) * 100);
    if (!cents || cents < 50) {
      setError("Minimum top-up is $0.50.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await api.topup(cents);
      if (res.checkoutUrl) window.location.href = res.checkoutUrl;
    } catch (e: any) {
      setError(e.message || "Top-up failed");
      if (e.code === "PAYMENTS_NOT_CONFIGURED") {
        setNotice("Card payments are not live yet, so top-ups are unavailable right now. Your wallet and ledger below are fully functional — balances can also be credited by support.");
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;

  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  const usageThisMonth = usage.filter((r: any) => new Date(r.createdAt) >= monthStart);
  const spentThisMonth = usageThisMonth.reduce((s: number, r: any) => s + (r.amountCents || 0), 0);

  return (
    <div>
      <PageHeader title="Usage & billing" sub="Your wallet, every charge explained, and your invoices." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {notice && <div className="mb-4 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">{notice}</div>}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Wallet balance" value={money(wallet?.balanceCents)} />
        <StatCard label="Usage charges this month" value={money(spentThisMonth)} hint={`${usageThisMonth.length} usage records`} />
        <StatCard label="Invoices" value={invoices.length} />
      </div>

      <div className={`${cardCls} mt-6`}>
        <h3 className="font-semibold text-white">Top up wallet</h3>
        <p className="mt-1 text-sm text-mist">Card payments are processed by Stripe at checkout.</p>
        <div className="mt-3 flex max-w-sm gap-2">
          <div className="relative flex-1">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-mist">$</span>
            <input className={`${inputCls} pl-7`} type="number" min="0.5" step="0.5" value={topupAmount} onChange={(e) => setTopupAmount(e.target.value)} />
          </div>
          <button className={btnPrimary} disabled={busy} onClick={topup}>{busy ? "…" : "Top up"}</button>
        </div>
      </div>

      <h2 className="mt-8 text-lg font-semibold text-white">Ledger</h2>
      {ledger.length === 0 ? (
        <div className="mt-3"><EmptyState title="No ledger entries yet" body="Top-ups, purchases, usage charges and refunds will appear here — your balance is always the sum of these entries." /></div>
      ) : (
        <div className="mt-3 overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-panel text-mist">
              <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Balance after</th><th className="px-4 py-3">Note</th></tr>
            </thead>
            <tbody>
              {ledger.map((e) => (
                <tr key={e.id} className="border-t border-line/60">
                  <td className="px-4 py-2.5 text-mist">{fmtDate(e.createdAt)}</td>
                  <td className="px-4 py-2.5"><Badge tone={e.direction === "CREDIT" ? "teal" : "slate"}>{e.reason.replace(/_/g, " ")}</Badge></td>
                  <td className={`px-4 py-2.5 font-medium ${e.direction === "CREDIT" ? "text-accent" : "text-white"}`}>
                    {e.direction === "CREDIT" ? "+" : "−"}{money(e.amountCents)}
                  </td>
                  <td className="px-4 py-2.5">{money(e.balanceAfterCents)}</td>
                  <td className="px-4 py-2.5 text-mist">{e.note || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 className="mt-8 text-lg font-semibold text-white">Invoices</h2>
      {invoices.length === 0 ? (
        <div className="mt-3"><EmptyState title="No invoices yet" /></div>
      ) : (
        <div className="mt-3 space-y-2">
          {invoices.map((inv) => (
            <div key={inv.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-panel/60 px-5 py-3">
              <div>
                <p className="font-medium text-white">{inv.number}</p>
                <p className="text-xs text-mist">{inv.description || "—"} · {fmtDate(inv.issuedAt)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-white">{money(inv.amountCents)}</span>
                <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

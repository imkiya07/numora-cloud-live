"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { PageHeader, Field, inputCls, btnPrimary, EmptyState, Spinner, ErrorBox, Badge, statusTone, cardCls, money, fmtDate } from "@/components/ui";

export default function AdminPaymentsPage() {
  const { admin } = useAdminAuth();
  const isFinance = admin?.roles.includes("FINANCE") || admin?.roles.includes("SUPER_ADMIN");
  const [payments, setPayments] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [ledger, setLedger] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [refundForm, setRefundForm] = useState({ userId: "", amount: "", reason: "" });

  const load = () => {
    const calls: Promise<any>[] = [api.adminPayments(), api.adminInvoices()];
    if (isFinance) calls.push(api.adminLedger());
    Promise.all(calls)
      .then(([p, i, l]) => { setPayments(p); setInvoices(i); if (l) setLedger(l); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, [isFinance]);

  const refund = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const cents = Math.round(parseFloat(refundForm.amount) * 100);
      const res = await api.adminCreateRefund({ userId: refundForm.userId, amountCents: cents, reason: refundForm.reason });
      setNotice(`Refund recorded (${res.status.toLowerCase()})${res.providerRefundId ? ` — provider ref ${res.providerRefundId}` : ""}. Wallet refunds are credited instantly; card refunds go through Stripe when configured.`);
      setRefundForm({ userId: "", amount: "", reason: "" });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) return <Spinner />;

  return (
    <div>
      <PageHeader title="Payments" sub="Stripe payments, invoices, refunds and the global wallet ledger." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {notice && <div className="mb-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">{notice}</div>}

      <h2 className="text-lg font-semibold text-white">Payments</h2>
      {payments.length === 0 ? (
        <div className="mt-3"><EmptyState title="No payments yet" body="Card payments appear here once Stripe is configured and customers check out. Wallet debits live in the ledger below." /></div>
      ) : (
        <div className="mt-3 space-y-2">
          {payments.map((p) => (
            <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-panel/60 px-5 py-3">
              <div>
                <p className="font-medium text-white">{money(p.amountCents)} · {p.purpose.replace(/_/g, " ")}</p>
                <p className="text-xs text-mist">{p.user?.email} · {p.provider} · {fmtDate(p.createdAt)}</p>
              </div>
              <Badge tone={statusTone(p.status)}>{p.status}</Badge>
            </div>
          ))}
        </div>
      )}

      {isFinance && (
        <form onSubmit={refund} className={`${cardCls} mt-6`}>
          <h3 className="font-semibold text-white">Issue a refund</h3>
          <p className="mt-1 text-sm text-mist">Without a payment reference this credits the customer's wallet. With a Stripe payment, use the payments list above to find the customer, then refund here — card refunds are sent to Stripe when it is configured.</p>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            <Field label="Customer user ID"><input className={inputCls} value={refundForm.userId} onChange={(e) => setRefundForm({ ...refundForm, userId: e.target.value })} required placeholder="User ID from Users page" /></Field>
            <Field label="Amount (USD)"><input className={inputCls} type="number" step="0.01" min="0.01" value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} required /></Field>
            <Field label="Reason"><input className={inputCls} value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} required /></Field>
          </div>
          <button className={`${btnPrimary} mt-4`}>Process refund</button>
        </form>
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
                <p className="text-xs text-mist">{inv.user?.email} · {inv.description || "—"} · {fmtDate(inv.issuedAt)}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-white">{money(inv.amountCents)}</span>
                <Badge tone={statusTone(inv.status)}>{inv.status}</Badge>
              </div>
            </div>
          ))}
        </div>
      )}

      {isFinance && (
        <>
          <h2 className="mt-8 text-lg font-semibold text-white">Global ledger</h2>
          {ledger.length === 0 ? (
            <div className="mt-3"><EmptyState title="No ledger entries yet" /></div>
          ) : (
            <div className="mt-3 overflow-x-auto rounded-2xl border border-line">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-panel text-mist">
                  <tr><th className="px-4 py-3">Date</th><th className="px-4 py-3">Customer</th><th className="px-4 py-3">Reason</th><th className="px-4 py-3">Amount</th><th className="px-4 py-3">Balance after</th><th className="px-4 py-3">Note</th></tr>
                </thead>
                <tbody>
                  {ledger.map((e) => (
                    <tr key={e.id} className="border-t border-line/60">
                      <td className="px-4 py-2.5 text-mist">{fmtDate(e.createdAt)}</td>
                      <td className="px-4 py-2.5 text-white">{e.user?.email || e.userId}</td>
                      <td className="px-4 py-2.5"><Badge tone={e.direction === "CREDIT" ? "teal" : "slate"}>{e.reason.replace(/_/g, " ")}</Badge></td>
                      <td className={`px-4 py-2.5 font-medium ${e.direction === "CREDIT" ? "text-accent" : "text-white"}`}>{e.direction === "CREDIT" ? "+" : "−"}{money(e.amountCents)}</td>
                      <td className="px-4 py-2.5">{money(e.balanceAfterCents)}</td>
                      <td className="px-4 py-2.5 text-mist">{e.note || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

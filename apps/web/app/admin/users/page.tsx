"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { PageHeader, Spinner, EmptyState, ErrorBox, Badge, btnPrimary, btnGhost, cardCls, inputCls, Field, money, fmtDate, statusTone } from "@/components/ui";

const ROLES = ["SUPPORT", "FINANCE", "SUPER_ADMIN"];

export default function AdminUsersPage() {
  const { admin } = useAdminAuth();
  const isSuper = admin?.roles.includes("SUPER_ADMIN");
  const isFinance = admin?.roles.includes("FINANCE") || isSuper;
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<any>(null);
  const [adjustAmount, setAdjustAmount] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [notice, setNotice] = useState("");

  const load = () => {
    api.adminUsers().then((res) => setUsers(res.users || [])).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const openUser = async (id: string) => {
    try {
      setSelected(await api.adminUser(id));
    } catch (e: any) {
      setError(e.message);
    }
  };

  const setStatus = async (id: string, status: string) => {
    await api.adminSetUserStatus(id, status);
    load();
    if (selected?.id === id) openUser(id);
  };

  const toggleRole = async (id: string, role: string, enabled: boolean) => {
    await api.adminSetUserRole(id, role, enabled);
    if (selected?.id === id) openUser(id);
    load();
  };

  const adjust = async () => {
    const cents = Math.round(parseFloat(adjustAmount) * 100);
    if (!cents || !adjustReason.trim()) {
      setError("Enter an amount (use negative to debit) and a reason.");
      return;
    }
    try {
      await api.adminAdjustWallet(selected.id, cents, adjustReason.trim());
      setAdjustAmount("");
      setAdjustReason("");
      setNotice("Wallet adjusted and written to the ledger.");
      openUser(selected.id);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div>
      <PageHeader title="Users" sub="Customers and staff, their roles, wallets and numbers." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {notice && <div className="mb-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">{notice}</div>}
      {loading && <Spinner />}
      {!loading && users.length === 0 && <EmptyState title="No users yet" />}
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-2">
          {users.map((u) => (
            <button key={u.id} onClick={() => openUser(u.id)} className={`w-full rounded-2xl border px-5 py-3 text-left transition ${selected?.id === u.id ? "border-accent/60 bg-panel" : "border-line bg-panel/60 hover:border-accent/40"}`}>
              <span className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <span className="font-medium text-white">{u.name}</span>
                  <span className="block text-xs text-mist">{u.email} · joined {fmtDate(u.createdAt)}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span className="text-sm text-white">{money(u.walletBalanceCents ?? 0)}</span>
                  <Badge tone={statusTone(u.status)}>{u.status}</Badge>
                  {u.roles.filter((r: string) => r !== "CUSTOMER").map((r: string) => <Badge key={r} tone="blue">{r}</Badge>)}
                </span>
              </span>
            </button>
          ))}
        </div>

        {selected && (
          <div className={cardCls}>
            <h3 className="font-semibold text-white">{selected.name}</h3>
            <p className="text-sm text-mist">{selected.email}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              <Badge tone={selected.emailVerified ? "teal" : "amber"}>{selected.emailVerified ? "Email verified" : "Email unverified"}</Badge>
              <Badge tone={statusTone(selected.status)}>{selected.status}</Badge>
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-mist">Wallet</dt><dd className="text-white">{money(selected.walletBalanceCents ?? 0)}</dd></div>
              <div className="flex justify-between"><dt className="text-mist">Numbers</dt><dd className="text-white">{selected.numbers?.length ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-mist">Orders</dt><dd className="text-white">{selected.orders?.length ?? 0}</dd></div>
              <div className="flex justify-between"><dt className="text-mist">Verifications</dt><dd className="text-white">{selected.verifications?.length ?? 0}</dd></div>
            </dl>

            {isSuper && (
              <>
                <h4 className="mt-5 text-sm font-semibold text-white">Status</h4>
                <div className="mt-2 flex gap-2">
                  {selected.status !== "ACTIVE" && <button className={btnGhost} onClick={() => setStatus(selected.id, "ACTIVE")}>Activate</button>}
                  {selected.status !== "SUSPENDED" && <button className={btnGhost} onClick={() => setStatus(selected.id, "SUSPENDED")}>Suspend</button>}
                </div>
                <h4 className="mt-5 text-sm font-semibold text-white">Staff roles</h4>
                <div className="mt-2 space-y-1.5">
                  {ROLES.map((r) => {
                    const has = selected.roles.includes(r);
                    return (
                      <label key={r} className="flex items-center justify-between text-sm text-mist">
                        {r}
                        <input type="checkbox" checked={has} onChange={(e) => toggleRole(selected.id, r, e.target.checked)} className="h-4 w-4 accent-teal-400" />
                      </label>
                    );
                  })}
                </div>
              </>
            )}

            {isFinance && (
              <>
                <h4 className="mt-5 text-sm font-semibold text-white">Adjust wallet</h4>
                <div className="mt-2 space-y-2">
                  <Field label="Amount in USD (negative debits)">
                    <input className={inputCls} type="number" step="0.01" value={adjustAmount} onChange={(e) => setAdjustAmount(e.target.value)} placeholder="25.00 or -10.00" />
                  </Field>
                  <Field label="Reason (required, audited)">
                    <input className={inputCls} value={adjustReason} onChange={(e) => setAdjustReason(e.target.value)} placeholder="e.g. Goodwill credit for ticket #12" />
                  </Field>
                  <button className={btnPrimary} onClick={adjust}>Apply adjustment</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { PageHeader, Field, inputCls, btnPrimary, btnGhost, EmptyState, Spinner, ErrorBox, Badge, statusTone } from "@/components/ui";

export default function AdminInventoryPage() {
  const { admin } = useAdminAuth();
  const canWrite = admin?.roles.includes("SUPER_ADMIN");
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [form, setForm] = useState({ provider: "TELNYX", phoneNumber: "", countryCode: "US", type: "local", providerRef: "" });

  const load = () => {
    api.adminInventory().then(setItems).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      await api.adminCreateInventory({ ...form, smsEnabled: true, voiceEnabled: true });
      setForm({ ...form, phoneNumber: "", providerRef: "" });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const cycle = async (item: any) => {
    const next = item.status === "AVAILABLE" ? "UNAVAILABLE" : "AVAILABLE";
    await api.adminUpdateInventory(item.id, { status: next });
    load();
  };

  const remove = async (item: any) => {
    if (!window.confirm(`Delete ${item.phoneNumber} from inventory?`)) return;
    try {
      await api.adminDeleteInventory(item.id);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div>
      <PageHeader title="Number inventory" sub="Warehouse stock: numbers already owned with a carrier that can be sold without a live order. Live carrier search covers everything else." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {canWrite && (
        <form onSubmit={create} className="mb-6 grid gap-4 rounded-2xl border border-line bg-panel/60 p-5 sm:grid-cols-2 lg:grid-cols-6">
          <Field label="Carrier">
            <select className={inputCls} value={form.provider} onChange={(e) => setForm({ ...form, provider: e.target.value })}>
              <option value="TELNYX">Telnyx</option>
              <option value="TWILIO">Twilio</option>
            </select>
          </Field>
          <Field label="Phone number">
            <input className={inputCls} value={form.phoneNumber} onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })} placeholder="+1…" required />
          </Field>
          <Field label="Country">
            <input className={inputCls} value={form.countryCode} onChange={(e) => setForm({ ...form, countryCode: e.target.value.toUpperCase() })} required />
          </Field>
          <Field label="Type">
            <select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option value="local">Local</option>
              <option value="toll-free">Toll-free</option>
              <option value="mobile">Mobile</option>
            </select>
          </Field>
          <Field label="Carrier ref (optional)">
            <input className={inputCls} value={form.providerRef} onChange={(e) => setForm({ ...form, providerRef: e.target.value })} />
          </Field>
          <div className="flex items-end"><button className={`${btnPrimary} w-full`}>Add number</button></div>
        </form>
      )}
      {loading && <Spinner />}
      {!loading && items.length === 0 && (
        <EmptyState title="Inventory is empty" body="No warehouse numbers. Customers can still buy live from a carrier once one is configured — inventory is optional stock, never invented." />
      )}
      <div className="space-y-2">
        {items.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-panel/60 px-5 py-3">
            <div>
              <p className="font-medium text-white">{i.phoneNumber}</p>
              <p className="mt-0.5 flex gap-1.5">
                <Badge tone="blue">{i.provider}</Badge>
                <Badge>{i.countryCode}</Badge>
                <Badge>{i.type}</Badge>
                <Badge tone={statusTone(i.status)}>{i.status}</Badge>
              </p>
            </div>
            {canWrite && i.status !== "SOLD" && (
              <div className="flex gap-2">
                <button className={btnGhost} onClick={() => cycle(i)}>{i.status === "AVAILABLE" ? "Disable" : "Enable"}</button>
                <button className={btnGhost} onClick={() => remove(i)}>Delete</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

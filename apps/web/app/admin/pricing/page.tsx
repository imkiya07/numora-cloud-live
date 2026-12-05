"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { PageHeader, Field, inputCls, btnPrimary, Spinner, ErrorBox, EmptyState, cardCls, Badge } from "@/components/ui";

function cents(v: string): number | null {
  if (v.trim() === "") return null;
  const n = Math.round(parseFloat(v) * 100);
  return Number.isNaN(n) ? null : n;
}
function dollars(v: number | null | undefined): string {
  return v === null || v === undefined ? "" : (v / 100).toFixed(2);
}

export default function AdminPricingPage() {
  const { admin } = useAdminAuth();
  const canWrite = !!admin?.roles.includes("SUPER_ADMIN");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [edits, setEdits] = useState<Record<string, any>>({});
  const [planForm, setPlanForm] = useState({ name: "", description: "", monthlyFee: "", includedSms: "0", includedVoiceMinutes: "0" });

  const load = () => {
    api.adminPricing().then(setData).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const saveCountry = async (code: string) => {
    const e = edits[code];
    if (!e) return;
    setError("");
    try {
      await api.adminUpdateCountry(code, {
        monthlyPriceCents: cents(e.monthly), setupFeeCents: cents(e.setup),
        smsOutboundCents: cents(e.smsOut), smsInboundCents: cents(e.smsIn),
        voicePerMinuteCents: cents(e.voice),
      });
      setNotice(`${code} pricing saved.`);
      setEdits((prev) => { const n = { ...prev }; delete n[code]; return n; });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const saveRate = async (key: string, value: string) => {
    try {
      await api.adminUpdateUsageRate(key, cents(value));
      setNotice(`Rate ${key} saved.`);
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  const createPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.adminCreatePlan({
        name: planForm.name, description: planForm.description || undefined,
        monthlyFeeCents: cents(planForm.monthlyFee) ?? 0,
        includedSms: parseInt(planForm.includedSms || "0", 10) || 0,
        includedVoiceMinutes: parseInt(planForm.includedVoiceMinutes || "0", 10) || 0,
      });
      setPlanForm({ name: "", description: "", monthlyFee: "", includedSms: "0", includedVoiceMinutes: "0" });
      load();
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (loading) return <Spinner />;
  if (!data) return <EmptyState title="Pricing unavailable" body={error} />;

  return (
    <div>
      <PageHeader title="Pricing engine" sub="Country prices are unset by default — a country cannot be ordered until its prices are published here. Leave a field empty to unset it." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {notice && <div className="mb-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">{notice}</div>}

      <div className="overflow-x-auto rounded-2xl border border-line">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="bg-panel text-mist">
            <tr>
              <th className="px-4 py-3">Country</th><th className="px-4 py-3">Monthly $</th><th className="px-4 py-3">Setup $</th>
              <th className="px-4 py-3">SMS out $</th><th className="px-4 py-3">SMS in $</th><th className="px-4 py-3">Voice/min $</th><th className="px-4 py-3" />
            </tr>
          </thead>
          <tbody>
            {data.countries.map((c: any) => {
              const e = edits[c.countryCode] || {
                monthly: dollars(c.monthlyPriceCents), setup: dollars(c.setupFeeCents),
                smsOut: dollars(c.smsOutboundCents), smsIn: dollars(c.smsInboundCents), voice: dollars(c.voicePerMinuteCents),
              };
              const set = (k: string, v: string) => setEdits((prev) => ({ ...prev, [c.countryCode]: { ...e, [k]: v } }));
              const priceSet = c.monthlyPriceCents !== null && c.monthlyPriceCents !== undefined;
              return (
                <tr key={c.countryCode} className="border-t border-line/60 align-middle">
                  <td className="px-4 py-3">
                    <span className="font-medium text-white">{c.countryName}</span>
                    <span className="ml-2 text-xs text-mist">{c.countryCode}</span>
                    <span className="ml-2">{priceSet ? <Badge tone="teal">Orderable</Badge> : <Badge tone="amber">Not set</Badge>}</span>
                  </td>
                  {(["monthly", "setup", "smsOut", "smsIn", "voice"] as const).map((k) => (
                    <td key={k} className="px-2 py-2">
                      <input className={`${inputCls} !w-24 !px-2.5`} disabled={!canWrite} value={e[k]} onChange={(ev) => set(k, ev.target.value)} placeholder="—" inputMode="decimal" />
                    </td>
                  ))}
                  <td className="px-4 py-2">
                    {canWrite && edits[c.countryCode] && <button className={btnPrimary} onClick={() => saveCountry(c.countryCode)}>Save</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!canWrite && <p className="mt-3 text-sm text-mist">Only SUPER_ADMIN can change pricing.</p>}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <div className={cardCls}>
          <h3 className="font-semibold text-white">Global usage rates</h3>
          <p className="mt-1 text-sm text-mist">Fallback rates used when a country has no per-country price. Empty = not published.</p>
          <div className="mt-4 space-y-3">
            {data.usageRates.map((r: any) => (
              <RateRow key={r.key} rate={r} canWrite={canWrite} onSave={saveRate} />
            ))}
          </div>
        </div>
        <div className={cardCls}>
          <h3 className="font-semibold text-white">Subscription plans</h3>
          {data.plans.length === 0 ? (
            <p className="mt-2 text-sm text-mist">No plans yet. Pay-as-you-go wallet billing works without plans.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {data.plans.map((p: any) => (
                <li key={p.id} className="flex items-center justify-between rounded-xl border border-line/70 px-4 py-2.5 text-sm">
                  <span className="text-white">{p.name} <span className="text-mist">· incl. {p.includedSms} SMS, {p.includedVoiceMinutes} min</span></span>
                  <span className="flex items-center gap-2">
                    <span className="text-mist">${(p.monthlyFeeCents / 100).toFixed(2)} / mo</span>
                    {p.active ? <Badge tone="teal">Active</Badge> : <Badge>Inactive</Badge>}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {canWrite && (
            <form onSubmit={createPlan} className="mt-4 space-y-3 border-t border-line/60 pt-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Plan name"><input className={inputCls} value={planForm.name} onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })} required /></Field>
                <Field label="Monthly fee (USD)">
                  <input className={inputCls} value={planForm.monthlyFee} onChange={(e) => setPlanForm({ ...planForm, monthlyFee: e.target.value })} placeholder="9.99" required />
                </Field>
              </div>
              <Field label="Description"><input className={inputCls} value={planForm.description} onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })} /></Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Included SMS / month">
                  <input className={inputCls} type="number" min="0" value={planForm.includedSms} onChange={(e) => setPlanForm({ ...planForm, includedSms: e.target.value })} />
                </Field>
                <Field label="Included voice minutes / month">
                  <input className={inputCls} type="number" min="0" value={planForm.includedVoiceMinutes} onChange={(e) => setPlanForm({ ...planForm, includedVoiceMinutes: e.target.value })} />
                </Field>
              </div>
              <button className={btnPrimary}>Create plan</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function RateRow({ rate, canWrite, onSave }: { rate: any; canWrite: boolean; onSave: (k: string, v: string) => void }) {
  const [v, setV] = useState(dollars(rate.unitPriceCents));
  useEffect(() => setV(dollars(rate.unitPriceCents)), [rate.unitPriceCents]);
  return (
    <div className="flex items-center gap-3">
      <span className="flex-1 text-sm text-mist">{rate.label}</span>
      <input className={`${inputCls} !w-28`} value={v} disabled={!canWrite} onChange={(e) => setV(e.target.value)} placeholder="—" inputMode="decimal" />
      {canWrite && <button className={btnPrimary} onClick={() => onSave(rate.key, v)}>Save</button>}
    </div>
  );
}

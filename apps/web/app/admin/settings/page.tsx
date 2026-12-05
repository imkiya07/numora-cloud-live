"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { PageHeader, Field, inputCls, btnPrimary, Spinner, ErrorBox, cardCls, Badge } from "@/components/ui";

export default function AdminSettingsPage() {
  const { admin } = useAdminAuth();
  const canWrite = admin?.roles.includes("SUPER_ADMIN");
  const [data, setData] = useState<any>(null);
  const [form, setForm] = useState({ brandName: "", supportEmail: "", heroTitle: "", heroSubtitle: "", heroBadge: "" });
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const apply = (s: any) => {
    setData(s);
    const st = s.settings || {};
    setForm({
      brandName: st.brandName || "",
      supportEmail: st.supportEmail || "",
      heroTitle: st.hero?.title || "",
      heroSubtitle: st.hero?.subtitle || "",
      heroBadge: st.hero?.badge || "",
    });
  };

  useEffect(() => {
    api.adminSettings().then(apply).catch((e) => setError(e.message));
  }, []);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const s = await api.adminUpdateSettings({
        brandName: form.brandName,
        supportEmail: form.supportEmail,
        hero: { badge: form.heroBadge, title: form.heroTitle, subtitle: form.heroSubtitle },
      });
      apply(s);
      setNotice("Settings saved — the public site reads these live.");
    } catch (err: any) {
      setError(err.message);
    }
  };

  if (!data && !error) return <Spinner />;

  const telnyx = data?.providers?.find((p: any) => p.provider === "TELNYX");
  const twilio = data?.providers?.find((p: any) => p.provider === "TWILIO");
  const active = data?.providers?.find((p: any) => p.isDefault);

  return (
    <div>
      <PageHeader title="Settings" sub="Site content and integration status. Secret keys are managed in the API server environment — they are never shown or stored here." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {notice && <div className="mb-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">{notice}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        <form onSubmit={save} className={`${cardCls} space-y-4`}>
          <h3 className="font-semibold text-white">Site content</h3>
          <Field label="Brand name"><input className={inputCls} value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} disabled={!canWrite} /></Field>
          <Field label="Support email"><input className={inputCls} value={form.supportEmail} onChange={(e) => setForm({ ...form, supportEmail: e.target.value })} disabled={!canWrite} /></Field>
          <Field label="Hero badge"><input className={inputCls} value={form.heroBadge} onChange={(e) => setForm({ ...form, heroBadge: e.target.value })} disabled={!canWrite} /></Field>
          <Field label="Hero title"><input className={inputCls} value={form.heroTitle} onChange={(e) => setForm({ ...form, heroTitle: e.target.value })} disabled={!canWrite} /></Field>
          <Field label="Hero subtitle"><textarea className={inputCls} rows={3} value={form.heroSubtitle} onChange={(e) => setForm({ ...form, heroSubtitle: e.target.value })} disabled={!canWrite} /></Field>
          {canWrite ? <button className={btnPrimary}>Save settings</button> : <p className="text-sm text-mist">Only SUPER_ADMIN can change settings.</p>}
        </form>

        <div className={cardCls}>
          <h3 className="font-semibold text-white">Integration status</h3>
          <p className="mt-1 text-sm text-mist">Live checks against the API server environment. To connect a service, set its keys on the server and restart the API — see SETUP_GUIDE.md.</p>
          {data && (
            <ul className="mt-4 space-y-3 text-sm">
              <StatusRow label="Telnyx (primary carrier)" ok={!!telnyx?.configured} hint="TELNYX_API_KEY, TELNYX_PUBLIC_KEY" />
              <StatusRow label="Twilio (second carrier)" ok={!!twilio?.configured} hint="TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN" />
              <StatusRow label="Active carrier" text={active?.displayName || active?.provider} />
              <StatusRow label="Stripe payments" ok={!!data.stripeConfigured} hint="STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET" />
              <StatusRow label="Mailer (Mailgun)" ok={!!data.mailerConfigured} hint="MAILGUN_API_KEY, MAILGUN_DOMAIN" />
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function StatusRow({ label, ok, text, hint }: { label: string; ok?: boolean; text?: string; hint?: string }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-xl border border-line/70 px-4 py-3">
      <span>
        <span className="block text-white">{label}</span>
        {hint && <span className="block font-mono text-xs text-mist">{hint}</span>}
      </span>
      {text ? <Badge tone="blue">{text}</Badge> : ok ? <Badge tone="teal">Configured</Badge> : <Badge tone="red">Not configured</Badge>}
    </li>
  );
}

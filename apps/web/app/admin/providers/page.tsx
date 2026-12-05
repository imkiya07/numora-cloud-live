"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { PageHeader, Spinner, EmptyState, ErrorBox, Badge, btnPrimary, cardCls } from "@/components/ui";

export default function AdminProvidersPage() {
  const { admin } = useAdminAuth();
  const isSuper = admin?.roles.includes("SUPER_ADMIN");
  const [providers, setProviders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  const load = () => {
    api.adminProviders().then(setProviders).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const activate = async (p: string) => {
    setBusy(p);
    setError("");
    try {
      setProviders(await api.adminActivateProvider(p));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };

  return (
    <div>
      <PageHeader title="Carriers / providers" sub="Telnyx is the primary carrier; Twilio is the second. The active (default) provider handles new searches and orders — each purchased number stays bound to the carrier it was bought from." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {loading && <Spinner />}
      {!loading && providers.length === 0 && <EmptyState title="No provider accounts" body="Provider accounts are created by the seed. Run the API seed to create them." />}
      <div className="grid gap-4 md:grid-cols-2">
        {providers.map((p) => (
          <div key={p.provider} className={cardCls}>
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-white">{p.displayName}</h3>
              {p.isDefault ? <Badge tone="teal">Active (default)</Badge> : <Badge>Standby</Badge>}
            </div>
            <dl className="mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-mist">API configured</dt><dd>{p.configured ? <Badge tone="teal">Yes</Badge> : <Badge tone="red">No — keys missing</Badge>}</dd></div>
              <div className="flex justify-between"><dt className="text-mist">Enabled</dt><dd className="text-white">{p.enabled ? "Yes" : "No"}</dd></div>
              <div className="flex justify-between"><dt className="text-mist">Server env keys</dt><dd className="font-mono text-xs text-mist">{p.credentialsRef || "—"}</dd></div>
            </dl>
            <p className="mt-3 text-sm text-mist">
              {p.provider === "TELNYX"
                ? "Needs TELNYX_API_KEY (+ TELNYX_PUBLIC_KEY for webhook verification) in the API server environment."
                : "Needs TWILIO_ACCOUNT_SID + TWILIO_AUTH_TOKEN (+ PUBLIC_API_URL so webhook signatures validate) in the API server environment."}
            </p>
            {!p.isDefault && isSuper && (
              <button className={`${btnPrimary} mt-4`} disabled={busy === p.provider} onClick={() => activate(p.provider)}>
                {busy === p.provider ? "Switching…" : `Make ${p.displayName} the active provider`}
              </button>
            )}
            {!p.isDefault && !isSuper && <p className="mt-4 text-xs text-mist">Only SUPER_ADMIN can switch the active provider.</p>}
          </div>
        ))}
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, Field, inputCls, btnPrimary, btnGhost, EmptyState, Spinner, ErrorBox, cardCls, fmtDate, Badge } from "@/components/ui";

const EVENT_OPTIONS = ["message.received", "message.delivered", "call.completed", "number.renewed", "payment.succeeded", "payment.failed"];

export default function ApiPage() {
  const [keys, setKeys] = useState<any[]>([]);
  const [endpoints, setEndpoints] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [newSecret, setNewSecret] = useState("");
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [events, setEvents] = useState<string[]>(["message.received"]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => {
    Promise.all([api.apiKeys(), api.webhookEndpoints()])
      .then(([k, w]) => { setKeys(k); setEndpoints(w); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(load, []);

  const createKey = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await api.createApiKey(label || undefined);
      setNewSecret(res.secret);
      setLabel("");
      load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const createEndpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.createWebhookEndpoint({ url, events });
      setUrl("");
      load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="API & webhooks" sub="Programmatic access to your numbers, messages and billing events." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {loading && <Spinner />}

      <div className={cardCls}>
        <h3 className="font-semibold text-white">API keys</h3>
        <p className="mt-1 text-sm text-mist">Use a key as a Bearer token against the API. The full secret is shown once, at creation.</p>
        {newSecret && (
          <div className="mt-3 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-accent">Copy your new secret now — it will not be shown again</p>
            <code className="mt-1 block break-all text-sm text-white">{newSecret}</code>
          </div>
        )}
        <div className="mt-4 flex max-w-md gap-2">
          <input className={inputCls} placeholder="Key label (optional)" value={label} onChange={(e) => setLabel(e.target.value)} />
          <button className={btnPrimary} disabled={busy} onClick={createKey}>Create key</button>
        </div>
        <ul className="mt-4 space-y-2">
          {keys.map((k) => (
            <li key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/70 px-4 py-2.5 text-sm">
              <span className="text-white">{k.label || "API key"} <code className="ml-2 text-mist">{k.prefix}…</code></span>
              <span className="flex items-center gap-3">
                {k.status === "REVOKED" ? <Badge tone="red">Revoked</Badge> : <Badge tone="teal">{k.status || "Active"}</Badge>}
                <span className="text-xs text-mist">{k.lastUsedAt ? `last used ${fmtDate(k.lastUsedAt)}` : "never used"}</span>
                {k.status !== "REVOKED" && (
                  <button className="text-xs font-medium text-red-300 hover:text-red-200" onClick={async () => { await api.revokeApiKey(k.id); load(); }}>
                    Revoke
                  </button>
                )}
              </span>
            </li>
          ))}
          {keys.length === 0 && <li className="text-sm text-mist">No API keys yet.</li>}
        </ul>
      </div>

      <div className={`${cardCls} mt-6`}>
        <h3 className="font-semibold text-white">Webhook endpoints</h3>
        <p className="mt-1 text-sm text-mist">We POST signed events to your HTTPS endpoint as they happen.</p>
        <form onSubmit={createEndpoint} className="mt-4 space-y-4">
          <Field label="Endpoint URL">
            <input className={inputCls} placeholder="https://your-app.com/hooks/numora" value={url} onChange={(e) => setUrl(e.target.value)} required />
          </Field>
          <Field label="Events">
            <div className="flex flex-wrap gap-2">
              {EVENT_OPTIONS.map((ev) => (
                <button
                  type="button"
                  key={ev}
                  onClick={() => setEvents(events.includes(ev) ? events.filter((x) => x !== ev) : [...events, ev])}
                  className={`rounded-full border px-3 py-1 text-xs font-medium ${events.includes(ev) ? "border-accent bg-accent/15 text-accent" : "border-line text-mist"}`}
                >
                  {ev}
                </button>
              ))}
            </div>
          </Field>
          <button className={btnPrimary} disabled={busy || events.length === 0}>Add endpoint</button>
        </form>
        <ul className="mt-5 space-y-2">
          {endpoints.map((w) => (
            <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line/70 px-4 py-2.5 text-sm">
              <span className="min-w-0">
                <span className="block truncate text-white">{w.url}</span>
                <span className="text-xs text-mist">{(w.events || []).join(", ")}</span>
              </span>
              <button className={`${btnGhost} !px-3 !py-1 text-xs`} onClick={async () => { await api.deleteWebhookEndpoint(w.id); load(); }}>
                Delete
              </button>
            </li>
          ))}
          {endpoints.length === 0 && <li className="text-sm text-mist">No webhook endpoints yet.</li>}
        </ul>
      </div>

      <div className={`${cardCls} mt-6`}>
        <h3 className="font-semibold text-white">Quick start</h3>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-ink/70 p-4 text-xs leading-relaxed text-mist">{`curl ${typeof window !== "undefined" ? "" : ""}-H "Authorization: Bearer numora_live_…" \\
  https://api.numoracloud.com/api/numbers

# Send an SMS
curl -X POST -H "Authorization: Bearer numora_live_…" \\
  -H "Content-Type: application/json" \\
  -d '{"customerNumberId":"…","to":"+15551234567","body":"Hello"}' \\
  https://api.numoracloud.com/api/messages/send`}</pre>
        <p className="mt-2 text-xs text-mist">Full endpoint reference: see API_CONTRACT.md in the project repository.</p>
      </div>
    </div>
  );
}

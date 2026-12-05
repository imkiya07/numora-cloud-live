"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, Field, inputCls, btnPrimary, EmptyState, Spinner, ErrorBox, cardCls, Badge, statusTone, fmtDate } from "@/components/ui";

export default function SupportPage() {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [openId, setOpenId] = useState<string>("");

  const load = () => {
    api.tickets().then(setTickets).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api.createTicket({ subject, body });
      setSubject("");
      setBody("");
      load();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Support" sub="Open a ticket and our team will get back to you." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      <form onSubmit={create} className={`${cardCls} space-y-4`}>
        <h3 className="font-semibold text-white">New ticket</h3>
        <Field label="Subject"><input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} required /></Field>
        <Field label="Message">
          <textarea className={inputCls} rows={4} value={body} onChange={(e) => setBody(e.target.value)} required />
        </Field>
        <button className={btnPrimary} disabled={busy}>{busy ? "Sending…" : "Open ticket"}</button>
      </form>

      <h2 className="mt-8 text-lg font-semibold text-white">Your tickets</h2>
      {loading && <Spinner />}
      {!loading && tickets.length === 0 && (
        <div className="mt-3"><EmptyState title="No tickets yet" /></div>
      )}
      <div className="mt-3 space-y-3">
        {tickets.map((t) => (
          <div key={t.id} className={cardCls}>
            <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpenId(openId === t.id ? "" : t.id)}>
              <span className="font-medium text-white">{t.subject}</span>
              <span className="flex items-center gap-2">
                <span className="text-xs text-mist">{fmtDate(t.createdAt)}</span>
                <Badge tone={statusTone(t.status)}>{t.status}</Badge>
              </span>
            </button>
            {openId === t.id && (
              <div className="mt-4 space-y-3 border-t border-line/60 pt-4">
                {(t.messages || []).map((m: any) => (
                  <div key={m.id} className={`rounded-xl px-4 py-3 text-sm ${m.authorRole === "CUSTOMER" ? "bg-white/5" : "bg-accent/10"}`}>
                    <p className="text-xs text-mist">{m.authorRole === "CUSTOMER" ? "You" : "Support"} · {fmtDate(m.createdAt)}</p>
                    <p className="mt-1 whitespace-pre-wrap text-white">{m.body}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

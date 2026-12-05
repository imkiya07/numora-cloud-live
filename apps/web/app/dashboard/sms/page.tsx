"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api";
import { PageHeader, Field, inputCls, btnPrimary, EmptyState, Spinner, ErrorBox, Badge, statusTone, fmtDate } from "@/components/ui";

function SmsInner() {
  const params = useSearchParams();
  const [numbers, setNumbers] = useState<any[]>([]);
  const [numberId, setNumberId] = useState(params.get("number") || "");
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [to, setTo] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    api.myNumbers()
      .then((ns) => {
        setNumbers(ns.filter((n: any) => n.status === "ACTIVE"));
        if (!numberId && ns.length) setNumberId(ns[0].id);
      })
      .catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadMessages = () => {
    api.messages(numberId || undefined)
      .then(setMessages)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  };
  useEffect(loadMessages, [numberId]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError("");
    setNotice("");
    try {
      const msg = await api.sendMessage({ customerNumberId: numberId, to, body });
      setNotice(`Message ${msg.status.toLowerCase()} via ${msg.provider}.`);
      setBody("");
      loadMessages();
    } catch (err: any) {
      setError(err.message || "Send failed");
      loadMessages();
    } finally {
      setSending(false);
    }
  };

  const active = numbers.find((n) => n.id === numberId);

  return (
    <div>
      <PageHeader title="SMS inbox" sub="Inbound texts arrive in real time. Send from any of your active numbers." />
      {numbers.length === 0 && !loading ? (
        <EmptyState title="No active numbers" body="You need an active number with SMS enabled to send and receive texts." />
      ) : (
        <div className="mb-5 max-w-sm">
          <Field label="Number">
            <select className={inputCls} value={numberId} onChange={(e) => setNumberId(e.target.value)}>
              {numbers.map((n) => (
                <option key={n.id} value={n.id}>{n.phoneNumber} ({n.provider})</option>
              ))}
            </select>
          </Field>
        </div>
      )}
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {notice && <div className="mb-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">{notice}</div>}
      {loading && <Spinner />}
      {!loading && messages.length === 0 && (
        <EmptyState title="No messages yet" body="Messages to and from the selected number will appear here." />
      )}
      <div className="space-y-2">
        {messages.map((m) => (
          <div key={m.id} className={`max-w-2xl rounded-2xl border px-4 py-3 ${m.direction === "INBOUND" ? "border-line bg-panel/60" : "ml-auto border-accent/30 bg-accent/10"}`}>
            <p className="flex flex-wrap items-center gap-2 text-xs text-mist">
              <span>{m.direction === "INBOUND" ? `${m.from} → you` : `You → ${m.to}`}</span>
              <Badge tone={statusTone(m.status)}>{m.status}</Badge>
              <span>{fmtDate(m.createdAt)}</span>
              {m.costCents > 0 && <span>· charged ${(m.costCents / 100).toFixed(2)}</span>}
            </p>
            <p className="mt-1 whitespace-pre-wrap text-sm text-white">{m.body}</p>
            {m.errorMessage && <p className="mt-1 text-xs text-red-300">{m.errorMessage}</p>}
          </div>
        ))}
      </div>

      {active && (
        <form onSubmit={send} className="mt-8 rounded-2xl border border-line bg-panel/60 p-5">
          <h3 className="font-semibold text-white">Send SMS from {active.phoneNumber}</h3>
          <div className="mt-4 grid gap-4 sm:grid-cols-[220px_1fr]">
            <Field label="To">
              <input className={inputCls} value={to} onChange={(e) => setTo(e.target.value)} placeholder="+1…" required />
            </Field>
            <Field label="Message">
              <input className={inputCls} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Type your message…" required />
            </Field>
          </div>
          <button className={`${btnPrimary} mt-4`} disabled={sending}>{sending ? "Sending…" : "Send message"}</button>
        </form>
      )}
    </div>
  );
}

export default function SmsPage() {
  return (
    <Suspense fallback={<Spinner />}>
      <SmsInner />
    </Suspense>
  );
}

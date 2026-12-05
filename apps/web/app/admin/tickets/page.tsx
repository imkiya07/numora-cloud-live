"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, EmptyState, Spinner, ErrorBox, btnPrimary, cardCls, inputCls, Badge, statusTone, fmtDate } from "@/components/ui";

export default function AdminTicketsPage() {
  const [tickets, setTickets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState("");
  const [reply, setReply] = useState("");

  const load = () => {
    api.adminTickets().then(setTickets).catch((e) => setError(e.message)).finally(() => setLoading(false));
  };
  useEffect(load, []);

  const sendReply = async (id: string) => {
    if (!reply.trim()) return;
    try {
      await api.adminReplyTicket(id, reply.trim());
      setReply("");
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const close = async (id: string) => {
    await api.adminCloseTicket(id);
    load();
  };

  return (
    <div>
      <PageHeader title="Support tickets" sub="Customer conversations. Replies are emailed by the mailer when configured and always stored here." />
      {error && <div className="mb-4"><ErrorBox message={error} /></div>}
      {loading && <Spinner />}
      {!loading && tickets.length === 0 && <EmptyState title="No tickets" body="Customer support requests will appear here." />}
      <div className="space-y-3">
        {tickets.map((t) => (
          <div key={t.id} className={cardCls}>
            <button className="flex w-full flex-wrap items-center justify-between gap-2 text-left" onClick={() => setOpenId(openId === t.id ? "" : t.id)}>
              <span>
                <span className="font-medium text-white">{t.subject}</span>
                <span className="block text-xs text-mist">{t.user?.name} · {t.user?.email} · {fmtDate(t.createdAt)}</span>
              </span>
              <Badge tone={statusTone(t.status)}>{t.status}</Badge>
            </button>
            {openId === t.id && (
              <div className="mt-4 border-t border-line/60 pt-4">
                <div className="space-y-3">
                  {(t.messages || []).map((m: any) => (
                    <div key={m.id} className={`rounded-xl px-4 py-3 text-sm ${m.authorRole === "CUSTOMER" ? "bg-white/5" : "bg-accent/10"}`}>
                      <p className="text-xs text-mist">{m.authorRole} · {fmtDate(m.createdAt)}</p>
                      <p className="mt-1 whitespace-pre-wrap text-white">{m.body}</p>
                    </div>
                  ))}
                </div>
                {t.status !== "CLOSED" && (
                  <div className="mt-4 flex gap-2">
                    <input className={inputCls} placeholder="Write a reply…" value={reply} onChange={(e) => setReply(e.target.value)} />
                    <button className={btnPrimary} onClick={() => sendReply(t.id)}>Reply</button>
                    <button className={btnPrimary} onClick={() => close(t.id)}>Close</button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

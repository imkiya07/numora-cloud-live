"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, StatCard, EmptyState, Spinner, btnPrimary, cardCls, money, fmtDate, Badge, statusTone } from "@/components/ui";

export default function OverviewPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    api.overview().then(setData).catch((e) => setError(e.message));
    api.notifications().then(setNotifications).catch(() => undefined);
  }, []);

  if (!data && !error) return <Spinner />;

  return (
    <div>
      <PageHeader
        title={`Hello, ${user?.name?.split(" ")[0] || "there"}`}
        sub="Your numbers, balance and recent activity at a glance."
        action={<Link href="/dashboard/buy" className={btnPrimary}>Buy a number</Link>}
      />
      {error && <EmptyState title="Could not load your overview" body={error} />}
      {data && (
        <>
          {!user?.emailVerified && (
            <div className="mb-6 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-5 py-4 text-sm text-amber-200">
              Your email address is not verified yet. Check your inbox for the verification link — you need a verified email before buying numbers.
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <StatCard label="Active numbers" value={data.activeNumbers} />
            <StatCard label="Wallet balance" value={money(data.walletBalanceCents)} hint="Top up from Usage & Billing" />
            <StatCard label="Renewals due (30 days)" value={data.upcomingRenewals.length} />
          </div>

          <h2 className="mt-8 text-lg font-semibold text-white">Upcoming renewals (30 days)</h2>
          {data.upcomingRenewals.length === 0 ? (
            <div className="mt-3"><EmptyState title="No renewals coming up" body="When a number's renewal falls in the next 30 days it will appear here." /></div>
          ) : (
            <div className="mt-3 space-y-2">
              {data.upcomingRenewals.map((n: any) => (
                <div key={n.id} className={`${cardCls} flex flex-wrap items-center justify-between gap-2 !py-3`}>
                  <span className="font-medium text-white">{n.phoneNumber}</span>
                  <span className="text-sm text-mist">Renews {fmtDate(n.nextRenewalAt)} · {money(n.monthlyPriceCents)}</span>
                </div>
              ))}
            </div>
          )}

          <div className="mt-8 grid gap-4 lg:grid-cols-2">
            <div className={cardCls}>
              <h3 className="font-semibold text-white">Recent messages</h3>
              {data.recentMessages.length === 0 ? (
                <p className="mt-2 text-sm text-mist">No messages yet.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {data.recentMessages.map((m: any) => (
                    <li key={m.id} className="flex items-center justify-between gap-2 text-sm">
                      <span className="min-w-0 truncate text-white">{m.direction === "INBOUND" ? m.from : m.to} · {m.body}</span>
                      <Badge tone={statusTone(m.status)}>{m.status}</Badge>
                    </li>
                  ))}
                </ul>
              )}
              <Link href="/dashboard/sms" className="mt-3 inline-block text-sm font-medium text-accent">Open inbox →</Link>
            </div>
            <div className={cardCls}>
              <h3 className="font-semibold text-white">Notifications</h3>
              {notifications.length === 0 ? (
                <p className="mt-2 text-sm text-mist">Nothing new.</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {notifications.slice(0, 5).map((n: any) => (
                    <li key={n.id} className="text-sm">
                      <span className="font-medium text-white">{n.title}</span>
                      <span className="block text-mist">{n.body}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

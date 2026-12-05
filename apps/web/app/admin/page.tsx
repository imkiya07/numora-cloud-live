"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, StatCard, Spinner, EmptyState, cardCls, money, Badge } from "@/components/ui";

export default function AdminStatsPage() {
  const [stats, setStats] = useState<any>(null);
  const [providers, setProviders] = useState<any[]>([]);
  const [settings, setSettings] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.adminStats().then(setStats).catch((e) => setError(e.message));
    api.adminProviders().then(setProviders).catch(() => undefined);
    api.adminSettings().then(setSettings).catch(() => undefined);
  }, []);

  if (!stats && !error) return <Spinner />;
  const activeProvider = providers.find((p) => p.isDefault);

  return (
    <div>
      <PageHeader title="Admin overview" sub="Real counts from the live database — nothing here is estimated." />
      {error && <EmptyState title="Could not load stats" body={error} />}
      {stats && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Users" value={stats.users} />
            <StatCard label="Active numbers" value={stats.activeNumbers} hint={`${stats.totalNumbers} rented all-time`} />
            <StatCard label="Orders" value={stats.orders} hint={`${stats.failedOrders} failed`} />
            <StatCard label="Revenue (invoiced)" value={money(stats.revenueCents)} hint={`${stats.invoices} invoices issued`} />
            <StatCard label="Messages (all-time)" value={stats.messages} />
            <StatCard label="Calls (all-time)" value={stats.calls} />
            <StatCard label="Open tickets" value={stats.openTickets} />
            <StatCard label="Wallet liability" value={money(stats.walletLiabilityCents)} hint="Sum of all customer balances" />
          </div>

          <div className={`${cardCls} mt-6`}>
            <h3 className="font-semibold text-white">Connections</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {providers.map((p) => (
                <Badge key={p.provider} tone={p.configured ? "teal" : "red"}>
                  {p.displayName} {p.configured ? "configured" : "not configured"}{p.isDefault ? " · active" : ""}
                </Badge>
              ))}
              {settings && (
                <>
                  <Badge tone={settings.stripeConfigured ? "teal" : "red"}>Stripe {settings.stripeConfigured ? "configured" : "not configured"}</Badge>
                  <Badge tone={settings.mailerConfigured ? "teal" : "amber"}>Mailer {settings.mailerConfigured ? "configured" : "not configured"}</Badge>
                </>
              )}
              {activeProvider && <Badge tone="blue">Active carrier: {activeProvider.displayName}</Badge>}
            </div>
            <p className="mt-3 text-sm text-mist">
              Unconfigured services stay in their honest not-configured state: provider search and sends return PROVIDER_NOT_CONFIGURED and card payments return PAYMENTS_NOT_CONFIGURED until the owner adds the keys on the server.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

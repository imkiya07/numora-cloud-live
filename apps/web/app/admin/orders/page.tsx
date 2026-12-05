"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PageHeader, EmptyState, Spinner, Badge, statusTone, money, fmtDate } from "@/components/ui";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    api.adminOrders().then(setOrders).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <PageHeader title="Orders" sub="Every number order and its state-machine status." />
      {loading && <Spinner />}
      {!loading && orders.length === 0 && <EmptyState title="No orders yet" body={error || undefined} />}
      <div className="space-y-2">
        {orders.map((o) => (
          <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-panel/60 px-5 py-3">
            <div>
              <p className="font-medium text-white">{o.phoneNumber || `${o.countryCode} (inventory)`}</p>
              <p className="text-xs text-mist">
                {o.user?.email} · {o.provider} · {o.paymentMethod} · {fmtDate(o.createdAt)}
                {o.failureReason ? ` · ${o.failureReason}` : ""}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm text-white">{money(o.totalChargedCents || o.monthlyPriceCents + (o.setupFeeCents || 0))}</span>
              <Badge tone={statusTone(o.status)}>{o.status.replace(/_/g, " ")}</Badge>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

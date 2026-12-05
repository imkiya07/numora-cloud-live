"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { MarketingChrome } from "@/components/MarketingChrome";
import { btnPrimary, money, inputCls, EmptyState, Spinner } from "@/components/ui";

export default function CountriesPage() {
  const [countries, setCountries] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");

  useEffect(() => {
    api.publicCountries().then(setCountries).catch(() => undefined).finally(() => setLoading(false));
  }, []);

  const filtered = useMemo(
    () => countries.filter((c) => c.countryName.toLowerCase().includes(q.toLowerCase()) || c.countryCode.toLowerCase().includes(q.toLowerCase())),
    [countries, q],
  );

  return (
    <MarketingChrome>
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h1 className="text-4xl font-black text-white">Countries</h1>
        <p className="mt-3 max-w-2xl text-lg text-mist">
          Countries Numora Cloud is set up to serve. A country becomes orderable as soon as its pricing is published and a carrier connection is live.
        </p>
        <div className="mt-8 max-w-md">
          <input className={inputCls} placeholder="Search countries…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        {loading && <Spinner />}
        {!loading && filtered.length === 0 && (
          <div className="mt-8"><EmptyState title="No countries match your search" /></div>
        )}
        <div className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {filtered.map((c) => (
            <div key={c.countryCode} className="rounded-2xl border border-line bg-panel/50 p-4">
              <div className="flex items-center justify-between">
                <p className="font-semibold text-white">{c.countryName}</p>
                <span className="text-xs font-bold text-mist">{c.countryCode}</span>
              </div>
              {c.priceSet ? (
                <dl className="mt-3 space-y-1 text-sm text-mist">
                  <div className="flex justify-between"><dt>Monthly</dt><dd className="text-white">{money(c.monthlyPriceCents)}</dd></div>
                  <div className="flex justify-between"><dt>Setup</dt><dd className="text-white">{money(c.setupFeeCents)}</dd></div>
                  <div className="flex justify-between"><dt>SMS out</dt><dd className="text-white">{money(c.smsOutboundCents)}</dd></div>
                  <div className="flex justify-between"><dt>Voice / min</dt><dd className="text-white">{money(c.voicePerMinuteCents)}</dd></div>
                </dl>
              ) : (
                <p className="mt-3 text-sm text-mist">Pricing being finalized — not yet orderable.</p>
              )}
            </div>
          ))}
        </div>
        <div className="mt-12 text-center">
          <Link href="/signup" className={btnPrimary}>Create free account</Link>
        </div>
      </section>
    </MarketingChrome>
  );
}

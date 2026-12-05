"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { MarketingChrome } from "@/components/MarketingChrome";
import { btnPrimary, cardCls, money, EmptyState, Spinner } from "@/components/ui";

export default function PricingPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.publicPricing().then(setData).catch((e) => setError(e.message));
  }, []);

  const plans = data?.plans || [];
  const countries = (data?.countries || []).filter((c: any) => c.priceSet);
  const usage = data?.usageRates || [];

  return (
    <MarketingChrome>
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h1 className="text-4xl font-black text-white">Pricing</h1>
        <p className="mt-3 max-w-2xl text-lg text-mist">
          Transparent, per-country pricing. You see the exact monthly price and setup fee before you buy — no surprises, and every charge lands in your wallet ledger.
        </p>

        {!data && !error && <Spinner />}
        {error && <div className="mt-8"><EmptyState title="Pricing is unavailable right now" body={error} /></div>}

        {data && (
          <>
            <h2 className="mt-12 text-2xl font-bold text-white">Number pricing by country</h2>
            {countries.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="Country pricing is being finalized"
                  body="Retail prices are published country by country. As soon as a country's pricing is set, its numbers become orderable at exactly the published price."
                />
              </div>
            ) : (
              <div className="mt-4 overflow-x-auto rounded-2xl border border-line">
                <table className="w-full min-w-[640px] text-left text-sm">
                  <thead className="bg-panel text-mist">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Country</th>
                      <th className="px-4 py-3 font-semibold">Monthly</th>
                      <th className="px-4 py-3 font-semibold">Setup</th>
                      <th className="px-4 py-3 font-semibold">SMS out</th>
                      <th className="px-4 py-3 font-semibold">SMS in</th>
                      <th className="px-4 py-3 font-semibold">Voice / min</th>
                    </tr>
                  </thead>
                  <tbody>
                    {countries.map((c: any) => (
                      <tr key={c.countryCode} className="border-t border-line/60">
                        <td className="px-4 py-3 font-medium text-white">{c.countryName}</td>
                        <td className="px-4 py-3">{money(c.monthlyPriceCents)}</td>
                        <td className="px-4 py-3">{money(c.setupFeeCents)}</td>
                        <td className="px-4 py-3">{money(c.smsOutboundCents)}</td>
                        <td className="px-4 py-3">{money(c.smsInboundCents)}</td>
                        <td className="px-4 py-3">{money(c.voicePerMinuteCents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <h2 className="mt-12 text-2xl font-bold text-white">Plans</h2>
            {plans.length === 0 ? (
              <div className="mt-4">
                <EmptyState
                  title="No subscription plans published yet"
                  body="Numora Cloud currently runs on simple pay-as-you-go wallet billing. Subscription plans will appear here when they launch."
                />
              </div>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-3">
                {plans.map((p: any) => (
                  <div key={p.id} className={cardCls}>
                    <h3 className="text-lg font-semibold text-white">{p.name}</h3>
                    <p className="mt-2 text-3xl font-bold text-white">
                      {money(p.monthlyFeeCents)}
                      <span className="text-sm font-normal text-mist"> / month</span>
                    </p>
                    {p.description && <p className="mt-2 text-sm text-mist">{p.description}</p>}
                    <p className="mt-2 text-xs text-mist">
                      Includes {p.includedSms} SMS · {p.includedVoiceMinutes} voice minutes
                    </p>
                  </div>
                ))}
              </div>
            )}

            {usage.length > 0 && (
              <>
                <h2 className="mt-12 text-2xl font-bold text-white">Usage rates</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-3">
                  {usage.map((u: any) => (
                    <div key={u.key} className={cardCls}>
                      <p className="text-sm text-mist">{u.label}</p>
                      <p className="mt-1 text-xl font-bold text-white">
                        {u.unitPriceCents === null ? "Not published yet" : `${money(u.unitPriceCents)} / unit`}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="mt-12 text-center">
              <Link href="/signup" className={btnPrimary}>Create free account</Link>
            </div>
          </>
        )}
      </section>
    </MarketingChrome>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { MarketingChrome } from "@/components/MarketingChrome";
import { btnPrimary, btnGhost, cardCls, money } from "@/components/ui";

export default function HomePage() {
  const [site, setSite] = useState<any>(null);
  const [countries, setCountries] = useState<any[]>([]);

  useEffect(() => {
    api.site().then(setSite).catch(() => undefined);
    api.publicCountries().then(setCountries).catch(() => undefined);
  }, []);

  const priced = countries.filter((c) => c.priceSet);
  const features: { title: string; body: string }[] = site?.features || [];

  return (
    <MarketingChrome>
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute -top-40 right-0 h-96 w-96 rounded-full bg-accent/15 blur-3xl" />
        <div className="mx-auto max-w-7xl px-4 pb-16 pt-16 sm:px-6 lg:pt-24">
          <div className="max-w-3xl">
            <span className="inline-flex items-center rounded-full border border-accent/40 bg-accent/10 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-accent">
              Virtual numbers · SMS & Voice
            </span>
            <h1 className="mt-5 text-4xl font-black leading-tight text-white sm:text-5xl lg:text-6xl">
              {site?.hero?.title || "Your global phone number, in the cloud."}
            </h1>
            <p className="mt-5 max-w-2xl text-lg text-mist">
              {site?.hero?.subtitle ||
                "Buy virtual numbers for SMS and voice, manage everything from one dashboard, and pay only for what you use."}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className={btnPrimary}>Create free account</Link>
              <Link href="/countries" className={btnGhost}>Browse countries</Link>
            </div>
            <dl className="mt-12 grid max-w-xl grid-cols-3 gap-6">
              <div>
                <dt className="text-xs uppercase tracking-wide text-mist">Countries listed</dt>
                <dd className="mt-1 text-3xl font-bold text-white">{countries.length || "—"}</dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-mist">Carriers connected</dt>
                <dd className="mt-1 text-3xl font-bold text-white">
                  {site ? (site.providers || []).filter((p: any) => p.configured).length : "—"}
                </dd>
              </div>
              <div>
                <dt className="text-xs uppercase tracking-wide text-mist">Card payments</dt>
                <dd className="mt-1 text-3xl font-bold text-white">{site?.paymentsConfigured ? "Live" : "Soon"}</dd>
              </div>
            </dl>
            {site && !(site.providers || []).some((p: any) => p.configured) && (
              <p className="mt-4 max-w-xl text-sm text-amber-300">
                Carrier connections are being finalized — number search and activation open as soon as a carrier is connected.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Features */}
      {features.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <h2 className="text-2xl font-bold text-white">Everything you need to run numbers at scale</h2>
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <div key={f.title} className={cardCls}>
                <h3 className="font-semibold text-white">{f.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-mist">{f.body}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* How it works strip */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="rounded-3xl border border-line bg-gradient-to-br from-panel to-deep p-8">
          <h2 className="text-2xl font-bold text-white">Live in four steps</h2>
          <ol className="mt-6 grid gap-6 md:grid-cols-4">
            {[
              ["1", "Create your account", "Sign up free and verify your email address."],
              ["2", "Top up your wallet", "Add funds once — every charge is itemized in your ledger."],
              ["3", "Pick a number", "Search by country and type; pricing is shown before you pay."],
              ["4", "Send & receive", "Use the dashboard inbox or the API and webhooks."],
            ].map(([n, t, b]) => (
              <li key={n}>
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent font-bold text-ink">{n}</span>
                <p className="mt-3 font-semibold text-white">{t}</p>
                <p className="mt-1 text-sm text-mist">{b}</p>
              </li>
            ))}
          </ol>
          <Link href="/how-it-works" className={`${btnGhost} mt-8`}>See how it works</Link>
        </div>
      </section>

      {/* Country preview */}
      {countries.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <div className="flex items-end justify-between">
            <h2 className="text-2xl font-bold text-white">Coverage</h2>
            <Link href="/countries" className="text-sm font-medium text-accent">All countries →</Link>
          </div>
          <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {countries.slice(0, 8).map((c) => (
              <div key={c.countryCode} className="rounded-2xl border border-line bg-panel/50 px-4 py-3">
                <p className="font-semibold text-white">{c.countryName}</p>
                <p className="mt-0.5 text-sm text-mist">
                  {c.priceSet ? `from ${money(c.monthlyPriceCents)}/mo` : "Pricing being finalized"}
                </p>
              </div>
            ))}
          </div>
          {priced.length === 0 && (
            <p className="mt-4 text-sm text-mist">
              Retail pricing is being finalized country by country — countries become orderable as their pricing is published.
            </p>
          )}
        </section>
      )}

      {/* CTA */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="rounded-3xl border border-accent/30 bg-accent/10 px-8 py-10 text-center">
          <h2 className="text-3xl font-bold text-white">Ready to get your first number?</h2>
          <p className="mx-auto mt-2 max-w-xl text-mist">
            Create a free account today. No card required to explore the dashboard.
          </p>
          <Link href="/signup" className={`${btnPrimary} mt-6`}>Get started free</Link>
        </div>
      </section>
    </MarketingChrome>
  );
}

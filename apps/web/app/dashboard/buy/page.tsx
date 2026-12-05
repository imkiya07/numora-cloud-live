"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { PageHeader, Field, inputCls, btnPrimary, btnGhost, EmptyState, Spinner, ErrorBox, money, Badge } from "@/components/ui";

export default function BuyPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [countries, setCountries] = useState<any[]>([]);
  const [countryCode, setCountryCode] = useState("US");
  const [type, setType] = useState("");
  const [pattern, setPattern] = useState("");
  const [provider, setProvider] = useState("");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState("");
  const [ordering, setOrdering] = useState<string>("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    api.publicCountries().then(setCountries).catch(() => undefined);
  }, []);

  const search = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setSearching(true);
    setError("");
    setNotice("");
    setResult(null);
    try {
      const res = await api.searchNumbers({ countryCode, type: type || undefined, pattern: pattern || undefined, provider: provider || undefined });
      setResult(res);
    } catch (err: any) {
      if (err instanceof ApiError && err.code === "PROVIDER_NOT_CONFIGURED") {
        setResult({ providerConfigured: false, results: [], country: countries.find((c) => c.countryCode === countryCode) });
      } else {
        setError(err.message || "Search failed");
      }
    } finally {
      setSearching(false);
    }
  };

  const order = async (r: any, paymentMethod: "wallet" | "card") => {
    setOrdering(r.phoneNumber + paymentMethod);
    setError("");
    setNotice("");
    try {
      const res = await api.orderNumber({
        countryCode,
        phoneNumber: r.source === "inventory" ? undefined : r.phoneNumber,
        inventoryId: r.source === "inventory" ? r.inventoryId : undefined,
        paymentMethod,
        idempotencyKey: `web-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      });
      if (res.checkoutUrl) {
        window.location.href = res.checkoutUrl;
        return;
      }
      if (res.order.status === "ACTIVE") {
        router.push("/dashboard/numbers");
      } else {
        setNotice(`Order status: ${res.order.status}${res.order.failureReason ? ` — ${res.order.failureReason}` : ""}`);
        if (res.order.status === "REFUNDED") setNotice("Provisioning failed at the carrier, so the charge was refunded to your wallet automatically.");
      }
    } catch (err: any) {
      setError(err.message || "Order failed");
    } finally {
      setOrdering("");
    }
  };

  const selectedCountry = countries.find((c) => c.countryCode === countryCode);

  return (
    <div>
      <PageHeader title="Buy a number" sub="Search live carrier inventory. Prices are always shown before you pay." />
      {!user?.emailVerified && (
        <div className="mb-6 rounded-2xl border border-amber-400/30 bg-amber-400/10 px-5 py-4 text-sm text-amber-200">
          Verify your email address before ordering — orders from unverified accounts are rejected.
        </div>
      )}
      <form onSubmit={search} className="grid gap-4 rounded-2xl border border-line bg-panel/60 p-5 sm:grid-cols-2 lg:grid-cols-5">
        <Field label="Country">
          <select className={inputCls} value={countryCode} onChange={(e) => setCountryCode(e.target.value)}>
            {countries.map((c) => (
              <option key={c.countryCode} value={c.countryCode}>{c.countryName} ({c.countryCode})</option>
            ))}
          </select>
        </Field>
        <Field label="Type">
          <select className={inputCls} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">Any</option>
            <option value="local">Local</option>
            <option value="toll-free">Toll-free</option>
            <option value="mobile">Mobile</option>
          </select>
        </Field>
        <Field label="Contains digits">
          <input className={inputCls} value={pattern} onChange={(e) => setPattern(e.target.value)} placeholder="e.g. 555" />
        </Field>
        <Field label="Carrier">
          <select className={inputCls} value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="">Default carrier</option>
            <option value="TELNYX">Telnyx</option>
            <option value="TWILIO">Twilio</option>
          </select>
        </Field>
        <div className="flex items-end">
          <button className={`${btnPrimary} w-full`} disabled={searching}>{searching ? "Searching…" : "Search"}</button>
        </div>
      </form>

      {selectedCountry && !selectedCountry.priceSet && (
        <p className="mt-4 text-sm text-amber-300">
          Pricing for {selectedCountry.countryName} has not been published yet — numbers there cannot be ordered until it is.
        </p>
      )}
      {error && <div className="mt-4"><ErrorBox message={error} /></div>}
      {notice && <div className="mt-4 rounded-xl border border-accent/30 bg-accent/10 px-4 py-3 text-sm text-accent">{notice}</div>}
      {searching && <Spinner />}

      {result && !result.providerConfigured && (
        <div className="mt-6">
          <EmptyState
            title="Carrier search is not live yet"
            body="No carrier connection is active for live search right now, and there is no warehouse stock for this country. Numbers become searchable the moment a carrier is connected — we never show invented availability."
          />
        </div>
      )}

      {result && result.providerConfigured && result.results.length === 0 && (
        <div className="mt-6"><EmptyState title="No numbers matched" body="Try a different country, type or digit pattern." /></div>
      )}

      {result && result.results.length > 0 && (
        <div className="mt-6 space-y-3">
          {result.results.map((r: any) => (
            <div key={r.phoneNumber} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel/60 px-5 py-4">
              <div>
                <p className="text-lg font-semibold text-white">{r.phoneNumber}</p>
                <p className="mt-0.5 flex flex-wrap gap-1.5">
                  <Badge tone="blue">{r.provider}</Badge>
                  <Badge>{r.type}</Badge>
                  {r.smsEnabled && <Badge tone="teal">SMS</Badge>}
                  {r.voiceEnabled && <Badge tone="teal">Voice</Badge>}
                  {r.source === "inventory" && <Badge tone="amber">Warehouse stock</Badge>}
                </p>
              </div>
              <div className="text-right">
                <p className="text-white">
                  {r.priceSet ? <>{money(r.monthlyPriceCents)}<span className="text-sm text-mist">/mo</span>{r.setupFeeCents ? <span className="text-sm text-mist"> + {money(r.setupFeeCents)} setup</span> : null}</> : "Price not set"}
                </p>
                <div className="mt-2 flex gap-2">
                  <button className={btnPrimary} disabled={!r.priceSet || !!ordering} onClick={() => order(r, "wallet")}>
                    {ordering === r.phoneNumber + "wallet" ? "Ordering…" : "Pay from wallet"}
                  </button>
                  <button className={btnGhost} disabled={!r.priceSet || !!ordering} onClick={() => order(r, "card")}>
                    {ordering === r.phoneNumber + "card" ? "…" : "Pay by card"}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

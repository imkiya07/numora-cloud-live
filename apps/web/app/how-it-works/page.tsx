import Link from "next/link";
import { MarketingChrome } from "@/components/MarketingChrome";
import { btnPrimary, cardCls } from "@/components/ui";

const STEPS = [
  {
    title: "1. Create your account",
    body: "Sign up with your name and email, then click the verification link we send you. A verified email is required before buying numbers — it protects your account and keeps the platform compliant.",
  },
  {
    title: "2. Top up your wallet",
    body: "Every account has a wallet with a full, append-only ledger. Top up by card when payments are live; every purchase, usage charge and refund appears as its own ledger entry, so your balance is always explainable.",
  },
  {
    title: "3. Search and buy a number",
    body: "Search live carrier inventory by country and number type. The exact monthly price and setup fee are shown before you confirm — if pricing for a country has not been published yet, the number simply cannot be ordered yet. Payment is taken from your wallet (or by card at checkout), the carrier provisions the number, and it appears under My Numbers. If provisioning ever fails after payment, the charge is refunded to your wallet automatically.",
  },
  {
    title: "4. Receive and send SMS",
    body: "Inbound texts land in your SMS inbox in real time via carrier webhooks. Send outbound SMS from the dashboard or the API; per-message rates are shown on the Pricing page and charged from your wallet.",
  },
  {
    title: "5. Voice calls",
    body: "Numbers with voice enabled keep a full call history — direction, duration and status — fed by carrier call events. Call recording stays off unless you explicitly enable it later.",
  },
  {
    title: "6. Automate with the API",
    body: "Create API keys and webhook endpoints from your dashboard to integrate numbers, messaging and billing events into your own systems.",
  },
];

export default function HowItWorksPage() {
  return (
    <MarketingChrome>
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <h1 className="text-4xl font-black text-white">How Numora Cloud works</h1>
        <p className="mt-3 text-lg text-mist">
          From sign-up to a working virtual number in minutes — here is exactly what happens at each step, including how billing works.
        </p>
        <div className="mt-10 space-y-4">
          {STEPS.map((s) => (
            <div key={s.title} className={cardCls}>
              <h2 className="text-lg font-semibold text-white">{s.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-mist">{s.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-10 text-center">
          <Link href="/signup" className={btnPrimary}>Create your free account</Link>
        </div>
      </section>
    </MarketingChrome>
  );
}

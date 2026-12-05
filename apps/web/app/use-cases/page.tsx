import Link from "next/link";
import { MarketingChrome } from "@/components/MarketingChrome";
import { btnPrimary, cardCls } from "@/components/ui";

const CASES = [
  {
    title: "Account verification & OTP",
    body: "Receive one-time passcodes and verification SMS for banking, email and social accounts on a number you control — instead of exposing your personal mobile number everywhere.",
  },
  {
    title: "A local presence abroad",
    body: "Give customers in another country a local number to call and text, answered from wherever your team actually is. Local numbers build trust that an international number cannot.",
  },
  {
    title: "Customer support lines",
    body: "Run support over SMS with a full, searchable conversation history per number, plus call logs for voice — all in one dashboard your whole team can use.",
  },
  {
    title: "Marketplace & classifieds selling",
    body: "Keep your personal number private when selling online. Use a dedicated Numora number for buyer messages and calls, and release it when you are done.",
  },
  {
    title: "Developers & automation",
    body: "Send and receive SMS programmatically with API keys and webhooks. Every message and call event lands in your systems in real time, with delivery status tracked end to end.",
  },
  {
    title: "Travel & remote work",
    body: "Keep one stable number for banks and services back home while you live or travel elsewhere — reachable over the internet instead of a roaming SIM.",
  },
];

export default function UseCasesPage() {
  return (
    <MarketingChrome>
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <h1 className="text-4xl font-black text-white">Use cases</h1>
        <p className="mt-3 max-w-2xl text-lg text-mist">
          One virtual number platform, many jobs. Here is how customers put Numora Cloud to work.
        </p>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {CASES.map((c) => (
            <div key={c.title} className={cardCls}>
              <h2 className="font-semibold text-white">{c.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-mist">{c.body}</p>
            </div>
          ))}
        </div>
        <div className="mt-12 text-center">
          <Link href="/signup" className={btnPrimary}>Get your number</Link>
        </div>
      </section>
    </MarketingChrome>
  );
}

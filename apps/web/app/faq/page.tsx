"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { MarketingChrome } from "@/components/MarketingChrome";
import { cardCls, EmptyState, Spinner } from "@/components/ui";

export default function FaqPage() {
  const [faqs, setFaqs] = useState<{ q: string; a: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(0);

  useEffect(() => {
    api.site()
      .then((s) => setFaqs(s.faqs || []))
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  return (
    <MarketingChrome>
      <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6">
        <h1 className="text-4xl font-black text-white">Frequently asked questions</h1>
        {loading && <Spinner />}
        {!loading && faqs.length === 0 && (
          <div className="mt-8"><EmptyState title="No FAQs published yet" body="Please contact support if you have a question." /></div>
        )}
        <div className="mt-8 space-y-3">
          {faqs.map((f, i) => (
            <div key={f.q} className={cardCls}>
              <button className="flex w-full items-center justify-between text-left" onClick={() => setOpen(open === i ? -1 : i)}>
                <span className="font-semibold text-white">{f.q}</span>
                <span className="text-accent">{open === i ? "−" : "+"}</span>
              </button>
              {open === i && <p className="mt-3 text-sm leading-relaxed text-mist">{f.a}</p>}
            </div>
          ))}
        </div>
      </section>
    </MarketingChrome>
  );
}

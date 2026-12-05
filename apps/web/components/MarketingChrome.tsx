"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Logo, btnPrimary, btnGhost } from "./ui";
import { useAuth } from "@/context/AuthContext";

const NAV = [
  { href: "/how-it-works", label: "How It Works" },
  { href: "/pricing", label: "Pricing" },
  { href: "/countries", label: "Countries" },
  { href: "/use-cases", label: "Use Cases" },
  { href: "/faq", label: "FAQ" },
];

export function MarketingChrome({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [site, setSite] = useState<any>(null);

  useEffect(() => {
    api.site().then(setSite).catch(() => setSite(null));
  }, []);

  return (
    <div className="min-h-screen bg-ink">
      <header className="sticky top-0 z-40 border-b border-line/70 bg-ink/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
          <nav className="hidden items-center gap-6 lg:flex">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="text-sm text-mist transition hover:text-white">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link href="/dashboard" className={btnPrimary}>Open Dashboard</Link>
            ) : (
              <>
                <Link href="/login" className={btnGhost}>Log in</Link>
                <Link href="/signup" className={btnPrimary}>Get Started</Link>
              </>
            )}
          </div>
        </div>
        <nav className="flex gap-4 overflow-x-auto border-t border-line/50 px-4 py-2 lg:hidden">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="whitespace-nowrap text-sm text-mist">
              {n.label}
            </Link>
          ))}
        </nav>
      </header>

      <main>{children}</main>

      <footer className="border-t border-line/70 bg-deep/40">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 md:grid-cols-4">
          <div>
            <Logo />
            <p className="mt-4 max-w-xs text-sm text-mist">
              {site?.tagline || "Virtual phone numbers for SMS and voice — worldwide coverage, instant activation, developer API included."}
            </p>
            {site?.supportEmail && (
              <p className="mt-3 text-sm text-mist">
                Support: <a className="text-accent" href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>
              </p>
            )}
          </div>
          <FooterCol
            title="Product"
            links={[
              ["How It Works", "/how-it-works"],
              ["Pricing", "/pricing"],
              ["Countries", "/countries"],
              ["Use Cases", "/use-cases"],
              ["FAQ", "/faq"],
            ]}
          />
          <FooterCol
            title="Account"
            links={[
              ["Log in", "/login"],
              ["Create account", "/signup"],
              ["Dashboard", "/dashboard"],
              ["Buy a number", "/dashboard/buy"],
              ["API & Webhooks", "/dashboard/api"],
            ]}
          />
          <FooterCol
            title="Legal"
            links={[
              ["Terms of Service", "/legal/terms"],
              ["Privacy Policy", "/legal/privacy"],
              ["Refund Policy", "/legal/refund"],
              ["Acceptable Use", "/legal/acceptable-use"],
            ]}
          />
        </div>
        <div className="border-t border-line/60 py-4 text-center text-xs text-mist">
          © {new Date().getFullYear()} {site?.brandName || "Numora Cloud"}. All rights reserved.
        </div>
      </footer>
    </div>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <p className="text-sm font-semibold text-white">{title}</p>
      <ul className="mt-3 space-y-2">
        {links.map(([label, href]) => (
          <li key={href}>
            <Link href={href} className="text-sm text-mist transition hover:text-accent">{label}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

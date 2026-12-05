"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";
import { Logo, Spinner, Badge } from "./ui";

const NAV = [
  { href: "/dashboard", label: "Overview", exact: true },
  { href: "/dashboard/buy", label: "Buy Number" },
  { href: "/dashboard/numbers", label: "My Numbers" },
  { href: "/dashboard/sms", label: "SMS Inbox" },
  { href: "/dashboard/voice", label: "Voice" },
  { href: "/dashboard/billing", label: "Usage & Billing" },
  { href: "/dashboard/api", label: "API & Webhooks" },
  { href: "/dashboard/profile", label: "Profile & Security" },
  { href: "/dashboard/support", label: "Support" },
];

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const [unread, setUnread] = useState(0);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  useEffect(() => {
    if (!user) return;
    api.notifications()
      .then((ns) => setUnread(ns.filter((n: any) => !n.readAt).length))
      .catch(() => undefined);
  }, [user, pathname]);

  if (loading || !user) return <Spinner />;

  return (
    <div className="min-h-screen bg-ink lg:flex">
      <aside className="border-b border-line bg-deep/50 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-4">
          <Logo href="/dashboard" />
          <button onClick={logout} className="text-xs font-medium text-mist hover:text-white lg:hidden">
            Log out
          </button>
        </div>
        <div className="px-5 pb-2">
          <p className="truncate text-sm font-semibold text-white">{user.name}</p>
          <p className="truncate text-xs text-mist">{user.email}</p>
          <div className="mt-2 flex gap-2">
            {user.emailVerified ? <Badge tone="teal">Email verified</Badge> : <Badge tone="amber">Verify email</Badge>}
            {unread > 0 && <Badge tone="blue">{unread} new</Badge>}
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-3 pb-4 lg:flex-1 lg:flex-col lg:overflow-visible">
          {NAV.map((n) => {
            const active = n.exact ? pathname === n.href : pathname.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm transition ${
                  active ? "bg-accent/15 font-semibold text-accent" : "text-mist hover:bg-white/5 hover:text-white"
                }`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="hidden px-5 pb-5 lg:block">
          <button onClick={logout} className="text-sm text-mist hover:text-white">
            Log out
          </button>
        </div>
      </aside>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

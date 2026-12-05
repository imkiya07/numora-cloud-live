"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { Logo, Spinner, Badge } from "./ui";

const NAV = [
  { href: "/admin", label: "Overview", exact: true },
  { href: "/admin/users", label: "Users" },
  { href: "/admin/providers", label: "Providers" },
  { href: "/admin/inventory", label: "Inventory" },
  { href: "/admin/pricing", label: "Pricing" },
  { href: "/admin/orders", label: "Orders" },
  { href: "/admin/payments", label: "Payments" },
  { href: "/admin/tickets", label: "Support Tickets" },
  { href: "/admin/audit", label: "Audit Log" },
  { href: "/admin/settings", label: "Settings" },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { admin, loading, setupRequired, logout } = useAdminAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (setupRequired) {
      router.replace("/admin/setup");
    } else if (!admin) {
      router.replace("/admin/login");
    }
  }, [loading, admin, setupRequired, router]);

  if (loading || !admin) return <Spinner />;

  return (
    <div className="min-h-screen bg-ink lg:flex">
      <aside className="border-b border-line bg-deep/60 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-64 lg:flex-col lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-5 py-4">
          <Logo href="/admin" />
          <button onClick={logout} className="text-xs font-medium text-mist hover:text-white lg:hidden">
            Log out
          </button>
        </div>
        <div className="px-5 pb-2">
          <p className="truncate text-sm font-semibold text-white">{admin.name}</p>
          <p className="truncate text-xs text-mist">{admin.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {admin.roles.filter((r) => r !== "CUSTOMER").map((r) => (
              <Badge key={r} tone="blue">{r.replace("_", " ")}</Badge>
            ))}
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

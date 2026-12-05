"use client";

import Link from "next/link";
import type { ReactNode } from "react";

export const inputCls =
  "w-full rounded-xl border border-line bg-deep/60 px-3.5 py-2.5 text-sm text-white placeholder:text-mist/50 focus:border-accent/60";
export const btnPrimary =
  "inline-flex items-center justify-center gap-2 rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-ink transition hover:bg-accent-dim disabled:cursor-not-allowed disabled:opacity-50";
export const btnGhost =
  "inline-flex items-center justify-center gap-2 rounded-full border border-line px-5 py-2.5 text-sm font-medium text-white transition hover:border-accent/50 disabled:cursor-not-allowed disabled:opacity-50";
export const cardCls = "rounded-2xl border border-line bg-panel/60 p-5";

export function money(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "—";
  return `$${(cents / 100).toFixed(2)}`;
}

export function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "teal" | "amber" | "red" | "blue" }) {
  const tones: Record<string, string> = {
    slate: "bg-white/10 text-mist",
    teal: "bg-accent/15 text-accent",
    amber: "bg-amber-400/15 text-amber-300",
    red: "bg-red-400/15 text-red-300",
    blue: "bg-sky-400/15 text-sky-300",
  };
  return (
    <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${tones[tone]}`}>
      {children}
    </span>
  );
}

export function statusTone(status: string): "slate" | "teal" | "amber" | "red" | "blue" {
  const s = status.toUpperCase();
  if (["ACTIVE", "PAID", "COMPLETED", "DELIVERED", "RECEIVED", "SUCCEEDED", "VERIFIED", "APPROVED", "PROCESSED"].includes(s)) return "teal";
  if (["PENDING", "PENDING_PAYMENT", "PROVISIONING", "QUEUED", "SENT", "OPEN", "IN_REVIEW"].includes(s)) return "amber";
  if (["FAILED", "CANCELED", "CANCELLED", "SUSPENDED", "REJECTED", "EXPIRED", "REFUNDED"].includes(s)) return "red";
  return "slate";
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-panel/30 px-6 py-10 text-center">
      <p className="text-base font-semibold text-white">{title}</p>
      {body && <p className="mx-auto mt-1 max-w-md text-sm text-mist">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex items-center justify-center py-16">
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-accent" />
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-200">{message}</div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-mist">{label}</span>
      {children}
    </label>
  );
}

export function PageHeader({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold text-white">{title}</h1>
        {sub && <p className="mt-1 text-sm text-mist">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: string }) {
  return (
    <div className={cardCls}>
      <p className="text-xs font-semibold uppercase tracking-wide text-mist">{label}</p>
      <p className="mt-2 text-2xl font-bold text-white">{value}</p>
      {hint && <p className="mt-1 text-xs text-mist">{hint}</p>}
    </div>
  );
}

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2.5">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent font-black text-ink shadow-[0_0_24px_rgba(45,225,194,0.35)]">
        N
      </span>
      <span className="text-lg font-bold tracking-tight text-white">
        Numora<span className="text-accent"> Cloud</span>
      </span>
    </Link>
  );
}

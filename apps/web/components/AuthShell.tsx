"use client";

import Link from "next/link";
import { Logo } from "./ui";

export function AuthShell({ title, sub, children, footer }: { title: string; sub?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-ink px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex justify-center"><Logo /></div>
        <div className="rounded-3xl border border-line bg-panel/60 p-7">
          <h1 className="text-xl font-bold text-white">{title}</h1>
          {sub && <p className="mt-1 text-sm text-mist">{sub}</p>}
          <div className="mt-6">{children}</div>
        </div>
        {footer && <div className="mt-5 text-center text-sm text-mist">{footer}</div>}
      </div>
    </div>
  );
}

export function AuthFooterLink({ text, href, label }: { text: string; href: string; label: string }) {
  return (
    <>
      {text}{" "}
      <Link href={href} className="font-semibold text-accent">{label}</Link>
    </>
  );
}

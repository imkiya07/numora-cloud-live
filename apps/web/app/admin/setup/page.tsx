"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAdminAuth } from "@/context/AdminAuthContext";
import { AuthShell } from "@/components/AuthShell";
import { Field, inputCls, btnPrimary, ErrorBox, Spinner } from "@/components/ui";

export default function AdminSetupPage() {
  const { setup, setupRequired, loading } = useAdminAuth();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await setup(name, email, password);
      router.push("/admin");
    } catch (err: any) {
      setError(err.message || "Setup failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <Spinner />;
  if (setupRequired === false) {
    return (
      <AuthShell title="Setup already complete" sub="An administrator account already exists.">
        <p className="text-sm text-mist">
          <Link href="/admin/login" className="font-semibold text-accent">Go to admin login</Link>
        </p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Create the first administrator" sub="This one-time setup creates the SUPER_ADMIN account for Numora Cloud.">
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Full name"><input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Email"><input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className={inputCls} type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Creating…" : "Create administrator"}</button>
      </form>
    </AuthShell>
  );
}

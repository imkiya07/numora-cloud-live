"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { AuthShell } from "@/components/AuthShell";
import { Field, inputCls, btnPrimary, ErrorBox } from "@/components/ui";

export default function SignupPage() {
  const { register } = useAuth();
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
      await register(name, email, password);
      router.push("/dashboard");
    } catch (err: any) {
      setError(err.message || "Signup failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      sub="Free to start. Verify your email to buy your first number."
      footer={<>Already have an account? <Link href="/login" className="font-semibold text-accent">Log in</Link></>}
    >
      <form onSubmit={submit} className="space-y-4">
        {error && <ErrorBox message={error} />}
        <Field label="Full name">
          <input className={inputCls} required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
        </Field>
        <Field label="Email">
          <input className={inputCls} type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
        </Field>
        <Field label="Password">
          <input className={inputCls} type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" />
        </Field>
        <button className={`${btnPrimary} w-full`} disabled={busy}>{busy ? "Creating…" : "Create account"}</button>
        <p className="text-xs leading-relaxed text-mist">
          By creating an account you agree to the <Link className="text-accent" href="/legal/terms">Terms of Service</Link> and{" "}
          <Link className="text-accent" href="/legal/acceptable-use">Acceptable Use Policy</Link>.
        </p>
      </form>
    </AuthShell>
  );
}

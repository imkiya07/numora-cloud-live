"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { AuthShell } from "@/components/AuthShell";
import { btnPrimary, Spinner } from "@/components/ui";

function VerifyInner() {
  const params = useSearchParams();
  const token = params.get("token") || "";
  const { refreshUser } = useAuth();
  const [state, setState] = useState<"working" | "done" | "error">("working");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!token) {
      setState("error");
      setMessage("This verification link is missing its token.");
      return;
    }
    api.verifyEmail(token)
      .then(async () => {
        setState("done");
        await refreshUser();
      })
      .catch((e) => {
        setState("error");
        setMessage(e.message || "This verification link is invalid or has expired.");
      });
  }, [token, refreshUser]);

  if (state === "working") return <Spinner />;
  if (state === "done") {
    return (
      <div className="text-center">
        <p className="text-mist">Your email address is verified. You can now buy numbers.</p>
        <Link href="/dashboard" className={`${btnPrimary} mt-5`}>Go to dashboard</Link>
      </div>
    );
  }
  return (
    <div className="text-center">
      <p className="text-red-300">{message}</p>
      <Link href="/login" className={`${btnPrimary} mt-5`}>Back to login</Link>
    </div>
  );
}

export default function VerifyEmailPage() {
  return (
    <AuthShell title="Verify your email">
      <Suspense fallback={<Spinner />}>
        <VerifyInner />
      </Suspense>
    </AuthShell>
  );
}

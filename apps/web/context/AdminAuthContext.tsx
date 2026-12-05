"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setStored, ADMIN_TOKEN_KEY, ADMIN_REFRESH_KEY } from "@/lib/api";
import type { SessionUser } from "./AuthContext";

type AdminCtx = {
  admin: SessionUser | null;
  loading: boolean;
  setupRequired: boolean | null;
  login: (email: string, password: string) => Promise<void>;
  setup: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
};

const Ctx = createContext<AdminCtx | null>(null);
const STAFF = ["SUPPORT", "FINANCE", "SUPER_ADMIN"];

export function AdminAuthProvider({ children }: { children: React.ReactNode }) {
  const [admin, setAdmin] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [setupRequired, setSetupRequired] = useState<boolean | null>(null);
  const router = useRouter();

  useEffect(() => {
    (async () => {
      try {
        const state = await api.adminState();
        setSetupRequired(state.setupRequired);
      } catch {
        setSetupRequired(null);
      }
      if (typeof window !== "undefined" && window.localStorage.getItem(ADMIN_TOKEN_KEY)) {
        try {
          // Any admin endpoint validates the token + staff role.
          await api.adminStats();
          const stored = window.localStorage.getItem("numora_admin_user");
          if (stored) setAdmin(JSON.parse(stored));
        } catch {
          setStored(ADMIN_TOKEN_KEY, null);
        }
      }
      setLoading(false);
    })();
  }, []);

  const storeSession = (res: any) => {
    if (!res.user.roles.some((r: string) => STAFF.includes(r))) {
      throw new Error("This account does not have staff access.");
    }
    setStored(ADMIN_TOKEN_KEY, res.token);
    setStored(ADMIN_REFRESH_KEY, res.refreshToken);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("numora_admin_user", JSON.stringify(res.user));
    }
    setAdmin(res.user);
    setSetupRequired(false);
  };

  const login = async (email: string, password: string) => {
    storeSession(await api.login({ email, password }));
  };

  const setup = async (name: string, email: string, password: string) => {
    storeSession(await api.adminSetup({ name, email, password }));
  };

  const logout = useCallback(async () => {
    const rt = typeof window !== "undefined" ? window.localStorage.getItem(ADMIN_REFRESH_KEY) : null;
    if (rt) {
      try { await api.logout(rt); } catch { /* ignore */ }
    }
    setStored(ADMIN_TOKEN_KEY, null);
    setStored(ADMIN_REFRESH_KEY, null);
    if (typeof window !== "undefined") window.localStorage.removeItem("numora_admin_user");
    setAdmin(null);
    router.push("/admin/login");
  }, [router]);

  return <Ctx.Provider value={{ admin, loading, setupRequired, login, setup, logout }}>{children}</Ctx.Provider>;
}

export function useAdminAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAdminAuth must be used inside AdminAuthProvider");
  return ctx;
}

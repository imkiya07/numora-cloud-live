"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, setStored, CUSTOMER_TOKEN_KEY, CUSTOMER_REFRESH_KEY } from "@/lib/api";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  roles: string[];
  emailVerified: boolean;
  status: string;
};

type AuthCtx = {
  user: SessionUser | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();

  const refreshUser = useCallback(async () => {
    try {
      const me = await api.me();
      setUser(me);
    } catch {
      setUser(null);
    }
  }, []);

  useEffect(() => {
    (async () => {
      if (typeof window !== "undefined" && window.localStorage.getItem(CUSTOMER_TOKEN_KEY)) {
        await refreshUser();
      }
      setLoading(false);
    })();
  }, [refreshUser]);

  const storeSession = (res: any) => {
    setStored(CUSTOMER_TOKEN_KEY, res.token);
    setStored(CUSTOMER_REFRESH_KEY, res.refreshToken);
    setUser(res.user);
  };

  const login = async (email: string, password: string) => {
    storeSession(await api.login({ email, password }));
  };

  const register = async (name: string, email: string, password: string) => {
    storeSession(await api.register({ name, email, password }));
  };

  const logout = async () => {
    const rt = typeof window !== "undefined" ? window.localStorage.getItem(CUSTOMER_REFRESH_KEY) : null;
    if (rt) {
      try { await api.logout(rt); } catch { /* session already gone */ }
    }
    setStored(CUSTOMER_TOKEN_KEY, null);
    setStored(CUSTOMER_REFRESH_KEY, null);
    setUser(null);
    router.push("/login");
  };

  return <Ctx.Provider value={{ user, loading, login, register, logout, refreshUser }}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}

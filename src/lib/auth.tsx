"use client";

import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import { createClient, type Client, type User } from "@wazootech/client";
import { useAsyncData } from "./use-async-data";

import { clearWorldTokens } from "./wazoo-storage";

interface AuthState {
  user: User | null;
  client: Client | null;
  loading: boolean;
  error: string | null;
}

interface AuthContextValue extends AuthState {
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

type SessionResponse = {
  user: User;
};

const authPathnames = new Set(["/sign-in", "/callback"]);

type SessionResult =
  { session: SessionResponse; error: null } | { session: null; error: string };

async function loadSession(): Promise<SessionResult> {
  try {
    const response = await fetch("/api/auth/session", { cache: "no-store" });
    if (!response.ok) {
      throw new Error("Not signed in");
    }
    return { session: (await response.json()) as SessionResponse, error: null };
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Could not load session.";
    return { session: null, error: message };
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = (usePathname() ?? "").replace(/\/$/, "");
  const onAuthPage = authPathnames.has(pathname);

  const { data: result } = useAsyncData(onAuthPage ? null : loadSession);

  const user = result?.session?.user ?? null;
  useEffect(() => {
    clearWorldTokens(onAuthPage || result?.session === null);
  }, [onAuthPage, result]);
  const client = useMemo(
    () =>
      user
        ? createClient({ throwOnError: false, baseUrl: window.location.origin })
        : null,
    [user],
  );
  const state: AuthState = {
    user,
    client,
    loading: !onAuthPage && result === undefined,
    error: result?.error ?? null,
  };

  const logoutChannel = useRef<BroadcastChannel | null>(null);
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("wazoo-logout");
    logoutChannel.current = channel;
    channel.onmessage = () => {
      clearWorldTokens(true);
      window.location.replace("/sign-in/");
    };
    return () => {
      logoutChannel.current = null;
      channel.close();
    };
  }, []);

  const logout = useCallback(async () => {
    clearWorldTokens(true);
    try {
      await fetch("/api/auth/logout/", { method: "POST" });
    } finally {
      logoutChannel.current?.postMessage("logout");
      window.location.assign("/sign-out/");
    }
  }, []);

  return (
    <AuthContext.Provider value={{ ...state, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

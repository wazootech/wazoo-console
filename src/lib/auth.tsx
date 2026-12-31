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
import { loadSession } from "./load-session";
import { useAsyncData } from "./use-async-data";

import { clearWorldTokens } from "./wazoo-storage";

interface AuthState {
  user: User | null;
  client: Client | null;
  loading: boolean;
  /** unavailable is true when the session check failed without a sign-in answer. */
  unavailable: boolean;
}

interface AuthContextValue extends AuthState {
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const authPathnames = new Set(["/sign-in", "/callback"]);

export function AuthProvider({ children }: { children: ReactNode }) {
  const pathname = (usePathname() ?? "").replace(/\/$/, "");
  const onAuthPage = authPathnames.has(pathname);

  const { data: result } = useAsyncData(onAuthPage ? null : loadSession);

  const user = result?.user ?? null;
  useEffect(() => {
    clearWorldTokens(onAuthPage || result?.status === "signed-out");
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
    unavailable: result?.status === "unavailable",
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
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- /sign-out/ is a route handler, and a full page load drops the session from memory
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

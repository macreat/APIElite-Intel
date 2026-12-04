import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { AUTH_EXPIRED_EVENT, AUTH_REFRESHED_EVENT, getStoredAuth, setStoredAuth } from "../api/client";
import { logoutRemote } from "../api/auth";
import type { AuthTokens, AuthUser } from "../api/types";
import { readJSON, writeJSON, removeKey } from "../lib/storage";

const USER_KEY = "elite:auth:user";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (tokens: AuthTokens) => void;
  /** Ends the session on the server and on this device. */
  logout: () => Promise<void>;
  updateUser: (user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(() => {
    if (!getStoredAuth()) return null;
    return readJSON<AuthUser>("local", USER_KEY);
  });

  const login = useCallback((tokens: AuthTokens) => {
    setStoredAuth({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
    writeJSON("local", USER_KEY, tokens.user);
    setUser(tokens.user);
  }, []);

  const clearLocal = useCallback(() => {
    setStoredAuth(null);
    removeKey("local", USER_KEY);
    setUser(null);
  }, []);

  const logout = useCallback(async () => {
    await logoutRemote();
    clearLocal();
  }, [clearLocal]);

  const updateUser = useCallback((next: AuthUser) => {
    writeJSON("local", USER_KEY, next);
    setUser(next);
  }, []);

  // The API client renews tokens on its own; keep the signed-in user in step with it.
  useEffect(() => {
    const onRefreshed = (event: Event) => {
      const fresh = (event as CustomEvent<AuthUser>).detail;
      if (fresh) updateUser(fresh);
    };
    window.addEventListener(AUTH_REFRESHED_EVENT, onRefreshed);
    window.addEventListener(AUTH_EXPIRED_EVENT, clearLocal);
    return () => {
      window.removeEventListener(AUTH_REFRESHED_EVENT, onRefreshed);
      window.removeEventListener(AUTH_EXPIRED_EVENT, clearLocal);
    };
  }, [updateUser, clearLocal]);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isAuthenticated: user !== null, login, logout, updateUser }),
    [user, login, logout, updateUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

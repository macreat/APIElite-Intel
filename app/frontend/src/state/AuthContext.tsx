import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { getStoredAuth, setStoredAuth } from "../api/client";
import type { AuthTokens, AuthUser } from "../api/types";
import { readJSON, writeJSON, removeKey } from "../lib/storage";

const USER_KEY = "elite:auth:user";

interface AuthContextValue {
  user: AuthUser | null;
  isAuthenticated: boolean;
  login: (tokens: AuthTokens) => void;
  logout: () => void;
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

  const logout = useCallback(() => {
    setStoredAuth(null);
    removeKey("local", USER_KEY);
    setUser(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, isAuthenticated: user !== null, login, logout }),
    [user, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}

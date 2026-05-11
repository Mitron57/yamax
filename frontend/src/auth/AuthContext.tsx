import axios from "axios";
import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { api, setAuthHeader } from "../api/client";

function logAuthError(context: string, err: unknown) {
  if (axios.isAxiosError(err)) {
    console.warn(`[yamax auth] ${context}`, {
      status: err.response?.status,
      data: err.response?.data,
      url: err.config?.baseURL ? `${err.config.baseURL}${err.config.url ?? ""}` : err.config?.url,
      message: err.message,
    });
  } else {
    console.warn(`[yamax auth] ${context}`, err);
  }
}

export type UserMe = {
  id: number;
  username: string;
  email: string;
  display_name: string;
  avatar_url?: string | null;
};

type AuthContextValue = {
  token: string | null;
  user: UserMe | null;
  setUser: (u: UserMe | null) => void;
  login: (username: string, password: string) => Promise<void>;
  register: (username: string, password: string, display_name?: string) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const STORAGE_KEY = "yamax_access_token";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY));
  const [user, setUser] = useState<UserMe | null>(null);

  const refreshMe = useCallback(async () => {
    if (!token) {
      setUser(null);
      return;
    }
    setAuthHeader(token);
    const { data } = await api.get<UserMe>("/api/auth/me/");
    setUser(data);
  }, [token]);

  const login = useCallback(async (username: string, password: string) => {
    try {
      const { data } = await api.post<{ access: string; refresh: string }>("/api/auth/token/", {
        username,
        password,
      });
      localStorage.setItem(STORAGE_KEY, data.access);
      setAuthHeader(data.access);
      setToken(data.access);
      const me = await api.get<UserMe>("/api/auth/me/");
      setUser(me.data);
    } catch (e) {
      logAuthError("login failed", e);
      throw e;
    }
  }, []);

  const register = useCallback(async (username: string, password: string, display_name?: string) => {
    try {
      await api.post("/api/auth/register/", { username, password, display_name: display_name ?? "" });
      console.info("[yamax auth] register POST ok, fetching tokens…");
      await login(username, password);
    } catch (e) {
      logAuthError("register flow failed (register + login)", e);
      throw e;
    }
  }, [login]);

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    setAuthHeader(null);
    setToken(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({ token, user, setUser, login, register, logout, refreshMe }),
    [token, user, login, register, logout, refreshMe],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth outside AuthProvider");
  }
  return ctx;
}

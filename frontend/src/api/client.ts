import axios from "axios";

const base = import.meta.env.VITE_API_BASE ?? "";

export const api = axios.create({
  baseURL: base || undefined,
  headers: { "Content-Type": "application/json" },
});

function redactAuthBody(data: unknown): unknown {
  if (!data || typeof data !== "object") return data;
  const o = { ...(data as Record<string, unknown>) };
  if ("password" in o) o.password = "[redacted]";
  return o;
}

api.interceptors.request.use((config) => {
  const method = (config.method ?? "get").toUpperCase();
  const url = `${config.baseURL ?? ""}${config.url ?? ""}`;
  if (method === "POST" && (config.url?.includes("auth/") ?? false)) {
    console.info("[yamax api] →", method, url, redactAuthBody(config.data));
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const cfg = error.config;
    const url = cfg ? `${cfg.baseURL ?? ""}${cfg.url ?? ""}` : "?";
    const status = error.response?.status;
    const data = error.response?.data;
    console.warn("[yamax api] ✗", status ?? "network", url, data ?? error.message);
    return Promise.reject(error);
  },
);

export function setAuthHeader(token: string | null) {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

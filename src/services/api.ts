export type Session = { token: string; sessionToken: string; user: User };
export type User = { id: number; firstName: string; lastName: string; fullName?: string; nationalCode: string; phone: string; email?: string | null; role: string; accountStatus: string; mustChangePassword?: boolean };
export type ApiError = Error & { status?: number; errors?: { field?: string; path?: string; message?: string; msg?: string }[]; data?: any };

const SESSION_KEY = "sabt.api.session";
export const DEFAULT_API_BASE = process.env.NODE_ENV === "production"
  ? "https://api-sabt.havir.ir"
  : "http://localhost:4010";
// Set REACT_APP_API_BASE_URL at build time to override the environment default.
// در محیط توسعه (npm start) درخواست‌ها به همان آدرس فرانت می‌روند و src/setupProxy.js آن‌ها را به بک‌اند می‌فرستد (بدون CORS)
export const getApiBase = () => (process.env.NODE_ENV === "development" ? "" : (process.env.REACT_APP_API_BASE_URL || DEFAULT_API_BASE).replace(/\/+$/, ""));
export const getSession = (): Session | null => { try { return JSON.parse(localStorage.getItem(SESSION_KEY) || "null"); } catch { return null; } };
export const saveSession = (value: Session | null) => value ? localStorage.setItem(SESSION_KEY, JSON.stringify(value)) : localStorage.removeItem(SESSION_KEY);

async function decode(response: Response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok || data.success === false) {
    const error = new Error(data.message || `خطای ارتباط با سرور (${response.status})`) as ApiError;
    error.status = response.status;
    error.errors = data.errors;
    error.data = data;
    throw error;
  }
  return data;
}

let refreshing: Promise<boolean> | null = null;
async function refreshSession() {
  const session = getSession(); if (!session?.sessionToken) return false;
  if (!refreshing) refreshing = (async () => {
    try {
      const data = await decode(await fetch(`${getApiBase()}/api/auth/refresh-token`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionToken: session.sessionToken }) }));
      if (!data.token || !data.sessionToken) throw new Error("پاسخ تمدید نشست ناقص است");
      saveSession({ ...session, token: data.token, sessionToken: data.sessionToken }); return true;
    } catch { saveSession(null); return false; }
  })().finally(() => { refreshing = null; });
  return refreshing;
}

export async function api<T = any>(path: string, options: RequestInit = {}, retry = true): Promise<T> {
  const session = getSession();
  const headers = new Headers(options.headers || {});
  if (session?.token) headers.set("Authorization", `Bearer ${session.token}`);
  if (session?.sessionToken) headers.set("x-session-token", session.sessionToken);
  if (options.body && !(options.body instanceof FormData) && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  const response = await fetch(`${getApiBase()}${path}`, { ...options, headers, credentials: "include" });
  if (response.status === 401 && retry && path !== "/api/auth/refresh-token") {
    if (await refreshSession()) return api(path, options, false);
    window.dispatchEvent(new Event("sabt:unauthorized"));
  }
  const data = await decode(response);
  notifyIfChanged(path, options.method);
  return data;
}

/** هر عملیات تغییر داده (ثبت، ویرایش، حذف، اقدام روی پرونده) → همه فهرست‌ها خودکار بروز شوند */
export const DATA_CHANGED_EVENT = "sabt:data-changed";
function notifyIfChanged(path: string, method?: string) {
  const m = (method || "GET").toUpperCase();
  if (m === "GET" || path.startsWith("/api/auth/")) return;
  window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
}

export const json = (method: string, data?: unknown): RequestInit => ({ method, ...(data === undefined ? {} : { body: JSON.stringify(data) }) });
export const asciiDigits = (input: string) => input.replace(/[۰-۹٠-٩]/g, d => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(d) % 10));
export const toGregorianDate = (value: any): string | undefined => {
  if (!value) return undefined;
  const date = value?.toDate?.() || (value instanceof Date ? value : new Date(value));
  if (Number.isNaN(date.getTime())) return undefined;
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,"0")}-${String(date.getDate()).padStart(2,"0")}`;
};


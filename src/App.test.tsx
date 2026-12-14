import React from "react";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, jest, test } from "@jest/globals";
import App from "./App";
import { api, getSession } from "./services/api";

jest.mock("react-leaflet", () => {
  const React = require("react");
  const map = { invalidateSize: () => undefined, flyTo: () => undefined, getZoom: () => 5 };
  const EmptyLayer = () => null;
  return {
    MapContainer: ({ children }: any) => React.createElement("div", null, children),
    TileLayer: EmptyLayer,
    Marker: EmptyLayer,
    useMap: () => map,
    useMapEvents: () => ({}),
  };
});

// react-markdown / remark-gfm فقط ESM هستند؛ در Jest (CRA) شبیه‌سازی می‌شوند
jest.mock("react-markdown", () => ({ __esModule: true, default: ({ children }: any) => require("react").createElement("div", null, children) }));
jest.mock("remark-gfm", () => ({ __esModule: true, default: () => undefined }));

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
type FetchMock = typeof fetch & { mock: { calls: [RequestInfo | URL, RequestInit?][] } };

const adminSession = {
  token: "test-token",
  sessionToken: "test-session",
  user: { id: 1, firstName: "مدیر", lastName: "آزمایشی", fullName: "مدیر آزمایشی", nationalCode: "1234567891", phone: "09120000000", role: "admin", accountStatus: "active", mustChangePassword: false },
};

function ok(data: any, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => data } as Response;
}

function installApiMock() {
  const fetchMock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith("/health")) return ok({ success: true, status: "ok" });
    if (url.endsWith("/api/auth/login")) return ok({ success: true, mfaRequired: true, mfaToken: "mfa-token-long-enough-for-tests", message: "کد دومرحله‌ای ارسال شد", devCode: "654321" });
    if (url.endsWith("/api/auth/mfa/verify")) return ok({ success: true, ...adminSession });
    if (url.endsWith("/api/admin/roles")) return ok({ success: true, roles: [{ value: "admin", label: "مدیر سامانه" }, { value: "operator", label: "کارمند کارگزاری" }] });
    if (url.includes("/api/admin/users")) return ok({ success: true, items: [], pagination: { page: Number(new URL(url).searchParams.get("page") || 1), pageSize: 20, total: 41, totalPages: 3 } });
    if (url.includes("/api/admin/tariffs")) return ok({ success: true, items: [] });
    if (url.includes("/api/logs/")) return ok({ success: true, items: [], pagination: { page: Number(new URL(url).searchParams.get("page") || 1), pageSize: 50, total: 101 } });
    if (/\/api\/(maps|claims|action-certificates)\/base-info/.test(url)) {
      // Intentionally omit applicantRoles to simulate the first render while base-info is incomplete.
      return ok({ success: true, statuses: [], propertyTypes: [], propertyUsages: [], ownershipTypes: [], claimTypes: [], actionAuthorities: [], actionTypes: [] });
    }
    if (/\/api\/(maps|claims|action-certificates)\?/.test(url)) return ok({ success: true, items: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } });
    if (url.includes("/api/auth/logout")) return ok({ success: true });
    return ok({ success: false, message: `Unhandled mocked API call: ${init?.method || "GET"} ${url}` }, 404);
  });
  global.fetch = fetchMock as typeof fetch;
  return fetchMock;
}

async function flush() {
  await act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); await Promise.resolve(); });
}

async function clickByText(root: HTMLElement, text: string) {
  const button = Array.from(root.querySelectorAll("button")).find(x => x.textContent?.includes(text));
  if (!button) throw new Error(`Button not found: ${text}`);
  await act(async () => { button.click(); await new Promise(resolve => setTimeout(resolve, 0)); });
}

function setInput(input: HTMLInputElement, value: string) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function setSelect(select: HTMLSelectElement, value: string) {
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set;
    setter?.call(select, value);
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

describe("frontend E2E smoke flows", () => {
  let host: HTMLDivElement;
  let root: Root;
  let previousFetch: typeof fetch;

  beforeEach(async () => {
    previousFetch = global.fetch;
    installApiMock();
    localStorage.clear();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    await act(async () => { root.render(<App />); });
    await flush();
  });

  afterEach(async () => {
    await act(async () => { root.unmount(); });
    host.remove();
    localStorage.clear();
    global.fetch = previousFetch;
  });

  test("admin signs in and opens each service form while base-info is loading or incomplete", async () => {
    const login = host.querySelector(".login-card form");
    expect(login).toBeTruthy();
    const fields = login!.querySelectorAll("input");
    setInput(fields[0] as HTMLInputElement, "09120000000");
    setInput(fields[1] as HTMLInputElement, "Admin@12345");
    await act(async () => { login!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await new Promise(resolve => setTimeout(resolve, 0)); });
    await flush();
    expect(host.textContent).toContain("تأیید دومرحله‌ای");
    expect(host.textContent).toContain("654321");
    const mfaForm = host.querySelector(".login-card form");
    const mfaCode = mfaForm!.querySelector("input");
    setInput(mfaCode!, "654321");
    await act(async () => { mfaForm!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await new Promise(resolve => setTimeout(resolve, 0)); });
    await flush();
    expect(host.textContent).toContain("نمای کلی پرونده‌های املاک");

    for (const [nav, createText, heading] of [
      ["درج ادعا", "ثبت ادعا جدید", "ثبت ادعا جدید"],
      ["نقشه ثبتی", "ثبت نقشه جدید", "ثبت نقشه جدید"],
      ["گواهی اقدام", "ثبت گواهی اقدام جدید", "ثبت گواهی اقدام جدید"],
    ]) {
      await clickByText(host, nav);
      await flush();
      const create = Array.from(host.querySelectorAll("button")).find(x => x.textContent?.includes("ثبت") && x.textContent?.includes("جدید"));
      expect(create).toBeTruthy();
      await act(async () => { create!.click(); await Promise.resolve(); });
      await flush();
      expect(host.querySelector('[role="dialog"]')).toBeTruthy();
      expect(host.textContent).toContain(heading);
      expect(host.querySelectorAll("select").length).toBeGreaterThan(0);
      const close = host.querySelector<HTMLButtonElement>(".modal-close");
      expect(close).toBeTruthy();
      await act(async () => { close!.click(); await Promise.resolve(); });
    }
  });

  test("service list requests server-side search and pagination parameters", async () => {
    localStorage.setItem("sabt.api.session", JSON.stringify(adminSession));
    await act(async () => { root.unmount(); });
    root = createRoot(host);
    await act(async () => { root.render(<App />); });
    await flush();
    await clickByText(host, "درج ادعا");
    await flush();
    const listCall = (global.fetch as unknown as FetchMock).mock.calls.find(([url]: any[]) => String(url).includes("/api/claims?page=1&pageSize=20"));
    expect(listCall).toBeTruthy();
    const search = host.querySelector<HTMLInputElement>(".record-tools .search input");
    expect(search).toBeTruthy();
    setInput(search!, "CLM-2026");
    await flush();
    const searchedCall = (global.fetch as unknown as FetchMock).mock.calls.find(([url]: any[]) => String(url).includes("search=CLM-2026"));
    expect(searchedCall).toBeTruthy();
  });

  test("admin user and log tables search and paginate through server parameters", async () => {
    localStorage.setItem("sabt.api.session", JSON.stringify(adminSession));
    await act(async () => { root.unmount(); });
    root = createRoot(host);
    await act(async () => { root.render(<App />); });
    await flush();

    await clickByText(host, "مدیریت کاربران");
    await flush();
    expect(host.textContent).toContain("۴۱ کاربر");
    const userSearch = host.querySelector<HTMLInputElement>(".records-head .search input");
    setInput(userSearch!, "رضایی");
    await flush();
    expect((global.fetch as unknown as FetchMock).mock.calls.some(([url]: any[]) => String(url).includes("/api/admin/users?search=%D8%B1%D8%B6%D8%A7%DB%8C%DB%8C&page=1&pageSize=20"))).toBe(true);
    await clickByText(host, "بعدی");
    await flush();
    expect((global.fetch as unknown as FetchMock).mock.calls.some(([url]: any[]) => String(url).includes("/api/admin/users?search=%D8%B1%D8%B6%D8%A7%DB%8C%DB%8C&page=2&pageSize=20"))).toBe(true);

    await clickByText(host, "گزارش‌های سامانه");
    await flush();
    expect((global.fetch as unknown as FetchMock).mock.calls.some(([url]: any[]) => String(url).includes("/api/logs/events?page=1&pageSize=50"))).toBe(true);
    const logSearch = host.querySelectorAll<HTMLInputElement>(".record-tools .search input")[1];
    setInput(logSearch!, "created");
    await flush();
    expect((global.fetch as unknown as FetchMock).mock.calls.some(([url]: any[]) => String(url).includes("action=created"))).toBe(true);
    await clickByText(host, "بعدی");
    await flush();
    expect((global.fetch as unknown as FetchMock).mock.calls.some(([url]: any[]) => String(url).includes("/api/logs/events?page=2&pageSize=50"))).toBe(true);
  });

  test("user creation errors stay visible in the open form modal", async () => {
    localStorage.setItem("sabt.api.session", JSON.stringify(adminSession));
    await act(async () => { root.unmount(); });
    root = createRoot(host);
    await act(async () => { root.render(<App />); });
    await flush();
    await clickByText(host, "مدیریت کاربران");
    await flush();
    await clickByText(host, "ایجاد کاربر");

    const form = host.querySelector<HTMLFormElement>(".modal form");
    expect(form).toBeTruthy();
    const inputs = form!.querySelectorAll<HTMLInputElement>("input");
    setInput(inputs[0], "کاربر");
    setInput(inputs[1], "آزمایشی");
    setInput(inputs[2], "1234567891");
    setInput(inputs[3], "09121234567");
    setSelect(form!.querySelector("select")!, "operator");

    const previousFetch = global.fetch;
    global.fetch = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/api/admin/users") && init?.method === "POST") {
        return ok({ success: false, message: "ثبت کاربر انجام نشد", errors: [{ field: "nationalCode", message: "این کد ملی قبلاً ثبت شده است." }] }, 409);
      }
      return previousFetch(input, init);
    }) as typeof fetch;

    await act(async () => { form!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); await new Promise(resolve => setTimeout(resolve, 0)); });
    await flush();

    expect(host.querySelector('[role="dialog"]')).toBeTruthy();
    expect(host.querySelector(".modal .error-box")?.textContent).toContain("ثبت کاربر انجام نشد");
    expect(host.querySelector(".modal .error-box")?.textContent).toContain("این کد ملی قبلاً ثبت شده است.");
    expect(host.querySelector<HTMLInputElement>(".modal input")?.value).toBe("کاربر");
    expect(host.querySelector(".swal2-container")).toBeNull();
  });

  test("401 refresh rotates and persists both access and session tokens before retry", async () => {
    localStorage.setItem("sabt.api.session", JSON.stringify(adminSession));
    let protectedCalls=0;
    global.fetch=jest.fn(async (input:RequestInfo|URL, init?:RequestInit)=>{
      const url=String(input);
      if(url.endsWith("/api/auth/refresh-token"))return ok({success:true,token:"rotated-access",sessionToken:"rotated-session"});
      if(url.endsWith("/api/protected")){protectedCalls++;return protectedCalls===1?ok({success:false,message:"expired"},401):ok({success:true,done:true});}
      return ok({success:false,message:"unknown"},404);
    }) as typeof fetch;
    const response=await api<any>("/api/protected");
    expect(response.done).toBe(true);
    expect(getSession()?.token).toBe("rotated-access");
    expect(getSession()?.sessionToken).toBe("rotated-session");
    expect(protectedCalls).toBe(2);
  });
});



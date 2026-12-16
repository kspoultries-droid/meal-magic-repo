import { act, cleanup, renderHook, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./useAuth";
const mocks = vi.hoisted(() => ({ rpc: vi.fn(), callback: null as any, session: { user: { id: "a" } } as any }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  rpc: (...args: any[]) => { const p = Promise.resolve(mocks.rpc(...args)); return Object.assign(p, { abortSignal: () => p }); },
  auth: { onAuthStateChange: (cb: any) => { mocks.callback = cb; return { data: { subscription: { unsubscribe: vi.fn() } } }; }, getSession: async () => ({ data: { session: mocks.session } }), signOut: async () => mocks.callback("SIGNED_OUT", null) },
} }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ lang: "en", dir: "ltr" }) }));
vi.mock("@/lib/deliveryLocationStorage", () => ({ writeDeliveryLocation: vi.fn() }));
vi.mock("@/lib/shoppingAccess", () => ({ clearPendingShopping: vi.fn() }));
const ok = (name: string) => ({ data: name === "my_permissions" ? ["orders"] : true, error: null });
const flush = async () => { await act(async () => { for (let i = 0; i < 30; i++) await Promise.resolve(); }); };
const mount = () => renderHook(() => useAuth(), { wrapper: ({ children }) => <QueryClientProvider client={new QueryClient()}><AuthProvider>{children}</AuthProvider></QueryClientProvider> });
beforeEach(() => { vi.useFakeTimers(); mocks.session = { user: { id: "a" } }; mocks.rpc.mockReset().mockImplementation(ok); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
describe("account-scoped role recovery", () => {
  it("retries a failed first read without publishing denial", async () => {
    mocks.rpc.mockImplementationOnce(() => ({ data: null, error: {} }));
    const { result } = mount(); await flush();
    expect(result.current.isAdmin).toBe(true); expect(result.current.loading).toBe(false);
    expect(mocks.rpc).toHaveBeenCalledTimes(14);
  });
  it("keeps initial access unknown after all failures and allows retry", async () => {
    mocks.rpc.mockReturnValue({ data: null, error: {} });
    const { result } = mount(); await flush();
    expect(result.current.loading).toBe(true); expect(result.current.user?.id).toBe("a");
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(mocks.rpc).toHaveBeenCalledTimes(21);
    mocks.rpc.mockImplementation(ok); await act(async () => { screen.getByRole("button", { name: "Try again" }).click(); }); await flush();
    expect(result.current.isAdmin).toBe(true); expect(result.current.loading).toBe(false);
  });
  it("preserves verified roles and permissions on background errors", async () => {
    const { result } = mount(); await flush();
    mocks.rpc.mockReturnValue({ data: null, error: {} });
    await act(async () => result.current.refreshRoles());
    expect(result.current.isAdmin).toBe(true); expect(result.current.permissions).toEqual(["orders"]); expect(result.current.loading).toBe(false);
  });
  it("honors a successful server denial instead of retaining old access", async () => {
    const { result } = mount(); await flush();
    mocks.rpc.mockImplementation((n: string) => ({ data: n === "my_permissions" ? [] : false, error: null }));
    await act(async () => result.current.refreshRoles());
    expect(result.current.isAdmin).toBe(false); expect(result.current.permissions).toEqual([]); expect(result.current.loading).toBe(false);
  });
  it("waits beyond the old 8-second cutoff and clears timeout timers", async () => {
    let resolve!: (v: any) => void; const pending = new Promise(r => { resolve = r; }); mocks.rpc.mockReturnValue(pending);
    const { result } = mount(); await flush(); await act(async () => vi.advanceTimersByTimeAsync(9000));
    expect(result.current.loading).toBe(true); expect(result.current.user?.id).toBe("a");
    resolve({ data: true, error: null }); await flush();
    expect(result.current.isAdmin).toBe(true); expect(vi.getTimerCount()).toBe(1);
  });
  it("bounds stalled checks to 3 attempts and does not log out", async () => {
    mocks.rpc.mockReturnValue(new Promise(() => {})); const { result } = mount(); await flush();
    await act(async () => vi.advanceTimersByTimeAsync(45000)); await flush();
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    expect(result.current.loading).toBe(true); expect(result.current.user?.id).toBe("a"); expect(mocks.rpc).toHaveBeenCalledTimes(21);
  });
  it("ignores late role results after sign-out", async () => {
    let resolve!: (v: any) => void; mocks.rpc.mockReturnValue(new Promise(r => { resolve = r; }));
    const { result } = mount(); await flush(); await act(async () => result.current.signOut());
    resolve({ data: true, error: null }); await flush();
    expect(result.current.user).toBeNull(); expect(result.current.isAdmin).toBe(false); expect(result.current.loading).toBe(false);
  });
  it("never lends one account's roles to another account", async () => {
    const { result } = mount(); await flush();
    mocks.rpc.mockReturnValue({ data: null, error: {} });
    await act(async () => mocks.callback("SIGNED_IN", { user: { id: "b" } })); await flush();
    expect(result.current.user?.id).toBe("b"); expect(result.current.isAdmin).toBe(false); expect(result.current.permissions).toEqual([]); expect(result.current.loading).toBe(true);
  });
});

import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { setTrLang } from "@/lib/i18n/tr";
import CityDispatchControl from "./CityDispatchControl";

const mocks = vi.hoisted(() => ({ update: vi.fn(), eq: vi.fn(), single: vi.fn(), admin: true }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ isAdmin: mocks.admin }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: () => {
  const chain = { update: (v: unknown) => { mocks.update(v); return chain; }, eq: (k: string, v: unknown) => { mocks.eq(k,v); return chain; }, select: () => chain, single: mocks.single };
  return chain;
} } }));
const city = { id: "ryk", name: "Rahim yar khan", auto_dispatch: true, max_dispatch_km: 5, rider_count: 2 };
const onSaved = vi.fn();
const show = () => render(<QueryClientProvider client={new QueryClient({defaultOptions:{mutations:{retry:false}}})}><CityDispatchControl city={city} onSaved={onSaved} /></QueryClientProvider>);
beforeEach(() => { vi.clearAllMocks(); mocks.admin=true; setTrLang("en"); });
afterEach(cleanup);
it("never writes before confirmation or after cancelling", () => {
  show(); fireEvent.click(screen.getByRole("button", {name:"Turn off automatic dispatch"}));
  expect(mocks.update).not.toHaveBeenCalled(); fireEvent.click(screen.getByRole("button", {name:"Cancel"}));
  expect(mocks.update).not.toHaveBeenCalled();
});
it("updates only the selected city and guards its previous state", async () => {
  mocks.single.mockResolvedValue({data:{id:"ryk",auto_dispatch:false},error:null}); show();
  fireEvent.click(screen.getByRole("button", {name:"Turn off automatic dispatch"}));
  fireEvent.click(screen.getByRole("button", {name:"Confirm change"}));
  await waitFor(()=>expect(onSaved).toHaveBeenCalledOnce());
  expect(mocks.update).toHaveBeenCalledExactlyOnceWith({auto_dispatch:false});
  expect(mocks.eq.mock.calls).toEqual([["id","ryk"],["auto_dispatch",true]]);
});
it("keeps the dialog on a zero-row or denied save", async () => {
  mocks.single.mockResolvedValue({data:null,error:null}); show();
  fireEvent.click(screen.getByRole("button", {name:"Turn off automatic dispatch"}));
  fireEvent.click(screen.getByRole("button", {name:"Confirm change"}));
  await screen.findByRole("alert"); expect(onSaved).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});
it("locks duplicate confirmation synchronously", async () => {
  let resolve: (v: unknown)=>void; mocks.single.mockImplementation(()=>new Promise(r=>{resolve=r;})); show();
  fireEvent.click(screen.getByRole("button", {name:"Turn off automatic dispatch"}));
  const button=screen.getByRole("button", {name:"Confirm change"}); fireEvent.click(button); fireEvent.click(button);
  await waitFor(()=>expect(mocks.update).toHaveBeenCalledTimes(1));
  resolve!({data:{id:"ryk",auto_dispatch:false},error:null}); await waitFor(()=>expect(onSaved).toHaveBeenCalledOnce());
});
it("blocks non-admin UI changes", () => {
  mocks.admin=false; show(); expect(screen.getByRole("button", {name:"Turn off automatic dispatch"})).toBeDisabled();
  expect(mocks.update).not.toHaveBeenCalled();
});
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import ShoppingLogin from "./ShoppingLogin";
import { SHOPPING_LOGIN_EVENT, pendingShopping, rememberShopping } from "@/lib/shoppingAccess";

const authState: { user: { id: string } | null; loading: boolean } = { user: null, loading: false };
const addItems = vi.fn();

vi.mock("@/hooks/useAuth", () => ({ useAuth: () => authState }));
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addItems }) }));
vi.mock("@/contexts/LanguageContext", () => ({ useLanguage: () => ({ t: (k: string) => k }) }));
vi.mock("@/components/auth/PhoneOtpForm", () => ({
  default: ({ onDone }: { onDone: (phone: string, created?: boolean) => void }) => (
    <button type="button" onClick={() => { authState.user = { id: "u-1" }; onDone("+923001234567", false); }}>
      complete-phone-login
    </button>
  ),
}));
vi.mock("@/integrations/lovable/index", () => ({
  lovable: { auth: { signInWithOAuth: vi.fn().mockResolvedValue({ error: null }) } },
}));

function PathProbe() {
  const loc = useLocation();
  return <div data-testid="path">{loc.pathname + loc.search}</div>;
}

beforeEach(() => {
  sessionStorage.clear();
  authState.user = null;
  authState.loading = false;
  addItems.mockReset();
  window.history.replaceState({}, "", "/restaurant/r-1");
});

describe("ShoppingLogin bottom sheet", () => {
  it("opens a bottom sheet on the same store page and adds the pending item after login", () => {
    const { rerender } = render(
      <MemoryRouter initialEntries={["/restaurant/r-1"]}>
        <ShoppingLogin />
        <PathProbe />
      </MemoryRouter>,
    );

    rememberShopping([{ id: "d-1", name: "Chicken Biryani", restaurant: "Kffc", image: "", price: 450, quantity: 2 }]);
    act(() => { window.dispatchEvent(new CustomEvent(SHOPPING_LOGIN_EVENT)); });

    expect(screen.getByTestId("path").textContent).toBe("/restaurant/r-1");
    expect(screen.getByText(/Chicken Biryani/)).toBeTruthy();

    fireEvent.click(screen.getByText("complete-phone-login"));
    rerender(
      <MemoryRouter initialEntries={["/restaurant/r-1"]}>
        <ShoppingLogin />
        <PathProbe />
      </MemoryRouter>,
    );

    expect(screen.getByTestId("path").textContent).toBe("/restaurant/r-1");
    expect(addItems).toHaveBeenCalledWith([
      expect.objectContaining({ id: "d-1", name: "Chicken Biryani", quantity: 2 }),
    ]);
    expect(pendingShopping()).toBeNull();
  });

  it("keeps the pending item when switching to email login at /auth?method=email", () => {
    render(
      <MemoryRouter initialEntries={["/restaurant/r-1"]}>
        <ShoppingLogin />
        <PathProbe />
      </MemoryRouter>,
    );

    rememberShopping([{ id: "d-2", name: "Zinger Burger", restaurant: "Kffc", image: "", price: 550, quantity: 1 }]);
    act(() => { window.dispatchEvent(new CustomEvent(SHOPPING_LOGIN_EVENT)); });

    fireEvent.click(screen.getByRole("button", { name: /Continue with email|ای میل سے جاری رکھیں/i }));

    expect(screen.getByTestId("path").textContent).toBe("/auth?method=email");
    expect(pendingShopping()?.items[0]).toMatchObject({ id: "d-2", name: "Zinger Burger" });
  });
});
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CartProvider, useCart, type AddItemInput } from "@/contexts/CartContext";
const auth = vi.hoisted(() => ({ user: { id: "conflict-account" } as { id: string } | null }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => auth }));
vi.mock("@/lib/i18n/tr", () => ({ tr: (en: string) => en }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), warning: vi.fn() } }));
let cart: ReturnType<typeof useCart>;
function Probe() { cart = useCart(); return null; }
const a: AddItemInput = { id: "burger-a", name: "Burger", restaurant: "Paprika", sourceId: "a", source: "restaurant", image: "", price: 450, quantity: 4 };
const b: AddItemInput = { ...a, id: "burger-b", restaurant: "Ghazi", sourceId: "b", quantity: 2 };
const shop: AddItemInput = { ...a, id: "rice", restaurant: "Shop", sourceId: "shop", source: "grocery", quantity: 1 };
beforeEach(() => { localStorage.clear(); auth.user = { id: "conflict-account" }; });
afterEach(cleanup);
it("cancelling a batch keeps all 4 original burgers", () => {
  render(<CartProvider><Probe /></CartProvider>);
  act(() => cart.addItems([a])); act(() => cart.addItems([b]));
  expect(cart.totalItems).toBe(4);
  fireEvent.click(screen.getByRole("button", { name: "Keep current order" }));
  expect(cart.items.map(i => i.sourceId)).toEqual(["a"]); expect(cart.totalItems).toBe(4);
});
it("confirmed replacement keeps both new selections and the shop cart", () => {
  const added = vi.fn(); render(<CartProvider><Probe /></CartProvider>);
  act(() => cart.addItem(shop)); act(() => cart.addItem(a));
  act(() => cart.addItems([b, { ...b, id: "drink", name: "Drink", quantity: 1 }], added));
  expect(added).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Start new order" }));
  expect(cart.items.map(i => i.menu_item_id)).toEqual(["rice", "burger-b", "drink"]);
  expect(cart.selectedItems.map(i => i.menu_item_id)).toEqual(["burger-b", "drink"]);
  expect(added).toHaveBeenCalledTimes(1);
});
it("single adds also require explicit replacement", () => {
  render(<CartProvider><Probe /></CartProvider>); act(() => cart.addItem(a));
  act(() => { expect(cart.addItem(b)).toBe(false); });
  expect(cart.totalItems).toBe(4); fireEvent.click(screen.getByRole("button", { name: "Start new order" })); expect(cart.totalItems).toBe(2);
});
it("mixed restaurant batch changes nothing", () => {
  render(<CartProvider><Probe /></CartProvider>); act(() => cart.addItem(a)); act(() => cart.addItems([a,b])); expect(cart.totalItems).toBe(4);
});
it("immediate same-shop additions are not lost before render", () => {
  render(<CartProvider><Probe /></CartProvider>); act(() => { cart.addItem(a); cart.addItem({ ...a, id: "drink", quantity: 1 }); }); expect(cart.totalItems).toBe(5);
});
it("account switching invalidates pending replacement", () => {
  const view = render(<CartProvider><Probe /></CartProvider>); act(() => cart.addItem(a)); act(() => cart.addItem(b));
  auth.user = { id: "other-account" }; view.rerender(<CartProvider><Probe /></CartProvider>);
  expect(cart.totalItems).toBe(0); expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
});

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import MenuItemSheet from "./MenuItemSheet";
const addItems = vi.hoisted(() => vi.fn());
vi.mock("@/contexts/CartContext", () => ({ useCart: () => ({ addItems, items: [], removeItem: vi.fn() }) }));
vi.mock("@/lib/i18n/tr", () => ({ tr: (en: string) => en }));
afterEach(() => { cleanup(); addItems.mockReset(); });
it("one selected size plus a real same-restaurant drink preserves exact lines and quantities", () => {
  render(<MenuItemSheet restaurant={{id:"shop",name:"Restaurant"}} item={{id:"burger",name:"Burger",price:0,variants:[{id:"small",label:"Small",price:450},{id:"large",label:"Large",price:710}],option_groups:[]}} companions={[{id:"cola",name:"Cola",price:100}]} onClose={() => {}} />);
  fireEvent.click(screen.getByRole("radio",{name:"Large"}));
  fireEvent.click(screen.getByRole("button",{name:"Increase quantity"}));
  fireEvent.click(screen.getByRole("checkbox",{name:"Cola"}));
  fireEvent.click(screen.getByRole("button",{name:/Add selected items/}));
  const lines=addItems.mock.calls[0][0];
  expect(lines.map((line: {menu_item_id: string; price: number; quantity: number}) => [line.menu_item_id,line.price,line.quantity])).toEqual([["burger",710,2],["cola",100,1]]);
  expect(lines.every((line: {sourceId: string}) => line.sourceId === "shop")).toBe(true);
});

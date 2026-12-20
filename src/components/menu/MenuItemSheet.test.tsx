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
  fireEvent.click(screen.getByRole("button",{name:"Increase Cola"}));
  fireEvent.click(screen.getByRole("button",{name:/Add selected items/}));
  const lines=addItems.mock.calls[0][0];
  expect(lines.map((line: {menu_item_id: string; price: number; quantity: number}) => [line.menu_item_id,line.price,line.quantity])).toEqual([["burger",710,2],["cola",100,1]]);
  expect(lines.every((line: {sourceId: string}) => line.sourceId === "shop")).toBe(true);
});

it("a required mixed-price group permits the free choice without charging an upgrade", () => {
  render(<MenuItemSheet restaurant={{id:"shop",name:"Restaurant"}} item={{id:"dish",name:"Dish",price:250,option_groups:[{id:"spice",name:"Spice level",min:1,max:1,choices:[{id:"mild",label:"Mild",price_delta:0},{id:"medium",label:"Medium",price_delta:0},{id:"spicy",label:"Spicy",price_delta:20}]}]}} onClose={() => {}} />);
  expect(screen.getByRole("checkbox", {name:"Medium"})).toBeVisible();
  fireEvent.click(screen.getByRole("button", {name:"Add to cart — Rs 250"}));
  expect(addItems).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox", {name:"Mild"}));
  expect(screen.getByRole("checkbox", {name:"Spicy"})).toBeDisabled();
  fireEvent.click(screen.getByRole("button", {name:"Add to cart — Rs 250"}));
  const lines = addItems.mock.calls[0][0];
  expect(lines.map((line: {price:number}) => line.price)).toEqual([250, 0]);
  expect(lines[1].options[0].choice_id).toBe("mild");
  expect(lines[1].options[0].price_delta).toBe(0);
});

it("the paid choice still charges its exact extra price", () => {
  render(<MenuItemSheet restaurant={{id:"shop",name:"Restaurant"}} item={{id:"dish",name:"Dish",price:250,option_groups:[{id:"spice",name:"Spice",min:1,max:1,choices:[{id:"mild",label:"Mild",price_delta:0},{id:"spicy",label:"Spicy",price_delta:20}]}]}} onClose={() => {}} />);
  fireEvent.click(screen.getByRole("checkbox", {name:"Spicy"}));
  fireEvent.click(screen.getByRole("button", {name:"Add to cart — Rs 270"}));
  expect(addItems.mock.calls[0][0].map((line: {price:number}) => line.price)).toEqual([250,20]);
});


it("repeats one drink within the shared group limit and releases capacity on minus", () => {
  render(<MenuItemSheet restaurant={{id:"shop",name:"Restaurant"}} item={{id:"burger",name:"Burger",price:280,option_groups:[{id:"drink",name:"Drink",min:0,max:2,choices:[{id:"cola",label:"Coca-Cola 500 ml — Bottle",price_delta:120},{id:"pepsi",label:"Pepsi 375 ml — Can",price_delta:100}]}]}} onClose={() => {}} />);
  const plus = screen.getByRole("button", {name:"Increase Coca-Cola 500 ml — Bottle"});
  fireEvent.click(plus); fireEvent.click(plus);
  expect(plus).toBeDisabled();
  expect(screen.getByRole("button", {name:"Increase Pepsi 375 ml — Can"})).toBeDisabled();
  expect(screen.getByRole("button", {name:"Add to cart — Rs 520"})).toBeVisible();
  fireEvent.click(screen.getByRole("button", {name:"Decrease Coca-Cola 500 ml — Bottle"}));
  expect(plus).not.toBeDisabled();
  fireEvent.click(plus);
  fireEvent.click(screen.getByRole("button", {name:"Add to cart — Rs 520"}));
  expect(addItems.mock.calls[0][0][1]).toMatchObject({quantity:2, price:120, choice_id:"cola"});
});

it("one available choice retains its two-unit limit; companions total and submit their own quantities", () => {
  render(<MenuItemSheet restaurant={{id:"shop",name:"Restaurant"}} item={{id:"burger",name:"Burger",price:280,option_groups:[{id:"drink",name:"Drink",min:2,max:2,choices:[{id:"cola",label:"Cola",price_delta:120}]}]}} companions={[{id:"fries",name:"Fries",price:150}]} onClose={() => {}} />);
  fireEvent.click(screen.getByRole("button", {name:"Increase Cola"}));
  fireEvent.click(screen.getByRole("button", {name:"Add to cart — Rs 400"}));
  expect(addItems).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", {name:"Increase Cola"}));
  for (let i=0;i<3;i++) fireEvent.click(screen.getByRole("button", {name:"Increase Fries"}));
  fireEvent.click(screen.getByRole("button", {name:"Decrease Fries"}));
  fireEvent.click(screen.getByRole("button", {name:"Add selected items — Rs 820"}));
  expect(addItems.mock.calls[0][0].map((line: {quantity:number;price:number}) => [line.quantity,line.price])).toEqual([[1,280],[2,120],[2,150]]);
});

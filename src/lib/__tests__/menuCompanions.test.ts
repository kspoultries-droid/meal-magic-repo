import { describe, it, expect } from "vitest";
import { pickCompanions } from "../menuCompanions";
const menu = [
  { id: "b1", name: "Zinger Burger", category: "Burgers", price: 500 },
  { id: "b2", name: "Beef Burger", category: "Burgers", price: 600 },
  { id: "d1", name: "Cola", category: "Drinks", price: 120 },
  { id: "p1", name: "Pizza", category: "Pizza", price: 900, variants: [{}] },
  { id: "f1", name: "Fries", category: "Sides", price: 200 },
  { id: "x", name: "Free sauce", category: "Extras", price: 0 },
];
describe("pickCompanions", () => {
  it("puts drinks and sides first, excludes self, variants and zero price; same category last", () => {
    expect(pickCompanions(menu, menu[0]).map(i => i.id)).toEqual(["d1", "f1", "b2"]);
  });
  it("returns nothing without a selected dish", () => { expect(pickCompanions(menu, null)).toEqual([]); });
});

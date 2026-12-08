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
  it("puts drinks and sides first, excludes self and zero price; same category last", () => {
    expect(pickCompanions(menu, menu[0]).map(i => i.id)).toEqual(["d1", "f1", "p1", "b2"]);
  });

  it("returns nothing without a selected dish", () => {
    expect(pickCompanions(menu, null)).toEqual([]);
  });

  it("keeps dishes whose only size just repeats the base price (AI 'PKR' placeholder)", () => {
    const withPlaceholders = menu.map(item => ({ ...item, variants: [{ id: "base", label: "PKR", price: item.price }] }));
    expect(pickCompanions(withPlaceholders, withPlaceholders[0]).map(i => i.id)).toEqual(["d1", "f1", "p1", "b2"]);
  });

  it("excludes dishes with a real size choice or with option groups", () => {
    const withChoices = [
      ...menu,
      { id: "r1", name: "Chicken Burger", category: "Burgers", price: 450, variants: [{ id: "s", label: "Small", price: 450 }, { id: "l", label: "Large", price: 650 }] },
      { id: "r2", name: "Cold Drink", category: "Drinks", price: 90, option_groups: [{ id: "g1" }] },
    ];
    const picked = pickCompanions(withChoices, withChoices[0]).map(i => i.id);
    expect(picked).not.toContain("r1");
    expect(picked).not.toContain("r2");
    expect(picked).toContain("d1");
  });
});

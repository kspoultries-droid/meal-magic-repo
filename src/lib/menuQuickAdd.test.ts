import { describe, expect, it } from "vitest";
import { quickAddLine } from "./menuQuickAdd";

describe("quickAddLine", () => {
  it("adds a simple dish in one tap", () => expect(quickAddLine({ price: 150, variants: [] })).toEqual({ price: 150, variant_id: null, variant_label: null }));
  it("adds a dish with a single size in one tap using that size price", () => expect(quickAddLine({ price: 0, variants: [{ id: "base", label: "1", price: 150 }] })).toEqual({ price: 150, variant_id: "base", variant_label: "1" }));
  it("opens choices when a dish has several sizes", () => expect(quickAddLine({ price: 100, variants: [{ id: "s", label: "Half", price: 100 }, { id: "f", label: "Full", price: 180 }] })).toBeNull());
  it("opens choices when a dish has options", () => expect(quickAddLine({ price: 100, option_groups: [{}] })).toBeNull());
});

describe("quickAddLine base plus one size", () => {
  it("opens the sheet when a dish has a base price and one extra size", () => {
    expect(quickAddLine({ price: 300, variants: [{ id: "d", label: "Double", price: 450 }] })).toBeNull();
  });
  it("adds the base price when the lone size is a generic portion at the same price", () => {
    expect(quickAddLine({ price: 300, variants: [{ id: "p", label: "portion", price: 300 }] })).toEqual({ price: 300, variant_id: null, variant_label: null });
  });
});

describe("quickAddLine currency-only size", () => {
  it("adds in one tap when the only size is PKR at the base price", () => {
    expect(quickAddLine({ price: 80, variants: [{ id: "base", label: "PKR", price: 80 }] })).toEqual({ price: 80, variant_id: null, variant_label: null });
  });
});

import { describe, expect, it } from "vitest";
import { quickAddLine } from "./menuQuickAdd";

describe("quickAddLine", () => {
  it("adds a simple dish in one tap", () => expect(quickAddLine({ price: 150, variants: [] })).toEqual({ price: 150, variant_id: null, variant_label: null }));
  it("adds a dish with a single size in one tap using that size price", () => expect(quickAddLine({ price: 0, variants: [{ id: "base", label: "1", price: 150 }] })).toEqual({ price: 150, variant_id: "base", variant_label: "1" }));
  it("opens choices when a dish has several sizes", () => expect(quickAddLine({ price: 100, variants: [{ id: "s", label: "Half", price: 100 }, { id: "f", label: "Full", price: 180 }] })).toBeNull());
  it("opens choices when a dish has options", () => expect(quickAddLine({ price: 100, option_groups: [{}] })).toBeNull());
});

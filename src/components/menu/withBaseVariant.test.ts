import { describe, it, expect } from "vitest";
import { withBaseVariant } from "./MenuItemSheet";
describe("withBaseVariant", () => {
  it("puts the cheapest size first so it is preselected", () => {
    const v = withBaseVariant({ id: "x", name: "Cake", price: 1300, variants: [{ id: "h", label: "Half kg", price: 650 }] } as never);
    expect(v.map(x => x.price)).toEqual([650, 1300]);
  });
});

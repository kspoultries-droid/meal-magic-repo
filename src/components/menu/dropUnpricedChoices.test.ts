import { describe, it, expect } from "vitest";
import { dropUnpricedChoices } from "./MenuOptionsEditor";
describe("dropUnpricedChoices", () => {
  it("drops a Rs 0 row in a priced group", () => {
    expect(dropUnpricedChoices([{ label: "Regular", price_delta: 120 }, { label: "Large", price_delta: 0 }]).map(c => c.label)).toEqual(["Regular"]);
  });
  it("keeps all-free groups like spice level", () => {
    expect(dropUnpricedChoices([{ label: "Mild", price_delta: 0 }, { label: "Spicy", price_delta: 0 }])).toHaveLength(2);
  });
});

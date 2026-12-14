import { describe, it, expect } from "vitest";
import { firstOrderDisplaySubsidy, firstOrderShortfall } from "./firstOrderPromo";

describe("first food order free delivery", () => {
  it("needs at least Rs 500 of food", () => {
    expect(firstOrderDisplaySubsidy(499, 80)).toBe(0);
    expect(firstOrderDisplaySubsidy(500, 80)).toBe(80);
  });
  it("covers at most Rs 150 of the delivery fee", () => {
    expect(firstOrderDisplaySubsidy(900, 220)).toBe(150);
  });
  it("tells how much more food is needed", () => {
    expect(firstOrderShortfall(350)).toBe(150);
    expect(firstOrderShortfall(600)).toBe(0);
  });
});

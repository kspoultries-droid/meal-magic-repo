import { describe, it, expect } from "vitest";
import { freeDeliveryRemaining } from "./foodDeliveryThreshold";
describe("freeDeliveryRemaining", () => {
  it("no threshold means no free-delivery offer", () => { expect(freeDeliveryRemaining(500, null)).toBeNull(); expect(freeDeliveryRemaining(500, 0)).toBeNull(); });
  it("shows how much more is needed below the threshold", () => { expect(freeDeliveryRemaining(850, 1000)).toBe(150); });
  it("reaching the threshold makes delivery free", () => { expect(freeDeliveryRemaining(1000, 1000)).toBe(0); expect(freeDeliveryRemaining(1200, 1000)).toBe(0); });
});

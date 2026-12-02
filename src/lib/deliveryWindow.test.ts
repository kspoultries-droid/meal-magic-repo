import { describe, expect, it } from "vitest";
import { deliveryWindowLabel, parseDeliveryWindow } from "./deliveryWindow";
describe("delivery window", () => {
  it("accepts a valid owner range", () => expect(deliveryWindowLabel(25, 35)).toBe("25-35 min"));
  it("rejects a reversed or out-of-range window", () => { expect(deliveryWindowLabel(40, 30)).toBeNull(); expect(deliveryWindowLabel(2, 30)).toBeNull(); expect(deliveryWindowLabel(30, 200)).toBeNull(); });
  it("reads stored text and defaults when empty", () => { expect(parseDeliveryWindow("20-30 min")).toEqual({ min: 20, max: 30 }); expect(parseDeliveryWindow(null)).toEqual({ min: 30, max: 45 }); });
});

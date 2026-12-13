import { describe, expect, it } from "vitest";
import { servicePricing, validServicePricing } from "./servicePricing";
describe("Service pricing", () => {
  it("requires clear included work for a fixed service", () => {
    expect(validServicePricing({ mode: "fixed", scope: "short", fee: "0" }, 800)).toBe(false);
    expect(validServicePricing({ mode: "fixed", scope: "Install one fan; parts excluded", fee: "0" }, 800)).toBe(true);
  });
  it("does not add inspection charges to a fixed service", () => {
    expect(validServicePricing({ mode: "fixed", scope: "Install one fan", fee: "300" }, 800)).toBe(false);
  });
  it("requires a positive fixed catalog price", () => {
    expect(validServicePricing({ mode: "fixed", scope: "Install one fan", fee: "0" }, 0)).toBe(false);
  });
  it("keeps quotation services and their manually editable fee", () => {
    expect(validServicePricing({ mode: "quotation", scope: "", fee: "300.50" }, 800)).toBe(true);
    expect(validServicePricing({ mode: "quotation", scope: "", fee: "-1" }, 800)).toBe(false);
  });
  it("never calls a legacy service fixed without a saved selection", () => {
    expect(servicePricing({ price: 800 }).fixed).toBe(false);
    expect(servicePricing({ pricing_mode: "fixed", price: 800 }).fixed).toBe(true);
  });
});

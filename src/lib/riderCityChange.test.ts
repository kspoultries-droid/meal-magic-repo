import { describe, it, expect } from "vitest";
import { riderCityErrorMessage } from "./riderCityChange";
describe("riderCityErrorMessage", () => {
  it("explains cash due blocks the move", () => { expect(riderCityErrorMessage("CASH_DUE")).toMatch(/Rs 0/); });
  it("explains an active order blocks the move", () => { expect(riderCityErrorMessage("ACTIVE_ORDER")).not.toBe("ACTIVE_ORDER"); });
  it("passes unknown errors through", () => { expect(riderCityErrorMessage("boom")).toBe("boom"); });
});

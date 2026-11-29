import { describe, it, expect } from "vitest";
import { normalizePkMobile } from "./phoneOtp";

describe("normalizePkMobile", () => {
  it("accepts local, short and international Pakistani mobile formats", () => {
    expect(normalizePkMobile("03001234567")).toBe("03001234567");
    expect(normalizePkMobile("3001234567")).toBe("03001234567");
    expect(normalizePkMobile("+92 300 1234567")).toBe("03001234567");
    expect(normalizePkMobile("923001234567")).toBe("03001234567");
  });
  it("rejects landlines and wrong lengths", () => {
    expect(normalizePkMobile("0687654321")).toBeNull();
    expect(normalizePkMobile("0300123456")).toBeNull();
    expect(normalizePkMobile("")).toBeNull();
  });
});

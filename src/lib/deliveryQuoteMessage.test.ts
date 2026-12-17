import { describe, expect, it } from "vitest";
import { deliveryQuoteMessage } from "./deliveryQuoteMessage";

const en = (a: string) => a;
const ur = (_a: string, b: string) => b;

describe("deliveryQuoteMessage", () => {
  it("explains a Bazar pin beyond the shop's local limit with both distances", () => {
    const raw = "This shop does not deliver this far (175.1 km, limit 25 km)";
    expect(deliveryQuoteMessage(raw, en)).toContain("175.1 km away and the shop delivers within 25 km");
    expect(deliveryQuoteMessage(raw, ur)).toContain("فاصلہ 175.1 کلومیٹر ہے اور دکان 25 کلومیٹر تک");
  });

  it("explains the grocery limit the same way", () => {
    expect(deliveryQuoteMessage("This grocery shop does not deliver to your area (9.4 km, limit 6 km)", en)).toContain("within 6 km");
  });

  it("keeps an unknown server message and falls back when there is none", () => {
    expect(deliveryQuoteMessage("Shop is not accepting orders", en)).toBe("Shop is not accepting orders");
    expect(deliveryQuoteMessage("", ur)).toBe("ڈیلیوری کی فیس نہیں مل سکی");
  });
});

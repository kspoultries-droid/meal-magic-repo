import { describe, it, expect } from "vitest";
import { receiptLines, receiptDots, rawbtIntentUrl, rawbtUrl, RAWBT_PLAY_URL } from "./receiptImage";
const order = { id: "abcdef12", total_amount: 1170, delivery_fee: 100, payment_method: "cod", order_items: [{ name: "Biryani", quantity: 2, price: 535 }] };
describe("receiptLines", () => {
  it("kitchen slip has no prices", () => { expect(receiptLines(order, "kitchen").some(l => l.right)).toBe(false); });
  it("bill shows line total and grand total", () => {
    const L = receiptLines(order, "bill");
    expect(L.find(l => l.text.startsWith("2×"))?.right).toBe("1070");
    expect(L.find(l => l.text === "کل")?.right).toBe("Rs 1170");
  });
});
describe("Thermal printer handoff", () => {
  it("uses the correct raster width for each paper size", () => {
    expect(receiptDots(58)).toBe(384);
    expect(receiptDots(80)).toBe(576);
  });
  it("hands the PNG to RawBT with a package-bound Chrome intent and static fallback", () => {
    const png = "data:image/png;base64,YWJj";
    expect(rawbtUrl(png)).toBe(`rawbt:${png}`);
    expect(rawbtIntentUrl(png)).toBe(`intent:${png}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;S.browser_fallback_url=${encodeURIComponent(RAWBT_PLAY_URL)};end;`);
    expect(() => rawbtIntentUrl("https://example.com/receipt")).toThrow("Invalid receipt image");
  });
});

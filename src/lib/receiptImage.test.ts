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

describe('EasyLife bill accounting', () => {
  it('shows wallet as paid money, with remaining cash rather than charging the entire bill', () => {
    const L = receiptLines({ ...order, wallet_paid: 500 }, 'bill');
    expect(L.find(l => l.text === 'والیٹ سے ادا')?.right).toBe('Rs 500');
    expect(L.find(l => l.text === 'باقی نقد رقم')?.right).toBe('Rs 670');
  });
  it('uses packed final amount with no negative cash and does not collect cancelled money', () => {
    const packed = { ...order, final_amount: 400, wallet_paid: 500, status: 'ready' };
    expect(receiptLines(packed, 'bill', { service: 'shop' }).find(l => l.text === 'باقی نقد رقم')?.right).toBe('Rs 0');
    const cancelled = receiptLines({ ...packed, status: 'cancelled' }, 'bill');
    expect(cancelled.some(l => l.text === 'باقی نقد رقم')).toBe(false);
    expect(cancelled.find(l => l.text === 'والیٹ میں واپس')?.right).toBe('Rs 500');
  });
  it('never labels a courier parcel as rider cash collection', () => {
    const L = receiptLines({ ...order, delivery_mode_calc: 'courier' }, 'bill', { service: 'shop' });
    expect(L.some(l => l.text === 'باقی نقد رقم')).toBe(false);
    expect(L.some(l => l.text === 'کورئیر پارسل — رائیڈر کی نقد وصولی نہیں')).toBe(true);
  });
  it('does not create a payable ration bill from an unapproved photo reference', () => {
    const L = receiptLines({ ...order, total_amount: 9000 }, 'bill', { service: 'ration', referenceOnly: true });
    expect(L.some(l => l.text === 'کل' || l.text === 'باقی نقد رقم')).toBe(false);
  });
  it('keeps vendor-paid and subsidised delivery out of the customer subtotal correctly', () => {
    const L = receiptLines({ ...order, total_amount: 1070, delivery_fee_payer: 'vendor' }, 'bill');
    expect(L.find(l => l.text === 'اشیا کا حساب')?.right).toBe('Rs 1070');
    const promo = receiptLines({ ...order, total_amount: 1120, platform_delivery_subsidy: 50 }, 'bill');
    expect(promo.find(l => l.text === 'اشیا کا حساب')?.right).toBe('Rs 1070');
    expect(promo.find(l => l.text === 'ڈیلیوری')?.right).toBe('Rs 50');
  });
  it('keeps voucher and recorded collected cash distinct', () => {
    const L = receiptLines({ ...order, total_amount: 1070, discount_amount: 100, cash_received_at: '2026-12-21T10:00:00Z', cash_received: 570, wallet_paid: 500 }, 'bill');
    expect(L.find(l => l.text === 'اشیا کا حساب')?.right).toBe('Rs 1070');
    expect(L.find(l => l.text === 'نقد وصول شدہ')?.right).toBe('Rs 570');
    expect(L.some(l => l.text === 'باقی نقد رقم')).toBe(false);
  });
});

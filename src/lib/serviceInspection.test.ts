import { describe, it, expect } from "vitest";
import { serviceInspection } from "./serviceInspection";
describe("Inspection fee presentation", () => {
  it("requires actual collection, not a fee or advance flag", () => {
    expect(serviceInspection({ inspection_fee_amount: 300 }).departureAllowed).toBe(false);
    expect(serviceInspection({ inspection_fee_amount: 0 }).departureAllowed).toBe(true);
  });
  it("uses persisted credit only once", () => {
    const b = { inspection_fee_amount: 300, inspection_collected_at: "paid", inspection_bill_credit: 300, total_amount: 1500 };
    expect(serviceInspection(b).outstanding).toBe(1200);
    expect(serviceInspection(b).credit).toBe(300);
  });
  it("never credits an uncollected or refunded fee", () => {
    expect(serviceInspection({ inspection_fee_amount: 300, inspection_bill_credit: 300, total_amount: 1500 }).outstanding).toBe(1500);
    expect(serviceInspection({ inspection_fee_amount: 300, inspection_collected_at: "paid", inspection_refunded_at: "refunded", inspection_bill_credit: 300 }).credit).toBe(0);
  });
  it("ends pre-departure refund eligibility on actual departure", () => {
    expect(serviceInspection({ inspection_collected_at: "paid", inspection_fee_amount: 300 }).refundBeforeDeparture).toBe(true);
    expect(serviceInspection({ inspection_collected_at: "paid", inspection_fee_amount: 300, inspection_departed_at: "departed" }).refundBeforeDeparture).toBe(false);
  });
  it("shows held excess without inventing another refund", () => {
    expect(serviceInspection({ inspection_fee_amount: 300, inspection_collected_at: "paid", inspection_bill_credit: 200, total_amount: 200 }).heldExcess).toBe(100);
  });
  it("distinguishes a partial reviewed refund from a full refund", () => {
    const result = serviceInspection({ inspection_fee_amount: 300, inspection_collected_at: "paid", inspection_refunded_at: "refunded", inspection_refund_amount: 200, inspection_expense_amount: 100, inspection_reviewed_at: "reviewed", status: "cancelled" });
    expect(result).toMatchObject({ refunded: true, fullyRefunded: false, refundAmount: 200, approvedExpense: 100, heldAmount: 100, refundPending: false });
  });
  it("keeps a zero-refund reviewed decision separate from a pending review", () => {
    expect(serviceInspection({ inspection_fee_amount: 300, inspection_collected_at: "paid", inspection_departed_at: "departed", inspection_reviewed_at: "reviewed", inspection_expense_amount: 300, status: "cancelled" })).toMatchObject({ refunded: false, refundPending: false, heldAmount: 300 });
    expect(serviceInspection({ inspection_fee_amount: 300, inspection_collected_at: "paid", inspection_departed_at: "departed", status: "cancelled" }).refundPending).toBe(true);
  });
  it("reads legacy full-refund rows without a refund amount snapshot", () => {
    expect(serviceInspection({ inspection_fee_amount: 300, inspection_collected_at: "paid", inspection_refunded_at: "refunded" })).toMatchObject({ refundAmount: 300, fullyRefunded: true, heldAmount: 0 });
  });
});
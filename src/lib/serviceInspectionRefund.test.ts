import { describe, expect, it } from "vitest";
import { inspectionRefundDecision } from "./serviceInspectionRefund";

describe("post-departure inspection review", () => {
  it("refunds the full fee for verified worker fault", () => {
    expect(inspectionRefundDecision({ fee: 300, workerFault: true, expense: 0, note: "Worker did not arrive" })).toEqual({ valid: true, refundAmount: 300, approvedExpense: 0 });
  });
  it("never deducts a customer-cancellation expense from a worker-fault refund", () => {
    expect(inspectionRefundDecision({ fee: 300, workerFault: true, expense: 100, note: "Worker did not arrive" })).toEqual({ valid: false, reason: "worker-full-refund" });
  });
  it("returns the remainder after a documented customer-cancellation expense", () => {
    expect(inspectionRefundDecision({ fee: 300, workerFault: false, expense: 100, note: "Verified local travel receipt", evidencePath: "admin/booking/receipt.jpg" })).toEqual({ valid: true, refundAmount: 200, approvedExpense: 100 });
  });
  it("requires private evidence for every positive approved expense", () => {
    expect(inspectionRefundDecision({ fee: 300, workerFault: false, expense: 100, note: "Verified local travel receipt" })).toEqual({ valid: false, reason: "evidence" });
  });
  it("allows a zero-expense customer cancellation to refund fully", () => {
    expect(inspectionRefundDecision({ fee: 300, workerFault: false, expense: 0, note: "No verified expense" })).toEqual({ valid: true, refundAmount: 300, approvedExpense: 0 });
  });
  it("rejects excess, fractional-paisa and unsupported expenses", () => {
    for (const expense of [-1, 301, 10.001, Number.NaN, ""]) expect(inspectionRefundDecision({ fee: 300, workerFault: false, expense, note: "Review evidence", evidencePath: "evidence" }).valid).toBe(false);
  });
  it("accepts a valid two-decimal expense without floating-point rejection", () => {
    expect(inspectionRefundDecision({ fee: 300, workerFault: false, expense: 0.29, note: "Verified small receipt", evidencePath: "evidence" })).toEqual({ valid: true, refundAmount: 299.71, approvedExpense: 0.29 });
  });
  it("requires a review note and a collected positive fee", () => {
    expect(inspectionRefundDecision({ fee: 300, workerFault: true, expense: 0, note: "no" })).toEqual({ valid: false, reason: "note" });
    expect(inspectionRefundDecision({ fee: 0, workerFault: true, expense: 0, note: "No fee collected" })).toEqual({ valid: false, reason: "fee" });
  });
});

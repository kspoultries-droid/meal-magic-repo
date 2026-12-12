import { describe, expect, it } from "vitest";
import { serviceBookingPresentation as present } from "./serviceBookingPresentation";
describe("Service booking presentation", () => {
 it("does not imply an unassigned booking has a provider", () => {
  const result = present({ status: "pending" });
  expect(result.current).toBe(0); expect(result.note[0]).toContain("assignment is pending");
 });
 it("separates assignment from provider acceptance", () => {
  const result = present({ status: "pending", provider_id: "provider" });
  expect(result.current).toBe(1); expect(result.note[0]).toContain("acceptance is still pending");
 });
 it("does not erase quotation approval while simplifying progress", () => {
  expect(present({ status: "confirmed", work_stage: "awaiting_quote" }).note[0]).toContain("Review");
  expect(present({ status: "confirmed", work_stage: "quote_approved" }).note[0]).toContain("not yet");
 });
 it("terminal status overrides a stale work stage", () => {
  expect(present({ status: "cancelled", work_stage: "working" }).cancelled).toBe(true);
  expect(present({ status: "completed", work_stage: "working" }).current).toBe(4);
 });
 it("suppresses zero unpaid advance but preserves real recorded payment", () => {
  expect(present({ status: "pending", advance_fee: 0, advance_paid: false }).showAdvance).toBe(false);
  expect(present({ status: "pending", advance_fee: 225 }).showAdvance).toBe(true);
  expect(present({ status: "pending", advance_fee: 0, advance_paid: true }).showAdvance).toBe(true);
 });
});
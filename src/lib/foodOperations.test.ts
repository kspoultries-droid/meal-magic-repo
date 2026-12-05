import { describe, it, expect } from "vitest";
import { foodCancellationAvailable } from "./foodOperations";
describe("Existing food cancellation boundaries", () => {
  it("allows cancellation before handover in preparing state", () => {
    expect(foodCancellationAvailable({ status: "preparing" })).toBe(true);
  });
  it("allows cancelling a ready order the rider has not picked up", () => {
    expect(foodCancellationAvailable({ status: "delivering", delivery_stage: "assigned" })).toBe(true);
    expect(foodCancellationAvailable({ status: "delivering", delivery_stage: "arrived_pickup" })).toBe(true);
    expect(foodCancellationAvailable({ status: "delivering", delivery_stage: "picked_up" })).toBe(false);
  });
  it("blocks pickup and unresolved return", () => {
    expect(foodCancellationAvailable({ status: "preparing", picked_up_at: "2026-11-21T18:00:00Z" })).toBe(false);
    expect(foodCancellationAvailable({ status: "preparing", return_requested_at: "2026-11-21T18:00:00Z" })).toBe(false);
  });
});
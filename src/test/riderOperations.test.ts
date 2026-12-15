import { describe, expect, it } from "vitest";
import { deliveryCash, deliveryClosed, groceryReady, nextDeliveryAction, riderPresenceFresh } from "@/lib/riderOperations";

const now = Date.parse("2026-10-26T00:26:00Z");
const at = new Date(now).toISOString();
describe("supervised rider operations", () => {
  it("keeps a closed-app rider available for 10 minutes after the last phone signal", () => {
    const nineMin = new Date(now - 9 * 60000).toISOString();
    expect(riderPresenceFresh({ is_available: true, last_seen_at: nineMin, location_updated_at: nineMin }, now)).toBe(true);
  });
  it("excludes old GPS even with a fresh heartbeat", () => {
    expect(riderPresenceFresh({ is_available: true, last_seen_at: at, location_updated_at: new Date(now - 11 * 60000).toISOString() }, now)).toBe(false);
    expect(riderPresenceFresh({ is_available: true, last_seen_at: at, location_updated_at: at }, now)).toBe(true);
  });
  it("excludes fresh GPS with an old heartbeat", () => {
    expect(riderPresenceFresh({ is_available: true, last_seen_at: new Date(now - 11 * 60000).toISOString(), location_updated_at: at }, now)).toBe(false);
  });
  it("grocery confirmation and packing do not mean ready for pickup", () => {
    for (const state of ["confirmed", "picking", "packed", "delivering"]) expect(groceryReady(state)).toBe(false);
    expect(groceryReady("ready_for_pickup")).toBe(true);
    expect(groceryReady("ready")).toBe(true);
  });
  it("does not offer completion before pickup and arrival", () => {
    expect(nextDeliveryAction("grocery_cart", "ready_for_pickup", "assigned")).toBe("arrived_pickup");
    expect(nextDeliveryAction("grocery_cart", "ready_for_pickup", "arrived_pickup")).toBe("pickup");
    expect(nextDeliveryAction("grocery_cart", "delivering", "picked_up")).toBe("arrived_customer");
    expect(nextDeliveryAction("grocery_cart", "delivering", "arrived_customer")).toBe("deliver");
  });
  it("food kitchen dispatch is not proof the rider picked it up", () => {
    expect(nextDeliveryAction("food", "delivering", "assigned")).toBe("arrived_pickup");
    expect(nextDeliveryAction("food", "preparing", "arrived_pickup")).toBe("pickup");
  });
  it("allows physical food handover after acceptance, never before arrival or on an unaccepted order", () => {
    expect(nextDeliveryAction("food", "confirmed", "arrived_pickup")).toBe("pickup");
    expect(nextDeliveryAction("food", "pending", "arrived_pickup")).toBeNull();
    expect(nextDeliveryAction("food", "preparing", "assigned")).toBe("arrived_pickup");
    expect(nextDeliveryAction("grocery_cart", "preparing", "arrived_pickup")).toBeNull();
  });
  it("keeps return pending blocked until supervision resolves it", () => {
    expect(nextDeliveryAction("food", "delivering", "return_pending")).toBeNull();
    expect(deliveryClosed("delivering")).toBe(false);
    expect(deliveryClosed("returned_to_store")).toBe(true);
  });
  it("uses final grocery amount for actual cash collection", () => {
    expect(deliveryCash({ total_amount: 1500, final_amount: 1420, payment_method: "cod" })).toBe(1420);
  });
  it("leaves out the part the customer paid from the wallet", () => {
    expect(deliveryCash({ total_amount: 1900, wallet_paid: 100, payment_method: "cod" })).toBe(1800);
    expect(deliveryCash({ total_amount: 1900, wallet_paid: 1900, payment_method: "cod" })).toBe(0);
  });
  it("does not collect cash on prepaid orders", () => {
    expect(deliveryCash({ total_amount: 1500, payment_method: "card" })).toBe(0);
  });
});
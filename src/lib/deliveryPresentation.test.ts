import { describe, expect, it } from "vitest";
import { deliveryPresentation } from "./deliveryPresentation";

describe("delivery presentation", () => {
  it("uses the persisted loader vehicle instead of a bike", () => {
    const order = { delivery_mode_calc: "loader", vehicle_types: { code: "rickshaw", name: "Loader Rickshaw", name_ur: "لوڈر رکشہ" } };
    expect(deliveryPresentation("grocery_cart", order, "en")).toMatchObject({ label: "Loader Rickshaw delivery", heavy: true });
    expect(deliveryPresentation("grocery_cart", order, "ur").label).toBe("لوڈر رکشہ ڈیلیوری");
  });
  it("keeps legacy heavy orders truthful without a vehicle name", () => {
    expect(deliveryPresentation("grocery_cart", { delivery_mode_calc: "loader" }, "en").label).toBe("Loader / vehicle delivery");
  });
  it("enables live tracking only after assignment", () => {
    expect(deliveryPresentation("food", { status: "pending" }, "en").canTrackLive).toBe(false);
    expect(deliveryPresentation("food", { status: "confirmed", rider_id: "rider" }, "en").canTrackLive).toBe(true);
  });
  it.each(["delivered", "completed", "cancelled", "returned_to_store"])("hides live tracking for %s", status => {
    expect(deliveryPresentation("grocery_cart", { status, rider_id: "rider" }, "en").canTrackLive).toBe(false);
  });
  it("preserves courier tracking even with stale assignment data", () => {
    expect(deliveryPresentation("grocery_cart", { delivery_method: "courier", rider_id: "rider", status: "confirmed" }, "en"))
      .toMatchObject({ courier: true, heavy: false, canTrackLive: false });
  });
});
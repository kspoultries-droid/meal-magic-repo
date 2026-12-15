import { describe, it, expect } from "vitest";
import { customerDeliveryCharge, deliveryIsFree, firstOrderDisplaySubsidy, firstOrderShortfall, restaurantFoodValue } from "./firstOrderPromo";

describe("first food order free delivery", () => {
  it("needs at least Rs 500 of food", () => {
    expect(firstOrderDisplaySubsidy(499, 80)).toBe(0);
    expect(firstOrderDisplaySubsidy(500, 80)).toBe(80);
  });
  it("covers at most Rs 150 of the delivery fee", () => {
    expect(firstOrderDisplaySubsidy(900, 220)).toBe(150);
  });
  it("tells how much more food is needed", () => {
    expect(firstOrderShortfall(350)).toBe(150);
    expect(firstOrderShortfall(600)).toBe(0);
  });
  it("shows the first-order delivery as free instead of the rider's Rs 80", () => {
    const order = { total_amount: 2850, delivery_fee: 80, platform_delivery_subsidy: 80, delivery_fee_payer: "customer" };
    expect(customerDeliveryCharge(order)).toBe(0);
    expect(deliveryIsFree(order)).toBe(true);
  });
  it("charges only the part above the Rs 150 cap, and the full fee without a promotion", () => {
    expect(customerDeliveryCharge({ delivery_fee: 220, platform_delivery_subsidy: 150 })).toBe(70);
    expect(customerDeliveryCharge({ delivery_fee: 80 })).toBe(80);
    expect(deliveryIsFree({ delivery_fee: 80 })).toBe(false);
    expect(deliveryIsFree({ delivery_fee: 0 })).toBe(false);
  });
  it("keeps the restaurant's food value whole when EasyLife pays the delivery", () => {
    expect(restaurantFoodValue({ total_amount: 2850, delivery_fee: 80, platform_delivery_subsidy: 80 })).toBe(2850);
    expect(restaurantFoodValue({ total_amount: 600, delivery_fee: 80 })).toBe(520);
  });
});

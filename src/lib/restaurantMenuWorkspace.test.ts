import { describe, expect, it } from "vitest";
import { canStarRestaurantDishes, isRestaurantOnboardingWorkspace, menuPricingDraft, menuPricingPatch } from "./restaurantMenuWorkspace";

const item = { price: 500, variants: [{ id: "base", label: "Single", price: 500 }, { id: "large", label: "Double", price: 800 }], option_groups: [{ id: "extras", name: "Extras", min: 0, max: 1, choices: [{ id: "cheese", label: "Cheese", price_delta: 50 }] }] };
describe("restaurant workspace responsibilities", () => {
  it("keeps the owner workspace operational even for an admin-owned restaurant", () => {
    expect(isRestaurantOnboardingWorkspace(undefined, false)).toBe(false);
    expect(isRestaurantOnboardingWorkspace(undefined, true)).toBe(false);
  });
  it("keeps onboarding in the authorized restaurant-specific admin workspace", () => {
    expect(isRestaurantOnboardingWorkspace("restaurant-id", true)).toBe(true);
    expect(isRestaurantOnboardingWorkspace("restaurant-id", false)).toBe(false);
  });
  it("lets owners star their own dishes while the admin workspace keeps its override", () => {
    expect(canStarRestaurantDishes(undefined, false)).toBe(true);
    expect(canStarRestaurantDishes(undefined, true)).toBe(true);
    expect(canStarRestaurantDishes("restaurant-id", true)).toBe(true);
    expect(canStarRestaurantDishes("restaurant-id", false)).toBe(false);
  });
  it("owner editing changes only prices and retains serving/option identities", () => {
    const draft = menuPricingDraft(item); draft.price = "550"; draft.variants[1] = "850"; draft.choices[0][0] = "60";
    expect(menuPricingPatch(item, draft)).toEqual({ price: 550, variants: [{ id: "base", label: "Single", price: 550 }, { id: "large", label: "Double", price: 850 }], option_groups: [{ id: "extras", name: "Extras", min: 0, max: 1, choices: [{ id: "cheese", label: "Cheese", price_delta: 60 }] }] });
    expect(item.price).toBe(500);
  });
  it("rejects nonpositive and invalid base/size prices", () => {
    for (const price of ["0", "-1", "", "NaN", "Infinity"]) {
      expect(() => menuPricingPatch(item, { ...menuPricingDraft(item), price })).toThrow("price");
      const draft = menuPricingDraft(item); draft.variants[1] = price;
      expect(() => menuPricingPatch(item, draft)).toThrow("price");
    }
  });
  it("does not add or remove menu sizes from the price editor", () => {
    expect(() => menuPricingPatch(item, { ...menuPricingDraft(item), variants: [] })).toThrow("structure");
  });
  it("retains free and negative option adjustments without changing selection rules", () => {
    const draft = menuPricingDraft(item); draft.choices[0][0] = "0";
    expect(menuPricingPatch(item, draft).option_groups[0].choices[0].price_delta).toBe(0);
    draft.choices[0][0] = "-20";
    expect(menuPricingPatch(item, draft).option_groups[0].choices[0].price_delta).toBe(-20);
  });
});
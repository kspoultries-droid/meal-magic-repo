/** Workspace presentation only; database authorization is unchanged. */
export const isRestaurantOnboardingWorkspace = (restaurantId: string | undefined, isAdmin: boolean) =>
  Boolean(restaurantId && isAdmin);

/** Owners may star their own signature dishes (owner workspace has no restaurantId); the admin workspace keeps its override. */
export const canStarRestaurantDishes = (restaurantId: string | undefined, isAdmin: boolean) =>
  !restaurantId || isAdmin;

type PricedVariant = { id: string; label: string; price: number };
type PricedChoice = { id: string; label: string; price_delta: number };
type PricedGroup = { id: string; name: string; min: number; max: number; choices: PricedChoice[] };
export type MenuPricingItem = { price: number; variants?: PricedVariant[] | null; option_groups?: PricedGroup[] | null };
export type MenuPricingDraft = { price: string; variants: string[]; choices: string[][] };

export function menuPricingDraft(item: MenuPricingItem): MenuPricingDraft {
  return { price: String(item.price), variants: (item.variants || []).map(v => String(v.price)), choices: (item.option_groups || []).map(g => g.choices.map(c => String(c.price_delta))) };
}

/** Preserve menu identity, serving structure and selection rules; change prices only. */
export function menuPricingPatch(item: MenuPricingItem, draft: MenuPricingDraft) {
  const number = (value: string, positive: boolean) => {
    const parsed = Number(value);
    if (!value.trim() || !Number.isFinite(parsed) || (positive && parsed <= 0)) throw new Error("price");
    return parsed;
  };
  const variants = item.variants || [];
  const groups = item.option_groups || [];
  if (variants.length !== draft.variants.length || groups.length !== draft.choices.length || groups.some((g, i) => g.choices.length !== draft.choices[i]?.length)) throw new Error("structure");
  const price = number(draft.price, true);
  return {
    price,
    variants: variants.map((variant, i) => ({ ...variant, price: variant.id === "base" ? price : number(draft.variants[i], true) })),
    option_groups: groups.map((group, i) => ({ ...group, choices: group.choices.map((choice, j) => ({ ...choice, price_delta: number(draft.choices[i][j], false) })) })),
  };
}
/** First food order promotion. The server (food_first_order_subsidy) is authoritative; these mirror it for display. */
export const FIRST_ORDER_MIN = 500;
export const FIRST_ORDER_CAP = 150;

export function firstOrderShortfall(subtotal: number): number {
  return Math.max(0, Math.ceil(FIRST_ORDER_MIN - (Number(subtotal) || 0)));
}

export function firstOrderDisplaySubsidy(subtotal: number, fee: number): number {
  if ((Number(subtotal) || 0) < FIRST_ORDER_MIN || (Number(fee) || 0) <= 0) return 0;
  return Math.min(fee, FIRST_ORDER_CAP);
}

type FeeOrder = { delivery_fee?: number | null; delivery_fee_payer?: string | null; platform_delivery_subsidy?: number | null; total_amount?: number | null };

/** Delivery the customer actually pays: nothing when the shop pays it, and less the part EasyLife funds. */
export function customerDeliveryCharge(order: FeeOrder): number {
  if (order?.delivery_fee_payer === "vendor") return 0;
  return Math.max(0, Math.round((Number(order?.delivery_fee) || 0) - (Number(order?.platform_delivery_subsidy) || 0)));
}

/** True when a real delivery fee exists but the customer pays none of it. */
export function deliveryIsFree(order: FeeOrder): boolean {
  return (Number(order?.delivery_fee) || 0) > 0 && customerDeliveryCharge(order) === 0;
}

/** Food value owed to the restaurant: the stored total excludes the EasyLife-funded delivery, so add it back. */
export function restaurantFoodValue(order: FeeOrder): number {
  return Math.max(0, Math.round((Number(order?.total_amount) || 0) + (Number(order?.platform_delivery_subsidy) || 0) - (Number(order?.delivery_fee) || 0)));
}

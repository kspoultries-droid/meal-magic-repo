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

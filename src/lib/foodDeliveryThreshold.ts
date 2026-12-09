/** Free delivery applies when the restaurant set a threshold and the food subtotal reaches it. Server trigger is authoritative. */
export function freeDeliveryRemaining(subtotal: number, above: number | null | undefined): number | null {
  const t = Number(above) || 0;
  if (t <= 0) return null;
  return Math.max(0, Math.ceil(t - subtotal));
}

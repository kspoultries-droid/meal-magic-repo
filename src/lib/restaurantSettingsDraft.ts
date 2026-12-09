import { restaurantHoursError } from "./restaurantHours";
export type RestaurantSettingsDraft = { description: string; opening_time: string; closing_time: string; delivery_time: string; delivery_mode: string; pays_delivery_fee: boolean; auto_print: boolean; ntn: string; tax_percent: string; minimum_order: string; free_delivery_above: string };
export function validateRestaurantSettings(draft: RestaurantSettingsDraft) {
  if (restaurantHoursError(draft.opening_time, draft.closing_time)) return 'time';
  if (!['platform', 'self', 'both'].includes(draft.delivery_mode)) return 'mode';
  const tax = Number(draft.tax_percent);
  if (!draft.tax_percent.trim() || !Number.isFinite(tax) || tax < 0 || tax > 30) return 'tax';
  const min = Number(draft.minimum_order || 0);
  if (!Number.isFinite(min) || min < 0 || min > 5000) return 'minimum';
  const free = Number(draft.free_delivery_above || 0);
  if (!Number.isFinite(free) || free < 0 || free > 100000) return 'free';
  return null;
}

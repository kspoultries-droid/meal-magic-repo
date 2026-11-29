export type RestaurantSettingsDraft = { description: string; opening_time: string; closing_time: string; delivery_time: string; delivery_mode: string; pays_delivery_fee: boolean; auto_print: boolean; ntn: string; tax_percent: string };
export function validateRestaurantSettings(draft: RestaurantSettingsDraft) {
  if (![draft.opening_time, draft.closing_time].every(t => /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) || draft.opening_time === draft.closing_time) return 'time';
  if (!['platform', 'self', 'both'].includes(draft.delivery_mode)) return 'mode';
  const tax = Number(draft.tax_percent);
  if (!draft.tax_percent.trim() || !Number.isFinite(tax) || tax < 0 || tax > 30) return 'tax';
  return null;
}

type Variant = { id?: string; label?: string; price?: number | string };
type QuickItem = { price: number; variants?: Variant[] | null; option_groups?: unknown[] | null };

/** One-tap add is allowed only when the dish offers no real choice: no options and at most one size. */
export function quickAddLine(item: QuickItem): { price: number; variant_id: string | null; variant_label: string | null } | null {
  if ((item.option_groups || []).length) return null;
  const variants = (item.variants || []).filter(v => v && v.label);
  if (variants.length > 1) return null;
  // A real size next to a positive base price is a choice (base vs size), so open the sheet.
  // A lone size at the base price (generic label or a currency code such as "PKR") is not a real choice.
  const genericLone = variants.length === 1 && Number(variants[0].price) === Number(item.price);
  if (variants.length === 1 && Number(item.price) > 0 && !genericLone) return null;
  if (genericLone) return { price: Number(item.price), variant_id: null, variant_label: null };
  if (variants.length === 1) {
    const price = Number(variants[0].price);
    if (!Number.isFinite(price) || price <= 0) return null;
    return { price, variant_id: variants[0].id || null, variant_label: variants[0].label || null };
  }
  return Number(item.price) > 0 ? { price: Number(item.price), variant_id: null, variant_label: null } : null;
}

/** Real customer-facing sizes: drops a lone size that only repeats the base price. */
export function realVariants<T extends Variant>(item: { price: number; variants?: T[] | null }): T[] {
  const raw = (item.variants || []).filter(v => v && v.label);
  if (raw.length === 1 && Number(raw[0].price) === Number(item.price)) return [];
  return raw;
}

/**
 * True when a dish offers at least one real size choice.
 * A lone size that only repeats the base price (e.g. the AI "PKR" placeholder) is not a choice,
 * so such dishes stay simple one-tap items and remain eligible as "frequently bought together" picks.
 */
export function hasRealSizeChoices(item: { price: number; variants?: unknown[] | null }): boolean {
  const labeled = (item.variants || [])
    .filter((v): v is Variant => !!v && typeof v === "object")
    .filter(v => v.label);
  if (labeled.length === 1 && Number(labeled[0].price) === Number(item.price)) return false;
  return labeled.length > 0;
}

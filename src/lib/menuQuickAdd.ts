type Variant = { id?: string; label?: string; price?: number | string };
type QuickItem = { price: number; variants?: Variant[] | null; option_groups?: unknown[] | null };

/** One-tap add is allowed only when the dish offers no real choice: no options and at most one size. */
export function quickAddLine(item: QuickItem): { price: number; variant_id: string | null; variant_label: string | null } | null {
  if ((item.option_groups || []).length) return null;
  const variants = (item.variants || []).filter(v => v && v.label);
  if (variants.length > 1) return null;
  // A real size next to a positive base price is a choice (base vs size), so open the sheet.
  const genericLone = variants.length === 1 && Number(variants[0].price) === Number(item.price) && /^(portion|regular|base|single|بنیادی)$/i.test(String(variants[0].label).trim());
  if (variants.length === 1 && Number(item.price) > 0 && !genericLone) return null;
  if (genericLone) return { price: Number(item.price), variant_id: null, variant_label: null };
  if (variants.length === 1) {
    const price = Number(variants[0].price);
    if (!Number.isFinite(price) || price <= 0) return null;
    return { price, variant_id: variants[0].id || null, variant_label: variants[0].label || null };
  }
  return Number(item.price) > 0 ? { price: Number(item.price), variant_id: null, variant_label: null } : null;
}

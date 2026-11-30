export type CompanionCandidate = { id: string; name: string; category?: string | null; price: number; variants?: unknown[]; option_groups?: unknown[] };

const SIDE_PATTERN = /drink|beverage|cola|juice|water|fries|side|dessert|raita|رائتہ|فرائز|ڈرنک|مشروب|میٹھا/i;

/** Same-restaurant "frequently bought together" picks: simple priced items only, sides/drinks first, never the selected item's own category. */
export function pickCompanions<T extends CompanionCandidate>(menu: T[], selected: CompanionCandidate | null, limit = 6): T[] {
  if (!selected) return [];
  const simple = menu.filter(item => item.id !== selected.id && item.price > 0 && !(item.variants?.length) && !(item.option_groups?.length));
  const sides = simple.filter(item => SIDE_PATTERN.test(`${item.name} ${item.category || ""}`));
  const others = simple.filter(item => !sides.includes(item) && (item.category || "") !== (selected.category || ""));
  return [...sides, ...others].slice(0, limit);
}
